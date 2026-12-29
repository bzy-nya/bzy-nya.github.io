// Run with node --experimental-default-type=module th00/tests/choreography.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { measureAccents, accentAt, musicPulse } from '../js/campaign/rhythm.js';
import { BulletField, SPAWN_FRAMES } from '../js/campaign/bullets.js';
import { createEnemy, stepEnemy } from '../js/campaign/enemies.js';
import { phrase } from '../js/campaign/formations.js';
import { choir } from '../js/campaign/choir.js';
import { remainingSpells } from '../js/campaign/boss.js';
import { BOSSES, STAGE_SCRIPTS } from '../js/campaign/stages.js';
import { Director, poseCamera } from '../js/campaign/scene3/engine.js';
import { THREE } from '../js/campaign/scene3/lib.js';
import lakeStage from '../js/campaign/scene3/stages/s1.js';
import groveStage from '../js/campaign/scene3/stages/s2.js';

const cues = JSON.parse(readFileSync(new URL('../assets/music/astral/cues.json', import.meta.url)));

// Even in a gap between lily pads, both replies should start in the
// projected channel. Their first charge still follows a 1.5 beat ascent.
{
    const D = new Director(lakeStage);
    D.step({ sec: 'c', bp: 280, startBeat: 240 }, {});
    const camera = new THREE.PerspectiveCamera(60, .75);
    poseCamera(camera, D.cam);
    const project = (x, y, z) => {
        const p = new THREE.Vector3(x, y, z).project(camera);
        return { x: 300 * (1 + p.x), y: 400 * (1 - p.y) };
    };
    const state = { lilies: [] };
    const origin = side => lakeStage.origin({ state, D }, side, project);
    for (const [bar, times, banks] of [[7, [0, 1, 2, 3, 5, 6], [-1, 1]], [10, [0, 0], [-1, 1]], [14, [0, .5, 1, 1.5], [1, -1]]]) {
        const actors = [], contacts = [];
        const a = {
            anchor: 0, d: 1, origin,
            after(dt, fn) { this.anchor = dt; fn(); },
            fx(name, p) { if (name === 'surface') contacts.push(p); },
            spawn(spec) { actors.push([this.anchor, createEnemy(spec)]); }
        };
        STAGE_SCRIPTS[1].find(([sec, offset]) => sec === 'c' && offset === bar)[3](a);
        assert.deepEqual(actors.map(([t]) => t), times);
        assert.deepEqual(contacts.map(p => p.side), banks);
        for (const [i, p] of contacts.entries()) {
            const [t, e] = actors.at(i - 2);
            assert.deepEqual(project(p.wx, 0, p.wz + D.z), { x: e.x, y: e.y });
            assert.ok(e.depthScale < .8 && e.y > 300);
            e.motion(e, { bp: t + 1.5 });
            assert.ok(e.depthScale === 1 && e.y < 250);
        }
    }
    D.sec = 'b';
    assert.equal(origin(1), undefined, 'Low shots must not invent a takeoff');
}

// The piano starts on bar 69. A timeout may deliver no exit event at all,
// while the last card can also break partway through the pickup.
for (const exitOffset of [null, -10, -1, 0]) {
    const cue = cues.find(c => c.id === 'stage2');
    const start = name => (cue.sections.find(s => s.name === name).startBar - 1) * cue.beatsPerBar;
    const piano = start('c'), chorus = start('climax');
    const D = new Director(groveStage);
    let previous, peak = 0;
    const exitFrame = exitOffset == null ? null : Math.ceil((10 + exitOffset) * 3600 / cue.bpm);
    for (let frame = 0; frame < (chorus - piano + 20) * 3600 / cue.bpm; frame++) {
        const bp = piano - 10 + frame * cue.bpm / 3600;
        const sec = bp < piano ? 'midboss' : bp < chorus ? 'c' : 'climax';
        const z = D.z;
        const events = frame === exitFrame ? [{ name: 'midbossExit' }] : [];
        D.step({ sec, bp, startBeat: start(sec), events }, { onEvent: e => groveStage.onEvent({}, D, e) });
        const speed = D.z - z;
        if (previous != null) assert.ok(Math.abs(speed - previous) < .085, 'Abrupt camera speed change');
        if (bp >= piano - 4 && bp < piano - 1) assert.ok(exitOffset === -10 ? speed > 1 : speed < .4);
        if (bp >= piano + 4 && bp < chorus) {
            assert.ok(speed > 5 && speed < 7, 'Sustain the fast run through the last piano phrase');
            if (bp < piano + 8) assert.ok(D.cam.eye[1] < 34 && D.cam.fov > 1.35, 'Reach the low, wide shot by the second bar');
            peak = Math.max(peak, speed);
        }
        if (bp >= chorus + 8) {
            assert.ok(Math.abs(speed - groveStage.shots.climax.speed) < .001);
            assert.equal(D.cur.post.flightBlur, 0);
        }
        previous = speed;
    }
    assert.ok(peak > 6.5);
}

// Synthetic transients with an offset and a non-repeating introduction.
{
    const cue = { bpm: 120, beatsPerBar: 4, totalBars: 2, offsetSec: .1, loopStartSec: 2.1 };
    const data = new Float32Array(4100);
    data.fill(.3, 100, 145);
    data.fill(.9, 2350, 2395);
    const levels = measureAccents({ sampleRate: 1000, getChannelData: () => data }, cue);
    assert.ok(levels[9] > levels[0] && levels[0] > levels[1]);
    assert.equal(accentAt(levels, cue, 17), levels[9]);
    assert.equal(accentAt(levels, cue, 25), levels[9]);
    assert.ok(musicPulse(levels, cue, 4.5).pulse > musicPulse(levels, cue, 4.25).pulse);
    assert.ok(musicPulse(null, cue, 1).pulse > 0);
}

