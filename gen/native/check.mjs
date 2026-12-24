// Run with Node 22+. Uses the same JS adapter and binaries as the site.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { createRoster, policies } from '../js/ai.js';
import { Match } from '../js/game.js';

const path = new URL('../wasm/', import.meta.url);
const load = async name => WebAssembly.compile(await readFile(new URL(name + '.wasm', path)));
const engine = await load('engine');
const defaults = { seed: 42, size: 0, mountainDensity: 0.5, cityDensity: 0.5 };
const create = (playerCount, options) => new Match(engine, { ...defaults, playerCount, ...options });

// Golden maps from generals.core.mapgen.generate_map. Hash its little-endian
// terrain, structure, owner, army and general_pos buffers in that order.
for (const [players, options, dimensions, expected] of [
    [2, {}, [21, 19], '7700197b63091c5a33cc86830e2c1b4852cd4128fb6bc656b0c1dc1cc6b9a14b'],
    [4, {}, [24, 21], '865154a94b26860caf9ede664f06211b770078db174e873e4ee045d44667556e'],
    [8, {}, [30, 27], 'e667630a10568f3ddef9cc79297eb0f80d5d92ade97e14398212688edb0c605b'],
    [6, { size: 35, seed: 123, mountainDensity: 0.2, cityDensity: 0.8 }, [35, 35],
        '5e89a76b401d62839ea206987510a9f5b7094d133cb91a8167ddedbb62b82937']
]) {
    const { board, width, height, players: scores } = create(players, options).snapshot();
    assert.deepEqual([width, height], dimensions);
    const hash = createHash('sha256');
    for (const [i, Type] of [Uint8Array, Uint8Array, Int16Array, BigInt64Array].entries()) {
        hash.update(Type.from({ length: width * height }, (_, k) =>
            i === 3 ? BigInt(board[4 * k + i]) : board[4 * k + i]));
    }
    hash.update(Int32Array.from({ length: players }, (_, k) => scores[k * 5 + 4]));
    assert.equal(hash.digest('hex'), expected);
}

const binaries = (await readdir(path)).filter(n => n.endsWith('.wasm')).sort();
const names = [...policies.keys()].filter(name => name !== 'wait');
assert.deepEqual(binaries, ['engine', ...names].map(id => id + '.wasm').sort());
assert.equal(new Set([...policies.values()].map(p => p.label)).size, policies.size);
for (const { id, label } of policies.values()) {
    assert.doesNotMatch(id + ' ' + label, /\bv\d+\b|candidate|release/i);
}
const drawn = createRoster(['oracle', ...Array(7).fill('')]).map(player => player.strategy);
assert.equal(new Set(drawn).size, 8);
assert(!drawn.includes('wait'));
for (const name of policies.keys()) {
    const roster = createRoster(Array(8).fill(name));
    assert.equal(new Set(roster.map(player => player.aiName)).size, 8);
    const match = create(2);
    await match.prepare([{ strategy: name, seed: 123 }, { strategy: 'wait', seed: 0 }], load);
    let moved = false;
    for (let t = 0; t < 100 && match.result === -1; t++) {
        match.step();
        if (match.players[2] > 1) moved = true;
        if (t === 49) assert.equal(match.players[6], 27, 'general also receives land growth');
    }
    assert.equal(moved, name !== 'wait', name);
}

// Native RecordedGame results. Duplicate policies must keep independent memory.
const base = ['aggressive', 'defensive', 'expansion', 'random', 'anonymous'];
for (const [players, ticks, result] of [
    [2, 385, 0], [3, 347, 0], [4, 892, 0], [5, 3000, -2],
    [6, 913, 0], [7, 1250, 0], [8, 574, 5]
]) {
    const match = create(players);
    await match.prepare(Array.from({ length: players }, (_, i) =>
        ({ strategy: base[i % base.length], seed: 170 + i })), load);
    for (let t = 0; t <= ticks; t++) match.step();
    assert.equal(match.tick, ticks);
    assert.equal(match.result, result);
    const { board, players: scores } = match.snapshot();
    for (let p = 0; p < players; p++) {
        let army = 0, land = 0, cities = 0;
        for (let at = 0; at < board.length; at += 4) {
            if (board[at + 2] !== p) continue;
            land++;
            army += board[at + 3];
            if (board[at + 1] === 1) cities++;
        }
        assert.deepEqual([...scores.slice(5 * p + 1, 5 * p + 4)], [army, land, cities]);
    }
}
console.log('Gen passed map, roster, growth, policy and 2–8 player match checks.');
