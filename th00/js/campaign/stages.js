// Stage scripts and boss definitions. Event times are expressed in the music:
// [section, barOffset, beat] on the stage theme, so every wave lands on the
// phrase it was written for. Enemy/boss patterns fire on beat callbacks.

import { M } from './enemies.js';
import { ring, fan, line, fanLines, stopAndAim, dv } from './danmaku.js';
import { bossMoveTo, bossWander } from './boss.js';
import { W, H } from './bullets.js';

const PI = Math.PI;
const TAU = PI * 2;
const DOWN = PI / 2;

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
let shooterId = 0;
// Fire `fn(e, api, volley)` every `n` beats (or half-beats), starting `start` units after spawn.
function every(n, fn, { start = 1, count = Infinity, unit = 'beat', offset = 0 } = {}) {
    const key = `s${shooterId++}`;
    return (e, api) => {
        const hit = unit === 'beat' ? api.onBeat : api.onHalf;
        if (!hit || e.leaving || e.y < -10) return;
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

// A diagonal file of fairies swooping across the screen.
function swoopFile(api, side, n, color, gapHalfBeats, think) {
    const dirX = side === 'left' ? 1 : -1;
    for (let i = 0; i < n; i++) {
        api.after(i * gapHalfBeats * 0.5, () => {
            fairy(api, color, M.swoop(dirX, 46, 3.4), think, { x: side === 'left' ? 70 : W - 70, y: -20 });
        });
    }
}

// ---------------------------------------------------------------------------
// Stage 1 — 雾之湖・逆星之夜
// ---------------------------------------------------------------------------
// A file draws a single ribbon. Each support fairy adds one bead on either
// side, leaving the gaps between consecutive ribbons open.
function escort(type, color, speed, lead = true) {
    return every(2, (e, a, v) => {
        const angle = a.aim(e.x, e.y);
        const ways = dv(a.d, 1, 2, 3, 3);
        fan(a.F, e.x, e.y, ways, angle, 0.32, speed + a.d * 0.16, type, color);
        if (!v && lead && (ways === 2 || a.d === 3)) {
            a.F.add({ x: e.x, y: e.y, ang: angle, spd: speed + 0.87, type: 'rice', color: 'white' });
        }
        a.sfx('tan');
    }, { start: 1, count: 2 });
}

// Samples on a petalled wavefront. A common launch time preserves the
// silhouette while the outer tips pull away from the valleys.
function blossom(a, e, petals, phase, speed, tip, body, type = 'rice') {
    const samples = 3 + a.d;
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
    for (let i = 0; i < n; i++) {
        const k = (2 * i / (n - 1)) - 1;
        const ang = DOWN + heading + k * (deep ? 0.72 : 0.92);
        const spd = (deep ? 4.5 : 3.64) - 0.67 * k * k;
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

function rippleFile(api, side, color, count = 4) {
    const left = side === 'left';
    for (let i = 0; i < count; i++) {
        const x = left ? 90 + i * 87 : W - 90 - i * 87;
        api.after(i * 0.5, () => fairy(api, color, M.enterStop(x, -25, x, 114 + i * 20, 42, 166, left ? PI : 0),
            every(1, (e, a, v) => {
                const ang = DOWN + (left ? -1 : 1) * (0.61 - v * 0.25);
                fan(a.F, e.x, e.y, 3 + a.d, ang, 0.72, 2.55 + 0.15 * v, 'rice', color);
                a.sfx('tan');
            }, { start: 2, count: 3 })));
    }
}

function lakeKeeper(api, reverse = false) {
    bigFairy(api, 'blue', M.enterStop(W / 2, -40, W / 2, 145, 52, 382, -DOWN), all(
        every(3, (e, a, v) => blossom(a, e, 5, DOWN + v * (reverse ? -0.32 : 0.32), 3 + 0.12 * a.d,
            'yellow', v % 2 ? 'lightblue' : 'blue'), { start: 2, count: 5 }),
        every(3, (e, a) => {
            line(a.F, e.x, e.y, a.aim(e.x, e.y), 2 + a.d, 2.85, 4.28, 'drop', 'cyan');
        }, { start: 4, count: 4 })));
}

function starBanks(api) {
    for (const sign of [-1, 1]) {
        const x = W / 2 + sign * 153;
        bigFairy(api, sign > 0 ? 'red' : 'blue', M.enterStop(x, -40, x, 133, 50, 315, sign > 0 ? 0 : PI),
            every(2, (e, a, v) => {
                lakeArc(e, a, v + (sign > 0 ? 3 : 0));
                if (v % 2 === 0) fan(a.F, x, e.y, 3 + a.d, a.aim(x, e.y), 0.62, 2.5, 'ball', 'blue');
            }, { start: 2, count: 5 }));
    }
}

const S1 = [
    ['a1', 0, 0, a => swoopFile(a, 'left', 5, 'blue', 1, escort('ball', 'blue', 2.53, false))],
    ['a1', 2, 0, a => swoopFile(a, 'right', 5, 'blue', 1, escort('ball', 'blue', 2.53, false))],
    ['a1', 4, 0, a => rippleFile(a, 'left', 'blue')],
    ['a1', 8, 0, a => lakeKeeper(a)],
    ['a1', 12, 0, a => rippleFile(a, 'right', 'red')],
    ['a2', 0, 0, api => {
        for (const sign of [-1, 1]) {
            const x = W / 2 + sign * 150;
            api.spawn({
                kind: 'orb', color: 'blue', hp: 40 + api.d * 10, x, y: -30,
                motion: M.enterStop(x + sign * 30, -30, x, 150, 50, 348, -DOWN),
                think: every(1, (e, a, v) => {
                    const base = DOWN + (v * 0.165 + 0.16) * sign;
                    ring(a.F, e.x, e.y, 3 + a.d, base, 2.47, 'scale', sign < 0 ? 'blue' : 'lightblue');
                    if (v % 4 === 0) a.sfx('tan');
                }, { unit: 'half', start: 4, count: 24 }),
                drops: { power: 3, point: 2 }
            });
        }
    }],
    ['a2', 4, 0, a => swoopFile(a, 'right', 5, 'red', 2, escort('rice', 'red', 2.8, false))],
    ['a2', 8, 0, a => laneFairies(a, 'blue', [0.14, 0.32, 0.5, 0.68, 0.86], 192, every(2, (e, c, v) => {
        const tilt = 0.34 * Math.sin(e.x * TAU / W + v * 0.72);
        fan(c.F, e.x, e.y, 2 + c.d, DOWN + tilt, 0.43, 2.75, 'drop', 'blue');
    }, { start: 2, count: 3 }))],
    ['a2', 12, 0, starBanks],
    ['b', 0, 0, a => {
        swoopFile(a, 'left', 5, 'blue', 1, escort('ball', 'lightblue', 2.7, false));
        a.after(3, () => swoopFile(a, 'right', 5, 'blue', 1, escort('ball', 'blue', 2.7, false)));
    }],
    ['b', 4, 0, a => laneFairies(a, 'red', [0.16, 0.33, 0.5, 0.67, 0.84], 230, every(3, (e, c) => {
        fanLines(c.F, e.x, e.y, dv(c.d, 1, 3, 3, 5), c.aim(e.x, e.y), 0.62, 2, 2.35, 3.55, 'rice', 'red');
        c.sfx('tan');
    }, { start: 2, count: 2 }))],
    ['b', 8, 0, a => lakeKeeper(a, true)],
    ['b', 12, 0, a => rippleFile(a, 'left', 'green', 5)],
    ['midboss', 0, 0, a => a.midboss('ruri')],
    ['c', 0, 0, api => {
        for (const sign of [-1, 1]) {
            const x = W / 2 + sign * 126;
            api.spawn({
                kind: 'orb', color: 'purple', hp: 50 + api.d * 10, x, y: -30,
                motion: M.enterStop(x + sign * 84, -30, x, 130, 50, 340, -DOWN),
                think: every(1, (e, a, v) => {
                    const ang = DOWN + sign * (0.4 + Math.sin(v * PI / 12) * 0.52);
                    fan(a.F, e.x, e.y, 2 + a.d, ang, 0.27, 2.79, 'kunai', sign > 0 ? 'magenta' : 'purple');
                }, { unit: 'half', start: 4, count: 24 }),
                drops: { power: 3, point: 2 }
            });
        }
    }],
    ['c', 4, 0, a => swoopFile(a, 'left', 6, 'blue', 2, escort('rice', 'blue', 2.95, false))],
    ['c', 7, 0, a => swoopFile(a, 'right', 6, 'red', 2, escort('rice', 'red', 2.95, false))],
    ['c', 10, 0, starBanks],
    ['c', 14, 0, a => swoopFile(a, 'right', 4, 'blue', 1, escort('rice', 'cyan', 2.85, false))],
    ['climax', 0, 0, a => rippleFile(a, 'left', 'blue', 5)],
    ['climax', 4, 0, a => rippleFile(a, 'right', 'red', 5)],
    ['climax', 8, 0, api => bigFairy(api, 'blue', M.enterStop(W / 2, -40, W / 2, 140, 50, 567, -DOWN),
        all(every(3, (e, a, v) => blossom(a, e, 6, DOWN - v * PI / 12, 3.25, 'white', 'blue', 'scale'),
                { start: 2, count: 7 }),
            every(4, (e, a, v) => lakeArc(e, a, v, true), { start: 4, count: 5 })))],
    ['climax', 13, 0, a => swoopFile(a, 'left', 5, 'red', 1, escort('rice', 'red', 2.75, false))],
    ['climax', 16, 0, starBanks],
    ['climax', 20, 0, a => {
        swoopFile(a, 'left', 6, 'blue', 1, escort('ball', 'blue', 3, false));
        swoopFile(a, 'right', 6, 'blue', 1, escort('ball', 'lightblue', 3, false));
    }],
    ['outro_loop', 0, 0, a => a.boss()]
];

// A curved rack of lanterns unfolds one pair at a time. Each opens into
// a dandelion on a beat, including when a player has destroyed its siblings.
function lanterns(b, a, v) {
    const half = a.d > 1 ? 3 : 2;
    const spread = 0.53;
    const base = DOWN + Math.sin(v * 1.31) * 0.18;
    for (let i = -half; i <= half; i++) {
        const flash = a.beat + 3 + Math.abs(i) * 0.5;
        const heading = base + spread * i;
        a.F.add({ x: b.x, y: b.y, ang: heading, spd: 5.2, accel: -0.086, minSpd: 0,
            type: 'orb', color: 'yellow', trail: true,
            update(o, c) {
                if (c.bp < flash) {
                    if (c.bp >= flash - 0.75) o.hint = heading;
                    return;
                }
                o.dead = true;
                const count = dv(c.d, 8, 11, 12, 14);
                ring(c.F, o.x, o.y, count, heading + (v % 2 ? PI / count : 0), 2.22, 'star', 'yellow', { delay: 5 });
                line(c.F, o.x, o.y, heading, 2, 2.91, 3.58, 'drop', 'white', { delay: 5 });
                c.sfx('tan2');
            } });
    }
    a.sfx('tan');
}

export const BOSSES = {
    ruri: {
        id: 'ruri',
        name: '星萤 露璃',
        midboss: [
            {
                kind: 'non', hp: 235, time: 18,
                init: b => bossMoveTo(b, W / 2, 150, 50),
                think: every(2, (b, a, v) => {
                    blossom(a, b, 5, DOWN + v * PI / 9, 2.97, 'white', 'blue');
                    if (v % 2) fan(a.F, b.x, b.y, 3 + a.d, a.aim(b.x, b.y), 0.56, 3.3, 'rice', 'yellow');
                }, { start: 2 })
            },
            {
                kind: 'spell', name: '星符「迷子的流星」', hp: 465, time: 24, bonus: 300000,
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
                    if (v % 4 === 0) fan(a.F, b.x, b.y, n, a.aim(b.x, b.y), 1.2, 2.6, 'ball', 'blue');
                    a.sfx('tan2');
                }, { start: 2 })
            }
        ],
        phases: [
            {
                kind: 'non', hp: 1500, time: 30,
                init: b => bossMoveTo(b, W / 2, 160, 50),
                think: all(
                    every(3, (b, a, v) => blossom(a, b, 6, DOWN + v * PI / 11, 3.12, 'yellow', 'lightblue'), { start: 4 }),
                    every(3, (b, a) => {
                        fanLines(a.F, b.x, b.y, 3, a.aim(b.x, b.y), 0.76, 1 + a.d, 2.4, 3.55, 'rice', 'blue');
                    }, { start: 5 }),
                    every(9, (b, a) => bossWander(b, a), { start: 9 })
                )
            },
            {
                kind: 'spell', name: '萤符「拾星提灯」', hp: 1900, time: 40, bonus: 1000000,
                init: b => bossMoveTo(b, W / 2, 140, 40),
                think: all(
                    every(6, lanterns, { start: 3 }),
                    every(6, (b, a) => {
                        fan(a.F, b.x, b.y, 3 + a.d * 2, a.aim(b.x, b.y), 0.67, 3.27, 'rice', 'cyan');
                    }, { start: 5 }),
                    every(12, (b, a) => bossWander(b, a, 62, [208, 392, 125, 160]), { start: 9 })
                )
            },
            {
                kind: 'non', hp: 1600, time: 30,
                init: b => bossMoveTo(b, W / 2, 170, 50),
                think: all(
                    every(1, (b, a, v) => {
                        if (v % 16 >= 12) return;
                        const n = 3 + a.d;
                        for (const sign of [-1, 1]) {
                            ring(a.F, b.x, b.y, n, DOWN + sign * (0.09 + v * 0.19), 2.6,
                                'scale', sign > 0 ? 'blue' : 'cyan');
                        }
                    }, { unit: 'half', start: 6 }),
                    every(8, (b, a) => {
                        fanLines(a.F, b.x, b.y, 3, a.aim(b.x, b.y), 0.68, 2 + a.d, 2.5, 3.85, 'rice', 'red');
                        a.sfx('tan');
                        bossWander(b, a);
                    }, { start: 9 })
                )
            },
            {
                kind: 'spell', name: '逆星「倒悬于湖面的流星雨」', hp: 2300, time: 45, bonus: 1200000,
                init: b => bossMoveTo(b, W / 2, 130, 50),
                think: all(
                    every(3, (b, a, v) => lakeArc(b, a, v, true), { start: 3 }),
                    every(3, (b, a, v) => {
                        const n = 7 + a.d * 2;
                        // The persistent rain falls THROUGH the reflection.
                        // A two-column opening travels with its luminous crest.
                        const gap = Math.round(n * (0.45 + 0.25 * Math.sin(v * PI / 6)));
                        for (let i = 0; i < n; i++) {
                            if (i === gap || i === gap + 1) continue;
                            const x = (i + 0.5) * W / n;
                            const ang = DOWN + 0.11 * Math.sin(v * PI / 6);
                            a.F.add({ x, y: -10, ang, spd: 3.73 + 0.33 * Math.cos(i * 0.75 + v * 0.5),
                                type: 'drop', color: i % 2 ? 'cyan' : 'lightblue', noSpawn: true });
                        }
                    }, { start: 4 }),
                    every(4, (b, a) => {
                        fan(a.F, b.x, b.y, 2 + a.d, a.aim(b.x, b.y), 0.86, 2.96, 'ball', 'blue');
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

function sideFairies(api, color, n, think, y0 = 110) {
    for (let i = 0; i < n; i++) {
        const left = i % 2 === 0;
        api.after(Math.floor(i / 2) * 0.5, () => fairy(api, color, M.line(left ? 0.15 : PI - 0.15, 2.6, left ? 0.004 : -0.004), think, { x: left ? -20 : W + 20, y: y0 + (i >> 1) * 26 }));
    }
}

function laneFairies(api, color, lanes, hold, think, y = 130) {
    lanes.forEach((lx, i) => api.after(i * 0.5, () => fairy(api, color, M.enterStop(W * lx, -30, W * lx, y + (i % 2) * 36, 40, hold, -DOWN), think)));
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
    for (let i = 0; i < 3; i++) {
        api.after(i * .5, () => {
            const x = side === 1 ? 84 + 50 * i : W - 84 - 50 * i;
            fairy(api, color, M.swoop(side, 43 + i * 6, 3.8), every(1, (e, a) => {
                fan(a.F, e.x, e.y, 3 + a.d, DOWN - side * .25, 1.12, 2.8 + .17 * i, type, ink);
                a.sfx('tan');
            }, { start: 1, count: 1 }), { x, y: -16, drops: { point: 2 } });
        });
    }
}

// ---------------------------------------------------------------------------
// Stage 2 — 魔法森林的七色天窗 (prism & mirrors)
// ---------------------------------------------------------------------------
const PRISM = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'magenta'];

// Each ray keeps its colour across the reflection. The leading tips and the
// red/violet edges have different speeds, producing an arched spectrum.
function refraction(e, a, angle, wait, count, spread, speed, type, flip = false) {
    const at = a.half / 2 + wait;
    a.F.add({ x: e.x, y: e.y, ang: angle, spd: 3.8, accel: -0.042, minSpd: 0.6,
        type: 'orb', color: 'white', trail: true,
        update(b, c) {
            if (c.bp < at) {
                if (c.bp > at - 0.67) b.hint = b.ang;
                return;
            }
            b.dead = true;
            c.fx('prism', { x: b.x, y: b.y });
            c.sfx('tan');
            for (let i = 0; i < count; i++) {
                const f = i / (count - 1);
                const ang = b.ang + spread * (f - 0.5);
                const color = PRISM[Math.round((flip ? 1 - f : f) * 6)];
                c.F.add({ x: b.x, y: b.y, ang, spd: speed * (0.85 + 0.21 * Math.sin(PI * f)),
                    type, color, delay: 6, trail: i === 0 || i === count - 1 });
            }
        } });
}

// Two independently destructible mirrors. Neither fires a second ghost
// volley from the other enemy's location.
function mirrorBanks(api, climax) {
    for (const sign of [-1, 1]) {
        const x = W / 2 + sign * 157;
        bigFairy(api, sign > 0 ? 'red' : 'blue', M.enterStop(x, -40, x, 146, 50, climax ? 492 : 365, -DOWN), all(
            every(1, (e, a, v) => {
                if (v % 16 >= 10) return;
                const angle = DOWN + sign * (0.29 + Math.cos(v * PI / 8) * 0.72);
                fan(a.F, e.x, e.y, dv(a.d, 1, 2, 2, 3), angle, 0.41, 2.81, 'scale', PRISM[Math.floor(v / 3) % 7],
                    { update: bounce(1) });
                if (v % 4 === 0) a.sfx('tan');
            }, { unit: 'half', start: 4, count: climax ? 36 : 24 }),
            every(4, (e, a, v) => {
                refraction(e, a, DOWN + sign * (v % 2 ? 0.39 : -0.28), 2, dv(a.d, 3, 5, 6, 7), 1.49, 3.36, 'rice', sign > 0);
            }, { start: 3, count: climax ? 5 : 3 })));
    }
}

function prismLanes(api, sign) {
    const lanes = [0.17, 0.39, 0.61, 0.83];
    laneFairies(api, sign > 0 ? 'red' : 'blue', sign > 0 ? lanes : lanes.reverse(), 248, every(3, (e, a, v) => {
        const dir = (e.x < W / 2 ? -1 : 1);
        refraction(e, a, DOWN + dir * (0.24 - v * 0.26), 2, dv(a.d, 3, 4, 5, 6), 1.12, 3, 'rice', dir < 0);
        a.sfx('tan');
    }, { start: 2, count: 3 }));
}

function foldedSpectrum(e, a, v) {
    for (const side of [-1, 1]) {
        const n = dv(a.d, 3, 4, 4, 5);
        const angle = DOWN + side * (0.2 + 0.84 * (0.5 + 0.5 * Math.cos(v * PI / 8)));
        for (let j = 0; j < n; j++) {
            a.F.add({ x: e.x, y: e.y, ang: angle + side * (j / (n - 1) - 0.5) * 0.36,
                spd: 2.52 + j * 0.19, type: 'kunai', color: PRISM[Math.round(j * 6 / (n - 1))] });
        }
    }
    if (v % 4 === 0) a.sfx('tan2');
}

const S2W = [
    ['a1', 0, 0, a => sideFairies(a, 'blue', 8, escort('ball', 'magenta', 2.81))],
    ['a1', 4, 0, a => prismLanes(a, 1)],
    ['a1', 8, 0, a => bigFairy(a, 'blue', M.enterStop(W / 2, -40, W / 2, 160, 50, 303, -DOWN),
        every(1, foldedSpectrum, { unit: 'half', start: 4, count: 20 }))],
    ['a1', 12, 0, a => {
        swoopFile(a, 'left', 5, 'blue', 1, escort('rice', 'cyan', 3));
        swoopFile(a, 'right', 5, 'red', 1, escort('rice', 'magenta', 3));
    }],
    ['a2', 0, 0, api => {
        for (const side of [-1, 1]) {
            const x = W / 2 + side * 140;
            api.spawn({ kind: 'orb', color: 'purple', hp: 60 + api.d * 10, x, y: -30,
                motion: M.enterStop(x + side * 40, -30, x, 150, 50, 401, -DOWN),
                think: every(1, (e, a, v) => {
                    const ang = DOWN + side * Math.sin(v * PI / 12) * 1.07;
                    fan(a.F, e.x, e.y, dv(a.d, 1, 2, 2, 3), ang, 0.32, 3.05, 'scale', PRISM[(v >> 2) % 7], { update: bounce() });
                }, { unit: 'half', start: 4, count: 26 }),
                drops: { power: 3, point: 3 }
            });
        }
    }],
    ['a2', 4, 0, a => sideFairies(a, 'green', 6, escort('drop', 'green', 3.12))],
    ['a2', 8, 0, a => prismLanes(a, -1)],
    ['a2', 12, 0, a => swoopFile(a, 'right', 7, 'red', 2, escort('ball', 'orange', 3.05))],
    ['b', 0, 0, a => sideFairies(a, 'red', 8, every(3, (e, c, v) => {
        const ang = c.aim(e.x, e.y);
        refraction(e, c, ang, 2, 2 + c.d, 0.73, 3.24, 'star', v > 0);
    }, { start: 1, count: 2 }))],
    ['b', 3, 0, a => swoopFile(a, 'left', 5, 'green', 2, escort('rice', 'lime', 2.99))],
    ['b', 6, 0, a => mirrorBanks(a, false)],
    ['b', 10, 0, a => swoopFile(a, 'right', 6, 'blue', 2, escort('rice', 'blue', 3.14))],
    ['b', 13, 0, a => sideFairies(a, 'red', 6, escort('kunai', 'magenta', 3.17))],
    ['midboss', 0, 0, a => a.midboss()],
    ['c', 0, 0, a => mirrorBanks(a, false)],
    ['c', 4, 0, a => prismLanes(a, -1)],
    ['c', 8, 0, a => bigFairy(a, 'red', M.enterStop(W / 2, -40, W / 2, 158, 50, 371, -DOWN),
        every(3, (e, c, v) => {
            const n = dv(c.d, 3, 3, 4, 5);
            for (let i = 0; i < n; i++) {
                refraction(e, c, DOWN + (i / (n - 1) - 0.5) * 2 + 0.2 * Math.sin(v), 2, 4, 0.9, 2.81, 'rice', i % 2);
            }
            c.sfx('tan2');
        }, { start: 2, count: 5 }))],
    ['c', 12, 0, a => sideFairies(a, 'blue', 8, escort('ball', 'blue', 3.14, false))],
    ['climax', 0, 0, a => prismLanes(a, 1)],
    ['climax', 4, 0, a => prismLanes(a, -1)],
    ['climax', 8, 0, a => mirrorBanks(a, true)],
    ['climax', 13, 0, a => sideFairies(a, 'green', 8, escort('rice', 'cyan', 3.2))],
    ['climax', 16, 0, a => bigFairy(a, 'blue', M.enterStop(W / 2, -40, W / 2, 150, 50, 330, -DOWN),
        every(1, foldedSpectrum, { unit: 'half', start: 4, count: 24 }))],
    ['climax', 20, 0, a => prismLanes(a, 1)],
    ['outro_loop', 0, 0, a => a.boss()]
];

BOSSES.ruriko = {
    id: 'ruriko', name: '宵镜 琉璃子',
    midboss: [
        { kind: 'non', hp: 410, time: 18, init: b => bossMoveTo(b, W / 2, 150, 50),
            think: every(1, (b, a, v) => {
                if (v % 16 < 8 + a.d) foldedSpectrum(b, a, v);
            }, { unit: 'half', start: 4 }) },
        { kind: 'spell', name: '镜符「七色的迷宫」', hp: 675, time: 26, bonus: 400000,
            init: b => bossMoveTo(b, W / 2, 140, 40),
            think: every(2, (b, a, v) => {
                const n = 3 + a.d;
                for (const dir of [-1, 1]) {
                    const angle = DOWN + dir * (0.73 + Math.sin(v * PI / 6) * 0.47);
                    fan(a.F, b.x, b.y, n, angle, 0.62, 3.01, 'ball', PRISM[v % 7], { update: bounce() });
                }
                if (v % 3 === 0) refraction(b, a, a.aim(b.x, b.y), 2, 6 + a.d, 1.29, 3.25, 'scale');
                a.sfx('tan2');
            }, { start: 2 }) }
    ],
    phases: [
        { kind: 'non', hp: 1900, time: 30, init: b => bossMoveTo(b, W / 2, 160, 50),
            think: all(
                every(1, (b, a, v) => {
                    if (v % 16 < 8) foldedSpectrum(b, a, v);
                }, { unit: 'half', start: 8 }),
                every(4, (b, a) => {
                    fanLines(a.F, b.x, b.y, 3, a.aim(b.x, b.y), 0.61, 1 + a.d, 2.74, 3.77, 'rice', 'white');
                }, { start: 6 }),
                every(8, (b, a) => bossWander(b, a, 62, [185, 415, 120, 185]), { start: 10 })) },
        { kind: 'spell', name: '万华「四十九色的天窗」', hp: 2400, time: 42, bonus: 1400000,
            init: b => bossMoveTo(b, W / 2, 169, 40),
            think: every(2, (b, a, v) => {
                // Seven panes fan out from a rotating heptagon. Each pane
                // refracts into the complete rainbow, exactly 7 × 7 shots.
                if (!a.d && v % 4 === 3) return;
                for (let i = 0; i < 7; i++) {
                    const ang = DOWN + TAU * i / 7 + v * PI / 14;
                    refraction(b, a, ang, 2.5, 7, 1.08 + a.d * 0.24, 2.46 + a.d * 0.26, 'rice', v % 2);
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
                    }
                }, { unit: 'half', start: 6 }),
                every(3, (b, a) => refraction(b, a, a.aim(b.x, b.y), 2, 7, 0.82, 3.68, 'star'), { start: 4 })) },
        { kind: 'spell', name: '光符「无尽回廊的倒影」', hp: 2700, time: 48, bonus: 1600000,
            init: b => bossMoveTo(b, W / 2, 130, 50),
            think: all(
                every(1, (b, a, v) => {
                    if (v % 16 >= 8) return;
                    for (const side of [-1, 1]) {
                        const ang = DOWN + side * (1.07 + 0.22 * Math.cos(v * PI / 8));
                        fan(a.F, b.x, b.y, 1 + a.d, ang, 0.27, 3.46, 'kunai', PRISM[(v >> 2) % 7],
                            { update: bounce(2), trail: true });
                    }
                    if (v % 4 === 0) a.sfx('tan');
                }, { unit: 'half', start: 6 }),
                every(4, (b, a, v) => {
                    for (const side of [-1, 1]) {
                        refraction(b, a, DOWN + side * (0.31 + v % 2 * 0.22), 3, 5, 1.52, 2.89, 'drop', side < 0);
                    }
                }, { start: 6 })) }
    ]
};

// ---------------------------------------------------------------------------
// Stage 3 — 观星之塔 (clockwork: stop, tick, turn)
// ---------------------------------------------------------------------------
// The tower and the shots share a rest, even if the firing fairy is defeated.
function clockVolley(a, speed, accel, rest = 0.75) {
    a.after(2, () => a.fx('freeze'));
    a.after(2 + rest, () => a.fx('tick'));
    return stopAndAim(a.beat + 2, rest, speed, accel);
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
    a.sfx('tan2');
}

function pendulumFile(api, sign) {
    const x = W / 2 + sign * 145;
    bigFairy(api, sign > 0 ? 'red' : 'blue', M.enterStop(x, -40, x, 146, 50, 354, -DOWN),
        every(1, (e, a, v) => {
            const ang = DOWN + sign * (0.67 * Math.sin(v * PI / 8) + 0.21);
            fan(a.F, e.x, e.y, 2 + a.d, ang, 0.33, 2.93, 'knife', sign > 0 ? 'yellow' : 'blue');
            if (v % 4 === 0) a.sfx('tan');
        }, { unit: 'half', start: 4, count: 25 }));
}

function clockLanes(a, color) {
    laneFairies(a, color, [0.19, 0.39, 0.61, 0.81], 272, every(2, (e, c) => {
        fan(c.F, e.x, e.y, 4 + c.d, c.aim(e.x, e.y), 1.65, 3.87, 'kunai', color,
            { accel: -0.042, minSpd: 0, update: clockVolley(c, 3.58 + 0.16 * c.d, 0.09) });
        c.sfx('tan');
    }, { start: 2, count: 3 }));
}

// Bells on opposite balconies answer a beat apart. Their fans point
// inward, so the gear patterns still need dodging below the clock face.
function bells(a) {
    for (const sign of [-1, 1]) {
        const x = W / 2 + sign * 201;
        fairy(a, 'yellow', M.enterStop(x, -25, x, 105, 36, 159, -DOWN), every(2, (e, api, v) => {
            const ang = DOWN + sign * (.42 - .14 * v);
            fan(api.F, e.x, e.y, dv(api.d, 3, 5, 6, 8), ang, 1.17, 3.26, 'ball', 'yellow');
            api.sfx('tan');
        }, { start: sign < 0 ? 2 : 3, count: 3 }));
    }
}

const S3W = [
    // The first stop is part of the score even if the central fairy dies.
    // Two flanking arcs answer the central ring on the next beat.
    ['a1', 0, 0, api => {
        const firstStop = api.anchor + 5;
        api.after(5, () => api.fx('freeze'));
        api.after(5.75, () => api.fx('tick'));
        for (const sign of [-1, 0, 1]) {
            const x = W / 2 + sign * 162;
            const spawn = sign ? fairy : bigFairy;
            spawn(api, sign ? 'yellow' : 'blue', M.enterStop(x, -30, x, sign ? 125 : 163, 40, 267, -DOWN),
                every(2, (e, a, v) => {
                    const n = dv(a.d, 8, 10, 12, 14);
                    if (sign) {
                        fan(a.F, x, e.y, n / 2, DOWN + sign * (0.45 - v * 0.32), 1.38, 2.84, 'rice', 'yellow');
                    } else {
                        const speed = 3.58 + a.d * 0.2;
                        const update = v ? clockVolley(a, speed, 0.083) : stopAndAim(firstStop, 0.75, speed, 0.083);
                        ring(a.F, x, e.y, n, DOWN + v * PI / n, 3.48, 'knife', 'yellow', { update });
                    }
                    a.sfx('tan2');
                }, { start: sign ? 3 : 2, count: 4 }));
        }
    }],
    ['a1', 4, 0, a => sideFairies(a, 'blue', 10, escort('ball', 'blue', 3))],
    ['a1', 6, 0, bells],
    ['a1', 7, 0, a => swoopFile(a, 'left', 6, 'red', 2, escort('knife', 'red', 3.03))],
    ['a1', 10, 0, a => bigFairy(a, 'red', M.enterStop(W / 2, -40, W / 2, 160, 50, 398, -DOWN),
        all(every(1, escapement, { start: 2, count: 13 }), every(4, minuteHand, { start: 3, count: 3 })))],
    ['a1', 14, 0, a => swoopFile(a, 'right', 5, 'blue', 1, escort('drop', 'blue', 3.11))],
    ['a2', 0, 0, api => {
        for (const sign of [-1, 1]) {
            const x = W / 2 + sign * 130;
            api.spawn({ kind: 'orb', color: 'red', hp: 60, x, y: -30,
                motion: M.enterStop(x + sign * 70, -30, x, 140, 50, 379, -DOWN),
                think: every(1, (e, a, v) => {
                    const ang = v * PI / 12 * sign + DOWN;
                    ring(a.F, e.x, e.y, 4 + a.d, ang, 3.2, 'knife', 'yellow');
                    ring(a.F, e.x, e.y, 4, ang, 2.41, 'rice', 'white');
                }, { start: 2, count: 16 }),
                drops: { power: 3, point: 3 }
            });
        }
    }],
    ['a2', 2, 0, bells],
    ['a2', 4, 0, a => sideFairies(a, 'red', 8, escort('ball', 'red', 3.26))],
    ['a2', 8, 0, a => clockLanes(a, 'blue')],
    ['a2', 12, 0, a => pendulumFile(a, 1)],
    ['a2', 13, 0, bells],
    ['b', 0, 0, a => {
        swoopFile(a, 'left', 6, 'yellow', 1, escort('rice', 'yellow', 3.2));
        swoopFile(a, 'right', 6, 'yellow', 1, escort('rice', 'yellow', 3.2));
    }],
    ['b', 3, 0, a => clockLanes(a, 'red')],
    ['b', 7, 0, a => { pendulumFile(a, -1); pendulumFile(a, 1); }],
    ['b', 11, 0, a => sideFairies(a, 'blue', 10, escort('kunai', 'blue', 3.11))],
    ['b', 13, 0, a => swoopFile(a, 'right', 6, 'red', 1, escort('rice', 'red', 3.35))],
    ['midboss', 0, 0, a => a.midboss()],
    ['c', 0, 0, a => sideFairies(a, 'red', 10, every(2, (e, c) => {
        line(c.F, e.x, e.y, c.aim(e.x, e.y), 4 + c.d, 2.43, 4.64, 'rice', 'red');
        c.sfx('tan');
    }, { start: 1, count: 2 }))],
    ['c', 3, 0, a => pendulumFile(a, -1)],
    ['c', 4, 0, a => swoopFile(a, 'right', 5, 'yellow', 1, escort('knife', 'yellow', 3.27))],
    ['c', 6, 0, a => clockLanes(a, 'yellow')],
    ['c', 10, 0, a => laneFairies(a, 'blue', [0.25, 0.75], 308, all(
        every(2, escapement, { start: 2, count: 6 }), every(4, minuteHand, { start: 3, count: 3 })))],
    ['c', 12, 0, bells],
    ['c', 14, 0, a => sideFairies(a, 'red', 6, escort('rice', 'red', 3.2))],
    ['climax', 0, 0, a => bigFairy(a, 'red', M.enterStop(W / 2, -40, W / 2, 160, 50, 458, -DOWN), all(
        every(1, escapement, { start: 2, count: 17 }),
        every(4, (e, c) => {
            fanLines(c.F, e.x, e.y, 3, c.aim(e.x, e.y), 0.59, 3 + c.d, 2.4, 4.41, 'rice', 'red');
        }, { start: 3, count: 4 })))],
    ['climax', 5, 0, a => clockLanes(a, 'blue')],
    ['climax', 9, 0, a => { pendulumFile(a, -1); pendulumFile(a, 1); }],
    ['climax', 13, 0, a => clockLanes(a, 'red')],
    ['climax', 17, 0, a => laneFairies(a, 'yellow', [0.21, 0.5, 0.79], 254, every(3, escapement, { start: 2, count: 4 }))],
    ['climax', 19, 0, bells],
    ['climax', 21, 0, a => sideFairies(a, 'yellow', 10, escort('ball', 'yellow', 3.2))],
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
    a.sfx('tan');
}

BOSSES.souma = {
    id: 'souma', name: '刻轮 苍真',
    midboss: [
        { kind: 'non', hp: 665, time: 20, init: b => bossMoveTo(b, W / 2, 150, 50),
            think: all(every(1, escapement, { start: 2 }), every(2, minuteHand, { start: 3 }),
                every(4, (b, a) => answer(b, a, 'ball', 'blue'), { start: 2 })) },
        { kind: 'spell', name: '机符「校准的齿轮」', hp: 940, time: 26, bonus: 500000,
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
                    a.sfx('tan');
                }, { start: 4 }),
                every(2, (b, a) => {
                    fan(a.F, b.x, b.y, 7 + a.d * 2, DOWN, 2.04, 2.62, 'ball', 'blue');
                    a.fx('tick');
                }, { start: 7 }),
                every(6, (b, a) => bossWander(b, a), { start: 8 })) },
        { kind: 'spell', name: '浑天「十二宫的岁差」', hp: 2500, time: 44, bonus: 1500000,
            init: b => bossMoveTo(b, W / 2, 150, 40),
            think: all(
                every(1, (b, a, v) => {
                    const sign = v % 12 < 6 ? 1 : -1;
                    for (let k = 0; k < 12; k++) {
                        const cardinal = k % 3 === 0;
                        const ang = TAU * k / 12 + v * PI / 36;
                        a.F.add({ x: b.x + 43 * Math.cos(ang), y: b.y + 43 * Math.sin(ang), ang, spd: 0, delay: 0,
                            type: cardinal ? 'knife' : 'rice', color: cardinal ? 'yellow' : 'cyan',
                            update: orbitThen(b.x, b.y, 0.024 * sign, 1.24, a.beat + 3.5,
                                (cardinal ? 3.06 : 2.39) + a.d * 0.14, !k && 'tick') });
                    }
                    a.sfx('tan2');
                }, { start: 3 }),
                every(3, (b, a) => {
                    fan(a.F, b.x, b.y, 3 + a.d, a.aim(b.x, b.y), 0.76, 3.06, 'orb', 'red', { trail: true });
                }, { start: 6 }),
                every(2, minuteHand, { start: 4 })) },
        { kind: 'non', hp: 2100, time: 30, init: b => bossMoveTo(b, W / 2, 170, 50),
            think: all(
                every(1, (b, a, v) => {
                    if (v % 16 >= 13) return;
                    const ang = v * PI / 16;
                    for (let i = 0; i < 4; i++) {
                        line(a.F, b.x, b.y, ang + i * DOWN, 3, 2.35, 3.55, 'knife', 'blue');
                    }
                }, { unit: 'half', start: 6 }),
                every(2, (b, a) => {
                    fanLines(a.F, b.x, b.y, 3, a.aim(b.x, b.y), .49, 2 + a.d, 2.68, 4.46, 'rice', 'yellow');
                    a.sfx('tan');
                }, { start: 4 })) },
        { kind: 'spell', name: '时符「停摆的星历」', hp: 2800, time: 48, bonus: 1800000,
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
const SIDES = [-1, 1];
function solo(a, x, color, beats, think, y = 154) {
    const hold = Math.ceil(a.framesPerBeat * beats);
    return bigFairy(a, color, M.enterStop(x, -44, x, y, 42, hold, -DOWN), think, { x, y: -44 });
}

// Pairs cross in high arcs. Each has a short firing window in the upper
// third; a wounded fairy can pass through the formation without sniping
// the player on its way out.
function flight(a, colors, type, count = 4, side = 0) {
    for (let i = 0; i < count; i++) {
        a.after(2 * i, () => {
            for (const s of SIDES) {
                if (side && side !== s) continue;
                const ink = colors[s > 0 ? 1 : 0];
                const art = ['purple', 'cyan', 'lightblue'].includes(ink) ? 'blue' : ink;
                const x = W / 2 + s * (223 - i * 19);
                fairy(
                    a,
                    art,
                    M.swoop(-s, 44 + i * 4, 3.2),
                    every(
                        3,
                        (e, api, v) => {
                            const aim = v ? api.aim(e.x, e.y) : DOWN + s * (0.22 + 0.065 * i);
                            const ways = dv(api.d, 3, 5, 6, 7);
                            fan(api.F, e.x, e.y, ways, aim, v ? 0.72 : 1.32, 2.8 + 0.17 * api.d, type, ink);
                            if (!v) api.F.add({ x: e.x, y: e.y, ang: aim, spd: 2.22, type: 'ball', color: 'white' });
                            api.sfx('tan');
                        },
                        { start: 2, count: 2 }
                    ),
                    { x, y: -20 }
                );
            }
        });
    }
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

// Shuttle enters behind a gliding bird. The missing stitches are real lanes,
// and the entire row turns down together as the lead feather clears centre.
function weft(a, y, dir, color, shift = 0) {
    const speed = 3.04,
        x = dir > 0 ? -12 : W + 12;
    const edge = dir > 0 ? 0 : PI;
    const wait = 1.5;
    const step = dv(a.d, 0.75, 0.5, 0.4375, 0.375);
    const spacing = speed * step * a.framesPerBeat;
    const count = Math.floor(424 / spacing);
    const opening = Math.floor(count / 2) + shift;
    const dropBeat = a.anchor + wait + 7;
    a.F.cue(x + dir * 16, y, edge, color, Math.ceil(wait * a.framesPerBeat), 235);
    a.after(wait, () => {
        a.fx('magpie', { dir, screenY: y, speed });
        a.sfx('tan');
        for (let i = 0; i <= count; i++) {
            if (i === opening || (a.d === 0 && i === opening + 1)) continue;
            const target = DOWN + dir * (0.12 + (i - opening) * 0.013);
            a.after(i * step, () =>
                a.F.add({
                    x,
                    y: y + 6 * Math.sin(i * 0.83),
                    ang: edge,
                    spd: speed,
                    type: i === 0 ? 'kunai' : 'rice',
                    color,
                    noSpawn: true,
                    update(b, c) {
                        const left = dropBeat - c.bp;
                        if (left > 0) {
                            if (left < 1) b.hint = target;
                            return;
                        }
                        b.ang = target;
                        b.hint = null;
                        b.spd = 0.55;
                        b.accel = 0.061;
                        b.maxSpd = 2.88 + 0.18 * a.d;
                        b.update = null;
                    }
                })
            );
        }
    });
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

function warp(a, v) {
    const n = 6 + a.d;
    for (let i = 0; i < n; i++) {
        if (i === 1 + ((Math.floor(v / 8) * 2) % (n - 2))) continue;
        const x = ((i + 0.5) * W) / n + 21 * Math.sin((v * PI) / 8 + i * 0.65);
        a.F.add({
            x,
            y: -9,
            ang: DOWN,
            spd: 2.68 + a.d * 0.14,
            type: v % 4 ? 'rice' : 'star',
            color: v % 4 ? 'cyan' : 'white',
            noSpawn: true
        });
    }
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
    laneFairies(
        a,
        'blue',
        [0.22, 0.5, 0.78],
        247,
        every(
            3,
            (e, api, v) => {
                fan(api.F, e.x, e.y, 3 + api.d, DOWN + 0.26 * Math.sin(v * 1.35), 1.03, 3.05, 'amulet', 'white');
                api.sfx('tan');
            },
            { start: 2, count: 3 }
        ),
        97
    );
}

function ribbonFairy(a, beats) {
    solo(
        a,
        W / 2,
        'red',
        beats,
        all(
            every(1, (e, api, v) => ribbons(e, api, v, api.d ? 2 : 1), { unit: 'half', start: 4, count: 2 * beats - 4 }),
            every(4, (e, api) => answer(e, api, 'star', 'white'), { start: 3 })
        )
    );
}

const S4W = [
    ['intro', 5, 0, (a) => flight(a, ['red', 'cyan'], 'rice', 2)],
    ['a1', 0, 0, (a) => flight(a, ['red', 'cyan'], 'kunai')],
    ['a1', 4, 0, (a) => loom(a)],
    ['a1', 9, 0, (a) => ribbonFairy(a, 16)],
    ['a1', 10, 0, (a) => { if (a.d) pick(a, 0); }],
    ['a1', 13, 0, (a) => flight(a, ['cyan', 'red'], 'ball', 3)],
    ['a2', 0, 0, (a) => ribbonFairy(a, 21)],
    ['a2', 3, 0, (a) => pick(a, 1)],
    ['a2', 6, 0, (a) => flight(a, ['cyan', 'red'], 'rice', 5)],
    ['a2', 10, 0, (a) => loom(a, 3)],
    [
        'b',
        0,
        0,
        (a) => {
            laneFairies(
                a,
                'red',
                [0.16, 0.5, 0.84],
                280,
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
                    a,
                    W / 2 + s * 142,
                    s < 0 ? 'red' : 'blue',
                    18,
                    every(1, (e, api, v) => ribbons(e, api, v + (s < 0 ? 0 : 12), 1), { unit: 'half', start: 4, count: 30 })
                );
        }
    ],
    ['midboss', 0, 0, (a) => a.midboss()],
    ['c', 0, 0, (a) => flight(a, ['cyan', 'red'], 'kunai', 5)],
    ['c', 4, 0, (a) => loom(a, 4)],
    ['c', 9, 0, (a) => ribbonFairy(a, 17)],
    ['c', 10, 0, (a) => {
        for (let i = 0; i < (a.d ? 4 : 2); i++) a.after(i * 3, () => pick(a, i + 1));
    }],
    ['c', 13, 0, (a) => flight(a, ['red', 'cyan'], 'star', 3)],
    ['climax', 0, 0, (a) => flight(a, ['red', 'cyan'], 'rice', 5, -1)],
    ['climax', 3, 0, (a) => flight(a, ['red', 'cyan'], 'rice', 5, 1)],
    ['climax', 3, 2, (a) => { for (let i = 0; i < 9; i++) a.after(i, () => warp(a, i)); }],
    ['climax', 6, 0, (a) => loom(a, 2)],
    ['climax', 11, 0, (a) => solo(a, W / 2, 'red', 27, all(
        every(1, bridge, { unit: 'half', start: 4, count: 47 }),
        every(4, stitch, { start: 3, count: 6 })))],
    ['climax', 13, 0, (a) => { for (let i = 0; i < 5; i++) a.after(i * 3, () => pick(a, i)); }],
    ['climax', 18, 0, (a) => loom(a, 5)],
    ['climax', 21, 0, (a) => flight(a, ['red', 'cyan'], 'star', 3)],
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
    for (const s of SIDES)
        for (let j = 0; j < n; j++) {
            const width = 186 - j * 38;
            const target = DOWN + s * (0.255 + 0.21 * j + 0.092 * Math.cos((v * PI) / 6));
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
                    const f = Math.min(1, b.age / (b.age + Math.max(0, release - c.bp) * a.framesPerBeat));
                    b.x = x + s * (width * Math.sin(PI * f) - 13 * f);
                    b.y = y + (186 + j * 39) * f;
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
            }, { unit: 'half', start: 4 })
        },
        {
            kind: 'spell',
            name: '织符「经纬的星丝」',
            hp: 1400,
            time: 28,
            bonus: 600000,
            init: (b) => bossMoveTo(b, 300, 140, 40),
            think: all(
                every(1, (b, a, v) => warp(a, v), { start: 3 }),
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
                every(4, (b, a) => answer(b, a, 'orb', 'white', 0.83), { start: 4 }),
                every(6, (b, a, v) => pick(a, v), { start: 6 })
            )
        },
        {
            kind: 'spell',
            name: '星织「银河的经线」',
            hp: 2800,
            time: 46,
            bonus: 1800000,
            init: (b) => bossMoveTo(b, 300, 130),
            think: all(
                every(1, (b, a, v) => {
                    if (v % 8 < (a.d ? 7 : 6)) warp(a, v);
                }, { unit: 'half', start: 6 }),
                every(4, (b, a, v) => pick(a, v), { start: 3 }),
                every(4, (b, a) => answer(b, a, 'star', 'yellow', 0.68), { start: 5 })
            )
        },
        {
            kind: 'spell',
            name: '天河「莫把今宵织尽」',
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
// A quick initial expansion keeps neighbouring beads clear of the caster.
// Successive layers spiral in opposite senses and escape on a known beat.
function unfurl(cx, cy, spin, growth, release, outSpeed, signal) {
    return (b, c) => {
        if (b.age === 1) b.data = { phase: b.ang };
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
                    spin,
                    1.48 - j * 0.34,
                    a.beat + 4 + j * 0.5,
                    2.4 + 0.12 * a.d + j * 0.28,
                    i === 0 && !j && 'slingshot'
                )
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
        n = dv(a.d, 5, 7, 9, 11);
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
                    const f = Math.min(1, b.age / span);
                    b.x = x + s * (width * Math.sin(f * PI) - (13 + 15 * k) * f) + delta * f;
                    b.y = y + height * f;
                    b.ang = Math.atan2(height, s * width * PI * Math.cos(f * PI) + delta);
                    if (f < 1) return;
                    b.ang = target;
                    b.spd = 2.82 + 0.17 * a.d;
                    b.update = null;
                    if (s === 1 && i === 0) c.fx('slingshot');
                }
            });
        }
    a.sfx('tan');
}

// Scalloped crescent, with the brighter leading edge on the sunlit side.
// Two successive crescents alternate orientation instead of random angles.
function crescent(e, a, v) {
    const n = dv(a.d, 11, 15, 19, 23);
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
    a.sfx('tan');
}

// The shadow sweeps through a low, scalloped arc from one limb to the
// other. Its missing segment moves by one ray with each new pair of beats.
function penumbra(e, a, v) {
    const n = dv(a.d, 9, 12, 14, 16);
    const gap = Math.round((n - 1) * (.5 + .29 * Math.sin(v * PI / 5)));
    for (let i = 0; i < n; i++) {
        if (i === gap || (a.d === 0 && i === gap + 1)) continue;
        const arc = i / (n - 1) - .5;
        a.F.add({ x: e.x, y: e.y, ang: DOWN + arc * 1.53, spd: 2.96 + .46 * Math.cos(arc * TAU),
            type: i % 3 === 0 ? 'ball' : 'rice', color: v % 2 ? 'yellow' : 'purple' });
    }
    a.sfx('tan');
}

function sunPair(a, beats, arcing = false) {
    for (const s of SIDES)
        solo(
            a,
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
    solo(a, W / 2, 'blue', beats, every(1, lens, { start: 2, count: beats - 2 }));
}

function coronaFairy(a, beats) {
    solo(
        a,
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
    ['intro', 3, 0, (a) => flight(a, ['purple', 'yellow'], 'ball', 2)],
    ['a1', 0, 0, (a) => flight(a, ['yellow', 'purple'], 'scale')],
    ['a1', 4, 0, (a) => sunPair(a, 14, true)],
    ['a1', 6, 0, (a) => flight(a, ['yellow', 'purple'], 'rice', 2)],
    ['a1', 9, 0, (a) => coronaFairy(a, 19)],
    ['a1', 14, 0, (a) => flight(a, ['purple', 'yellow'], 'rice', 3)],
    ['a2', 1, 0, (a) => lensFairy(a, 18)],
    ['a2', 6, 0, (a) => sunPair(a, 19)],
    ['a2', 8, 0, (a) => flight(a, ['purple', 'yellow'], 'star', 3)],
    ['a2', 12, 0, (a) => flight(a, ['purple', 'yellow'], 'kunai', 5)],
    [
        'b',
        0,
        0,
        (a) =>
            laneFairies(
                a,
                'red',
                [0.17, 0.5, 0.83],
                264,
                every(3, (e, api) => answer(e, api, 'knife', 'yellow'), { start: 2, count: 4 })
            )
    ],
    ['b', 4, 0, (a) => sunPair(a, 14, true)],
    ['b', 9, 0, (a) => lensFairy(a, 18)],
    ['midboss', 0, 0, (a) => a.midboss()],
    ['c', 0, 0, (a) => flight(a, ['purple', 'yellow'], 'ball', 5)],
    ['c', 4, 0, (a) => lensFairy(a, 13)],
    ['c', 8, 0, (a) => coronaFairy(a, 18)],
    ['c', 13, 0, (a) => flight(a, ['yellow', 'purple'], 'scale', 4)],
    ['c', 16, 0, (a) => sunPair(a, 17)],
    ['c', 18, 0, (a) => flight(a, ['yellow', 'purple'], 'scale', 3)],
    ['c', 21, 0, (a) => flight(a, ['purple', 'yellow'], 'rice', 3)],
    ['climax', 0, 0, (a) => sunPair(a, 14, true)],
    ['climax', 4, 0, (a) => lensFairy(a, 14)],
    ['climax', 8, 0, (a) => sunPair(a, 12)],
    ['climax', 9, 0, (a) => flight(a, ['yellow', 'purple'], 'scale', 4)],
    [
        'climax',
        12,
        0,
        (a) => {
            a.fx('totality');
            coronaFairy(a, 21);
        }
    ],
    ['climax', 18, 0, (a) => flight(a, ['purple', 'yellow'], 'knife', 6)],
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
            hp: 1500,
            time: 28,
            bonus: 700000,
            init: (b, a) => {
                bossMoveTo(b, 300, 150, 40);
                a.fx('totality');
            },
            think: all(
                every(1, (b, a, v) => corona(b, a, v), { start: 3 }),
                every(4, crescent, { start: 3 }),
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
                every(4, (b, a) => answer(b, a, 'kunai', 'cyan'), { start: 5 }),
                every(8, (b, a) => bossWander(b, a, 57, [174, 426, 132, 180]), { start: 8 })
            )
        },
        {
            kind: 'spell',
            name: '暗星「引力透镜」',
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
                        if (!(v % 4)) a.sfx('tan');
                    },
                    { unit: 'half', start: 6 }
                ),
                every(4, (b, a) => answer(b, a, 'rice', 'white'), { start: 4 }),
                every(4, penumbra, { start: 6 })
            )
        },
        {
            kind: 'spell',
            name: '日蚀「贝利珠」',
            hp: 3000,
            time: 48,
            bonus: 2000000,
            init: (b, a) => {
                bossMoveTo(b, 300, 159);
                a.fx('totality');
            },
            think: all(
                every(1, (b, a, v) => corona(b, a, v, v % 4 === 0 ? 2 : 1), { start: 3 }),
                every(2, penumbra, { start: 4 }),
                every(3, crescent, { start: 3 }),
                every(3, (b, a) => answer(b, a, 'knife', 'yellow', 0.68), { start: 4 })
            )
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
    a.sfx('tan');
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

function starFairy(a, beats, points = 6) {
    solo(
        a,
        W / 2,
        'blue',
        beats,
        all(every(2, (e, api, v) => asterism(e, api, v, points), { start: 2, count: Math.floor(beats / 2) }),
            every(4, descant, { start: 3 })),
        163
    );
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
}

function canon(a, beats) {
    for (const s of SIDES) {
        const x = W / 2 + s * 149;
        a.spawn({
            kind: 'orb',
            color: s < 0 ? 'blue' : 'red',
            x,
            y: -28,
            hp: 108,
            motion: M.enterStop(x, -28, x, 151, 46, beats * a.framesPerBeat, -DOWN),
            think: every(
                1,
                (e, api, v) => {
                    const k = v % 12;
                    if (s > 0) strikeHouse(api, k);
                    const ang = DOWN + s * (0.58 * Math.sin((k * TAU) / 12) - 0.21);
                    fan(api.F, e.x, e.y, 3 + api.d, ang, 0.56, 3.24, v % 3 ? 'scale' : 'star', ZODIAC[(k + (s < 0 ? 6 : 0)) % 12]);
                },
                { unit: 'half', start: 5, count: beats * 2 - 4 }
            ),
            drops: { power: 3, point: 3 }
        });
    }
}

// One pair of opposed stars strikes at a time; each grows out of the
// centre and runs along a short circular arc before joining the fan.
function zodiac(e, a, v) {
    const k = v % 12;
    strikeHouse(a, k);
    const x = e.x,
        y = e.y;
    const axis = (k * TAU) / 12 - DOWN;
    for (const s of SIDES) {
        const angle = axis + (s < 0 ? PI : 0);
        const count = 3 + a.d;
        const target = DOWN + 0.53 * Math.cos(angle) + Math.sin(v * 0.12) * 0.17;
        const span = 2 * a.framesPerBeat;
        for (let j = 0; j < count; j++) {
            const offset = j / (count - 1) - 0.5;
            const end = target + offset * 1.14;
            a.F.add({
                x,
                y,
                ang: angle,
                spd: 0,
                type: j === 0 ? 'starL' : 'star',
                color: ZODIAC[(k + (s < 0 ? 6 : 0)) % 12],
                trail: j === 0,
                scale: j === 0 ? 0.73 : 0.94,
                update(b) {
                    const t = Math.min(1, b.age / span);
                    const heading = angle + (t - 1) * 0.84 + offset * 0.57;
                    const r = t * (1.48 - 0.48 * t) * (116 + offset * 25);
                    b.x = x + Math.cos(heading) * r;
                    b.y = y + Math.sin(heading) * r;
                    if (t > 0.58) b.hint = end;
                    if (t < 1) return;
                    b.hint = null;
                    b.ang = end;
                    b.spd = 1.5;
                    b.accel = 0.05;
                    b.maxSpd = 2.84 + 0.16 * a.d;
                    b.update = null;
                }
            });
        }
    }
}

// North star surrounded by a rotating six-spoked crown. All points on a
// spoke share an angular velocity and separate at the same instant.
function pole(e, a, v) {
    const n = 3 + a.d;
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
                update: unfurl(e.x, e.y, speed, 0.54 + (1.02 * j) / n, a.beat + 5, 2.02 + (1.11 * j) / n)
            });
        }
    strikeHouse(a, v * 2);
}

function answerChoir(a, beats) {
    solo(a, W / 2, 'blue', beats, every(1, chord, { start: 2, count: beats - 2 }));
}

const S6W = [
    ['intro', 5, 0, (a) => flight(a, ['yellow', 'cyan'], 'star', 3)],
    ['a1', 0, 0, (a) => answerChoir(a, 14)],
    ['a1', 4, 0, (a) => flight(a, ['cyan', 'yellow'], 'kunai', 5)],
    ['a1', 8, 0, (a) => starFairy(a, 17)],
    ['a1', 13, 0, (a) => flight(a, ['yellow', 'cyan'], 'scale', 3)],
    ['a2', 0, 0, (a) => canon(a, 18)],
    ['a2', 5, 0, (a) => starFairy(a, 13, 5)],
    ['a2', 9, 0, (a) => canon(a, 19)],
    ['a2', 14, 0, (a) => flight(a, ['cyan', 'yellow'], 'ball', 3)],
    ['b', 1, 0, (a) => answerChoir(a, 16)],
    ['b', 4, 0, (a) => { for (let i = 0; i < 6; i++) a.after(i * 2, () => starfall(a, i)); }],
    ['b', 6, 0, (a) => solo(a, 300, 'red', 19, every(1, zodiac, { unit: 'half', start: 5, count: 32 }))],
    ['b', 8, 0, (a) => flight(a, ['yellow', 'cyan'], 'rice', 4)],
    ['b', 12, 0, (a) => flight(a, ['yellow', 'cyan'], 'star', 3)],
    ['midboss', 0, 0, (a) => a.midboss()],
    ['c', 0, 0, (a) => flight(a, ['yellow', 'cyan'], 'rice', 5)],
    ['c', 4, 0, (a) => canon(a, 14)],
    ['c', 8, 0, (a) => solo(a, 300, 'blue', 18, all(
        every(2, pole, { start: 2, count: 8 }), every(4, descant, { start: 3 })))],
    ['c', 11, 0, (a) => flight(a, ['cyan', 'yellow'], 'knife', 6)],
    ['c', 16, 0, (a) => solo(a, 300, 'blue', 16, every(1, zodiac, { unit: 'half', start: 4, count: 24 }))],
    ['c', 20, 0, (a) => answerChoir(a, 12)],
    ['climax', 0, 0, (a) => canon(a, 14)],
    ['climax', 4, 0, (a) => starFairy(a, 14, 5)],
    ['climax', 8, 0, (a) => answerChoir(a, 14)],
    ['climax', 10, 0, (a) => { for (let i = 0; i < 12; i++) a.after(i * 2, () => starfall(a, i)); }],
    [
        'climax',
        12,
        0,
        (a) =>
            solo(
                a,
                300,
                'red',
                23,
                all(
                    every(2, (e, api, v) => asterism(e, api, v), { start: 2, count: 10 }),
                    every(4, descant, { start: 3 }),
                    every(6, (e, api) => answer(e, api, 'kunai', 'white'), { start: 4 })
                )
            )
    ],
    ['climax', 16, 0, (a) => flight(a, ['cyan', 'yellow'], 'star', 6)],
    ['climax', 20, 0, (a) => answerChoir(a, 11)],
    ['outro_loop', 0, 0, (a) => a.boss()]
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

function fermata(b, a, v) {
    const beat = a.beat % 8;
    if (v === 0 && beat === 7) return;
    const state = b.data;
    const was = state.frozen;
    state.frozen = beat >= 6;
    if (beat === 6) a.fx('fermata', { frames: Math.ceil(a.framesPerBeat * 2) });
    if (beat === 0 && was) a.fx('resume');
    if (state.frozen) return;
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
            hp: 1700,
            time: 30,
            bonus: 800000,
            init: (b) => bossMoveTo(b, 300, 150, 40),
            think: all(
                every(2, (b, a, v) => asterism(b, a, v, 5), { start: 3 }),
                every(2, descant, { start: 2 }),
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
            hp: 3000,
            time: 46,
            bonus: 2000000,
            init: (b) => bossMoveTo(b, 300, 150, 40),
            think: all(
                every(1, zodiac, { unit: 'half', start: 6 }),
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
                        if (v % 4 === 1) descant(b, a, Math.floor(v / 4));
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
                every(2, descant, { start: 3 }),
                every(3, (b, a, v) => starfall(a, v), { start: 4 }),
                every(4, (b, a) => answer(b, a, 'knife', 'yellow'), { start: 5 })
            )
        },
        {
            kind: 'spell',
            name: '星御「万象星殿的谐律」',
            hp: 3400,
            time: 52,
            bonus: 2500000,
            init: (b) => bossMoveTo(b, 300, 150),
            think: all(
                every(2, (b, a, v) => asterism(b, a, v), { start: 3 }),
                every(4, (b, a, v) => pole(b, a, v), { start: 4 }),
                every(2, (b, a, v) => starfall(a, v), { start: 3 }),
                every(2, descant, { start: 4 }),
                every(6, (b, a) => answer(b, a, 'rice', 'white'), { start: 5 })
            )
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
