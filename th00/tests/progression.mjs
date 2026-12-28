// Run from the repository root with node --experimental-default-type=module th00/tests/progression.mjs
// Measure identical runs at each rank. No shooting, bombs, pickups or deaths.
// Sample the lower playfield every frame. In each 300 ms window count a
// location once if a live bullet would hit a player there, even when several
// projectiles overlap. This measures spatial pressure, not hit probability.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BulletField, W, H } from '../js/campaign/bullets.js';
import { HITBOX } from '../js/campaign/player.js';
import { createBoss, stepBossMotion } from '../js/campaign/boss.js';
import { createEnemy, stepEnemy } from '../js/campaign/enemies.js';
import { STAGE_INFO } from '../js/campaign/story.js';
import { STAGE_SCRIPTS, BOSSES } from '../js/campaign/stages.js';
import { DIFF } from '../js/campaign/danmaku.js';
import { pendant } from '../js/campaign/bridge-loom.js';
import { alignment, socket } from '../js/campaign/resonance.js';

const tracks = JSON.parse(readFileSync(new URL('../assets/music/astral/cues.json', import.meta.url)));
const track = id => tracks.find(t => t.id === id);
const top = H * .6, step = 6, interval = 18;
const cols = (W - 24) / step, rows = (H - 20 - top) / step;

// Centres of six-pixel cells within the playable area.
function sample(marks, window, b) {
    const radius = b.r + HITBOX;
    if (!b.age || b.grace || b.frozen || b.y + radius < top) return 0;
    const x = (b.x - 12) / step - .5, y = (b.y - top) / step - .5, r = radius / step;
    let hits = 0;
    for (let j = Math.max(0, Math.ceil(y - r)); j <= Math.min(rows - 1, y + r); j++) {
        const dx = Math.sqrt(Math.max(0, r * r - (j - y) ** 2));
        for (let i = Math.max(0, Math.ceil(x - dx)); i <= Math.min(cols - 1, x + dx); i++) {
            const index = j * cols + i;
            if (marks[index] === window) continue;
            marks[index] = window;
            hits++;
        }
    }
    return hits;
}

// Inspect the spawn coordinates before any motion. The scenery announces
// a prop on its pickup, so a missing event or a shot in a dark lane fails.
function checkSources(a, enemies, stage) {
    const props = [];
    a.fx = (name, data) => {
        if (name === 'magpie' && data.spool || ['resonate', 'liftSilk', 'prominence'].includes(name)) {
            props.push({ ...data, name, born: a.bp });
        }
    };
    const add = a.F.add.bind(a.F);
    a.F.add = spec => {
        const here = p => p.x === spec.x && p.y === spec.y;
        const atProp = p => {
            const dt = a.bp - p.born;
            if (dt < .4 || dt > 11) return false;
            if (p.name === 'magpie') {
                const bird = p.route(a.bp);
                return here({ x: bird.x, y: bird.y + 13 });
            }
            if (p.name === 'prominence') return here(p) && Math.abs(dt - p.duration + .5) < .06;
            if (Math.abs(a.bp - p.release) > .06) return false;
            if (p.name === 'resonate') {
                const cue = track('stage6');
                for (const section of cue.sections) {
                    if (section.name !== 'b') continue;
                    const plane = alignment(section.name, a.bp - (section.startBar - 1) * cue.beatsPerBar);
                    if (plane.weight < 1) continue;
                    for (let i = 0; i < 12; i++) {
                        const gem = socket(plane, i);
                        if (gem.index === p.index && here(gem)) return true;
                    }
                }
                return false;
            }
            for (let i = 0; i < p.n; i++) {
                if (i !== p.hole && here(pendant(i, p.n, a.bp))) return true;
            }
            return false;
        };
        // A ray entering a prism and a white conductor both split during
        // the field step, with the parent still at the split coordinates.
        if (!enemies.some(e => !e.gone && !e.dead && here(e)) && !props.some(atProp)) {
            assert.ok(a.F.list.some(b => b.age && !b.frozen && here(b)),
                `stage ${stage} rank ${a.d} beat ${a.bp} has no emitter at ${spec.x},${spec.y}`);
        }
        return add(spec);
    };
}

// Measure screen-space motion, including projected bullets whose polar
// speed is zero. Ignore the charge and the subpixel start of a curve.
function checkFinaleLaunch(history, b, framesPerBeat) {
    if (!b.age || b.age > 2.5 * framesPerBeat) return;
    const last = history.get(b);
    if (!last) {
        history.set(b, { x: b.x, y: b.y });
        return;
    }
    const dx = b.x - last.x, dy = b.y - last.y;
    last.x = b.x;
    last.y = b.y;
    if (dx * dx + dy * dy < 1) return;
    const angle = Math.atan2(dy, dx);
    last.first ??= angle;
    assert.ok(Math.cos(angle - last.first) > Math.cos(145 * Math.PI / 180),
        `Finale: ${b.type} doubled back after launch at age ${b.age}`);
    if (b.orient === 'dir') assert.ok(Math.cos(angle - b.ang) > .9, 'Finale: sprite faces away from its path');
}

