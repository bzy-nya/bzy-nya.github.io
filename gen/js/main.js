import { createRoster } from './ai.js';
import { Renderer } from './renderer.js';
import { UI } from './ui.js';

const structures = ['empty', 'city', 'general'];

class GameSimulator {
    constructor() {
        this.renderer = new Renderer(document.getElementById('gameCanvas'));
        this.ui = new UI(this);
        this.speed = 1;
        this.reset(this.ui.defaults);
    }

    transition(state, message) {
        clearTimeout(this.timer);
        this.state = state;
        this.ui.setState(state, message);
    }

    reset(settings = this.settings, seed) {
        this.transition('loading');
        this.worker?.terminate();
        this.pending = false;
        this.settings = settings;
        this.seed = seed ?? crypto.getRandomValues(new Uint32Array(1))[0];
        const roster = createRoster(settings.choices);
        this.game = null;
        this.renderer.render(null);
        this.ui.reset(roster, this.seed);
        const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
        this.worker = worker;
        const fail = message => {
            if (this.worker !== worker) return;
            worker.terminate();
            this.pending = false;
            this.transition('error', message);
        };
        worker.onerror = () => fail('无法加载模拟引擎。请检查网络连接，点击重置重试。');
        worker.onmessage = ({ data }) => {
            if (this.worker !== worker) return;
            if (data.type === 'error') fail(data.message);
            if (data.type === 'board') this.receive(data.state, roster);
            if (data.type === 'ready') this.transition('preview');
        };
        worker.postMessage({ type: 'init', settings: { ...settings, seed: this.seed }, roster });
    }

    receive({ width, height, tick, result, board, players }, roster) {
        this.pending = false;
        if (!this.game) {
            const grid = Array.from({ length: height }, () => Array.from({ length: width }, () => ({})));
            this.game = { width, height, grid, players: roster };
        }
        const game = this.game;
        game.tick = tick;
        game.gameOver = result !== -1;
        game.winner = result >= 0 ? game.players[result] : null;
        for (let i = 0; i < width * height; i++) {
            const cell = game.grid[Math.floor(i / width)][i % width];
            const offset = i * 4;
            cell.type = board[offset] ? 'mountain' : structures[board[offset + 1]];
            cell.owner = board[offset + 2];
            cell.units = board[offset + 3];
        }
        game.players.forEach((p, i) => {
            const offset = i * 5;
            p.isAlive = Boolean(players[offset]);
            p.unitCount = players[offset + 1];
            p.territoryCount = players[offset + 2];
            p.cityCount = players[offset + 3];
            const tile = players[offset + 4];
            p.generalPosition = tile < 0 ? null : { x: tile % width, y: Math.floor(tile / width) };
        });
        this.ui.update(game);
        this.renderer.render(game);
        if (game.gameOver) {
            this.transition('finished');
            this.worker.terminate();
        } else if (this.state === 'running') {
            this.schedule();
        }
    }

    start() {
        if (!['preview', 'paused'].includes(this.state)) return;
        this.transition('running');
        this.lastStep = performance.now();
        this.schedule();
    }

    pause() {
        if (this.state === 'running') this.transition('paused');
    }

    setSpeed(speed) {
        this.speed = speed;
        if (this.state === 'running') this.schedule();
    }

    schedule() {
        clearTimeout(this.timer);
        if (this.pending) return;
        const next = this.lastStep + 500 / this.speed;
        this.timer = setTimeout(() => this.advance(), Math.max(0, next - performance.now()));
    }

    advance() {
        this.pending = true;
        this.lastStep = performance.now();
        this.worker.postMessage({ type: 'step' });
    }
}

window.simulator = new GameSimulator();
