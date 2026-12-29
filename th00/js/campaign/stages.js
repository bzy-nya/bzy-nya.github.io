// Stage scripts and boss definitions. Event times are expressed in the music:
// [section, barOffset, beat] on the stage theme, so every wave lands on the
// phrase it was written for. Enemy/boss patterns fire on beat callbacks.

import { portico, compass, coronaBlades, bankedPair, meteors } from './sanctuary.js';
import { arrival, flight } from './late-flights.js';
import { choir, processional, overtone, response } from './choir.js';
import { lanterns, lookingGlass, zodiacPendulum } from './early-spells.js';
import { ring, fan, line, fanLines, stopAndAim, dv } from './danmaku.js';
import { bossMoveTo, bossWander } from './boss.js';
import { W, H } from './bullets.js';
import { phrase } from './formations.js';
import { loomSpell, eclipseSpell, templeSpell } from './spatial.js';
import { crossing, emerge } from './early-flights.js';
import { ascend, catchBeat, descending, pendulum } from './tower-flight.js';

const PI = Math.PI;
const TAU = PI * 2;
const DOWN = PI / 2;

export function spellName(phase, difficulty = 1) {
    return phase?.names?.[difficulty] || phase?.name || '';
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
let shooterId = 0;
// Fire `fn(e, api, volley)` every `n` beats (or half-beats), starting `start` units after spawn.
function every(n, fn, { start = 1, count = Infinity, unit = 'beat', offset = 0 } = {}) {
    const key = `s${shooterId++}`;
    return (e, api) => {
        const hit = unit === 'beat' ? api.onBeat : api.onHalf;
        // Count the pickup while a fairy is still behind the scenery.
        // A missing landmark can otherwise shift a whole phrase a beat.
        if (!hit || e.leaving || (!e.kind && e.y < -10)) return;
        e.data[key] = (e.data[key] ?? -1) + 1;
        const k = e.data[key] - start - offset;
        if (k < 0 || k % n !== 0) return;
        const v = k / n;
        if (v >= count) return;
        fn(e, api, v);
    };
}

function all(...fns) {
    return (e, api) => { for (const f of fns) f(e, api); };
}

// A kill can start the next card at any point in a bar. Keep the pickup
// in the same part of the music as in Spell Cards, including after a retry.
function onBar(pickup, period, fn) {
    return (b, a) => {
        if (!a.onHalf || b.leaving) return;
        if (b.data.pickup == null) {
            if (b.phaseT < a.framesPerBeat || a.half % 8 !== pickup * 2) return;
            b.data.pickup = a.half;
        }
        const index = (a.half - b.data.pickup) / (period * 2);
        if (Number.isInteger(index)) fn(b, a, index);
    };
}

// Velocity-space gravity for arcing bullets.
function gravity(gy, maxFall = 5) {
    return (b) => {
        let vx = Math.cos(b.ang) * b.spd;
        let vy = Math.sin(b.ang) * b.spd + gy;
        if (vy > maxFall) vy = maxFall;
        b.ang = Math.atan2(vy, vx);
        b.spd = Math.hypot(vx, vy);
    };
}

function fairy(api, color, motion, think, extra = {}) {
    return api.spawn({ kind: 'fairy', color, motion, think, hp: 12 + api.d * 2, ...extra });
}
function bigFairy(api, color, motion, think, extra = {}) {
    return api.spawn({ kind: 'bigFairy', color, motion, think, hp: 150 + api.d * 30, drops: { power: 4, point: 3 }, ...extra });
}

// The file leaves a rest after each four-note group.
function swoopFile(api, kind, side, n, color, gapHalfBeats, think) {
    const dirX = side === 'left' ? 1 : -1;
    for (let i = 0; i < n; i++) {
        api.after(i * gapHalfBeats * 0.5 + (i >> 2), () => {
            const path = crossing(api.anchor, dirX, 0, api, kind);
            fairy(api, color, path.motion, think, path);
        });
    }
}

function station(a, size, color, kind, x, y, leave, think, origin) {
    const path = emerge(a, kind, x, y, leave, origin);
    return size(a, color, path.motion, think, path);
}

// ---------------------------------------------------------------------------
// Stage 1 — 雾之湖・逆星之夜
// ---------------------------------------------------------------------------
// A file draws a single ribbon. Each support fairy adds one bead on either
// side, leaving the gaps between consecutive ribbons open.
function escort(type, color, speed, lead = true) {
    return every(4, (e, a, v) => {
        const angle = a.aim(e.x, e.y);
        const ways = dv(a.d, 1, 2, 3, 3);
        fan(a.F, e.x, e.y, ways, angle, 0.32, speed + a.d * 0.16, type, color);
        if (!v && lead && (ways === 2 || a.d === 3)) {
            a.F.add({ x: e.x, y: e.y, ang: angle, spd: speed + 0.87, type: 'rice', color: 'white' });
        }
        a.sfx('tan');
    }, { unit: 'half', start: 3, count: 2 });
}

// The white head fixes the direction. The blue beads follow the old line,
// so baiting the head to one side opens a way through the slower petals.
// On Lunatic the next phrase starts between the previous spokes.
function skimmer(e, a, v) {
    if (a.d < 2) return;
    const n = a.d === 3 ? 7 : 5;
    const step = .19;
    const aim = a.aim(e.x, e.y);
    for (let j = 0; j < n; j++) {
        const ang = aim + (j - (n - 1) / 2 + (a.d === 3 && v % 2 ? .5 : 0)) * step;
        a.F.add({ x: e.x, y: e.y, ang, spd: 5.32, type: 'star', color: 'white' });
        line(a.F, e.x, e.y, ang, a.d, 3.38, 4.54, 'rice', 'cyan');
    }
    a.sfx('tan');
}

// Halfway through a file, a flanking fairy skims the lake. Let her fire
// away from centre, or shoot her down before she swings back.
function shoreSweep(a, side) {
    if (a.d < 2) return;
    const path = crossing(a.anchor, side, 1, a, 'lake');
    fairy(a, 'blue', path.motion, every(4, skimmer, { unit: 'half', start: 3, count: a.d }), path);
}

// Samples on a petalled wavefront. A common launch time preserves the
// silhouette while the outer tips pull away from the valleys.
function blossom(a, e, petals, phase, speed, tip, body, type = 'rice') {
    const samples = dv(a.d, 3, 4, 7, 9);
    for (let k = 0; k < petals * samples; k++) {
        const ang = phase + TAU * k / (petals * samples);
        const crest = k % samples === 0;
        const spd = speed * (0.8 + 0.2 * Math.cos(TAU * k / samples));
        a.F.add({ x: e.x, y: e.y, ang, spd, type: crest ? 'star' : type,
            color: crest ? tip : body, trail: crest });
    }
    a.sfx('tan2');
}

// Stars arc back into the sky. Decelerate in a visible wave, show the
// outgoing heading during the rest, then reflect on the musical grid.
function lakeArc(e, a, v, deep = false) {
    const n = dv(a.d, 5, 7, 9, 11);
    const stop = a.beat + (deep ? 6 : 4);
    const heading = 0.28 * Math.sin(v * PI / 3);
    // On the lake the two banks share a crest. Land each visible star
    // on that crest before reversing, including the oblique outer ones.
    if (e.kind) {
        const side = Math.sign(e.x - W / 2);
        const center = 300 + side * 126 - 90 * heading;
        const span = deep ? 250 : 129;
        for (let i = 0; i < n; i++) {
            const k = 2 * i / (n - 1) - 1;
            const point = { x: center + span * k, y: (deep ? 520 : 441) + 35 * (1 - k * k) };
            const through = a.d === 3 || a.d === 2 && i % 2 === v % 2;
            waterStar(e, a, point, { travel: deep ? 5.5 : 3.5, through, color: v % 2 ? 'yellow' : 'white',
                large: k === 0, splash: i % 3 === 0 });
        }
        a.sfx('tan2');
        return;
    }
    for (let i = 0; i < n; i++) {
        const k = (2 * i / (n - 1)) - 1;
        const ang = DOWN + heading + k * (deep ? 0.72 : 0.92);
        const spd = (deep ? 4.5 : 3.64) - 0.67 * k * k;
        // The blue reflection separates from the rising star. Give it its
        // own continuous trajectory so it can't spawn on top of a player.
        if (a.d >= 2 && (a.d === 3 || i % 2 === v % 2)) {
            a.F.add({ x: e.x, y: e.y, ang: ang + .045, spd: spd * .83,
                type: 'ball', color: 'cyan' });
        }
        a.F.add({ x: e.x, y: e.y, ang, spd, type: i === (n - 1) / 2 ? 'starL' : 'star',
            color: v % 2 ? 'yellow' : 'white', trail: true,
            update(o, c) {
                if (c.bp < stop - 1) return;
                if (c.bp < stop + 0.5) {
                    o.spd = spd * Math.max(0, stop - c.bp);
                    o.hint = -DOWN + k * 0.35;
                } else {
                    o.ang = -DOWN + k * 0.35;
                    o.hint = null;
                    o.spd = 0.42;
                    o.accel = 0.064;
                    o.maxSpd = 2.45 + c.d * 0.25;
                    o.update = null;
                }
            } });
    }
    a.after(stop - a.beat + 0.5, () => a.fx('rise', { n: deep ? 26 : 14, x: (e.x - W / 2) * 0.3 }));
    a.sfx('tan2');
}

// The fairy returns a star to the reflected bank, four beats later.
// Its blue companion passes through the surface without bending.
// Both are live from the top of the field. Nothing spawns under the player.
function waterStar(e, a, source, { travel = 4, through = true, color = 'white', large = false, splash = true } = {}) {
    const { x, y } = e;
    const dx = source.x - x, dy = source.y - y;
    const ang = Math.atan2(dy, dx);
    const start = a.anchor + .5;
    const speed = Math.hypot(dx, dy) / (travel * a.framesPerBeat);
    if (through) a.F.add({ x, y, ang: ang + .08, spd: speed * .81, type: 'drop', color: 'cyan' });
    a.F.add({ x, y, ang, spd: 0, type: large ? 'starL' : 'star', color, trail: true,
        update(b, c) {
            const t = c.bp - start;
            const u = Math.min(1, t / travel);
            b.x = x + dx * u;
            b.y = y + dy * u;
            if (t >= travel - 1) b.hint = -ang;
            if (splash && t >= travel && !b.data) {
                b.data = { reflected: true };
                c.fx('surface', { ...source, side: Math.sign(dx), landing: true });
            }
            if (t < travel + .5) return;
            b.ang = -ang;
            b.hint = null;
            b.spd = .55;
            b.accel = .064;
            b.maxSpd = speed;
            b.update = null;
        } });
}

function rippleFile(api, side, color, count = 4) {
    const left = side === 'left';
    for (let i = 0; i < count; i++) {
        const x = left ? 90 + i * 87 : W - 90 - i * 87;
        const source = { x: 300 + .33 * (x - 300), y: 526 };
        // The middle note rises from the channel as its escorts appear
        // overhead. The red response crosses the same spot from the sky.
        const centre = Math.abs(x - 300) < 80;
        const route = i === 2 && color !== 'red' ? 'lily' :
            centre || (color === 'blue' && i) ? 'cloud' : 'shore';
        api.after(i * .5, () => station(api, fairy, color, 'lake', x, 128 + i * 20, 6,
            every(2, (e, a, v) => {
                const ang = DOWN + (left ? -1 : 1) * (0.61 - v * 0.25);
                if (!v) waterStar(e, a, source);
                fan(a.F, e.x, e.y, (v ? 3 : 2) + a.d, ang, 0.72, 2.55 + 0.15 * v, 'rice', color);
                if (a.d >= 2 && v === 0) {
                    // Fixed descending front against the diagonal file.
                    fan(a.F, e.x, e.y, a.d === 3 ? 5 : 3, DOWN, .22, 4.03, 'star', 'white');
                }
                a.sfx('tan');
            }, { unit: 'half', start: 3, count: 3 }), route));
    }
}

function lakeKeeper(api, reverse = false) {
    station(api, bigFairy, 'blue', 'lake', W / 2, 145, 15, all(
        every(3, (e, a, v) => blossom(a, e, 5, DOWN + v * (reverse ? -0.32 : 0.32), 3 + 0.12 * a.d,
            'yellow', v % 2 ? 'lightblue' : 'blue'), { start: 2, count: 5 }),
        every(3, (e, a, v) => {
            if (a.d >= 2) return skimmer(e, a, v);
            line(a.F, e.x, e.y, a.aim(e.x, e.y), 2 + a.d, 2.85, 4.28, 'drop', 'cyan');
        }, { start: 4, count: 4 })), reverse ? 'moon' : 'lily');
}

// In the overhead shot the last two notes of each crossing climb out of
// the channel. The red call opens left to right, the blue reply reverses it.
function lakeAnswer(a, color) {
    const red = color === 'red';
    const think = escort('rice', red ? 'red' : 'cyan', red ? 2.95 : 2.85, false);
    swoopFile(a, 'lake', 'right', red ? 4 : 2, color, red ? 2 : 1, think);
    // Keep the original file's rest after its fourth note and both volleys.
    for (let i = 0; i < 2; i++) {
        const side = (red ? -1 : 1) * (i ? -1 : 1);
        a.after(red ? 5 + i : 1 + .5 * i, () => station(a, fairy, color, 'lake',
            300 + side * (red ? 166 : 148), 244 - 32 * i, 4.5, think, 'lily'));
    }
}

function starBanks(api, route = 'shore') {
    for (const sign of [-1, 1]) {
        const x = W / 2 + sign * 153;
        station(api, bigFairy, sign > 0 ? 'red' : 'blue', 'lake', x, 133, 13,
            every(2, (e, a, v) => {
                lakeArc(e, a, v + (sign > 0 ? 3 : 0));
                if (v % 2 === 0) fan(a.F, x, e.y, 3 + a.d, a.aim(x, e.y), 0.62, 2.5, 'ball', 'blue');
            }, { start: 2, count: 5 }), route);
    }
}

function lakeCrest(a, color, think) {
    for (let i = -2; i <= 2; i++) {
        const lead = color === 'red' ? 2 - Math.abs(i) : Math.abs(i);
        // Two separate banks can answer the leader on the off-beat.
        const route = color === 'blue' ? (Math.abs(i) === 1 ? 'lily' : 'cloud') : (i ? 'shore' : 'cloud');
        a.after(lead * .5, () => station(a, fairy, color, 'lake',
            300 + 106 * i, 126 + 36 * lead, 8, think, route));
    }
}

const S1 = [
    ['a1', 0, 0, a => phrase(a, 'lake')],
    ['a1', 3, 0, a => shoreSweep(a, 1)],
    ['a1', 4, 0, a => rippleFile(a, 'left', 'blue')],
    ['a1', 8, 0, a => lakeKeeper(a)],
    ['a1', 12, 0, a => rippleFile(a, 'right', 'red')],
    ['a2', 0, 0, api => {
        for (const sign of [-1, 1]) {
            const x = W / 2 + sign * 150;
            api.spawn({
                kind: 'orb', color: 'blue', hp: 40 + api.d * 10, ...emerge(api, 'lake', x, 150, 14.5, 'orb'),
                think: every(1, (e, a, v) => {
                    const base = DOWN + (v * 0.165 + 0.16) * sign;
                    ring(a.F, e.x, e.y, 3 + a.d, base, 2.47, 'scale', sign < 0 ? 'blue' : 'lightblue');
                    if (v % 4 === 0) a.sfx('tan');
                }, { unit: 'half', start: 4, count: 24 }),
                drops: { power: 3, point: 2 }
            });
        }
    }],
    ['a2', 4, 0, a => swoopFile(a, 'lake', 'right', 5, 'red', 2, escort('rice', 'red', 2.8, false))],
    ['a2', 6, 0, a => shoreSweep(a, -1)],
    ['a2', 8, 0, a => lakeCrest(a, 'blue', every(2, (e, c, v) => {
        const tilt = 0.34 * Math.sin(e.x * TAU / W + v * 0.72);
        fan(c.F, e.x, e.y, 2 + c.d, DOWN + tilt, 0.43, 2.75, 'drop', 'blue');
    }, { start: 2, count: 3 }))],
    ['a2', 12, 0, starBanks],
    ['b', 0, 0, a => phrase(a, 'lake', 1, 1)],
    ['b', 2, 0, a => shoreSweep(a, 1)],
    ['b', 4, 0, a => lakeCrest(a, 'red', every(3, (e, c) => {
        fanLines(c.F, e.x, e.y, dv(c.d, 1, 3, 3, 5), c.aim(e.x, e.y), 0.62, 2, 2.35, 3.55, 'rice', 'red');
        c.sfx('tan');
    }, { start: 2, count: 2 }))],
    ['b', 8, 0, a => lakeKeeper(a, true)],
    ['b', 12, 0, a => rippleFile(a, 'left', 'green', 5)],
    ['b', 13, 0, a => shoreSweep(a, -1)],
    ['midboss', 0, 0, a => a.midboss('ruri')],
    ['c', 0, 0, api => {
        for (const sign of [-1, 1]) {
            const x = W / 2 + sign * 126;
            api.spawn({
                kind: 'orb', color: 'purple', hp: 50 + api.d * 10, ...emerge(api, 'lake', x, 130, 15, 'orb'),
                think: every(1, (e, a, v) => {
                    const ang = DOWN + sign * (0.4 + Math.sin(v * PI / 12) * 0.52);
                    fan(a.F, e.x, e.y, 2 + a.d, ang, 0.27, 2.79, 'kunai', sign > 0 ? 'magenta' : 'purple');
                }, { unit: 'half', start: 4, count: 24 }),
                drops: { power: 3, point: 2 }
            });
        }
    }],
    ['c', 4, 0, a => phrase(a, 'lake', -1, 1)],
    ['c', 5, 0, a => shoreSweep(a, -1)],
    ['c', 7, 0, a => lakeAnswer(a, 'red')],
    ['c', 10, 0, a => starBanks(a, 'lily')],
    ['c', 14, 0, a => lakeAnswer(a, 'blue')],
    ['c', 15, 0, a => shoreSweep(a, 1)],
    ['climax', 0, 0, a => rippleFile(a, 'left', 'blue', 5)],
    ['climax', 4, 0, a => rippleFile(a, 'right', 'red', 5)],
    ['climax', 6, 0, a => shoreSweep(a, -1)],
    ['climax', 8, 0, api => station(api, bigFairy, 'blue', 'lake', W / 2, 140, 23,
        all(every(3, (e, a, v) => blossom(a, e, 6, DOWN - v * PI / 12, 3.25, 'white', 'blue', 'scale'),
                { start: 2, count: 7 }),
            every(4, (e, a, v) => lakeArc(e, a, v, true), { start: 4, count: 5 })), 'moon')],
    ['climax', 13, 0, a => swoopFile(a, 'lake', 'left', 5, 'red', 1, escort('rice', 'red', 2.75, false))],
    ['climax', 14, 0, a => shoreSweep(a, 1)],
    ['climax', 16, 0, starBanks],
    ['climax', 20, 0, a => phrase(a, 'lake', 1)],
    ['outro_loop', 0, 0, a => a.boss()]
];

export const BOSSES = {
    ruri: {
        id: 'ruri',
        name: '星萤 露璃',
        midboss: [
            {
                kind: 'non', hp: 235, highRankHp: [510, 590], time: 18,
                init: b => bossMoveTo(b, W / 2, 150, 50),
                think: all(every(2, (b, a, v) => {
                    blossom(a, b, 5, DOWN + v * PI / 9, 2.97, 'white', 'blue');
                    if (v % 2) fan(a.F, b.x, b.y, 3 + a.d, a.aim(b.x, b.y), 0.56, 3.3, 'rice', 'yellow');
                }, { start: 2 }), every(4, skimmer, { start: 1 }))
            },
            {
                kind: 'spell', name: '星符「迷子的流星」',
                names: ['星符「迷子的流星」', '星符「迷子的流星」', '陨符「迷途星雨」', '陨符「迷途星雨」'], hp: 465, highRankHp: [945, 1070], time: 24, bonus: 300000,
                init: b => bossMoveTo(b, W / 2, 140, 40),
                think: every(1, (b, a, v) => {
                    const n = 4 + a.d * 2;
                    const x = Math.sin(v * PI / 5);
                    for (let i = 0; i < n; i++) {
                        const t = i / (n - 1);
                        a.F.add({ x: b.x, y: b.y, ang: -DOWN + (t - 0.5) * 1.23 + x * 0.29,
                            spd: 3.19 + t * 1.2, type: 'star', trail: true,
                            color: v % 2 ? 'yellow' : 'white', update: gravity(0.082, 3.85) });
                    }
                    if (v % 4 === 0) fan(a.F, b.x, b.y, a.d >= 2 ? n + 1 : n, a.aim(b.x, b.y), 1.2, 2.6, 'ball', 'blue');
                    if (a.d >= 2 && v % 4 < a.d) {
                        // The leading meteors reach the bottom before the
                        // returning arc. Cross on the fourth, silent beat.
                        const lead = DOWN + .25 * x;
                        fan(a.F, b.x, b.y, 7, lead, 1.05, 4.91, 'rice', 'lightblue');
                    }
                    a.sfx('tan2');
                }, { start: 2 })
            }
        ],
        phases: [
            {
                kind: 'non', hp: 1500, time: 30,
                init: b => bossMoveTo(b, W / 2, 160, 50),
                think: all(
                    every(4, skimmer, { start: 1 }),
                    every(3, (b, a, v) => blossom(a, b, 6, DOWN + v * PI / 11, 3.12, 'yellow', 'lightblue'), { start: 4 }),
                    every(3, (b, a) => {
                        fanLines(a.F, b.x, b.y, 3, a.aim(b.x, b.y), 0.76, 1 + a.d, 2.4, 3.55, 'rice', 'blue');
                    }, { start: 5 }),
                    every(9, (b, a) => bossWander(b, a), { start: 9 })
                )
            },
            {
                kind: 'spell', name: '萤符「拾星提灯」',
                names: ['萤符「拾星提灯」', '萤符「拾星提灯」', '宵灯「揽星入怀」', '宵灯「揽星入怀」'], hp: 1900, time: 40, bonus: 1000000,
                init: b => bossMoveTo(b, W / 2, 177, 40),
                think: onBar(1, 8, lanterns)
            },
            {
                kind: 'non', hp: 1600, time: 30,
                init: b => bossMoveTo(b, W / 2, 170, 50),
                think: all(
                    every(1, (b, a, v) => {
                        if (v % 16 >= 12) return;
                        const n = dv(a.d, 3, 4, 8, 11);
                        for (const sign of [-1, 1]) {
                            ring(a.F, b.x, b.y, n, DOWN + sign * (0.09 + v * 0.19), 2.6,
                                'scale', sign > 0 ? 'blue' : 'cyan');
                        }
                    }, { unit: 'half', start: 6 }),
                    // Three short aimed pulses between spiral arms, then
                    // leave the fourth beat open for a direction change.
                    every(1, (b, a, v) => {
                        if (a.d < 2 || v % 4 >= a.d) return;
                        const aim = a.aim(b.x, b.y);
                        fanLines(a.F, b.x, b.y, a.d === 3 ? 5 : 3, aim, .82,
                            2, 4.12, 5.26, 'drop', 'red');
                    }, { start: 2 }),
                    every(8, (b, a) => {
                        fanLines(a.F, b.x, b.y, 3, a.aim(b.x, b.y), 0.68, 2 + a.d, 2.5, 3.85, 'rice', 'red');
                        a.sfx('tan');
                        bossWander(b, a);
                    }, { start: 9 })
                )
            },
            {
                kind: 'spell', name: '逆星「倒悬于湖面的流星雨」',
                names: ['逆星「倒悬于湖面的流星雨」', '逆星「倒悬于湖面的流星雨」', '逆星「倾湖流星雨」', '逆天「覆水星河」'], hp: 2300, time: 45, bonus: 1200000,
                init: b => bossMoveTo(b, W / 2, 130, 50),
                think: all(
                    every(3, (b, a, v) => lakeArc(b, a, v, true), { start: 3 }),
                    every(3, (b, a, v) => {
                        const n = dv(a.d, 7, 9, 16, 20);
                        // The persistent rain falls THROUGH the reflection.
                        // A two-column opening travels with its luminous crest.
                        const gap = Math.round(n * (0.45 + 0.25 * Math.sin(v * PI / 6)));
                        for (let i = 0; i < n; i++) {
                            if (i === gap || i === gap + 1) continue;
                            const x = (i + 0.5) * W / n;
                            const ang = DOWN + 0.11 * Math.sin(v * PI / 6);
                            a.F.add({ x, y: -10, ang, spd: 3.73 + 0.33 * Math.cos(i * 0.75 + v * 0.5),
                                type: 'drop', color: i % 2 ? 'cyan' : 'lightblue', noSpawn: true });
                            if (a.d >= 2 && (i + v) % a.d) {
                                a.F.add({ x, y: -10, ang: ang - .026, spd: 3.19,
                                    type: 'rice', color: 'white', noSpawn: true });
                            }
                        }
                    }, { start: 4 }),
                    every(4, (b, a) => {
                        fan(a.F, b.x, b.y, dv(a.d, 2, 3, 5, 5), a.aim(b.x, b.y), 0.86, 2.96, 'ball', 'blue');
                    }, { start: 6 })
                )
            }
        ]
    }
};

// ---------------------------------------------------------------------------
// A reflected ray spends the last few frames before contact drawing the
// outgoing direction at the edge, including the second pass of a corridor.
function bounce(times = 1) {
    return (b, ctx) => {
        b.data ??= { left: times, warned: false };
        const vx = Math.cos(b.ang) * b.spd;
        const wall = vx < 0 ? 6 : W - 6;
        if (Math.abs(vx) < 0.001) return;
        const remaining = (wall - b.x) / vx;
        if (remaining > 16) return;
        const reflected = Math.atan2(Math.sin(b.ang), -Math.cos(b.ang));
        if (!b.data.warned) {
            b.data.warned = true;
            const y = b.y + remaining * b.spd * Math.sin(b.ang);
            // A whole ribbon can meet the wall together. One mark per
            // contact patch is clearer than six overlapping chevrons.
            if (y > 5 && y < H - 5 && !ctx.F.cues.some(c => c.x === wall && Math.abs(y - c.y) < 44)) {
                ctx.F.cue(wall, y, reflected, b.color, 16, 77);
            }
        }
        if (remaining > 0) return;
        b.x = wall + (wall - b.x);
        b.ang = reflected;
        b.data.warned = false;
        if (!--b.data.left) b.update = null;
    };
}


// Orbit a centre at fixed radius growth, then fly off tangentially at `release`.
function orbitThen(cx, cy, w, growth, release, outSpd, signal) {
    return (b, ctx) => {
        if (b.age === 1) {
            const r = Math.hypot(b.x - cx, b.y - cy);
            // A ring emitted at its centre has no radial vector yet. Each
            // note's initial heading is its phase on the orbit.
            b.data = { r, a: r < .001 ? b.ang : Math.atan2(b.y - cy, b.x - cx) };
            b.spd = 0;
        }
        if (ctx.bp < release) {
            b.data.a += w;
            b.data.r += growth;
            b.x = cx + Math.cos(b.data.a) * b.data.r;
            b.y = cy + Math.sin(b.data.a) * b.data.r;
            b.ang = b.data.a + (w > 0 ? DOWN : -DOWN);
        } else {
            b.update = null;
            b.spd = outSpd;
            if (signal) ctx.fx(signal);
        }
    };
}

// After two corners the clock hands open out into a downward fan.
// Show the exact exit tangent for the entire rest. The straight hand
// also pauses, but always keeps its original heading.
function tickTurn(getState, turn) {
    return (b) => {
        const st = getState();
        if (st.frozen) {
            if (!b.data?.held) b.data = { held: true, spd: b.spd, turns: b.data?.turns || 0 };
            b.spd = 0;
            if (turn && b.data.turns === 2) b.hint = DOWN + Math.cos(b.ang) * .96;
            else b.hint = b.ang + (b.data.turns < 2 ? turn : 0);
        } else if (b.data?.held) {
            b.spd = b.data.spd;
            b.ang = b.hint;
            b.hint = null;
            b.data.held = false;
            b.data.turns++;
        }
    };
}

function sideFairies(api, kind, color, n, think) {
    for (let i = 0; i < n; i++) {
        const lane = i >> 1;
        api.after(i * .5, () => {
            const path = crossing(api.anchor, i % 2 ? -1 : 1, lane % 2, api, kind);
            fairy(api, color, path.motion, think, path);
        });
    }
}

// When the midboss leaves early, the remaining bars become a short point
// collection passage. Cross high, fire once, then leave before the next wave.
export function reprise(api, stage, bar) {
    const [color, type, ink] = [
        null, ['blue','star','lightblue'], ['red','scale','magenta'],
        ['yellow','rice','yellow'], ['blue','rice','cyan'],
        ['red','ball','purple'], ['yellow','star','yellow']
    ][stage];
    const side = bar % 4 < 2 ? 1 : -1;
    if (stage === 6) return;
    if (stage >= 4) {
        const theme = ['bridge', 'eclipse'][stage - 4];
        return flight(api, theme, [ink, ink], type, [[2], [3], [4]], -side);
    }
    for (let i = 0; i < 3; i++) {
        api.after(i * .5, () => {
            const x = side === 1 ? 84 + 50 * i : W - 84 - 50 * i;
            const kind = ['lake', 'prism', 'stair'][stage - 1];
            const path = emerge(api, kind, x, 126 + 30 * i, 2.25);
            fairy(api, color, path.motion, every(1, (e, a) => {
                const first = a.F.list.length;
                fan(a.F, e.x, e.y, 3 + a.d, DOWN - side * .25, 1.12, 2.8 + .17 * i, type, ink);
                const head = a.F.list[first];
                if (head) head.onLaunch = () => {
                    a.fx('motif', { part: 'answer', side: -side, index: i, strength: .6 });
                    a.sfx('tan');
                };
            }, { unit: 'half', start: 3, count: 1 }), { ...path, drops: { point: 2 } });
        });
    }
}

// ---------------------------------------------------------------------------
// Stage 2 — 魔法森林的七色天窗 (prism & mirrors)
// ---------------------------------------------------------------------------
const PRISM = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'magenta'];