function exposure(n, d, phase, cue) {
    const F = new BulletField();
    const boss = phase && createBoss(BOSSES[STAGE_INFO[n].bossId], W / 2, 150);
    const enemies = [], pending = [];
    const player = { alive: true, x: W / 2, y: H - 90 };
    const a = {
        F, d, players: [player], framesPerBeat: 3600 / cue.bpm, beat: -1, half: -1,
        nearestPlayer: () => player,
        aim: (x, y) => Math.atan2(player.y - y, player.x - x),
        sfx() {}, fx() {}, midboss() {}, boss() {},
        spawn(spec) { const e = createEnemy(spec); enemies.push(e); return e; },
        after(delay, fn) { pending.push({ beat: a.anchor + delay, fn }); }
    };
    let end, midStart, midEnd;
    if (phase) {
        phase.init?.(boss, a);
        end = phase.time * 60;
    } else {
        checkSources(a, enemies, n);
        const bar = num => (num - 1) * cue.beatsPerBar;
        const section = name => cue.sections.find(s => s.name === name);
        for (const [name, offset, beat, fn] of STAGE_SCRIPTS[n]) {
            pending.push({ beat: bar(section(name).startBar + offset) + beat, fn });
        }
        end = bar(section('outro_loop').startBar) * a.framesPerBeat;
        midStart = bar(section('midboss').startBar);
        midEnd = bar(section('midboss').endBar);
    }

    const history = Number(n) === 6 && new WeakMap();
    const marks = new Uint32Array(cols * rows);
    let hits = 0, frames = 0;
    for (let frame = 0; frame < end; frame++) {
        const bp = frame / a.framesPerBeat, beat = Math.floor(bp), half = Math.floor(bp * 2);
        F.sync(bp, a.framesPerBeat);
        Object.assign(a, { frame, bp, onBeat: a.beat !== beat, onHalf: a.half !== half, beat, half });
        player.x = 300 + 135 * Math.sin(frame / 74);
        for (let i = 0; i < pending.length;) {
            if (pending[i].beat > bp) { i++; continue; }
            const task = pending.splice(i, 1)[0];
            a.anchor = task.beat;
            task.fn(a);
        }
        a.anchor = half / 2;
        if (phase) {
            stepBossMotion(boss);
            boss.phaseT++;
            phase.think(boss, a);
        } else {
            for (const e of enemies) if (!e.gone) stepEnemy(e, a);
            if (beat >= midStart && beat < midEnd) { F.clear(); continue; }
        }
        F.step(a);
        assert.ok(F.list.length < F.limit);
        const window = 1 + Math.floor(frames / interval);
        for (const b of F.list) {
            if (history) checkFinaleLaunch(history, b, a.framesPerBeat);
            hits += sample(marks, window, b);
        }
        frames++;
    }
    return hits * 100 / (marks.length * Math.ceil(frames / interval));
}

const mean = xs => xs.reduce((sum, x) => sum + x, 0) / xs.length;
const originalRandom = Math.random;
let previous;
try {
    for (const [difficulty, d] of Object.entries(DIFF)) {
        const values = { waves: [], midboss: [], boss: [] };
        for (const [n, info] of Object.entries(STAGE_INFO)) {
            // Reproducible boss movements, independent of the preceding stages.
            let seed = 1342;
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
            const def = BOSSES[info.bossId];
            const stage = track(info.stage), boss = track(info.boss);
            values.waves.push(exposure(n, d, null, stage));
            values.midboss.push(mean(def.midboss.map(p => exposure(n, d, p, stage))));
            values.boss.push(mean(def.phases.map(p => exposure(n, d, p, boss))));
        }
        for (const [kind, series] of Object.entries(values)) {
            console.log(difficulty, kind, series.map(x => x.toFixed(2) + '%').join('  '));
            for (let i = 0; i < series.length; i++) {
                const label = `${difficulty} ${kind}, stage ${i + 1}`;
                assert.ok(series[i] > (series[i - 1] ?? 0), `${label} should exceed the previous stage`);
                if (previous) assert.ok(series[i] > previous[kind][i], `${label} should exceed the previous difficulty`);
            }
        }
        previous = values;
    }
} finally {
    Math.random = originalRandom;
}
