// Run from the repository root with node --experimental-default-type=module th00/tests/tower.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STAGE_SCRIPTS } from '../js/campaign/stages.js';
import { BulletField } from '../js/campaign/bullets.js';
import { createEnemy, inPlane, stepEnemy } from '../js/campaign/enemies.js';
import { ascend, descending, pendulum } from '../js/campaign/tower-flight.js';

const cue = JSON.parse(readFileSync(new URL('../assets/music/astral/cues.json', import.meta.url))).find(c => c.id === 'stage3');
const fpb = 3600 / cue.bpm;
const releases = [36, 40, 136, 148, 180, 192, 196, 311, 364, 376, 384, 396];
const at = name => (cue.sections.find(s => s.name === name).startBar - 1) * cue.beatsPerBar;
const player = { x: 300, y: 715, alive: true };

// Upper files cross the boundary at full size. The rear guard stays
// harmless while travelling up from the projected foot of the shaft.
for (const side of [-1, 1]) {
    const a = { anchor: 0, origin: s => ({ x: 300 + 50 * s, y: 455, well: true }), fx() {} };
    const x = 300 + 149 * side;
    const scout = createEnemy(descending(0, x, 141, 8));
    assert.ok(scout.y < -32 && inPlane(scout));
    const guard = createEnemy(ascend(a, side, x, 141, 8));
    assert.equal(guard.x, 300 + 50 * side);
    for (let frame = 0; frame < 5 * fpb; frame++) {
        a.bp = frame / fpb;
        const scale = guard.depthScale;
        stepEnemy(guard, a);
        assert.ok(guard.depthScale >= scale);
        if (inPlane(guard)) assert.ok(guard.y < 240);
        if (a.bp >= 3) assert.deepEqual([guard.x, guard.y, guard.depthScale], [x, 141, 1]);
    }
}

// Exercise the whole approach including the extra Lunatic half-beat
// counters. An attack appearing in the middle of a catch is a timing bug.
for (const d of [0, 1, 2, 3]) {
    const enemies = [], pending = [], strikes = [], arms = [];
    let stop, actors, bullets;
    const F = new BulletField();
    const a = {
        F, d, framesPerBeat: fpb, players: [player],
        nearestPlayer: () => player, aim: (x, y) => Math.atan2(player.y - y, player.x - x),
        after(delay, fn) { pending.push({ beat: a.anchor + delay, fn }); },
        spawn(spec) { const e = createEnemy(spec); enemies.push(e); return e; },
        midboss() {}, boss() {}, sfx() {},
        fx(name, event) {
            if (name === 'swing') arms.push(event);
            if (name === 'freeze') {
                assert.equal(stop, undefined);
                stop = a.anchor;
                bullets = F.list.filter(b => b.age).map(b => ({ b, x: b.x, y: b.y, spin: b.spin }));
                assert.ok(bullets.length);
            }
            if (name === 'tick') {
                assert.equal(a.anchor, stop + 1);
                strikes.push(a.anchor);
                stop = actors = undefined;
            }
        }
    };
    for (const [section, bar, beat, fn] of STAGE_SCRIPTS[3]) {
        pending.push({ beat: at(section) + bar * cue.beatsPerBar + beat, fn });
    }
    for (let f = 0; f < at('outro_loop') * fpb; f++) {
        const bp = (f + .37) / fpb;
        const beat = Math.floor(bp), half = Math.floor(2 * bp);
        Object.assign(a, { bp, onBeat: a.beat !== beat, onHalf: a.half !== half, beat, half });
        F.sync(bp, fpb);
        for (let i = 0; i < pending.length;) {
            if (pending[i].beat > bp) { i++; continue; }
            const task = pending.splice(i, 1)[0];
            a.anchor = task.beat;
            task.fn(a);
        }
        a.anchor = half / 2;
        for (const e of enemies) if (!e.gone) stepEnemy(e, a);
        F.step(a);
        if (stop === undefined) continue;
        assert.ok(a.clockHeld && bp < stop + 1);
        assert.ok(!F.list.some(b => b.age === 1), 'new attack during rest at ' + stop);
        for (const { b, x, y, spin } of bullets) assert.ok(b.x === x && b.y === y && b.spin === spin);
        actors ??= enemies.filter(e => !e.gone).map(e => ({ e, x: e.x, y: e.y, pose: e.poseFrame }));
        for (const { e, x, y, pose } of actors) assert.ok(e.x === x && e.y === y && e.poseFrame === pose);
        for (const arm of arms) {
            if (!arm.strikes.includes(stop + 1 - arm.start)) continue;
            const p = pendulum(arm.side, bp - arm.start, arm.strikes);
            assert.equal(Math.abs(p.angle), .43);
            assert.ok(actors.some(({ x, y }) => x === p.x && y === p.y));
        }
    }
    assert.deepEqual(strikes, releases);
}
console.log('Tower descents, pursuit, pendulum endpoints and twelve full-beat arrests passed at all four ranks.');