// Each ray keeps its colour across the reflection. The leading tips and the
// red/violet edges have different speeds, producing an arched spectrum.
function refraction(e, a, angle, wait, count, spread, speed, type, flip = false, exit = angle) {
    const at = a.half / 2 + wait;
    // The white pulse carries its own prism. Resolve its path from the
    // fairy's position on release, after any motion during the warning.
    let facet;
    a.F.add({ x: e.x, y: e.y, ang: angle, spd: 3.8, accel: -0.042, minSpd: 0.6,
        type: 'orb', color: 'white', trail: true,
        update(b, c) {
            if (e.kind && b.age === 1 && c.bp < at) {
                const travel = 98;
                const x = Math.max(28, Math.min(W - 28, b.x + travel * Math.cos(angle)));
                const y = b.y + travel * Math.sin(angle);
                facet = { x, y, start: c.bp, fromX: b.x, fromY: b.y };
                b.spd = b.accel = b.minSpd = 0;
            }
            if (facet) {
                const u = Math.min(1, (c.bp - facet.start) / (at - facet.start));
                const t = u * (1.25 - .25 * u);
                b.x = facet.fromX + (facet.x - facet.fromX) * t;
                b.y = facet.fromY + (facet.y - facet.fromY) * t;
            }
            if (c.bp < at) {
                if (c.bp > at - 1) b.refraction = { angle: exit, spread, flip, progress: c.bp - at + 1 };
                return;
            }
            b.dead = true;
            c.fx('prism', { x: b.x, y: b.y });
            c.sfx('tan');
            for (let i = 0; i < count; i++) {
                const f = i / (count - 1);
                const ang = exit + spread * (f - 0.5);
                const color = PRISM[Math.round((flip ? 1 - f : f) * 6)];
                const edge = Math.min(i, count - 1 - i);
                c.F.add({ x: b.x, y: b.y, ang, spd: speed * (0.85 + 0.21 * Math.sin(PI * f)),
                    type, color, delay: 6, trail: edge === 0, update: edge < c.d - 1 ? bounce() : null });
            }
        } });
}

// A narrow white pulse is the direct path. The coloured pair takes a longer
// path via the side walls. On Lunatic the second pulse covers the old gap.
function parhelia(e, a, v) {
    if (a.d < 2) return;
    const aim = a.aim(e.x, e.y);
    const tilt = v % 2 ? .11 : -.11;
    fanLines(a.F, e.x, e.y, 3, aim, .59, 3, 3.84, 5.37, 'rice', 'white');
    for (const sign of [-1, 1]) {
        const ang = DOWN + sign * .88 + tilt;
        fan(a.F, e.x, e.y, a.d === 3 ? 5 : 3, ang, .32, 4.12, 'ball',
            sign < 0 ? 'blue' : 'magenta', { update: bounce() });
    }
    if (a.d === 3) {
        fan(a.F, e.x, e.y, 6, aim, .96, 4.72, 'scale', 'yellow',
            { delay: Math.round(a.framesPerBeat) + 12 });
    }
    a.sfx('tan');
}

function mirrorPost(a, sign) {
    if (a.d < 2) return;
    const x = W / 2 + sign * .29 * W;
    station(a, fairy, sign > 0 ? 'red' : 'blue', 'prism', x, 182, 8,
        every(2, parhelia, { start: 2, count: a.d }));
}

// Two independently destructible mirrors. Neither fires a second ghost
// volley from the other enemy's location.
function mirrorBanks(api, climax) {
    for (const sign of [-1, 1]) {
        const x = W / 2 + sign * 157;
        station(api, bigFairy, sign > 0 ? 'red' : 'blue', 'prism', x, 146, climax ? 22 : 16, all(
            every(1, (e, a, v) => {
                if (v % 16 >= 10) return;
                const angle = DOWN + sign * (0.29 + Math.cos(v * PI / 8) * 0.72);
                fan(a.F, e.x, e.y, dv(a.d, 1, 2, 3, 4), angle, 0.41, 2.81, 'scale', PRISM[Math.floor(v / 3) % 7],
                    { update: bounce(1) });
                if (a.d >= 2 && v % 8 === (sign > 0 ? 0 : 4)) {
                    // Opposite mirrors take turns marking the player's route.
                    fanLines(a.F, e.x, e.y, 3, a.aim(e.x, e.y), .54, a.d, 3.45, 5.25, 'drop', 'white');
                }
                if (v % 4 === 0) a.sfx('tan');
            }, { unit: 'half', start: 4, count: climax ? 36 : 24 }),
            every(4, (e, a, v) => {
                refraction(e, a, DOWN + sign * (v % 2 ? 0.39 : -0.28), 2, dv(a.d, 3, 5, 6, 7), 1.49, 3.36, 'rice', sign > 0);
            }, { start: 3, count: climax ? 5 : 3 })));
    }
}

