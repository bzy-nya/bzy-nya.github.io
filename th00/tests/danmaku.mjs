// From the repository root, run: node --experimental-default-type=module th00/tests/danmaku.mjs
// Exercises the real simulation at 60 Hz without loading the renderer or Web Audio.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BulletField, W, H } from '../js/campaign/bullets.js';
import { createBoss, stepBossMotion } from '../js/campaign/boss.js';
import { BOSSES } from '../js/campaign/stages.js';
import { STAGE_INFO } from '../js/campaign/story.js';
import { DIFF } from '../js/campaign/danmaku.js';

const json = path => JSON.parse(readFileSync(new URL('../assets/' + path, import.meta.url), 'utf8'));
const tracks = json('music/astral/cues.json');
const atlas = json('images/astral/bullets.json').frames;
const checkedSprites = new Set();
const player = { x: W / 2, y: H - 90, alive: true };

// A child made during step() must spend its first visible frame at the split.
// Check both a nearby second player and an unoccupied split point.
{
    const F = new BulletField();
    const ctx = { players: [player, { x: 120, y: 430, alive: true }] };
    for (const x of [120, 480]) {
        F.add({ x, y: 430, delay: 0, update(b) {
            b.dead = true;
            F.add({ x: b.x, y: b.y, ang: 0, spd: 2, delay: 0 });
        } });
    }
    F.step(ctx);
    const [near, far] = F.list;
    assert.deepEqual(F.list.map(b => [b.age, b.x, b.y]), [[0, 120, 430], [0, 480, 430]]);
    F.step(ctx);
    assert.ok(near.grace > 0 && !far.grace, 'Only the nearby split needs grace');
    for (let i = 0; i < 60; i++) F.step(ctx);
    assert.ok(!near.grace && near.x > 120, 'Grace must end during flight');
}

// A launch warning expires with its wind-up and cannot survive phase clear.
{
    const F = new BulletField();
    const frames = 29;
    F.cue(8, 160, 0, 'cyan', frames);
    const shot = F.add({ x: 8, y: 160, ang: 0, spd: 3, delay: frames });
    for (let i = 0; i < frames; i++) {
        assert.ok(F.cues.length && shot.x === 8);
        F.step({});
    }
    F.step({});
    assert.ok(!F.cues.length && shot.x > 8);
    F.cue(8, 160, 0, 'red');
    F.cancelAll();
    assert.ok(!F.cues.length && !F.list.length);
}

function exercise(def, phase, track, d, events) {
    const label = `${track} / ${phase.name || phase.kind} / difficulty ${d}`;
    const framesPerBeat = 3600 / tracks.find(t => t.id === track).bpm;
    const boss = createBoss(def);
    const F = new BulletField();
    const pending = [];
    let stop = null, fired = false;
    const a = {
        F, d, framesPerBeat, beat: -1, half: -1, anchor: 0, players: [player],
        nearestPlayer: () => player,
        aim: (x, y) => Math.atan2(player.y - y, player.x - x),
        sfx() {},
        after(beats, fn) { pending.push({ beat: a.anchor + beats, fn }); },
        fx(name) {
            events.add(name);
            if (name === 'fermata' || name === 'freeze') {
                stop = { frame: a.frame, beats: name === 'fermata' ? 2 : 1,
                    shots: F.list.filter(b => b.age).map(b => ({ b, x: b.x, y: b.y, spin: b.spin })) };
            } else if (stop && name === (stop.beats === 2 ? 'resume' : 'tick')) {
                stop.release = a.frame;
            }
        }
    };
    phase.init?.(boss, a);
    // Include multiple phrases and both sides of at least two eight-beat rests.
    for (let frame = 0; frame < 24 * framesPerBeat; frame++) {
        const bp = frame / framesPerBeat;
        const beat = Math.floor(bp), half = Math.floor(2 * bp);
        Object.assign(a, { frame, bp, onBeat: a.beat !== beat, onHalf: a.half !== half, beat, half });
        for (let i = 0; i < pending.length;) {
            if (pending[i].beat > bp) { i++; continue; }
            const event = pending.splice(i, 1)[0];
            a.anchor = event.beat;
            event.fn(a);
        }
        a.anchor = half / 2;
        stepBossMotion(boss);
        phase.think(boss, a);
        F.step(a);
        assert.ok(F.list.length < F.limit, label);
        for (const b of F.list) {
            assert.ok(Number.isFinite(b.x + b.y + b.spd + b.ang + b.r + (b.hint ?? 0)), label);
            if (!b.age || b.age === 1) {
                const sprite = b.type + '.' + b.color;
                if (!checkedSprites.has(sprite)) {
                    assert.ok(atlas[sprite], label + ' missing ' + sprite);
                    checkedSprites.add(sprite);
                }
            }
            if (b.age && b.spd > 0 && b.x > 0 && b.x < W && b.y > 0 && b.y < H) fired = true;
        }
        if (F.cues.length) events.add('warning');
        if (!stop) continue;
        const elapsed = frame - stop.frame;
        const expected = stop.beats * framesPerBeat;
        assert.ok(elapsed <= expected + 1, label + ' missing release');
        if (stop.shots.some(({ b, x, y }) => b.x !== x || b.y !== y)) {
            assert.ok(Math.abs(elapsed - expected) <= 1, label + ' wrong hold duration');
            assert.equal(stop.release, frame, label + ' movement and scene cue diverged');
            assert.ok(stop.shots.every(({ b }) => b.spd > 0 && b.hint === null), label + ' incomplete release');
            for (const { b, heading } of stop.shots) {
                assert.ok(Math.cos(b.ang - heading) > 0.999, label + ' missed the advertised heading');
            }
            events.add('released');
            stop = null;
        } else if (stop.shots.length) {
            assert.ok(stop.shots.every(({ b, spin }) => b.spin === spin && Number.isFinite(b.hint)), label + ' still turning');
            for (const shot of stop.shots) shot.heading ??= shot.b.hint;
        } else stop = null;
    }
    assert.ok(fired, label + ' emitted no moving shots');
}

const expected = {
    2: ['prism'], 3: ['freeze', 'tick', 'released'], 4: ['warning', 'magpie'],
    5: ['warning', 'totality', 'slingshot'], 6: ['warning', 'zodiac', 'fermata', 'resume', 'released']
};
let runs = 0;
for (const [n, info] of Object.entries(STAGE_INFO)) {
    const def = BOSSES[info.bossId];
    for (const d of Object.values(DIFF)) {
        const events = new Set();
        for (const [phases, track] of [[def.midboss, info.stage], [def.phases, info.boss]]) {
            for (const phase of phases) {
                exercise(def, phase, track, d, events);
                runs++;
            }
        }
        for (const event of expected[n] || []) assert.ok(events.has(event), `Stage ${n} difficulty ${d} missing ${event}`);
    }
}
console.log(`OK: ${runs} boss phase runs, ${checkedSprites.size} projectile sprites, split grace, warnings and timed releases.`);
