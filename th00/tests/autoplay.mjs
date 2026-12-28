// From the repository root, run node --experimental-default-type=module th00/tests/autoplay.mjs
import assert from 'node:assert/strict';
import { BulletField, W, H } from '../js/campaign/bullets.js';
import { ItemField, POC_Y } from '../js/campaign/items.js';
import { createEnemy, stepEnemy, M } from '../js/campaign/enemies.js';
import { CHARS, HITBOX, createPlayer, readInput, updatePlayer } from '../js/campaign/player.js';
import { autoplay } from '../js/campaign/autoplay.js';

function setup(coop = false) {
    const players = coop
        ? [createPlayer(1, 'cirno', 'cirno', 300, 596, true), createPlayer(2, 'daiyousei', 'daiyousei', 300, 596, true)]
        : [createPlayer(1, 'cirno', 'daiyousei', 300, 596)];
    for (const p of players) p.invuln = 0;
    return { stageFrame: 0, players, F: new BulletField(), enemies: [], items: new ItemField(), shots: [], picked: [] };
}

function step(run) {
    run.stageFrame++;
    for (const p of run.players) {
        const { x, y } = p;
        readInput(p, {}, p.coop, true);
        const noShoot = !!run.dialogue || run.phase === 'clear';
        updatePlayer(p, { shots: run.shots, noShoot, autoplay: player => autoplay(run, player) });
        assert.deepEqual(p.pilotKeys, {
            mx: Math.sign(p.x - x), my: Math.sign(p.y - y), focus: p.focus, shoot: !noShoot
        });
        assert.equal(p.char, p.focus ? p.slow : p.fast);
        const speed = p.focus ? CHARS[p.char].focusSpeed : CHARS[p.char].speed;
        assert.ok(Math.hypot(p.x - x, p.y - y) <= speed + 1e-8);
        assert.ok(p.x >= 14 && p.x <= W - 14 && p.y >= 34 && p.y <= H - 26);
    }
    for (const e of run.enemies) stepEnemy(e, run);
    run.F.step(run);
    for (const p of run.players) {
        for (const b of run.F.list) {
            if (!b.age || b.delay || b.grace || b.frozen) continue;
            assert.ok(Math.hypot(p.x - b.x, p.y - b.y) >= HITBOX + b.r, 'hit on tick ' + run.stageFrame);
        }
        for (const e of run.enemies) {
            assert.ok(Math.hypot(p.x - e.x, p.y - e.y) >= HITBOX + e.r * .6);
        }
    }
    run.items.step(run.players, it => run.picked.push(it));
}

{
    // Do not chase an unshootable enemy below us. Lead a crossing target.
    const run = setup(), [p] = run.players;
    run.enemies.push(createEnemy({ x: 50, y: 680 }), createEnemy({ x: 255, y: 90, motion: M.line(0, 3) }));
    for (let i = 0; i < 30; i++) step(run);
    assert.ok(p.x > run.enemies[1].x + 60);
    assert.ok(run.shots.length);
    run.dialogue = {};
    const x = p.x, y = p.y;
    step(run);
    assert.deepEqual([p.x, p.y], [x, y]);
}

{
    const run = setup(), [p] = run.players;
    run.boss = { x: 455, y: 135, phase: {} };
    for (let i = 0; i < 70; i++) step(run);
    assert.ok(Math.abs(p.x - 455) < 5);
    assert.ok(p.focus);
    assert.equal(p.char, 'daiyousei');
    // Turn the pilot off. Manual movement and focus should resume immediately.
    readInput(p, { 37: true }, false, false);
    const x = p.x;
    updatePlayer(p, { shots: run.shots });
    assert.equal(p.pilotKeys, null);
    assert.equal(p.x, x - CHARS.cirno.speed);
    assert.equal(p.char, 'cirno');
}

{
    // At a clamped corner, the virtual keys must reflect the input, even
    // though the ship cannot move and the next shot is still cooling down.
    const p = createPlayer(1, 'cirno', 'cirno', 14, 34);
    const move = Object.freeze({ mx: -1, my: -1, focus: true });
    const world = { shots: [], autoplay: () => move };
    readInput(p, {}, false, true);
    p.shotCd = 3;
    updatePlayer(p, world);
    assert.deepEqual(p.pilotKeys, { ...move, shoot: true });
    assert.equal(world.shots.length, 0);
    p.dying = 2;
    updatePlayer(p, world);
    assert.equal(p.pilotKeys, null);
    p.dying = 0;
    updatePlayer(p, world);
    p.respawn = 3;
    updatePlayer(p, world);
    assert.equal(p.pilotKeys, null);
}

{
    // A dense moving curtain. Its real velocity is in the script. It must
    // run exactly once per bullet per frame, even when planning many turns.
    const run = setup();
    let calls = 0;
    for (let x = 0; x <= W; x += 16) {
        if (Math.abs(x - 364) < 23) continue;
        run.F.add({ x, y: 460, spd: 0, delay: 0, type: 'orb', update(b) { calls++; b.y += 6; } });
    }
    const n = run.F.list.length;
    for (let i = 0; i < 50; i++) step(run);
    assert.equal(calls, n * 50);
    assert.ok(run.players[0].y < 740);
}

{
    const run = setup();
    run.enemies.push(createEnemy({ x: 170, y: 596, motion: M.line(0, 5) }));
    run.F.add({ x: 304, y: 460, delay: 3, spd: 2, accel: .24, angVel: .008, maxSpd: 7 });
    for (let i = 0; i < 70; i++) step(run);
}

{
    const run = setup();
    run.items.spawn('lifePiece', 448, 546, { spread: 0 });
    run.items.list[0].vy = 1;
    for (let i = 0; i < 55; i++) step(run);
    assert.equal(run.picked[0]?.kind, 'lifePiece');
    assert.ok(run.picked[0].magnet);
}

{
    const run = setup(true);
    for (let i = 0; i < 7; i++) {
        run.items.spawn('point', 60 + i * 80, 90, { spread: 0 });
        run.items.list[i].vy = -3.4;
    }
    const low = [H, H];
    for (let i = 0; i < 180; i++) {
        step(run);
        assert.notEqual(run.players[0].pilotKeys, run.players[1].pilotKeys);
        run.players.forEach((p, index) => { low[index] = Math.min(low[index], p.y); });
    }
    assert.ok(low[0] > POC_Y && low[1] < POC_Y);
    assert.ok(run.players.every(p => p.y > 490));
    assert.equal(run.picked.length, 7);
    assert.ok(run.picked.every(it => it.auto));
}
console.log('Campaign autoplay targeting, input, dodging and collection checks passed.');