// A four-note cascade traces the curve of the canopy. Only the travelling
// white seed can open the fan. Cancelling it cancels the split.
function relayRay(e, a, x, y, v) {
    const fromX = e.x, fromY = e.y;
    const start = a.anchor + .5;
    const side = Math.sign(x - W / 2);
    const exit = DOWN + side * (.32 - v * .32);
    const count = dv(a.d, 3, 4, 7, 9);
    const ray = a.F.add({ x: fromX, y: fromY, ang: Math.atan2(y - fromY, x - fromX),
        spd: 0, type: 'orb', color: 'white', trail: true,
        update(b, c) {
            const t = (c.bp - start) / 2;
            b.x = fromX + (x - fromX) * Math.min(1, t);
            b.y = fromY + (y - fromY) * Math.min(1, t);
            if (t >= .5) b.refraction = { angle: exit, spread: 1.12, flip: side < 0, progress: 2 * t - 1 };
            if (t < 1) return;
            b.dead = true;
            c.fx('prism', { x, y });
            c.sfx('tan');
            for (let j = 0; j < count; j++) {
                const u = j / (count - 1);
                const edge = Math.min(j, count - j - 1);
                c.F.add({ x, y, ang: exit + (u - .5) * 1.12, spd: 2.54 + .67 * Math.sin(PI * u),
                    color: PRISM[Math.round(6 * (side < 0 ? 1 - u : u))], type: 'rice',
                    noSpawn: true, trail: !edge, update: edge < c.d - 1 ? bounce() : null });
            }
        } });
    if (ray) ray.onLaunch = () => a.sfx('tan');
}

function prismLanes(api, sign) {
    // The lead ray comes out of a branch mirror when the canopy is low.
    // The three answers still fly through the trees in reverse order.
    [0, 1, 1.5, 2.5].forEach((delay, i) => api.after(delay, () => {
        const slot = sign > 0 ? i : 3 - i;
        const x = 108 + slot * 128, y = slot === 0 || slot === 3 ? 250 : 308;
        station(api, fairy, sign > 0 ? 'red' : 'blue', 'prism',
            x + (slot % 2 ? -38 : 38), y - 126, 9,
            every(6, (e, a, v) => relayRay(e, a, x, y, v),
                { unit: 'half', start: 3, count: 3 }), i === 0 ? 'mirror' : null);
    }));
}

function foldedSpectrum(e, a, v) {
    for (const side of [-1, 1]) {
        const n = dv(a.d, 3, 4, 5, 6);
        const angle = DOWN + side * (0.2 + 0.84 * (0.5 + 0.5 * Math.cos(v * PI / 8)));
        for (let j = 0; j < n; j++) {
            a.F.add({ x: e.x, y: e.y, ang: angle + side * (j / (n - 1) - 0.5) * 0.36,
                spd: 2.52 + j * 0.19, type: 'kunai', color: PRISM[Math.round(j * 6 / (n - 1))],
                update: a.d >= 2 && (j + v) % a.d ? bounce() : null });
        }
    }
    if (v % 4 === 0) a.sfx('tan2');
}

const S2W = [
    ['a1', 0, 0, a => phrase(a, 'prism')],
    ['a1', 2, 0, a => mirrorPost(a, 1)],
    ['a1', 4, 0, a => prismLanes(a, 1)],
    ['a1', 8, 0, a => station(a, bigFairy, 'blue', 'prism', W / 2, 160, 14,
        every(1, foldedSpectrum, { unit: 'half', start: 4, count: 20 }))],
    ['a1', 12, 0, a => {
        swoopFile(a, 'prism', 'left', 5, 'blue', 1, escort('rice', 'cyan', 3));
        swoopFile(a, 'prism', 'right', 5, 'red', 1, escort('rice', 'magenta', 3));
    }],
    ['a1', 14, 0, a => mirrorPost(a, -1)],
    ['a2', 0, 0, api => {
        for (const side of [-1, 1]) {
            const x = W / 2 + side * 140;
            api.spawn({ kind: 'orb', color: 'purple', hp: 60 + api.d * 10, ...emerge(api, 'prism', x, 150, 17),
                think: every(1, (e, a, v) => {
                    const ang = DOWN + side * Math.sin(v * PI / 12) * 1.07;
                    fan(a.F, e.x, e.y, dv(a.d, 1, 2, 2, 3), ang, 0.32, 3.05, 'scale', PRISM[(v >> 2) % 7], { update: bounce() });
                }, { unit: 'half', start: 4, count: 26 }),
                drops: { power: 3, point: 3 }
            });
        }
    }],
    ['a2', 4, 0, a => phrase(a, 'prism', 1)],
    ['a2', 5, 0, a => mirrorPost(a, 1)],
    ['a2', 8, 0, a => prismLanes(a, -1)],
    ['a2', 12, 0, a => swoopFile(a, 'prism', 'right', 7, 'red', 2, escort('ball', 'orange', 3.05))],
    ['a2', 13, 0, a => mirrorPost(a, -1)],
    ['b', 0, 0, a => sideFairies(a, 'prism', 'red', 8, every(3, (e, c, v) => {
        const ang = c.aim(e.x, e.y);
        refraction(e, c, ang, 2, 2 + c.d, 0.73, 3.24, 'star', v > 0);
    }, { start: 1, count: 2 }))],
    ['b', 3, 0, a => swoopFile(a, 'prism', 'left', 5, 'green', 2, escort('rice', 'lime', 2.99))],
    ['b', 4, 0, a => mirrorPost(a, 1)],
    ['b', 6, 0, a => mirrorBanks(a, false)],
    ['b', 10, 0, a => phrase(a, 'prism', 1, 1)],
    ['b', 11, 0, a => mirrorPost(a, -1)],
    ['b', 13, 0, a => sideFairies(a, 'prism', 'red', 6, escort('kunai', 'magenta', 3.17))],
    ['midboss', 0, 0, a => a.midboss()],
    ['c', 0, 0, a => mirrorBanks(a, false)],
    ['c', 4, 0, a => prismLanes(a, -1)],
    ['c', 8, 0, a => station(a, bigFairy, 'red', 'prism', W / 2, 158, 16,
        every(3, (e, c, v) => {
            const n = dv(c.d, 3, 3, 4, 5);
            for (let i = 0; i < n; i++) {
                refraction(e, c, DOWN + (i / (n - 1) - 0.5) * 2 + 0.2 * Math.sin(v), 2, 4, 0.9, 2.81, 'rice', i % 2);
            }
            c.sfx('tan2');
        }, { start: 2, count: 5 }))],
    ['c', 12, 0, a => phrase(a, 'prism', -1, 1)],
    ['c', 13, 0, a => mirrorPost(a, 1)],
    ['climax', 0, 0, a => prismLanes(a, 1)],
    ['climax', 4, 0, a => prismLanes(a, -1)],
    ['climax', 8, 0, a => mirrorBanks(a, true)],
    ['climax', 13, 0, a => phrase(a, 'prism', 1, 1)],
    ['climax', 14, 0, a => mirrorPost(a, -1)],
    ['climax', 16, 0, a => station(a, bigFairy, 'blue', 'prism', W / 2, 150, 15,
        every(1, foldedSpectrum, { unit: 'half', start: 4, count: 24 }))],
    ['climax', 20, 0, a => prismLanes(a, 1)],
    ['climax', 21, 0, a => mirrorPost(a, 1)],
    ['outro_loop', 0, 0, a => a.boss()]
];

BOSSES.ruriko = {
    id: 'ruriko', name: '宵镜 琉璃子',
    midboss: [
        { kind: 'non', hp: 410, highRankHp: [830, 970], time: 18, init: b => bossMoveTo(b, W / 2, 150, 50),
            think: all(every(1, (b, a, v) => {
                // Leave four beats for the reflected half of the fan.
                if (v % 16 < dv(a.d, 8, 9, 8, 8)) foldedSpectrum(b, a, v);
            }, { unit: 'half', start: 4 }), every(4, parhelia, { start: 1 })) },
        { kind: 'spell', name: '镜符「七色的迷宫」',
            names: ['镜符「七色的迷宫」', '镜符「七色的迷宫」', '万镜「七彩迷城」', '万镜「七彩迷城」'], hp: 675, highRankHp: [1320, 1490], time: 26, bonus: 400000,
            init: b => bossMoveTo(b, W / 2, 140, 40),
            think: all(every(2, (b, a, v) => {
                const n = 3 + a.d;
                for (const dir of [-1, 1]) {
                    const angle = DOWN + dir * (0.73 + Math.sin(v * PI / 6) * 0.47);
                    fan(a.F, b.x, b.y, n, angle, 0.62, 3.01, 'ball', PRISM[v % 7], { update: bounce() });
                }
                if (v % 3 === 0) refraction(b, a, a.aim(b.x, b.y), 2, 6 + a.d, 1.29, 3.25, 'scale');
                a.sfx('tan2');
            }, { start: 2 }), every(4, (b, a, v) => {
                if (a.d < 2) return;
                // Alternate direct aim with a half-lane offset. Step out
                // of the first bundle and hold for the pair bracketing it.
                const ways = a.d === 3 ? 7 : 5;
                const tilt = v % 2 ? .585 / (ways - 1) : 0;
                fanLines(a.F, b.x, b.y, ways, a.aim(b.x, b.y) + tilt,
                    1.17, 4, 3.04, 5.37, 'rice', 'white', { update: bounce() });
            }, { start: 1 })) }
    ],
    phases: [
        { kind: 'non', hp: 1900, time: 30, init: b => bossMoveTo(b, W / 2, 160, 50),
            think: all(
                every(1, (b, a, v) => {
                    if (v % 16 < 8) foldedSpectrum(b, a, v);
                }, { unit: 'half', start: 8 }),
                every(4, parhelia, { start: 1 }),
                every(4, (b, a) => {
                    fanLines(a.F, b.x, b.y, 3, a.aim(b.x, b.y), 0.61, 1 + a.d, 2.74, 3.77, 'rice', 'white');
                }, { start: 6 }),
                every(8, (b, a) => bossWander(b, a, 62, [185, 415, 120, 185]), { start: 10 })) },
        { kind: 'spell', name: '万华「四十九色的天窗」',
            names: ['棱符「七色天窗」', '万华「四十九色的天窗」', '万华「百色星穹」', '万华「百色星穹」'], hp: 2400, time: 42, bonus: 1400000,
            init: b => bossMoveTo(b, W / 2, 169, 40),
            think: every(2, (b, a, v) => {
                // Seven panes fan out from a rotating heptagon. Each pane
                // refracts into the complete rainbow, exactly 7 × 7 shots.
                if (!a.d && v % 4 === 3) return;
                for (let i = 0; i < 7; i++) {
                    const ang = DOWN + TAU * i / 7 + v * PI / 14;
                    // The upper panes fold back through the crown. Show the
                    // exit heading before the split, including on the ceiling.
                    const fold = a.d >= 2 && Math.sin(ang) < (a.d === 3 ? .55 : -.25);
                    const exit = fold ? DOWN + Math.cos(ang) * .55 : ang;
                    refraction(b, a, ang, 2.5, 7, 1.08 + a.d * 0.24, 2.46 + a.d * 0.26,
                        'rice', v % 2, exit);
                }
                a.sfx('tan2');
                if (v % 3 === 2) bossMoveTo(b, 300 + 55 * Math.sin(v * 1.71), 169, 55);
            }, { start: 3 }) },
        { kind: 'non', hp: 2000, time: 30, init: b => bossMoveTo(b, W / 2, 170, 50),
            think: all(
                every(1, (b, a, v) => {
                    if (v % 24 > 20) return;
                    for (let k = 0; k < 3; k++) {
                        const ang = v * 0.17 + TAU * k / 3;
                        fan(a.F, b.x, b.y, 2 + a.d, ang, 0.19, 2.83, 'scale', PRISM[((v >> 2) + k * 2) % 7]);
                        if (a.d >= 2) {
                            // Counter-rotating mirror image. On Lunatic the
                            // return pass comes back through the next arm.
                            fan(a.F, b.x, b.y, 3, PI - ang, .26, 3.72, 'kunai', 'cyan',
                                { update: a.d === 3 || v % 2 === 0 ? bounce() : null });
                        }
                    }
                }, { unit: 'half', start: 6 }),
                every(3, (b, a) => refraction(b, a, a.aim(b.x, b.y), 2, 7, 0.82, 3.68, 'star'), { start: 4 })) },
        { kind: 'spell', name: '光符「无尽回廊的倒影」',
            names: ['光符「无尽回廊的倒影」', '光符「无尽回廊的倒影」', '虚镜「无间光廊」', '虚镜「无间光廊」'], hp: 2700, time: 48, bonus: 1600000,
            init: b => bossMoveTo(b, W / 2, 177, 50),
            think: onBar(2, 4, lookingGlass) }
    ]
};

// ---------------------------------------------------------------------------
// Stage 3 — 观星之塔 (clockwork: stop, tick, turn)
// ---------------------------------------------------------------------------
// The seconds dial unfolds above the tower, arrests for a beat, then
// projects its teeth down the field. Read the missing tooth while the red
// aim is still locked. On Lunatic the two halves tick half a beat apart.
function secondsDial(e, a, v) {
    if (a.d < 2) return;
    const lunar = a.d === 3;
    const radius = lunar ? 8 : 6;
    const shift = Math.sin(v * PI / 4);
    const gap = Math.round(shift * 2);
    const stop = a.anchor + 2;
    const x = e.x, y = e.y;
    for (let i = -radius; i <= radius; i++) {
        if (i === gap) continue;
        const k = i / radius;
        const release = stop + 1 + (lunar && (i < gap) === !!(v % 2) ? .5 : 0);
        const target = W / 2 + 321 * k + shift * 23;
        a.F.add({ x, y, ang: DOWN - 1.18 * k, spd: 3.65, type: 'kunai',
            color: i < gap ? 'lightblue' : 'yellow',
            update(b, c) {
                if (c.bp < stop) return;
                if (b.hint === null) b.hint = Math.atan2(H - 85 - b.y, target - b.x);
                b.spd = 0;
                if (c.bp < release) return;
                b.ang = b.hint;
                b.hint = null;
                b.spd = 1.45;
                b.accel = .089;
                b.maxSpd = 3.68 + .59 * Math.abs(k);
                b.update = null;
            } });
    }
}

// Three marks on the player, then an empty pulse to cut back through.
// The offbeat in Lunatic samples a fresh aim instead of tracking a dodge.
function counterweight(e, a, v) {
    if (a.d < 2 || v % 4 === 3) return;
    const { x, y } = e;
    const aim = a.aim(x, y);
    fanLines(a.F, x, y, 3, aim, .34, 3, 3.47, 5.03, 'rice', 'red');
    if (a.d === 3) a.after(.5, () => {
        if (e.dead || e.gone || e.leaving) return;
        const follow = a.aim(e.x, e.y);
        const first = a.F.list.length;
        fanLines(a.F, e.x, e.y, 2, follow, .17, 3, 3.82, 5.35, 'scale', 'white');
        // This pickup runs between enemy ticks, so the emitter has to be
        // supplied explicitly for the last half beat of the bob's travel.
        if (e.kind) for (let i = first; i < a.F.list.length; i++) a.F.list[i].source = e;
    });
}

// The marked hands aim on the catch, leaving one beat to dodge. All other
// shots will continue with the same heading and speed once time restarts.
function markHands(shots, release, speed) {
    const update = stopAndAim(release - 1, 1, speed, .094);
    for (const b of shots) {
        b.strike = release;
        b.update = update;
    }
}

// Two escapements trace interlocking dials. A deliberate missing tooth
// advances a quarter turn on each pulse, leaving the player a readable lane.
function escapement(e, a, v) {
    const n = dv(a.d, 8, 12, 16, 20);
    const gap = (v >> 1) * (n / 4) + (n / 4);
    for (let i = 0; i < n; i++) {
        if (i === gap % n || i === (gap + n / 2) % n) continue;
        const cardinal = i % (n / 4) === 0;
        const angle = TAU * i / n + v * TAU / (n * 3);
        a.F.add({ x: e.x, y: e.y, ang: angle, spd: cardinal ? 3.37 : 2.73,
            type: cardinal ? 'knife' : 'rice', color: cardinal ? 'white' : (v % 2 ? 'yellow' : 'blue'),
            trail: cardinal });
    }
    if (!(v % 2) && v % 8 !== 6) secondsDial(e, a, v / 2);
    a.sfx('tan2');
}

