// The engine and each player have separate memories. Only a pointer-free copy
// of that seat's local Arena observation crosses the boundary.
export const MAX_TICKS = 3000;

export async function loadModule(id) {
    const response = await fetch(new URL('../wasm/' + id + '.wasm', import.meta.url));
    if (!response.ok) throw new Error('无法载入 ' + id + '（HTTP ' + response.status + '）');
    return WebAssembly.compile(await response.arrayBuffer());
}

function instantiate(module) {
    let wasm;
    const badFd = () => 8; // WASI EBADF. No file descriptors or filesystem access.
    const wasi = {
        fd_close: badFd, fd_seek: badFd, fd_write: badFd,
        clock_time_get(clock, precision, address) {
            const ms = clock === 0 ? Date.now() : performance.now();
            new DataView(wasm.memory.buffer).setBigUint64(address, BigInt(Math.floor(ms * 1e6)), true);
            return 0;
        }
    };
    wasm = new WebAssembly.Instance(module, { wasi_snapshot_preview1: wasi }).exports;
    wasm._initialize();
    return wasm;
}

function createSeat(module, seat, seed) {
    if (!module) return () => 0; // Arena's WAIT reference
    const ai = instantiate(module);
    const input = ai.policy_start(seat, seed);
    const length = ai.packet_size();
    return engine => {
        const source = engine.game_observe(seat);
        // policy_move may grow linear memory and invalidate an earlier view.
        new Uint8Array(ai.memory.buffer, input, length).set(new Uint8Array(engine.memory.buffer, source, length));
        return ai.policy_move();
    };
}

export class Match {
    constructor(module, { playerCount, size, mountainDensity, cityDensity, seed }) {
        this.engine = instantiate(module);
        const shape = this.engine.game_init(playerCount, size, size, mountainDensity, cityDensity, seed);
        if (!shape) throw new Error('这组参数无法满足出生点间距或连通要求。请增大地图或调整密度。');
        this.width = Math.floor(shape / 100);
        this.height = shape % 100;
        this.count = playerCount;
        this.tick = 0;
        this.result = -1;
        this.players = new Int32Array(this.engine.memory.buffer, this.engine.game_players(), playerCount * 5);
        this.actions = new Int32Array(this.engine.memory.buffer, this.engine.game_actions(), playerCount);
    }

    async prepare(roster, load = loadModule) {
        const modules = new Map([['wait', null]]);
        for (const { strategy } of roster) {
            if (!modules.has(strategy)) modules.set(strategy, load(strategy));
        }
        this.bots = await Promise.all(roster.map(async ({ strategy, seed }, seat) =>
            createSeat(await modules.get(strategy), seat, seed)));
    }

    step() {
        if (this.result !== -1) return;
        // Everyone decides on tick t before any move is resolved.
        for (let seat = 0; seat < this.count; seat++) {
            this.actions[seat] = this.players[5 * seat] ? this.bots[seat](this.engine) : 0;
        }
        const result = this.engine.game_step();
        if (result < -2) throw new Error('本回合结算失败，请重置对局。');
        this.engine.game_players();
        this.tick++;
        this.result = result === -1 && this.tick >= MAX_TICKS ? -2 : result;
    }

    snapshot() {
        const { engine, width, height, tick, result } = this;
        const board = new Int32Array(engine.memory.buffer, engine.game_board(), 4 * width * height);
        return { width, height, tick, result, board: board.slice(), players: this.players.slice() };
    }
}