for (const cue of cues.filter(c => /^(stage|boss)/.test(c.id))) {
    const F = new BulletField(), fpb = 3600 / cue.bpm;
    F.sync(.31, fpb);
    assert.equal(F.spawnFrames, SPAWN_FRAMES);
    F.sync(.01, fpb);
    const spec = { x: 100, y: 120 };
    const shot = F.add(spec);
    const manual = F.add({ ...spec, delay: 32 });
    const instant = F.add({ ...spec, noSpawn: true });
    assert.equal(shot.launchBeat, .5);
    assert.equal(manual.launchBeat, null);
    let responses = 0;
    shot.onLaunch = () => responses++;
    // Audio can briefly stall or jump across a subdivision on a catch-up tick.
    for (let i = 0; i < 17; i++) F.step({ bp: Math.min(.49, .01 + i / fpb) });
    assert.deepEqual([responses, shot.age, instant.age], [0, 0, 17]);
    F.step({ bp: .51 });
    F.step({ bp: .55 });
    assert.deepEqual([responses, shot.age, manual.age], [1, 2, 0]);
    manual.onLaunch = () => assert.fail('Cancelled warning fired');
    F.cancelAll();
    F.step({ bp: 2 });
}

// Use the real fairy motions and bullet field. Compare the sound and scene
// callbacks to first motion, independently of the warning's frame estimate.
function play(theme, cue, variation, cancel) {
    const fpb = 3600 / cue.bpm;
    const enemies = [], pending = [], answers = [], sounds = [], entries = [], splashes = [];
    const F = new BulletField();
    const a = {
        F, framesPerBeat: fpb, anchor: 0, d: 1,
        aim: () => Math.PI / 2,
        after(delay, fn) { pending.push({ beat: a.anchor + delay, fn }); },
        spawn(spec) { enemies.push({ e: createEnemy(spec), release: a.anchor + 2 }); },
        sfx() { sounds.push(a.bp); },
        fx(name, event) {
            if (name === 'rise') splashes.push(a.bp);
            if (name !== 'motif') return;
            if (event.part === 'entry') entries.push(a.bp);
            else answers.push({ ...event, bp: a.bp });
        }
    };
    if (theme === 'echo') choir(a, variation ? 1 : -1, 16, 'scale', true);
    else phrase(a, theme, -1, variation);
    for (let frame = 0; frame < 17 * fpb; frame++) {
        a.bp = (frame + .27) / fpb;
        F.sync(a.bp, fpb);
        for (const task of pending) {
            if (task.beat > a.bp || !task.fn) continue;
            a.anchor = task.beat;
            task.fn();
            task.fn = null;
        }
        a.anchor = Math.floor(a.bp * 2) / 2;
        a.onHalf = a.half !== 2 * a.anchor;
        a.half = 2 * a.anchor;
        for (const { e } of enemies) if (!e.gone) stepEnemy(e, a);
        if (cancel) F.cancelAll();
        const before = answers.length;
        F.step(a);
        assert.equal(answers.length > before, F.list.some(b => b.age === 1), theme);
        for (const b of F.list) assert.ok(Number.isFinite(b.x + b.y), theme);
    }
    assert.ok(entries[0] < enemies[0].release);
    assert.deepEqual(sounds, answers.map(e => e.bp));
    if (theme === 'echo') {
        assert.equal(enemies.length, 3);
        const score = [3, 4, 5, 5, 6.5, 7, 8, 10, 11, 11, 12.5, 13, 14];
        assert.deepEqual(answers.map(e => Math.floor(e.bp * 2) / 2), cancel ? [] : score);
        return;
    }
    assert.equal(answers.length, cancel ? 0 : enemies.length);
    if (theme === 'lake') assert.equal(splashes.length, answers.length);
    if (cancel) return;
    assert.ok(answers.length >= 8);
    for (const { bp, index } of answers) {
        const late = (bp - enemies[index].release) * fpb;
        assert.ok(late >= 0 && late < 1, theme + ' missed release by ' + late + ' frames');
    }
    if (theme === 'bridge') assert.ok(answers.some((e, i) => i && e.bp - answers[i - 1].bp > 2.9));
}

for (const [i, theme] of ['lake', 'prism', 'stair', 'bridge', 'eclipse', 'echo'].entries()) {
    const cue = cues.find(c => c.id === 'stage' + (i + 1));
    play(theme, cue, 0, false);
    play(theme, cue, 1, false);
    play(theme, cue, 0, true);
}

for (const def of Object.values(BOSSES)) {
    for (const phases of [def.phases, def.midboss]) {
        let left = phases.filter(p => p.kind === 'spell').length;
        for (const [pi, phase] of phases.entries()) {
            const b = { def: { phases }, pi, gap: 0 };
            assert.equal(remainingSpells(b), left);
            if (phase.kind === 'spell') left--;
            b.gap = 60;
            assert.equal(remainingSpells(b), left);
        }
    }
}
console.log('Audio accents, volley timing, six stage motifs, cancellation and remaining cards passed.');