function pendulumFile(api, signs, strikes) {
    const start = api.anchor;
    for (const beat of strikes) catchBeat(api, beat);
    for (const sign of signs) {
        api.fx('swing', { start, side: sign, strikes });
        const motion = (e, a) => {
            const beat = a.bp - start;
            const p = pendulum(sign, beat, strikes);
            e.x = p.x;
            e.y = p.y;
            e.leaving = beat >= 15;
            if (beat >= 17) e.gone = true;
        };
        bigFairy(api, sign > 0 ? 'red' : 'blue', motion, every(1, (e, a, v) => {
            const release = 1.5 + v / 2;
            const strike = strikes.find(t => t >= release);
            if (release < strike && release >= strike - 1) return;
            const first = a.F.list.length;
            const { angle, phase } = pendulum(sign, release, strikes);
            const velocity = Math.sin(phase * PI);
            const ang = DOWN + angle + sign * (.45 * velocity + .22);
            const knives = fan(a.F, e.x, e.y, 2 + a.d, ang, .34, 3.03 + .36 * Math.abs(velocity),
                'knife', sign > 0 ? 'yellow' : 'blue');
            const head = a.F.list[first];
            // Only the last leading edge turns. The rest of the fan
            // preserves its cadence through the arrest and the return.
            if (release === strike - 1.5) markHands(knives, start + strike, 3.96);
            if (release === strike) {
                fan(a.F, e.x, e.y, 4 + a.d, DOWN + angle, 1.3, 3.62, 'rice', 'white');
            }
            if (release % 4 === 2) {
                // A slower white afterimage marks the low point. These
                // stay on course when the faster leading knives re-aim.
                fan(a.F, e.x, e.y, 3 + a.d, DOWN + sign * .32, 1.18, 2.64, 'rice', 'white');
                counterweight(e, a, (release - 2) / 4);
            }
            if (release % 2 === 0 && head) head.onLaunch = () => {
                a.sfx('tan');
                a.fx('motif', { part: 'answer', side: sign, index: release / 2, strength: release % 4 ? .5 : .94 });
            };
        }, { unit: 'half', start: 2, count: 26 }), { x: W / 2 + sign * 148, y: -40, hp: 246 + 30 * api.d });
    }
}

function clockLanes(a, color) {
    // One ascending stair per eighth. Each step joins a common rest,
    // so the lift and all four sets of hands start again on one tick.
    const start = a.anchor;
    const dir = color === 'red' ? -1 : 1;
    a.fx('carillon', { start, train: a.d >= 2 });
    catchBeat(a, 8);
    for (let i = 0; i < 4; i++) {
        const x = 300 + dir * (i - 1.5) * 124;
        const y = 226 - i * 36;
        a.after(i * .5, () => {
            const path = descending(a.anchor, x, y, 10, true);
            const passenger = fairy(a, color, path.motion, every(1, (e, c, half) => {
                if (half !== 0 && half !== 5 && half !== 12) return;
                const first = c.F.list.length;
                const shots = fan(c.F, e.x, e.y, 4 + c.d, c.aim(e.x, e.y), 1.65, 3.87, 'kunai', color);
                if (half === 5) markHands(shots, start + 8, 3.58 + .16 * c.d);
                const head = c.F.list[first];
                if (head) head.onLaunch = () => {
                    c.fx('chime', { slot: i });
                    c.sfx('tan');
                };
            }, { unit: 'half', start: 3, count: 13 }), path);
            a.fx('carrier', { slot: i, passenger, start: a.anchor });
        });
    }
    // The orb crosses above the four bells, closing one sector at a
    // time as the aimed shots come out of their rest.
    if (a.d < 2) return;
    a.after(3, () => {
        const left = dir > 0 ? -24 : W + 24;
        const passenger = a.spawn({ kind: 'orb', color: dir > 0 ? 'blue' : 'red',
            x: left, y: 93, hp: 128,
            motion(e, api) {
                const t = api.bp - start;
                e.x = left + dir * (W + 48) * (t - 3 - Math.max(0, Math.min(1, t - 7))) / 13;
            },
            think: every(1, (e, api, v) => {
                if (v === 2) return;
                const ang = DOWN + Math.atan2(e.x - W / 2, H - e.y);
                fanLines(api.F, e.x, e.y, api.d === 3 ? 7 : 5, ang, 1.15,
                    2, 2.98, 4.12, 'rice', 'yellow');
                if (v % 4 === 0) counterweight(e, api, v / 4);
                api.sfx('tan');
            }, { start: 2, count: 11 })
        });
        a.fx('carrier', { slot: 4, passenger, start: a.anchor });
    });
}

// Bells on opposite balconies answer a beat apart. Their fans point
// inward, so the gear patterns still need dodging below the clock face.
function bells(a) {
    for (const sign of [-1, 1]) {
        const x = W / 2 + sign * 201;
        station(a, fairy, 'yellow', 'stair', x, 124, 8, every(2, (e, api, v) => {
            const ang = DOWN + sign * (.42 - .14 * v);
            fan(api.F, e.x, e.y, dv(api.d, 3, 5, 6, 8), ang, 1.17, 3.26, 'ball', 'yellow');
            if (v === 1) secondsDial(e, api, sign);
            api.sfx('tan');
        }, { start: sign < 0 ? 2 : 3, count: 3 }));
    }
}

// The red clock leads the pendulum. Playing under it destroys its dial
// early, at the cost of having to lure the blue weight across the field.
function towerPair(a, s) {
    if (a.d < 2) return;
    for (const dir of [-1, 1]) {
        const x = W / 2 + s * dir * 119;
        const dial = dir === 1;
        a.spawn({ kind: 'orb', hp: 94, color: dial ? 'red' : 'blue',
            ...emerge(a, 'stair', x, dial ? 162 : 118, 16),
            think: every(2, dial ? secondsDial : minuteHand, { start: dial ? 2 : 3, count: 7 }),
            drops: { power: 2, point: 2 }
        });
    }
}

// In the look back down the stair, the player overtakes the rear guard.
// The distant pair catches up first. On the answer the nearer bank climbs
// one landing higher, shifting the open tooth across the field.
function pursuit(a, side, color, x, y, leave, think, big = false) {
    const path = ascend(a, side, x, y, leave);
    const size = big ? bigFairy : fairy;
    size(a, color, path.motion, think, path);
}

const S3W = [
    ['intro', 3, 0, a => towerPair(a, -1)],
    // The first stop is part of the score even if the central fairy dies.
    // Two flanking arcs answer the central ring on the next beat.
    ['a1', 0, 0, api => {
        const start = api.anchor;
        catchBeat(api, 4);
        catchBeat(api, 8);
        for (const sign of [-1, 0, 1]) {
            const x = W / 2 + sign * 162;
            const spawn = sign ? fairy : bigFairy;
            station(api, spawn, sign ? 'yellow' : 'blue', 'stair', x, sign ? 125 : 163, 11,
                every(2, (e, a, v) => {
                    const n = dv(a.d, 8, 10, 12, 14);
                    if (sign) {
                        fan(a.F, x, e.y, n / 2, DOWN + sign * (0.45 - v * 0.32), 1.38, 2.84, 'rice', 'yellow');
                    } else {
                        const shots = ring(a.F, e.x, e.y, n, DOWN + v * PI / n, 3.48, 'knife', 'yellow');
                        if (v % 2 === 0) markHands(shots, start + 4 + v * 2, 3.58 + a.d * .2);
                        secondsDial(e, a, v);
                    }
                    a.sfx('tan2');
                }, { start: sign ? 4 : 2, count: 4 }));
        }
    }],
    ['a1', 4, 0, a => phrase(a, 'stair')],
    ['a1', 6, 0, bells],
    ['a1', 7, 0, a => swoopFile(a, 'stair', 'left', 6, 'red', 2, escort('knife', 'red', 3.03))],
    ['a1', 10, 0, a => station(a, bigFairy, 'red', 'stair', W / 2, 160, 18,
        all(every(1, escapement, { start: 2, count: 13 }), every(4, minuteHand, { start: 3, count: 3 })))],
    ['a1', 14, 0, a => swoopFile(a, 'stair', 'right', 5, 'blue', 1, escort('drop', 'blue', 3.11))],
    ['a2', 0, 0, api => {
        for (const sign of [-1, 1]) {
            const x = W / 2 + sign * 130;
            api.spawn({ kind: 'orb', color: 'red', hp: 60, ...emerge(api, 'stair', x, 140, 18),
                think: every(1, (e, a, v) => {
                    const ang = v * PI / 12 * sign + DOWN;
                    ring(a.F, e.x, e.y, 4 + a.d, ang, 3.2, 'knife', 'yellow');
                    ring(a.F, e.x, e.y, 4, ang, 2.41, 'rice', 'white');
                    if (v % 4 === (sign > 0 ? 2 : 0)) counterweight(e, a, Math.floor(v / 4));
                }, { start: 2, count: 16 }),
                drops: { power: 3, point: 3 }
            });
        }
    }],
    ['a2', 2, 0, bells],
    ['a2', 4, 0, a => phrase(a, 'stair', 1)],
    ['a2', 4, 2, a => towerPair(a, 1)],
    ['a2', 8, 0, a => clockLanes(a, 'blue')],
    ['a2', 12, 0, a => pendulumFile(a, [1], [4])],
    ['a2', 13, 0, bells],
    ['b', 0, 0, a => phrase(a, 'stair')],
    ['b', 3, 0, a => clockLanes(a, 'red')],
    ['b', 7, 0, a => pendulumFile(a, [-1, 1], [4, 8])],
    ['b', 11, 0, a => sideFairies(a, 'stair', 'blue', 10, escort('kunai', 'blue', 3.11))],
    ['b', 11, 2, a => towerPair(a, 1)],
    ['b', 13, 0, a => swoopFile(a, 'stair', 'right', 6, 'red', 1, escort('rice', 'red', 3.35))],
    ['midboss', 0, 0, a => a.midboss()],
    ['c', 0, 0, a => {
        const volley = every(2, (e, c) => {
            line(c.F, e.x, e.y, c.aim(e.x, e.y), 4 + c.d, 2.43, 4.64, 'rice', 'red');
            c.sfx('tan');
        }, { start: 1, count: 2 });
        swoopFile(a, 'stair', 'left', 4, 'red', 2, volley);
        a.after(2.5, () => swoopFile(a, 'stair', 'right', 4, 'red', 2, volley));
    }],
    ['c', 3, 0, a => {
        for (const side of [-1, 1]) pursuit(a, side, side < 0 ? 'blue' : 'red',
            300 + side * 137, 172 - side * 27, 14, every(1, (e, c, v) => {
                const sweep = DOWN + side * (.25 + .48 * Math.cos(v * PI / 5));
                fan(c.F, e.x, e.y, 4 + c.d, sweep, 1.32, 3.45, 'knife', side < 0 ? 'blue' : 'yellow');
                if (v % 4 === (side < 0 ? 0 : 2)) minuteHand(e, c, v / 2);
                c.sfx('tan');
            }, { start: 3, count: 10 }), true);
    }],
    ['c', 6, 0, a => {
        const start = a.anchor;
        for (let i = 0; i < 6; i++) a.after(i * 1.5, () => {
            const side = i % 2 ? 1 : -1;
            const step = i >> 1;
            const leave = i < 3 ? 7 : 15 - i * 1.5;
            pursuit(a, side, 'yellow', 300 + side * (207 - 70 * step), 222 - 53 * step, leave,
                every(2, (e, c, v) => {
                    if (c.anchor >= start + 14) return;
                    const shots = fan(c.F, e.x, e.y, 5 + c.d, DOWN + .25 * side, 1.8, 3.28, 'kunai', 'yellow');
                    if (v && i >= 2) markHands(shots, start + 15, 3.58 + .16 * c.d);
                    c.sfx('tan');
                }, { start: 3, count: 2 }));
        });
        catchBeat(a, 15);
    }],
    ['c', 10, 0, a => {
        for (const side of [-1, 1]) pursuit(a, side, 'blue', 300 + side * 150, 152, 15, all(
            every(2, escapement, { start: 3, count: 6 }), every(4, minuteHand, { start: 4, count: 3 })));
    }],
    ['c', 12, 0, a => {
        for (const side of [-1, 1]) pursuit(a, side, 'yellow', 300 + side * 73, 208, 9,
            every(2, (e, c, v) => {
                fan(c.F, e.x, e.y, 4 + c.d, DOWN + side * (.28 - .16 * v), 1.14, 3.23, 'ball', 'yellow');
                if (v === 1) secondsDial(e, c, side);
                c.sfx('tan');
            }, { start: 3, count: 3 }));
    }],
    ['c', 14, 0, a => sideFairies(a, 'stair', 'red', 6, escort('rice', 'red', 3.2))],
    ['climax', 0, 0, a => station(a, bigFairy, 'red', 'stair', W / 2, 160, 21, all(
        every(1, escapement, { start: 2, count: 17 }),
        every(4, (e, c) => {
            fanLines(c.F, e.x, e.y, 3, c.aim(e.x, e.y), 0.59, 3 + c.d, 2.4, 4.41, 'rice', 'red');
        }, { start: 3, count: 4 })))],
    ['climax', 5, 0, a => clockLanes(a, 'blue')],
    ['climax', 9, 0, a => pendulumFile(a, [-1, 1], [4, 12])],
    ['climax', 13, 0, a => clockLanes(a, 'red')],
    ['climax', 17, 0, a => {
        for (let i = 0; i < 3; i++) a.after(i * .5, () => station(a, fairy, 'yellow', 'stair',
            126 + i * 174, 124 + (i % 2) * 48, 13, every(3, escapement, { start: 2, count: 4 })));
    }],
    ['climax', 19, 0, bells],
    ['climax', 21, 0, a => phrase(a, 'stair', -1, 1)],
    ['outro_loop', 0, 0, a => a.boss()]
];

// Two counter-rotating trains draw the circumference first. On the tick the
// teeth leave on tangents, opening wedges in the middle of the dial.
function orrery(b, a, v) {
    for (const sign of [-1, 1]) {
        const n = 6 + a.d * 2;
        for (let k = 0; k < n; k++) {
            const ang = TAU * k / n + sign * v * PI / 12;
            const r = sign > 0 ? 52 : 35;
            a.F.add({ x: b.x + r * Math.cos(ang), y: b.y + r * Math.sin(ang), ang, spd: 0,
                type: sign > 0 ? 'knife' : 'ball', color: sign > 0 ? 'yellow' : 'blue', delay: 0,
                update: orbitThen(b.x, b.y, sign * 0.037, sign > 0 ? 1.33 : 0.92, a.beat + 3, 2.63,
                    sign === 1 && k === 0 && 'tick') });
        }
    }
    // At the cardinal marks the inner gear ejects a second ring along
    // the opposite tangent. Alternating lead leaves a seam at each turn.
    if (a.d >= 2 && !(v % 2)) {
        ring(a.F, b.x, b.y, a.d === 3 ? 24 : 16, v * PI / 12,
            0, 'scale', 'white', { delay: 0, update: orbitThen(b.x, b.y,
                v % 4 ? .065 : -.065, 1.53, a.beat + 2.5, 3.9) });
    }
    a.sfx('tan2');
}

// A swinging clock hand crosses the gaps in the orbiting gear. The pair
// either side of the pivot marks the opening one can follow across the dial.
function minuteHand(b, a, v) {
    const sweep = DOWN + .39 * Math.sin(v * PI / 4);
    const n = dv(a.d, 3, 3, 4, 5);
    for (const sign of [-1, 1]) {
        fan(a.F, b.x, b.y, n, sweep + sign * .43, .56, 3.17 + .14 * a.d, 'rice', 'yellow');
    }
    counterweight(b, a, v);
    a.sfx('tan');
}

BOSSES.souma = {
    id: 'souma', name: '刻轮 苍真',
    midboss: [
        { kind: 'non', hp: 665, highRankHp: [945, 1085], time: 20, init: b => bossMoveTo(b, W / 2, 150, 50),
            think: all(every(1, escapement, { start: 2 }), every(2, minuteHand, { start: 3 }),
                every(4, (b, a) => answer(b, a, 'ball', 'blue'), { start: 2 })) },
        { kind: 'spell', name: '机符「校准的齿轮」',
            names: ['机符「校准的齿轮」', '机符「校准的齿轮」', '天机「黄铜咬合」', '天机「黄铜咬合」'], hp: 940, highRankHp: [1360, 1520], time: 26, bonus: 500000,
            init: b => bossMoveTo(b, W / 2, 150, 40),
            think: all(every(1, orrery, { start: 2 }), every(2, minuteHand, { start: 2 }),
                every(4, (b, a) => answer(b, a, 'ball', 'red'), { start: 4 })) }
    ],
    phases: [
        { kind: 'non', hp: 2000, time: 30, init: b => bossMoveTo(b, W / 2, 160, 50),
            think: all(
                every(2, (b, a, v) => {
                    const n = dv(a.d, 7, 9, 11, 13);
                    ring(a.F, b.x, b.y, n, v * PI / n, 3.54, 'knife', 'yellow',
                        { accel: -0.048, minSpd: 0, update: stopAndAim(a.beat + 2, 1, 3.86, 0.096) });
                    secondsDial(b, a, v);
                    a.sfx('tan');
                }, { start: 4 }),
                every(2, (b, a) => {
                    fan(a.F, b.x, b.y, 7 + a.d * 2, DOWN, 2.04, 2.62, 'ball', 'blue');
                    if (a.d === 3) {
                        line(a.F, b.x, b.y, a.aim(b.x, b.y), 4, 3.8, 5.55, 'kunai', 'red');
                    }
                    a.fx('tick');
                }, { start: 7 }),
                every(6, (b, a) => bossWander(b, a), { start: 8 })) },
        { kind: 'spell', name: '浑天「十二宫的岁差」',
            names: ['浑天「十二宫的岁差」', '浑天「十二宫的岁差」', '浑天「黄道大岁差」', '浑天「黄道大岁差」'], hp: 2500, time: 44, bonus: 1500000,
            init: b => bossMoveTo(b, W / 2, 150, 40),
            think: onBar(1, 4, zodiacPendulum) },
        { kind: 'non', hp: 2100, time: 30, init: b => bossMoveTo(b, W / 2, 170, 50),
            think: all(
                every(1, (b, a, v) => {
                    if (v % 16 >= 13) return;
                    const ang = v * PI / 16;
                    for (let i = 0; i < 4; i++) {
                        line(a.F, b.x, b.y, ang + i * DOWN, 3, 2.35, 3.55, 'knife', 'blue');
                    }
                    // Opposed ratchet. The reverse spiral changes lead at
                    // each rest; start crossing before the jaws meet.
                    if (a.d >= 2) {
                        const sweep = DOWN + (v % 16 - 6) * (v % 32 < 16 ? -.102 : .102);
                        for (const sign of [-1, 1]) {
                            line(a.F, b.x, b.y, sweep + sign * .186, 2, 3.07, 4.12, 'rice', 'cyan');
                        }
                        if (a.d === 3 && !(v % 2)) {
                            fan(a.F, b.x, b.y, 7, DOWN + .21 * Math.sin(ang), 1.15, 3.67, 'ball', 'red');
                        }
                    }
                }, { unit: 'half', start: 6 }),
                every(2, (b, a) => {
                    fanLines(a.F, b.x, b.y, 3, a.aim(b.x, b.y), .49, 2 + a.d, 2.68, 4.46, 'rice', 'yellow');
                    a.sfx('tan');
                }, { start: 4 })) },
        { kind: 'spell', name: '时符「停摆的星历」',
            names: ['时符「缓行星历」', '时符「停摆的星历」', '逆时「倒转星历」', '绝时「永劫星历」'], hp: 2800, time: 48, bonus: 1800000,
            init: b => { bossMoveTo(b, W / 2, 148, 50); b.data.frozen = false; },
            think: every(1, (b, a) => {
                const beat = a.beat % 4;
                b.data.frozen = beat === 3;
                if (b.data.frozen) { a.fx('freeze'); a.sfx('tan2'); return; }
                if (beat === 0) a.fx('tick');
                if (beat === 1) {
                    // This straight hand keeps time below the rotating
                    // square. It pauses with the blades but never turns.
                    fan(a.F, b.x, b.y, 3 + a.d * 2, a.aim(b.x, b.y), 0.92, 3.48, 'ball',
                        'red', { update: tickTurn(() => b.data, 0), trail: true });
                }
                if (beat === 0) {
                    const hand = DOWN + .3 * Math.sin(a.beat * PI / 16);
                    fan(a.F, b.x, b.y, 7 + a.d * 2, hand, 1.65, 3.35, 'knife', 'white',
                        { update: tickTurn(() => b.data, 0) });
                    if (a.d >= 2) {
                        // The second square turns anticlockwise on the same
                        // tick. Gold and blue point to their own exits.
                        for (let arm = 0; arm < 4; arm++) {
                            fan(a.F, b.x, b.y, a.d === 3 ? 8 : 5, arm * DOWN - hand, .67,
                                2.83, 'scale', 'blue', { update: tickTurn(() => b.data, -DOWN) });
                        }
                    }
                }
                if (a.d >= 2 && beat === 2) {
                    // Deposit the aim before the stop. These blades do
                    // not turn, so use the rest to vacate their line.
                    fanLines(a.F, b.x, b.y, a.d === 3 ? 7 : 5, a.aim(b.x, b.y), 1.03,
                        a.d === 3 ? 4 : 3, 3.38, 4.83, 'knife', 'red', { update: tickTurn(() => b.data, 0) });
                }
                const count = 2 + a.d + (beat === 1 ? 1 : 0);
                const offset = (a.beat >> 2) * PI / 24;
                // The first two turns preserve the four spokes.
                // Alternating long and short arms avoid a solid moving wall.
                for (let i = 0; i < 4; i++) {
                    const ang = offset + i * DOWN + beat * PI / 6;
                    const spd = beat === 1 ? 2.61 : 3.27;
                    fan(a.F, b.x, b.y, count, ang, 0.32, spd, beat ? 'rice' : 'knife',
                        beat ? 'cyan' : 'yellow', { update: tickTurn(() => b.data, DOWN) });
                }
                if (a.beat % 8 === 0) bossWander(b, a, 60, [175, 425, 126, 181]);
            }, { start: 3 }) }
    ]
};

// ---------------------------------------------------------------------------
// Stage 4 — 云海之上的鹊桥 (warp & weft)
// ---------------------------------------------------------------------------
// The longer phrases below use a fixed number of beats, even when the tempo
// changes between the stage and the boss. New shots come from visible hands
// or a warned edge, never from arbitrary points around the player.
import { pendant } from './bridge-loom.js';
const SIDES = [-1, 1];
function solo(a, kind, x, color, beats, think, y = 154) {
    const { motion, ...start } = arrival(a, kind, x, y, beats);
    return bigFairy(a, color, motion, think, start);
}

function attendants(a, kind, color, lanes, beats, think, y = 130) {
    lanes.forEach((lane, i) => a.after(.5 * i, () => {
        const { motion, ...start } = arrival(a, kind, W * lane, y + (i % 2) * 36, beats);
        fairy(a, color, motion, think, start);
    }));
}

// One louder answer to the moving curtains. Aim is sampled at the beginning
// of the warning, so a sidestep works even if the player changes speed.
function answer(e, a, type, color, spread = 0.55) {
    const ang = a.aim(e.x, e.y);
    const delay = Math.ceil(1.5 * a.framesPerBeat);
    a.F.cue(e.x, e.y, ang, color, delay, 234, spread);
    fan(a.F, e.x, e.y, dv(a.d, 3, 5, 5, 7), ang, spread, 3.5 + 0.21 * a.d, type, color, { delay, trail: true });
    a.sfx('tan2');
}

// The magpie draws a row of silk by dropping one stitch at a time.
// The main thread skips a stitch. The shorter, counter-moving thread
// unravels from its leading edge.
function weaveFlight(a, y, dir, color, shift, counter) {
    const wait = counter ? 2 : 1.5;
    const start = a.anchor + wait;
    const step = counter ? .5 : dv(a.d, .75, .5, .4375, .375);
    const speed = (counter ? 3.62 : 3.04) * a.framesPerBeat;
    const count = counter ? (a.d === 3 ? 9 : 6) : 1 + Math.floor(424 / (speed * step));
    const gap = Math.floor((count - 1) / 2) + shift;
    const stitches = [];
    const skip = i => !counter && (i === gap || (!a.d && i === gap + 1));
    // The string hangs a little lower at the centre of the span.
    const route = bp => {
        const d = 48 + (bp - start) * speed;
        return { x: dir > 0 ? d : W - d, y: y + 22 * Math.sin(d * PI / W) - 13 };
    };
    const knot = bp => {
        const p = route(bp);
        p.y += 13;
        return p;
    };
    a.fx('magpie', { dir, route, screenY: y, spool: color });
    for (let i = 0; i < count; i++) {
        if (skip(i)) continue;
        const connect = i + 1 < count && !skip(i + 1);
        const target = counter
            ? DOWN - dir * (.12 + (i - count / 2) * .056 + shift * .037)
            : DOWN + dir * (.12 + (i - gap) * .013);
        const fall = a.anchor + (counter ? 7 + i * .25 : 8.5);
        a.after(wait + i * step, () => {
            const first = i === 0;
            const shot = a.F.add({
                ...knot(a.bp), ang: target, spd: 0,
                type: counter ? first ? 'star' : 'scale' : first ? 'kunai' : 'rice',
                color: counter && first ? 'white' : color, noSpawn: true,
                update(b, c) {
                    if (c.bp < fall - 1) {
                        // The loose end follows the beak until the next
                        // stitch is laid. Never bridge the missing bead.
                        if (connect) b.silk = c.bp < start + (i + 1) * step ? knot(c.bp) : stitches[i + 1];
                        return;
                    }
                    b.silk = null;
                    if (c.bp < fall) { b.hint = target; return; }
                    b.hint = null;
                    b.spd = counter ? 1.28 : .55;
                    b.accel = counter ? .078 : .061;
                    b.maxSpd = counter ? 4.1 : 2.88 + .18 * a.d;
                    b.update = null;
                }
            });
            stitches[i] = shot;
            if (first && shot) {
                a.sfx('tan');
                a.fx('motif', { part: 'answer', side: -dir, strength: .8 });
            }
        });
    }
}

function weft(a, y, dir, color, shift = 0) {
    weaveFlight(a, y, dir, color, shift, false);
    // Introduce the returning shuttle on the central pass of the loom.
    if (a.d >= 2 || (a.d === 1 && shift === 0)) weaveFlight(a, y - 72, -dir, 'magenta', shift, true);
}

// Tack down one side of the player's path as the ribbons bow out. The
// yellow head and slower beads share a heading. On Lunatic the fork catches
// players who keep streaming in the same direction through the next seam.
function hem(e, a, v) {
    if (!a.d || (a.d === 1 && v % 2)) return;
    const dir = v % 2 ? -1 : 1;
    const aim = a.aim(e.x, e.y);
    const count = dv(a.d, 0, 1, 3, 5);
    for (let i = 0; i < count; i++) {
        const angle = aim + dir * (i - (a.d === 1 ? 0 : 1)) * .122;
        a.F.add({ x: e.x, y: e.y, ang: angle, spd: 5.25, type: 'kunai', color: 'yellow', trail: true });
        line(a.F, e.x, e.y, angle, 3, 3.14, 4.47, 'ball', 'yellow');
    }
}

// Shot pairs bow outwards, curl through one another and separate again.
// End the turn above the player's lane, preserving the visible tangent.
function ribbons(e, a, v, strands = 2) {
    const sweep = Math.sin((v * PI) / 12);
    for (const s of SIDES) {
        const ink = s < 0 ? 'red' : 'cyan';
        const extra = a.d >= 2 ? 1 : 0;
        for (let j = 0; j < strands + extra; j++) {
            const start = DOWN + s * (0.58 + 0.17 * j + 0.33 * sweep);
            const end = DOWN - s * (0.51 - 0.22 * j + 0.34 * sweep);
            a.F.add({
                x: e.x,
                y: e.y,
                ang: start,
                spd: 2.7 + 0.13 * a.d,
                type: j ? 'rice' : 'kunai',
                color: ink,
                update(b) {
                    const t = Math.min(1, b.age / 78);
                    b.ang = start + (end - start) * t * t * (3 - 2 * t);
                    if (t >= 1) b.update = null;
                }
            });
        }
    }
    if (!(v % 4)) a.sfx('tan');
}

// The blue and red strands unwind from hanging lamps. The cord lifts
// from the bridge in the two beats it used to take to fly down from y=-9.
function warp(a, v) {
    // The full orchestra and the two banks sometimes share a downbeat.
    // A single lantern only has one thread to release on that beat.
    if (a.lastWarp === a.anchor) return;
    a.lastWarp = a.anchor;
    const n = 6 + a.d;
    const hole = 1 + ((Math.floor(v / 8) * 2) % (n - 2));
    const slant = (v % 8 < 4 ? 1 : -1) * .187;
    const release = a.anchor + 2;
    a.fx('liftSilk', { n, start: a.anchor, release, hole,
        left: a.origin?.(-1), right: a.origin?.(1) });
    a.after(2, () => {
        let launched = false;
        for (let i = 0; i < n; i++) {
            if (i === hole) continue;
            const port = pendant(i, n, a.bp);
            const head = a.F.add({ ...port, ang: DOWN, spd: 2.68 + a.d * .14,
                type: v % 4 ? 'rice' : 'star', color: v % 4 ? 'cyan' : 'white', noSpawn: true });
            if (!head) continue;
            launched = true;
            // On the strong beat a faster silk draws across the vertical
            // row. Leave the lamps bracketing the opening alone on Normal.
            if ((a.d >= 2 && !(v % 2)) || (a.d === 1 && v % 4 === 0 && Math.abs(i - hole) > 1)) {
                const dir = a.d === 3 && i % 2 ? -1 : 1;
                a.F.add({ ...port, ang: DOWN + dir * slant,
                    spd: 3.48, type: 'rice', color: 'red', noSpawn: true });
            }
        }
        if (launched) a.fx('unwind', { hole });
    });
}

function pick(a, v) {
    const dir = v % 2 ? -1 : 1;
    weft(a, 174 + ((v * 71) % 194), dir, dir > 0 ? 'red' : 'cyan', (v % 5) - 2);
}

// A diagonal stitch comes in two speeds on each ray. The second follows
// the first exactly, leaving the same gaps open as the two rows separate.
function stitch(e, a, v) {
    const sign = v % 2 ? -1 : 1;
    const ang = DOWN + sign * .35 * Math.cos(v * PI / 5);
    fanLines(a.F, e.x, e.y, dv(a.d, 3, 6, 7, 8), ang, 1.52, 2, 3.07, 3.87,
        'amulet', sign > 0 ? 'red' : 'cyan');
    a.sfx('tan');
}

function loom(a, offset = 0) {
    for (let i = 0; i < (a.d ? 5 : 4); i++) a.after(i * 3, () => pick(a, i + offset));
    attendants(
        a, 'bridge',
        'blue',
        [0.22, 0.5, 0.78],
        11,
        every(
            3,
            (e, api, v) => {
                fan(api.F, e.x, e.y, 3 + api.d, DOWN + 0.26 * Math.sin(v * 1.35), 1.03, 3.05, 'amulet', 'white');
                if (Math.abs(e.x - W / 2) < 10) hem(e, api, v + offset);
                api.sfx('tan');
            },
            { start: 2, count: 3 }
        ),
        97
    );
}

function ribbonFairy(a, beats) {
    solo(
        a, 'bridge',
        W / 2,
        'red',
        beats,
        all(
            every(1, (e, api, v) => ribbons(e, api, v, api.d ? 2 : 1), { unit: 'half', start: 4, count: 2 * beats - 4 }),
            every(3, hem, { start: 4 }),
            every(4, (e, api) => answer(e, api, 'star', 'white'), { start: 3 })
        )
    );
}

// The first volley crosses a moving warp; on the second volley the
// fairies fire directly into the lane selected by the player.
function cloudFlight(a, colors, type, score, side = 0) {
    flight(a, 'bridge', colors, type, score, side);
    crosswind(a, score.length, colors[0] === 'red' ? 0 : 8);
}

function crosswind(a, count, offset) {
    if (!a.d) return;
    for (let v = 0; v < count * 2; v += a.d === 1 ? 2 : 1) {
        a.after(v, () => warp(a, v + offset));
        if (a.d === 3 && v % 2 === 0) a.after(v + .5, () => warp(a, v + offset + 5));
    }
}

function bridgeFlight(a, side, variation) {
    phrase(a, 'bridge', side, variation);
    // Let the brass breathe. Even the high-rank warp leaves this rest open.
    crosswind(a, 2, side < 0 ? 0 : 8);
    a.after(variation ? 7 : 9, () => crosswind(a, 2, side < 0 ? 4 : 12));
}

const S4W = [
    ['intro', 6, 2, (a) => cloudFlight(a, ['red', 'cyan'], 'rice', [[2, 5], [4, 7]])],
    ['a1', 0, 0, a => bridgeFlight(a, -1, 0)],
    ['a1', 4, 0, (a) => loom(a)],
    ['a1', 9, 0, (a) => ribbonFairy(a, 16)],
    ['a1', 10, 0, (a) => { if (a.d) pick(a, 0); }],
    ['a1', 13, 0, (a) => cloudFlight(a, ['cyan', 'red'], 'ball', [[3, 5], [4, 7], [8, 11]])],
    ['a2', 0, 0, (a) => ribbonFairy(a, 21)],
    ['a2', 3, 0, (a) => pick(a, 1)],
    ['a2', 6, 0, a => bridgeFlight(a, 1, 0)],
    ['a2', 10, 0, (a) => loom(a, 3)],
    [
        'b',
        0,
        0,
        (a) => {
            attendants(
                a, 'bridge',
                'red',
                [0.16, 0.5, 0.84],
                12,
                every(3, (e, api) => answer(e, api, 'ball', 'red'), { start: 2, count: 3 })
            );
            for (let v = 0; v < 10; v++) a.after(v, () => warp(a, v));
        }
    ],
    ['b', 4, 0, (a) => loom(a, 1)],
    ['b', 10, 0, (a) => { if (a.d) for (let i = 0; i < 7; i++) a.after(i, () => warp(a, i)); }],
    [
        'b',
        9,
        0,
        (a) => {
            for (const s of SIDES)
                solo(
                    a, 'bridge',
                    W / 2 + s * 142,
                    s < 0 ? 'red' : 'blue',
                    18,
                    every(1, (e, api, v) => ribbons(e, api, v + (s < 0 ? 0 : 12), 1), { unit: 'half', start: 4, count: 30 })
                );
        }
    ],
    ['midboss', 0, 0, (a) => a.midboss()],
    ['c', 0, 0, a => bridgeFlight(a, 1, 1)],
    ['c', 4, 0, (a) => loom(a, 4)],
    ['c', 9, 0, (a) => ribbonFairy(a, 17)],
    ['c', 10, 0, (a) => {
        for (let i = 0; i < (a.d ? 4 : 2); i++) a.after(i * 3, () => pick(a, i + 1));
    }],
    ['c', 13, 0, (a) => cloudFlight(a, ['red', 'cyan'], 'star', [[2, 5], [4, 7], [8, 11]])],
    ['climax', 0, 0, (a) => cloudFlight(a, ['red', 'cyan'], 'rice', [[2, 4], [3.5, 6], [5, 7.5], [8, 11], [10, 13]], -1)],
    ['climax', 3, 0, (a) => cloudFlight(a, ['red', 'cyan'], 'rice', [[2, 4], [3, 5], [6, 8], [7, 9], [10, 12]], 1)],
    ['climax', 3, 2, (a) => { for (let i = 0; i < 9; i++) a.after(i, () => warp(a, i)); }],
    ['climax', 6, 0, (a) => loom(a, 2)],
    ['climax', 11, 0, (a) => solo(a, 'bridge', W / 2, 'red', 27, all(
        every(1, bridge, { unit: 'half', start: 4, count: 47 }),
        every(4, stitch, { start: 3, count: 6 })))],
    ['climax', 13, 0, (a) => { for (let i = 0; i < 5; i++) a.after(i * 3, () => pick(a, i)); }],
    ['climax', 18, 0, (a) => loom(a, 5)],
    ['climax', 20, 0, a => bridgeFlight(a, -1, 1)],
    ['outro_loop', 0, 0, (a) => a.boss()]
];

// Twin arcs grow from a single clasp and meet on the downbeat four beats
// later. Followers have the same path with an offset, like a feather train.
function bridge(e, a, v) {
    if (v % 16 >= 12) return;
    const release = a.half / 2 + 4;
    const n = dv(a.d, 1, 2, 2, 3);
    const x = e.x,
        y = e.y;
    // On Normal the outside pair returns through the centre every other beat.
    const fold = a.d >= 2 || (a.d === 1 && v % 4 === 2);
    for (const s of SIDES)
        for (let j = fold ? -1 : 0; j < n; j++) {
            const width = 186 - j * 38;
            // The outside pair folds back into the old central refuge.
            const target = j < 0
                ? DOWN + s * .067 + .22 * Math.sin(v * PI / 8)
                : DOWN + s * (0.255 + 0.21 * j + 0.092 * Math.cos((v * PI) / 6));
            a.F.add({
                x,
                y,
                ang: DOWN - s * 1.14,
                spd: 0,
                type: v % 4 ? 'star' : 'starL',
                scale: v % 4 ? 1 : 0.79,
                color: s < 0 ? 'cyan' : 'red',
                trail: v % 4 === 0,
                update(b, c) {
                    if (b.age === 1) b.data = { x: b.x, y: b.y };
                    const f = Math.min(1, b.age / (b.age + Math.max(0, release - c.bp) * a.framesPerBeat));
                    b.x = b.data.x + s * (width * Math.sin(PI * f) - 13 * f);
                    b.y = b.data.y + (186 + j * 39) * f;
                    if (f > 0.78) b.hint = target;
                    if (f < 1) return;
                    b.hint = null;
                    b.ang = target;
                    b.spd = 1.4;
                    b.accel = 0.041;
                    b.maxSpd = 2.88 + a.d * 0.18;
                    b.update = null;
                }
            });
        }
    if (!(v % 4)) a.sfx('tan2');
}

function brocade(e, a, v) {
    const n = dv(a.d, 6, 10, 12, 14);
    const sign = v % 8 < 4 ? 1 : -1;
    const turnAt = a.beat + 3;
    for (const s of SIDES)
        for (let i = 0; i < n; i++) {
            const ang = ((i + s * 0.16) * TAU) / n + Math.sin((v * PI) / 8) * 0.42;
            const target = ang + s * sign * 0.91;
            a.F.add({
                x: e.x,
                y: e.y,
                ang,
                spd: 2.34,
                type: 'rice',
                color: s < 0 ? 'red' : 'cyan',
                update(b, c) {
                    if (c.bp < turnAt - 0.8) return;
                    if (c.bp < turnAt) {
                        b.hint = target;
                        b.spd *= 0.93;
                        return;
                    }
                    b.ang = target;
                    b.hint = null;
                    b.spd = 1.24;
                    b.maxSpd = 2.64 + 0.14 * a.d;
                    b.accel = 0.04;
                    b.update = null;
                }
            });
        }
    if (!(v % 2)) hem(e, a, v / 2);
    a.sfx('tan');
}

BOSSES.akane = {
    id: 'akane',
    name: '天织 茜',
    midboss: [
        {
            kind: 'non',
            hp: 1100,
            time: 20,
            init: (b) => bossMoveTo(b, 300, 150),
            think: every(1, (b, a, v) => {
                if (v % 16 < 13) ribbons(b, a, v);
                else if (a.d && v % 16 === 13) stitch(b, a, Math.floor(v / 16));
                if (!(v % 4)) hem(b, a, v / 4);
            }, { unit: 'half', start: 4 })
        },
        {
            kind: 'spell',
            name: '织符「经纬的星丝」',
            names: ['织符「经纬的星丝」', '织符「经纬的星丝」', '天织「星纬天罗」', '天织「星纬天罗」'],
            hp: 1400,
            time: 28,
            bonus: 600000,
            init: (b) => bossMoveTo(b, 300, 140, 40),
            think: all(
                every(1, (b, a, v) => warp(a, v), { start: 3 }),
                every(4, (b, a, v) => { if (a.d === 3) hem(b, a, v); }, { start: 5 }),
                every(4, (b, a, v) => pick(a, v), { start: 3 }),
                every(8, (b, a, v) => { if (a.d) stitch(b, a, v); }, { start: 4 }),
                every(8, (b, a) => answer(b, a, 'star', 'yellow'), { start: 6 })
            )
        }
    ],
    phases: [
        {
            kind: 'non',
            hp: 2200,
            time: 30,
            init: (b) => bossMoveTo(b, 300, 160),
            think: all(
                every(1, brocade, { start: 3 }),
                every(2, stitch, { start: 4 }),
                every(4, (b, a) => answer(b, a, 'ball', 'white'), { start: 5 }),
                every(8, (b, a) => bossWander(b, a, 63, [200, 400, 128, 169]), { start: 8 })
            )
        },
        {
            kind: 'spell',
            name: '鹊桥「一年一度的相会」',
            hp: 2600,
            time: 44,
            bonus: 1600000,
            init: (b) => bossMoveTo(b, 300, 130, 40),
            think: all(
                every(1, bridge, { unit: 'half', start: 6 }),
                every(4, (b, a) => answer(b, a, 'amulet', 'white', 0.81), { start: 5 }),
                every(4, (b, a, v) => pick(a, v), { start: 6 })
            )
        },
        {
            kind: 'non',
            hp: 2300,
            time: 32,
            init: (b) => bossMoveTo(b, 300, 170),
            think: all(
                every(1, (b, a, v) => ribbons(b, a, v), { unit: 'half', start: 4 }),
                every(4, hem, { start: 6 }),
                every(4, (b, a) => answer(b, a, 'orb', 'white', 0.83), { start: 4 }),
                every(6, (b, a, v) => pick(a, v), { start: 6 })
            )
        },
        {
            kind: 'spell',
            name: '星织「银河的经线」',
            names: ['星织「银河的经线」', '星织「银河的经线」', '星织「天河经纬」', '星织「天河经纬」'],
            hp: 2800,
            time: 46,
            bonus: 1800000,
            init: (b) => bossMoveTo(b, 300, 177),
            think: onBar(3.5, .5, loomSpell)
        },
        {
            kind: 'spell',
            name: '天河「莫把今宵织尽」',
            names: ['天河「莫把今宵织尽」', '天河「莫把今宵织尽」', '天河「今宵星锦」', '天河「织尽今宵」'],
            hp: 3000,
            time: 50,
            bonus: 2000000,
            init: (b) => bossMoveTo(b, 300, 150),
            think: all(
                every(1, brocade, { start: 3 }),
                every(2, stitch, { start: 4 }),
                every(3, (b, a, v) => pick(a, v), { start: 3 }),
                every(4, (b, a) => answer(b, a, 'starL', 'white', 0.64), { start: 6 })
            )
        }
    ]
};

// ---------------------------------------------------------------------------
// Stage 5 — 星界・日蚀回廊 (gravity of the black sun)
// ---------------------------------------------------------------------------
import { slingshot } from './slingshot.js';

// A pair of successive alignments. The middle ray is aimed; the other
// rays hem it in. Lunatic takes a second bearing on the next beat, then
// skips a beat so that the player can reverse across the fading tail.
function transit(e, a, v) {
    if (a.d < 2) return;
    if (v % 2 && (a.d === 2 || v % 4 === 3)) return;
    const aim = a.aim(e.x, e.y);
    const rays = a.d === 3 ? 5 : 3;
    const spread = .23 * (rays - 1);
    const delay = Math.round(a.framesPerBeat);
    a.F.cue(e.x, e.y, aim, 'white', delay, 136, spread);
    fanLines(a.F, e.x, e.y, rays, aim, spread, v % 2 ? 2 : 3, 3.78, 5.52, 'kunai', 'white', { delay });
}

// A prominence stretches out of the photosphere (or the illuminated
// arcade in the overhead shot). Only the hot tip can expel a fan.
// A fairy's short blue flares collapse with her if interrupted.
function prominence(a, side, x, y, color, duration, caster, fire) {
    const follow = caster ? () => caster : () => a.origin?.(side);
    const start = a.anchor;
    a.fx('prominence', { x, y, side, color, start, duration, follow,
        source: follow() ?? { x: W / 2 + side * 112, y: -16 },
        caster });
    a.after(duration - .5, () => {
        if (caster && (caster.dead || caster.gone)) return;
        const first = a.F.list.length;
        const before = a.F.cues.length;
        fire();
        // Keep the tip independent of the caster's horizontal motion.
        // Destroying her can still interrupt both the warning and shot.
        const port = {
            x, y,
            get dead() { return caster?.dead || caster?.gone; }
        };
        for (let i = first; i < a.F.list.length; i++) {
            const b = a.F.list[i];
            b.source = port;
            b.launchBeat = start + duration + (b.data?.echo ? .5 : 0);
        }
        for (let i = before; i < a.F.cues.length; i++) a.F.cues[i].source = port;
        const head = a.F.list[first];
        if (head) head.onLaunch = () => {
            a.fx('motif', { part: 'answer', side, strength: caster ? .47 : .95 });
            if (!caster || side < 0) a.sfx('tan');
        };
    });
}

// One spoke stays dark, sweeping across successive flares. The brighter
// secondary beads on Lunatic leave the same tip on the answering eighth.
function limb(a, v, stage = false) {
    if (a.d < 2 && !stage) return;
    const side = v % 2 ? 1 : -1;
    const x = W / 2 + side * (207 + 31 * Math.cos(v * PI / 5));
    const y = 194 + 44 * Math.sin(v * PI / 3);
    const count = dv(a.d, 5, 7, 12, 15);
    const spread = 1.06;
    const center = DOWN + side * spread / 2;
    const color = side < 0 ? 'purple' : 'yellow';
    const gap = Math.round((count - 1) * (.5 + .21 * Math.sin(v * PI / 4)));
    prominence(a, side, x, y, color, 1.5, null, () => {
        a.F.cue(x, y, center, color, a.framesPerBeat * .5, 152, spread);
        for (let i = 0; i < count; i++) {
            if (i === gap) continue;
            const k = i / (count - 1);
            const ang = DOWN + side * spread * k;
            const spd = 3.25 + .92 * k;
            a.F.add({ x, y, ang, spd, type: i % 3 ? 'scale' : 'ball', color });
            if (a.d === 3 && i % 3 === 0) {
                a.F.add({ x, y, ang, spd, type: 'rice', color: 'white', delay: a.framesPerBeat, data: { echo: true } });
            }
        }
    });
}

function eclipseFlight(a, colors, type, score) {
    flight(a, 'eclipse', colors, type, score);
    if (a.d < 2) return;
    score.forEach(([call], i) => a.after(call - 1.5, () => limb(a, i)));
    a.after(score.at(-1)[1] - 1.5, () => limb(a, score.length));
}

function advancingLimb(a, count) {
    const stride = dv(a.d, 4, 2, 1, 1);
    for (let i = 0; i <= count; i += stride) a.after(2 * i + .5, () => limb(a, i / stride, true));
}

function eclipsePair(a, side, variation) {
    phrase(a, 'eclipse', side, variation);
    advancingLimb(a, 5);
}

// A quick initial expansion keeps neighbouring beads clear of the caster.
// Successive layers spiral in opposite senses and escape on a known beat.
function unfurl(cx, cy, spin, growth, release, outSpeed, signal) {
    return (b, c) => {
        // The hand can move between the pickup and the release.
        if (b.age === 1) {
            cx = b.x;
            cy = b.y;
            b.data = { phase: b.ang };
        }
        if (c.bp >= release) {
            b.update = null;
            b.spd = outSpeed;
            b.hint = null;
            if (signal) c.fx(signal);
            return;
        }
        const ang = b.data.phase + spin * b.age;
        const radius = 30 * (1 - Math.exp(-b.age * 0.118)) + growth * b.age * 0.83;
        b.x = cx + radius * Math.cos(ang);
        b.y = cy + radius * Math.sin(ang);
        b.ang = ang + Math.sign(spin) * DOWN;
        if (c.bp + 0.74 >= release) b.hint = b.ang + spin * (release - c.bp) * c.framesPerBeat;
    };
}
function corona(e, a, v, shells = 1) {
    const n = dv(a.d, 10, 14, 16, 20);
    const dir = v % 2 ? -1 : 1;
    const spin = 0.024 * dir;
    for (let j = 0; j < shells; j++) {
        const color = j === 0 ? (dir > 0 ? 'yellow' : 'purple') : 'white';
        for (let i = 0; i < n; i++) {
            const ang = (TAU * i) / n + v * 0.21 + (j ? 0.09 : 0);
            const bead = i % 3 === 0 && !j;
            a.F.add({
                x: e.x,
                y: e.y,
                ang,
                spd: 0,
                type: bead ? 'orb' : j ? 'rice' : 'ball',
                color,
                scale: bead ? 0.75 : 1,
                trail: bead,
                update: unfurl(
                    e.x,
                    e.y,
                    // The slower inner corona crosses the outgoing rim
                    // from the opposite tangent half a beat later.
                    j && a.d >= 2 ? -spin : spin,
                    1.48 - j * 0.34,
                    a.beat + 4 + j * 0.5,
                    2.4 + 0.12 * a.d + j * 0.28,
                    i === 0 && !j && 'slingshot'
                )
            });
        }
    }
    // Two beads leave the opposite rim. Their rays are set from a single
    // snapshot rather than chasing the player while the ring opens.
    if (a.d >= 2 && (a.d === 3 || v % 3 !== 2)) {
        const p = a.nearestPlayer(e.x, e.y);
        for (const sign of SIDES) {
            const x = e.x + sign * 88;
            const y = e.y + 35;
            const aim = Math.atan2(p.y - y, p.x - x);
            const spread = a.d === 3 ? 1.05 : .72;
            prominence(a, sign, x, y, 'cyan', 1.5 + sign * dir * .25, e, () => {
                a.F.cue(x, y, aim, 'cyan', .5 * a.framesPerBeat, 84, spread);
                fan(a.F, x, y, 5, aim, spread, 4.2, 'scale', 'cyan');
            });
        }
    }
    a.sfx('tan2');
}

// Pass a bundle of light through an eccentric lens. The opposite banks
// meet at the waist, then diverge along the tangent of their own ray.
// Capturing the focus here means the lens cannot track a dodging player.
function lens(e, a, v) {
    const x = e.x,
        y = e.y,
        n = dv(a.d, 5, e.kind ? 7 : 8, 9, 11);
    const delta = Math.sin((v * PI) / 6) * 73;
    const span = a.framesPerBeat * 4;
    for (const s of SIDES)
        for (let i = 0; i < n; i++) {
            const k = i / (n - 1);
            const width = 54 + 112 * k;
            const height = 231 + k * 31;
            const target = DOWN + s * (0.095 + 0.86 * k) - delta * 0.0035;
            a.F.add({
                x,
                y,
                ang: 0,
                spd: 0,
                type: i === 0 ? 'butterfly' : 'rice',
                color: s < 0 ? 'yellow' : 'purple',
                trail: i === 0,
                update(b, c) {
                    if (b.age === 1) b.data = { x: b.x, y: b.y };
                    const f = Math.min(1, b.age / span);
                    b.x = b.data.x + s * (width * Math.sin(f * PI) - (13 + 15 * k) * f) + delta * f;
                    b.y = b.data.y + height * f;
                    b.ang = Math.atan2(height, s * width * PI * Math.cos(f * PI) + delta);
                    if (f < 1) return;
                    b.ang = target;
                    b.spd = 2.82 + 0.17 * a.d;
                    b.update = null;
                    if (s === 1 && i === 0) c.fx('slingshot');
                }
            });
        }
    if (a.d >= 2 && v % 4 < 2) transit(e, a, v);
    a.sfx('tan');
}

// Scalloped crescent, with the brighter leading edge on the sunlit side.
// Two successive crescents alternate orientation instead of random angles.
function crescent(e, a, v, chase = true) {
    const n = dv(a.d, 11, 17, 19, 23);
    const bend = Math.sin((v * PI) / 4) * 0.43;
    for (let i = 0; i < n; i++) {
        const k = (i / (n - 1)) * 2 - 1;
        if (Math.abs(Math.cos((v * PI) / 5) * 0.51 - k) < 0.09) continue;
        a.F.add({
            x: e.x,
            y: e.y,
            ang: DOWN + 1.23 * k + bend,
            spd: 2.1 + 0.94 * k * k + 0.12 * a.d,
            type: i % 4 ? 'scale' : 'ball',
            color: v % 2 ? 'magenta' : 'yellow'
        });
    }
    if (chase) transit(e, a, v);
    a.sfx('tan');
}

// The shadow sweeps through a low, scalloped arc from one limb to the
// other. Its missing segment moves by one ray with each new pair of beats.
function penumbra(e, a, v) {
    const n = dv(a.d, 9, 13, 14, 16);
    const gap = Math.round((n - 1) * (.5 + .29 * Math.sin(v * PI / 5)));
    for (let i = 0; i < n; i++) {
        if (i === gap || (a.d === 0 && i === gap + 1)) continue;
        const arc = i / (n - 1) - .5;
        a.F.add({ x: e.x, y: e.y, ang: DOWN + arc * 1.53, spd: 2.96 + .46 * Math.cos(arc * TAU),
            type: i % 3 === 0 ? 'ball' : 'rice', color: v % 2 ? 'yellow' : 'purple' });
        if (a.d >= 2 && (a.d === 3 || i % 3)) {
            // The inverted fringe overtakes the old front at its waist.
            const delay = Math.round(1.5 * a.framesPerBeat);
            a.F.add({ x: e.x, y: e.y, ang: DOWN - arc * 1.53, spd: 4.36 - .33 * Math.cos(arc * TAU),
                type: 'scale', color: v % 2 ? 'purple' : 'yellow', delay });
        }
    }
    a.sfx('tan');
}

function sunPair(a, beats, arcing = false) {
    if (!arcing && a.d >= 2) {
        for (let i = 0; i < beats / 2; i++) a.after(i * 2 + 1, () => limb(a, i));
    }
    for (const s of SIDES)
        solo(
            a, 'eclipse',
            W / 2 + s * 147,
            s < 0 ? 'red' : 'blue',
            beats,
            every(
                2,
                (e, api, v) => {
                    if (arcing) return crescent(e, api, v + (s > 0 ? 4 : 0));
                    corona(e, api, v + (s > 0 ? 1 : 0));
                },
                { start: 2, count: Math.floor(beats / 2) }
            )
        );
}

function lensFairy(a, beats) {
    solo(a, 'eclipse', W / 2, 'blue', beats, every(1, lens, { start: 2, count: beats - 2 }));
}

function coronaFairy(a, beats) {
    if (a.d >= 2) {
        for (let i = 0; i < beats / 3; i++) a.after(i * 3, () => limb(a, i));
    }
    solo(
        a, 'eclipse',
        W / 2,
        'red',
        beats,
        all(
            every(2, (e, api, v) => corona(e, api, v, 2), { start: 2, count: Math.floor(beats / 2) }),
            every(4, penumbra, { start: 2 }),
            every(6, (e, api) => answer(e, api, 'kunai', 'magenta'), { start: 4 })
        )
    );
}

const S5W = [
    ['intro', 2, 0, (a) => eclipseFlight(a, ['purple', 'yellow'], 'ball', [[2, 5], [4, 7]])],
    ['a1', 0, 0, a => eclipsePair(a, -1, 0)],
    ['a1', 4, 0, (a) => sunPair(a, 14, true)],
    ['a1', 6, 0, (a) => eclipseFlight(a, ['yellow', 'purple'], 'rice', [[2, 4], [3.5, 5]])],
    ['a1', 9, 0, (a) => coronaFairy(a, 19)],
    ['a1', 14, 0, (a) => eclipseFlight(a, ['purple', 'yellow'], 'rice', [[2, 4], [3.5, 5], [6, 8]])],
    ['a2', 1, 0, (a) => lensFairy(a, 18)],
    ['a2', 6, 0, (a) => sunPair(a, 19)],
    ['a2', 8, 0, (a) => flight(a, 'eclipse', ['purple', 'yellow'], 'star', [[2, 4], [3.5, 5], [7, 10]])],
    ['a2', 12, 0, a => eclipsePair(a, 1, 0)],
    [
        'b',
        0,
        0,
        (a) =>
            attendants(
                a, 'eclipse',
                'red',
                [0.17, 0.5, 0.83],
                12,
                every(3, (e, api) => answer(e, api, 'knife', 'yellow'), { start: 2, count: 4 })
            )
    ],
    ['b', 3, 0, a => slingshot(a)],
    ['b', 9, 0, (a) => lensFairy(a, 18)],
    ['midboss', 0, 0, (a) => a.midboss()],
    ['c', 0, 0, a => eclipsePair(a, 1, 1)],
    ['c', 4, 0, (a) => lensFairy(a, 13)],
    ['c', 8, 0, (a) => coronaFairy(a, 18)],
    ['c', 13, 0, (a) => eclipseFlight(a, ['yellow', 'purple'], 'scale', [[2, 4], [3.5, 6], [7, 10], [8, 11]])],
    ['c', 16, 0, (a) => sunPair(a, 17)],
    ['c', 18, 0, (a) => flight(a, 'eclipse', ['yellow', 'purple'], 'scale', [[2, 4], [3, 6], [7, 10]])],
    ['c', 21, 0, (a) => eclipseFlight(a, ['purple', 'yellow'], 'rice', [[2, 4], [3, 6], [7, 9.5]])],
    ['climax', 0, 0, (a) => sunPair(a, 14, true)],
    ['climax', 4, 0, (a) => lensFairy(a, 14)],
    ['climax', 5, 0, a => slingshot(a, true)],
    ['climax', 12, 0, a => a.fx('totality')],
    ['climax', 15, 0, a => coronaFairy(a, 12)],
    ['climax', 18, 0, a => eclipsePair(a, -1, 1)],
    ['outro_loop', 0, 0, (a) => a.boss()]
];

// Silhouettes precede the golden filament. Keep the centre of each bubble
// on a stable ray; the thinner shots trail directly in its shadow.
function umbra(b, a, v) {
    const n = dv(a.d, 5, 7, 9, 11);
    const ink = v % 2 ? 'purple' : 'magenta';
    const offset = 0.3 * Math.sin((v * PI) / 4);
    for (let i = 0; i < n; i++) {
        const ang = DOWN + offset + 2.36 * (i / (n - 1) - 0.5);
        a.F.add({ x: b.x, y: b.y, ang, spd: 2.76, type: 'bubble', color: ink, scale: 0.82 });
        line(a.F, b.x, b.y, ang, 3 + a.d, 1.68, 2.42, 'rice', 'yellow');
    }
    // Reveal the converging limbs only after the shadow has landed. By
    // the seventh bar the answering fan must be crossed between filaments.
    if (a.d >= 2 && v >= 2) {
        limb(a, v);
        if (v >= 6 && v % 3 === 0) a.after(2, () => limb(a, v + 1));
    }
    a.sfx('tan2');
}

BOSSES.yura = {
    id: 'yura',
    name: '蚀星 幽罗',
    midboss: [
        {
            kind: 'non',
            hp: 1200,
            time: 20,
            init: (b) => bossMoveTo(b, 300, 150),
            think: all(
                every(1, crescent, { start: 3 }),
                every(4, penumbra, { start: 2 }),
                every(4, (b, a) => answer(b, a, 'orb', 'cyan'), { start: 4 })
            )
        },
        {
            kind: 'spell',
            name: '蚀符「吞日的黑冠」',
            names: ['蚀符「吞日的黑冠」', '蚀符「吞日的黑冠」', '日蚀「黑冠噬日」', '日蚀「黑冠噬日」'],
            hp: 1500,
            time: 28,
            bonus: 700000,
            init: (b, a) => {
                bossMoveTo(b, 300, 150, 40);
                a.fx('totality');
            },
            think: all(
                every(1, (b, a, v) => corona(b, a, v), { start: 3 }),
                every(4, (b, a, v) => crescent(b, a, v, false), { start: 3 }),
                every(2, penumbra, { start: 2 }),
                every(4, (b, a) => answer(b, a, 'rice', 'red'), { start: 5 })
            )
        }
    ],
    phases: [
        {
            kind: 'non',
            hp: 2400,
            time: 32,
            init: (b) => bossMoveTo(b, 300, 160),
            think: all(
                every(1, crescent, { start: 4 }),
                every(2, penumbra, { start: 3 }),
                // Let the player see the rim before the caster changes sides.
                every(4, (b, a, v) => limb(a, v), { start: 6 }),
                every(4, (b, a) => answer(b, a, 'kunai', 'cyan'), { start: 5 }),
                every(8, (b, a) => bossWander(b, a, 57, [174, 426, 132, 180]), { start: 8 })
            )
        },
        {
            kind: 'spell',
            name: '暗星「引力透镜」',
            names: ['暗星「引力透镜」', '暗星「引力透镜」', '暗星「视界星环」', '暗星「视界星环」'],
            hp: 2800,
            time: 46,
            bonus: 1800000,
            init: (b) => bossMoveTo(b, 300, 124, 40),
            think: all(
                every(1, (b, a, v) => { if (v % 8 < 7) lens(b, a, v); }, { start: 3 }),
                every(4, (b, a) => answer(b, a, 'orb', 'white', 0.84), { start: 4 })
            )
        },
        {
            kind: 'non',
            hp: 2500,
            time: 32,
            init: (b) => bossMoveTo(b, 300, 166),
            think: all(
                every(
                    1,
                    (b, a, v) => {
                        for (const s of SIDES) {
                            const ang = DOWN + s * (0.73 + 0.61 * Math.cos((v * PI) / 12));
                            fan(a.F, b.x, b.y, 3 + a.d, ang, 0.48, 3.03, v % 3 ? 'scale' : 'butterfly', s < 0 ? 'yellow' : 'magenta');
                        }
                        // Lure the player out of the axis as the two
                        // wings part; leave the axis free as they meet.
                        if (v % 24 === 0 || v % 24 === 4) transit(b, a, (v % 24) / 4);
                        if (!(v % 4)) a.sfx('tan');
                    },
                    { unit: 'half', start: 6 }
                ),
                every(4, (b, a) => answer(b, a, 'rice', 'white'), { start: 4 }),
                every(4, penumbra, { start: 6 }),
                every(2, (b, a, v) => limb(a, v), { start: 2 })
            )
        },
        {
            kind: 'spell',
            name: '日蚀「贝利珠」',
            names: ['日蚀「微光珠」', '日蚀「贝利珠」', '全蚀「钻石环」', '全蚀「钻石环」'],
            hp: 3000,
            time: 48,
            bonus: 2000000,
            init: (b, a) => {
                bossMoveTo(b, 300, 177);
                a.fx('totality');
            },
            think: onBar(3, 1, eclipseSpell)
        },
        {
            kind: 'spell',
            name: '「黑日之下最长的影子」',
            hp: 3200,
            time: 52,
            bonus: 2200000,
            init: (b) => bossMoveTo(b, 300, 130),
            think: all(
                every(4, umbra, { start: 3 }),
                every(2, lens, { start: 5 }),
                every(4, penumbra, { start: 4 }),
                every(4, (b, a) => answer(b, a, 'ball', 'white'), { start: 6 })
            )
        }
    ]
};

// ---------------------------------------------------------------------------
// Stage 6 — 天球星殿 (zodiac harmony)
// ---------------------------------------------------------------------------
const ZODIAC = ['red', 'orange', 'yellow', 'lime', 'green', 'cyan', 'lightblue', 'blue', 'purple', 'magenta', 'white', 'darkyellow'];

function strikeHouse(a, k) {
    a.fx('zodiac', { index: k % 12 });
    a.sfx('tan2');
}

// The quiet space after an attack belongs to its echo. Higher ranks
// let the same singer sustain the second part between strong beats.
function soloist(a, beats, color, think, y = 154) {
    const start = a.anchor;
    const path = processional(a, 0, beats - 1, y);
    const harmony = (e, c) => {
        if (c.d < 2 || !c.onHalf || e.leaving) return;
        const t = c.anchor + .5 - start;
        if (t >= 4 && t % 2 === 0) overtone(e, c, t / 2, t % 4 ? -1 : 1);
    };
    bigFairy(a, color, path.motion, all(think, harmony), { ...path, hp: 246 + 32 * a.d });
}
// Sample each edge in velocity space, not in angle. The corners and their
// inner notes remain collinear as the entire star expands. Leaving out one
// edge per lower arm gives the player a lane to cross a nested chord.
function asterism(e, a, v, points = 6) {
    const n = dv(a.d, 2, 3, 4, 5);
    const phase = -DOWN + Math.sin((v * PI) / 6) * 0.42;
    const corner = PI / points;
    const outer = 3.64 + 0.14 * a.d;
    const inner = outer * 0.54;
    strikeHouse(a, v);
    for (let i = 0; i < points * 2; i++) {
        const angle = phase + i * corner;
        const r = i % 2 ? inner : outer;
        const next = i % 2 ? outer : inner;
        const x = Math.cos(angle) * r,
            y = Math.sin(angle) * r;
        const dx = Math.cos(angle + corner) * next - x,
            dy = Math.sin(angle + corner) * next - y;
        for (let j = 0; j < n; j++) {
            if (j === 1 && i % 4 === v % 4 && Math.sin(angle) > 0.15) continue;
            const vx = x + (dx * j) / n,
                vy = y + (dy * j) / n;
            const tip = !(i % 2 || j);
            a.F.add({
                x: e.x,
                y: e.y,
                ang: Math.atan2(vy, vx),
                spd: Math.hypot(vx, vy),
                type: tip ? 'starL' : 'star',
                scale: tip ? 0.84 : 1,
                color: tip ? 'white' : ZODIAC[(v + Math.floor(i / 2) * 2) % 12],
                trail: tip
            });
        }
        // A second, inverted star advances from the concave corners.
        // It catches the trailing edge instead of following its old gap.
        if (a.d >= 2 && i % 2 && y > 0) {
            fan(a.F, e.x, e.y, a.d === 3 ? 6 : 4, angle, corner, outer + .52, 'scale', 'white',
                { delay: Math.round(1.5 * a.framesPerBeat) });
        }
    }
}

// A second voice on the off-beat. The two sides of the fan lean together,
// keeping the same opening across the fast leading note and its slow echo.
// In the finale each individual note observes the same rest as the stars.
function descant(e, a, v, state = null) {
    const n = dv(a.d, 10, 14, 17, 20);
    const sway = .33 * Math.sin(v * PI / 5);
    for (let i = 0; i < n; i++) {
        if (Math.abs(i - (n - 1) / 2) < (a.d === 0 ? 2 : 1)) continue;
        const k = i / (n - 1) - .5;
        const ang = DOWN + sway + k * 1.75;
        for (let j = 0; j < 2; j++) {
            a.F.add({ x: e.x, y: e.y, ang, spd: 3.73 - .73 * j + .09 * a.d,
                type: j ? 'star' : 'rice', color: j ? (k < 0 ? 'yellow' : 'cyan') : 'white',
                update: state ? heldNote(state, 0) : null });
        }
    }
    // Alternate the faster third voice between the left and right wings.
    if (a.d >= 2 && !state && (a.d === 3 || v % 2 === 0)) {
        const dir = (a.d === 3 ? v % 2 : v % 4) ? 1 : -1;
        const wing = DOWN + sway + .44 * dir;
        fan(a.F, e.x, e.y, 7, wing, .62, 4.82, 'kunai', 'white',
            { delay: Math.round(1.25 * a.framesPerBeat) });
    }
    a.sfx('tan');
}

// A quick triplet through the slowly rotating rows. Strike along the
// announced heading, then slide to one side. Changing sides in alternate
// phrases makes the first ray a useful reference for the cutback.
function counterMelody(e, a, v) {
    descant(e, a, v);
    if (a.d < 2 || (a.d === 2 && v % 2)) return;
    const sign = v % 4 < 2 ? 1 : -1;
    const aim = a.aim(e.x, e.y);
    const delay = Math.round(a.framesPerBeat);
    a.F.cue(e.x, e.y, aim, 'white', delay, 154);
    for (let i = 0; i < 3; i++) {
        a.F.add({ x: e.x, y: e.y, ang: aim + i * .046 * sign, spd: 5.4 - i * .22,
            type: 'knife', color: 'white', delay: delay + Math.round(i * a.framesPerBeat / 4) });
    }
}

// The outer houses echo the central notes. A gap in the falling row
// sweeps from side to side over sixteen entries.
function starfall(a, v, state = null) {
    const n = dv(a.d, 8, 11, 14, 17);
    const gap = Math.round((n - 1) * (.5 + .28 * Math.sin(v * PI / 8)));
    const drift = .12 * Math.cos(v * PI / 8);
    for (let i = 0; i < n; i++) {
        if (i === gap || (a.d < 2 && i === gap + 1)) continue;
        const sign = i < gap ? -1 : 1;
        a.F.add({ x: (i + .5) * W / n, y: -11, ang: DOWN + drift, spd: 3.26 + .18 * a.d,
            type: v % 3 ? 'rice' : 'star', color: sign < 0 ? 'cyan' : 'yellow',
            noSpawn: true, update: state ? heldNote(state, 0) : null });
    }
}

function starFairy(a, beats, rolled = false) {
    const attack = rolled ? coronaBlades : compass;
    soloist(a, beats, 'blue', every(8, (e, c, v) =>
        voice(c, v * 3, () => attack(e, c, v)), { start: 5, unit: 'half' }), 163);
}
// The notes of each triad arrive in separated envelopes; their horizontal
// spread narrows and widens in opposition to the rolling camera.
function chord(e, a, v) {
    const n = 4 + a.d;
    const sway = 0.26 * Math.sin((v * PI) / 6);
    strikeHouse(a, v);
    for (let j = 0; j < 3; j++) {
        const heading = DOWN + (j - 1) * (0.73 + 0.24 * Math.cos((v * PI) / 4)) + sway;
        const color = ZODIAC[(v + [0, 4, 7][j]) % 12];
        fan(a.F, e.x, e.y, n, heading, 0.57, 2.52 + j * 0.23, 'star', color);
        a.F.add({ x: e.x, y: e.y, ang: heading, spd: 3.47, type: 'knife', color: 'white', trail: true });
    }
    if (a.d < 2) return;
    // Strike the same key three times, moving the whole chord by a
    // semitone on each attack. Release it on beat four to allow a cutback.
    const note = v % 4;
    if (!note || (note === 2 && a.d === 3)) e.data.keyAngle = a.aim(e.x, e.y);
    if (note === 3) return;
    const dir = v % 8 < 4 ? 1 : -1;
    const angle = e.data.keyAngle + dir * .064 * note;
    const delay = Math.round(1.5 * a.framesPerBeat);
    const spread = a.d === 3 ? 1.28 : 1.12;
    a.F.cue(e.x, e.y, angle, 'white', delay, 125, spread);
    fan(a.F, e.x, e.y, a.d === 3 ? 13 : 9, angle, spread, 4.22 + note * .4, 'rice', 'white', { delay });
    if (a.d === 3) line(a.F, e.x, e.y, angle, 3, 3.09, 3.85, 'knife', 'yellow', { delay });
}

// The crystal answers on the attack, after the half-beat charge. A
// singer defeated on the pickup cancels its own attack and its reply.
function voice(a, index, play) {
    const first = a.F.list.length;
    play();
    const shot = a.F.list[first];
    if (shot) shot.onLaunch = () => strikeHouse(a, index);
}

function canon(a, beats, offset = 0) {
    for (const s of SIDES) {
        const lead = s === (offset ? 1 : -1);
        a.spawn({
            kind: 'orb',
            color: s < 0 ? 'blue' : 'red',
            ...bankedPair(processional(a, s, beats - 1, 158, 149), a.anchor, offset),
            hp: 108,
            think: every(4, (e, api, v) => {
                voice(api, v + (s < 0 ? 6 : 0), () => meteors(e, api, v, s, !!offset));
                if (v % 2 === (s > 0 ? 1 : 0)) overtone(e, api, v, s);
            }, { unit: 'half', start: lead ? 5 : 7 }),
            drops: { power: 3, point: 3 }
        });
    }
}

// The dial selects two opposite houses on the pickup. Only the light
// travels round the dial. Each fan flies directly along its announced
// bearings, even when its house is on the far side of the boss.
function zodiac(e, a, v) {
    const k = v % 12;
    const axis = k * TAU / 12 - DOWN;
    const focus = a.d >= 2 && k % 3 === 0 ? a.nearestPlayer(e.x, e.y) : null;
    const release = a.anchor + 1.5;
    const delay = Math.ceil((release - a.bp) * a.framesPerBeat);
    const count = 3 + a.d, spread = 1.14;
    strikeHouse(a, k);
    for (const s of SIDES) {
        const angle = axis + (s < 0 ? PI : 0);
        const color = ZODIAC[(k + (s < 0 ? 6 : 0)) % 12];
        const x = e.x + Math.cos(angle) * 112;
        const y = e.y + 22 + Math.sin(angle) * 75;
        const target = DOWN + .53 * Math.cos(angle) + .17 * Math.sin(v * .12);
        a.F.cue(x, y, target, color, delay, 50, spread);
        for (let j = 0; j < count; j++) {
            const offset = j / (count - 1) - .5;
            a.F.add({ x, y, ang: target + offset * spread, spd: 1.55,
                accel: .05, maxSpd: 2.84 + .16 * a.d, delay, launchBeat: release,
                type: j === 0 ? 'starL' : 'star', color, trail: j === 0,
                scale: j === 0 ? .73 : .94 });
        }
        // The white counterpoint locks the player's position on the pickup.
        if (focus) {
            const aim = Math.atan2(focus.y - y, focus.x - x);
            const wait = Math.ceil(a.framesPerBeat);
            a.F.cue(x, y, aim, 'white', wait, 79, .88);
            fan(a.F, x, y, a.d === 3 ? 7 : 5, aim, .88, 4.65, 'rice', 'white', { delay: wait });
        }
    }
}

// North star surrounded by a rotating six-spoked crown. All points on a
// spoke share an angular velocity and separate at the same instant.
function pole(e, a, v) {
    const n = 3 + a.d;
    const release = a.beat + 5;
    const speed = v % 2 ? 0.019 : -0.019;
    for (let i = 0; i < 6; i++)
        for (let j = 0; j <= n; j++) {
            const ang = (TAU * i) / 6 + v * 0.19;
            a.F.add({
                x: e.x,
                y: e.y,
                ang,
                spd: 0,
                type: j === n ? 'starL' : 'star',
                scale: j === n ? 0.77 : 1,
                color: j === n ? 'white' : v % 2 ? 'cyan' : 'yellow',
                update(b, c) {
                    b.update = unfurl(b.x, b.y, speed, .54 + 1.02 * j / n, release, 2.02 + 1.11 * j / n);
                    b.update(b, c);
                }
            });
        }
    if (a.d >= 2) {
        // Launch a straight lance through the moving pinwheel. Hold the
        // heading across the burst, keeping the neighbouring lanes open.
        const offset = v % 2 ? (v % 4 === 1 ? .11 : -.11) : 0;
        const aim = a.aim(e.x, e.y) + offset;
        const delay = Math.ceil(a.framesPerBeat * 2);
        a.F.cue(e.x, e.y, aim, 'white', delay, 166);
        line(a.F, e.x, e.y, aim, a.d === 3 ? 6 : 4, 3.46, 5.18, 'knife', 'white', { delay });
    }
    strikeHouse(a, v * 2);
}

function answerChoir(a, beats, reprise = false) {
    soloist(a, beats, 'blue', every(8, (e, c, v) =>
        voice(c, 4 * v, () => portico(e, c, v, reprise)), { start: 5, unit: 'half' }));
}

const S6W = [
    // Through the gate. First hear the two aisles in isolation.
    ['intro', 4, 0, a => choir(a, -1, 16, 'rice')],
    ['a1', 0, 0, a => answerChoir(a, 16)],
    ['a1', 4, 0, a => choir(a, -1, 16, 'scale', true)],
    ['a1', 8, 0, a => starFairy(a, 18)],
    ['a1', 12, 2, a => choir(a, 1, 13, 'scale')],
    // The pair of familiars marks the horizon as the staircase turns.
    ['a2', 0, 0, a => canon(a, 18)],
    ['a2', 4, 2, a => starFairy(a, 14, true)],
    ['a2', 8, 0, a => canon(a, 18, 32)],
    ['a2', 12, 2, a => choir(a, -1, 13, 'ball')],
    // The voices fall silent at bar six. The rings play the last eight
    // bars of the album's climax, then Sorane stays for the conversation.
    ['b', 0, 0, a => answerChoir(a, 16, true)],
    ['b', 4, 0, a => choir(a, 1, 8, 'rice')],
    ['b', 0, 0, response],
    ['midboss', 0, 0, a => a.midboss()]
];
// Store one change in heading, not a cumulative turn every eight beats.
// The small direction marker is shown for the entire fermata. Subsequent
// rests still halt each surviving generation on the exact same frame.
function heldNote(state, turn) {
    return (b) => {
        if (state.frozen) {
            if (b.spd > 0) {
                b.data = { spd: b.spd };
                b.hint = b.ang + turn;
                b.spd = 0;
            }
        } else if (b.data) {
            b.ang = b.hint;
            b.spd = b.data.spd;
            b.hint = null;
            b.data = null;
            turn = 0;
        }
    };
}

// Fill in the three notes of a rising figure over successive phrases.
// Bait the first note on one side, then cross back behind the last note
// before the two-beat rest. Only the coloured notes turn on release.
function fermataEcho(b, a, v, beat) {
    if (a.d < 2) return;
    const note = beat % 3;
    if ((note === 1 && v < 8) || (note === 2 && v < 24)) return;
    const side = beat < 3 ? -1 : 1;
    const x = b.x + side * 72, y = b.y + 21;
    const rays = a.d === 3 ? 7 : 5;
    const axis = a.aim(x, y);
    const turn = -side * (.28 + note * .05);
    for (let i = 0; i < rays; i++) {
        const k = i - (rays - 1) / 2;
        const ang = axis + k * .21;
        a.F.add({ x, y, ang, spd: 3.2 + note * .42, type: 'scale',
            color: side < 0 ? 'cyan' : 'yellow', update: heldNote(b.data, turn) });
        a.F.add({ x, y, ang, spd: 4.65 + note * .35, type: 'rice',
            color: 'white', update: heldNote(b.data, 0) });
        // In the coda a second hand answers across the opening. Its
        // direction after the rest is the inverse of the nearer hand.
        if (v >= 24 && (note === 2 || (a.d === 3 && note === 1))) {
            a.F.add({ x: b.x - side * 72, y, ang: DOWN + .2 * k - side * .11,
                spd: 3.91, type: 'star', color: side < 0 ? 'yellow' : 'cyan',
                update: heldNote(b.data, -turn) });
        }
    }
}

function fermata(b, a, v) {
    const beat = a.beat % 8;
    if (v === 0 && beat === 7) return;
    const state = b.data;
    const was = state.frozen;
    state.frozen = beat >= 6;
    if (beat === 6) {
        b.pose = { start: a.bp, duration: 2, side: 0 };
        a.fx('fermata', { frames: Math.ceil(a.framesPerBeat * 2) });
    }
    if (beat === 0 && was) a.fx('resume');
    if (state.frozen) return;
    fermataEcho(b, a, v, beat);
    // The last pair reaches the player after the fermata. Leave one
    // opening on each wing and show the actual turn throughout the rest.
    if (beat === 1 || beat === 4) descant(b, a, v, state);
    if (beat % 2 === 0) starfall(a, Math.floor(v / 2), state);
    if (beat === 2 || beat === 5) {
        const rays = dv(a.d, 6, 9, 12, 15);
        const sway = .26 * Math.sin(v * PI / 7);
        for (const sign of SIDES) {
            for (let j = 0; j < rays; j++) {
                if (j === Math.floor(rays / 2)) continue;
                const ang = DOWN + sign * (.37 + j * .86 / rays) + sway;
                a.F.add({ x: b.x + 43 * Math.cos(ang), y: b.y + 43 * Math.sin(ang), ang,
                    spd: 3.32 + .13 * a.d, type: 'knife', color: sign < 0 ? 'cyan' : 'yellow',
                    update: heldNote(state, -sign * .34) });
            }
        }
    }
    const n = dv(a.d, 16, 22, 26, 30);
    const phase = 0.21 * Math.sin((v * PI) / 12);
    strikeHouse(a, v);
    for (let i = 0; i < n; i++) {
        const sign = (v + i) % 2 ? -1 : 1;
        const ang = (i * TAU) / n + phase;
        a.F.add({
            // Open from the inner seal. A point source hid the caster
            // under a stack of stars throughout the two-beat hold.
            x: b.x + 41 * Math.cos(ang),
            y: b.y + 41 * Math.sin(ang),
            ang,
            spd: 2.33 + 0.13 * a.d,
            type: i % 3 ? 'star' : 'starL',
            scale: i % 3 ? 1 : 0.76,
            color: sign < 0 ? 'cyan' : 'yellow',
            update: heldNote(state, sign * 0.385)
        });
    }
    if (beat % 2 === 0) {
        const aim = a.aim(b.x, b.y);
        for (let i = -1; i <= 1; i++)
            a.F.add({
                x: b.x,
                y: b.y,
                ang: aim + i * 0.25,
                spd: 3.45,
                type: 'rice',
                color: 'white',
                trail: true,
                update: heldNote(state, 0)
            });
    }
}

BOSSES.sorane = {
    id: 'sorane',
    name: '星御 穹音',
    midboss: [
        { kind: 'non', hp: 1300, time: 22, init: (b) => bossMoveTo(b, 300, 150),
            think: all(every(1, chord, { start: 3 }), every(4, (b, a, v) => starfall(a, v), { start: 2 })) },
        {
            kind: 'spell',
            name: '星律「天球的和弦」',
            names: ['星律「天球的和弦」', '星律「天球的和弦」', '天律「群星共振」', '天律「群星共振」'],
            hp: 1700, highRankHp: [1560, 1680],
            time: 30,
            bonus: 800000,
            init: (b) => bossMoveTo(b, 300, 150, 40),
            think: all(
                every(2, (b, a, v) => asterism(b, a, v, 5), { start: 3 }),
                every(2, counterMelody, { start: 2 }),
                every(3, (b, a, v) => starfall(a, v), { start: 3 }),
                every(4, (b, a) => answer(b, a, 'rice', 'white', 0.9), { start: 4 })
            )
        }
    ],
    phases: [
        {
            kind: 'non',
            hp: 2600,
            time: 32,
            init: (b) => bossMoveTo(b, 300, 160),
            think: all(
                every(1, chord, { start: 4 }),
                every(6, (b, a) => answer(b, a, 'starL', 'white'), { start: 5 }),
                every(8, (b, a) => bossWander(b, a, 57, [192, 408, 140, 180]), { start: 8 })
            )
        },
        {
            kind: 'spell',
            name: '周天「十二宫交响曲」',
            names: ['周天「十二宫交响曲」', '周天「十二宫交响曲」', '周天「黄道交响诗」', '周天「黄道交响诗」'],
            hp: 3000,
            time: 46,
            bonus: 2000000,
            init: (b) => bossMoveTo(b, 300, 150, 40),
            think: all(
                every(1, zodiac, { unit: 'half', start: 8 }),
                every(4, (b, a, v) => starfall(a, v), { start: 3 }),
                every(6, (b, a) => answer(b, a, 'kunai', 'yellow', 0.86), { start: 4 })
            )
        },
        {
            kind: 'non',
            hp: 2700,
            time: 32,
            init: (b) => bossMoveTo(b, 300, 170),
            think: all(
                every(
                    1,
                    (b, a, v) => {
                        const phase = v * 0.146;
                        ring(a.F, b.x, b.y, 7 + 2 * a.d, phase, 3.26, 'knife', 'yellow');
                        ring(a.F, b.x, b.y, 7 + 2 * a.d, -phase, 2.64, 'scale', 'cyan');
                        if (v % 4 === 1) counterMelody(b, a, Math.floor(v / 4));
                        if (!(v % 4)) a.sfx('tan');
                    },
                    { unit: 'half', start: 6 }
                ),
                every(4, (b, a) => answer(b, a, 'rice', 'white', 0.9), { start: 4 })
            )
        },
        {
            kind: 'spell',
            name: '恒星「北极星的不动之心」',
            hp: 3200,
            time: 48,
            bonus: 2200000,
            init: (b) => bossMoveTo(b, 300, 165),
            think: all(
                every(2, pole, { start: 3 }),
                every(2, (b, a, v) => starfall(a, v), { start: 3 }),
                every(2, descant, { start: 4 }),
                every(4, (b, a) => answer(b, a, 'starL', 'white', 0.52), { start: 5 })
            )
        },
        {
            kind: 'non',
            hp: 2800,
            time: 32,
            init: (b) => bossMoveTo(b, 300, 160),
            think: all(
                every(
                    1,
                    (b, a, v) => {
                        const angle = 0.83 * Math.cos(v * 0.21);
                        for (const s of SIDES)
                            ring(
                                a.F,
                                b.x,
                                b.y,
                                5 + a.d,
                                angle * s + (s > 0 ? PI / 4 : 0),
                                3.08,
                                v % 3 ? 'ball' : 'butterfly',
                                s < 0 ? 'cyan' : 'magenta'
                            );
                        if (!(v % 4)) a.sfx('tan');
                    },
                    { unit: 'half', start: 6 }
                ),
                every(2, counterMelody, { start: 3 }),
                every(3, (b, a, v) => starfall(a, v), { start: 4 }),
                every(4, (b, a) => answer(b, a, 'knife', 'yellow'), { start: 5 })
            )
        },
        {
            kind: 'spell',
            name: '星御「万象星殿的谐律」',
            names: ['星御「星殿谐律」', '星御「万象星殿的谐律」', '星御「森罗谐律」', '星御「天球绝对谐律」'],
            hp: 3400,
            time: 52,
            bonus: 2500000,
            init: (b) => bossMoveTo(b, 300, 179),
            think: onBar(3.5, 1, templeSpell)
        },
        {
            kind: 'spell',
            name: '「众星的延长记号」',
            hp: 4000,
            time: 60,
            bonus: 3000000,
            survival: false,
            init: (b) => {
                bossMoveTo(b, 300, 200, 60);
                b.data.frozen = false;
            },
            think: every(1, fermata, { start: 3 })
        }
    ]
};

export const STAGE_SCRIPTS = {
    1: S1,
    2: S2W,
    3: S3W,
    4: S4W,
    5: S5W,
    6: S6W
};
