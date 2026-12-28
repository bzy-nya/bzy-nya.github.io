// Project live bullets, including their hit circles, onto the playfield.
// Coordinates are in local playfield pixels. Positive z recedes from the eye.
import { S, TYPES, W } from './bullets.js';
import { bossMoveTo } from './boss.js';

const mid = W / 2;
const tau = 2 * Math.PI;
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const mix = (x, y, u) => x + (y - x) * u;

export function project(b, cx, cy, x, y, z, size = 1) {
    const k = 445 / (445 + z);
    b.x = cx + x * k;
    b.y = cy + y * k;
    b.scale = S * size * k;
    b.r = TYPES[b.type].r * b.scale * .92;
}

function drop(b, speed, angle = Math.PI / 2) {
    b.update = null;
    b.keepAlive = false;
    b.hint = null;
    b.link = null;
    b.spd = speed;
    b.ang = angle;
}

// Each strand starts at a single occupied emitter. A cancelled bead breaks
// its strand. No secondary emitters can survive a bomb or a change of phase.
function strand(a, e, n, sample) {
    let prev = null;
    for (let i = 0; i < n; i++) {
        const spec = sample(i);
        if (!spec) { prev = null; continue; }
        const b = a.F.add({ x: e.x, y: e.y, spd: 0, keepAlive: true, ...spec });
        if (!b) return;
        b.link = prev;
        prev = b;
    }
}

// Akane winds two silk threads about the same axis. They lock into a
// travelling wave on the second beat. The gold selvages enclose the eye.
export function ribbon(a, e, side, release, row = null) {
    const solo = row !== null;
    const n = solo ? [14, 20, 23, 27][a.d] : 12 + 2 * a.d;
    const cx = solo ? mid : mid + side * 52;
    const span = solo ? 348 : 188;
    const x0 = e.x, y0 = e.y;
    const phase = solo ? row * tau / 8 : 0;
    const hole = solo ? (64 + 16 * a.d) * Math.sin(phase / 2) : -48 * side;
    const width = (solo ? 60 : 46) - 8 * a.d;
    const speed = 3.18 + a.d * .37;
    const travel = a.framesPerBeat * speed;
    for (const sign of solo ? [side] : [-1, 1]) strand(a, e, n + 1, i => {
        const offset = solo ? .32 * Math.sin(Math.floor(row / 8) * 2.4) : 0;
        const x = span * ((i + offset) * 2 / n - 1);
        if (Math.abs(x - hole) < width) return;
        const edge = Math.abs(x - hole) < width + span * 2 / n;
        const knot = 1.22 * Math.PI * x / span + phase;
        return {
            type: edge ? 'star' : 'amulet', color: edge ? 'yellow' : sign < 0 ? 'red' : 'cyan',
            update(b, c) {
                const t = Math.max(0, c.bp - release);
                const open = ease(t / 1.42);
                const w = knot + 2.6 * ease(t / 2);
                const z = sign * open * 78 * Math.sin(w);
                const fold = sign * open * (solo ? 42 - 27 * ease(t - 1) : 42) * Math.cos(w);
                // Keep the eye straight in screen space as the cloth twists.
                project(b, mix(x0, cx, open), y0 + t * travel,
                    open * (x + hole * z / 445), fold, z);
                b.ang = Math.PI / 2 - sign * .47 * Math.sin(w);
                if (t >= 2) drop(b, speed);
            }
        };
    });
}

export function loomSpell(b, a, row) {
    const step = row % 16;
    const dir = step < 4 || step >= 12 ? 1 : -1;
    if (step % 4 === 0) {
        b.pose = { start: a.bp, duration: 2, side: dir };
        bossMoveTo(b, mid + (64 + 16 * a.d) * Math.sin((step + 4) * tau / 16), 177, a.framesPerBeat * 2);
        a.fx('magpie', { dir, screenY: 165, speed: 5.2 });
    }
    // A breath at each reversal. The slowest rank plays just the downbeats.
    if (!a.d && step % 2 || a.d === 1 && step % 4 === 1 || step % 8 === 5) return;
    ribbon(a, b, step % 2 ? 1 : -1, a.anchor + .5, row);
    a.sfx(step % 4 ? 'tan' : 'tan2');
}

// Yura's limb is an inclined ring. One eclipsed sector in BOTH arcs
// casts a shadow in the rain.
export function pearls(a, e, side, release, shadow = null) {
    const solo = shadow !== null;
    const x0 = e.x, y0 = e.y;
    const cx = solo ? mid : mid + side * 65;
    const n = solo ? [34, 39, 54, 68][a.d] : 26 + 4 * a.d;
    const radius = solo ? 266 : 152;
    const gap = solo ? shadow : cx - side * 54;
    const layers = solo && a.d ? 2 : 1;
    const speed = 3.48 + .32 * a.d;
    for (let j = 0; j < layers; j++) {
        const tilt = side * (j ? -.56 : .51);
        const dir = j === 1 ? -side : side;
        const length = 2 + .5 * j;
        const phi = side * (j ? -.23 : .28);
        const R = radius - j * 8;
        const shear = R * .63;
        const spread = solo ? 1.16 : 1;
        const endX = angle => {
            const x = R * Math.cos(angle), z = shear * Math.sin(angle);
            return cx + spread * 445 * (x * Math.cos(phi) - z * Math.sin(tilt) * Math.sin(phi)) / (445 + z * Math.cos(tilt));
        };
        strand(a, e, n, i => {
            const theta = (i + j * .5 + (release % 16) / 16) * tau / n;
            if (Math.abs(endX(theta) - gap) < 47 - a.d * 7) return;
            const front = Math.sin(theta) < 0;
            return {
                type: i % 9 === 0 ? 'orb' : 'ball',
                color: front ? (j === 1 ? 'white' : 'yellow') : 'purple',
                update(b, c) {
                    const t = Math.max(0, c.bp - release);
                    const open = ease(t / 1.24);
                    const turn = 1 - ease(t / length);
                    const angle = theta + dir * 2.8 * turn;
                    const x = R * Math.cos(angle) * open, z = shear * Math.sin(angle) * open;
                    const y = z * Math.sin(tilt + .63 * turn);
                    const roll = phi - turn * dir * 1.15;
                    project(b, mix(x0, cx, open), y0 + 43 * t,
                        mix(spread, 1, turn) * (x * Math.cos(roll) - y * Math.sin(roll)),
                        y * Math.cos(roll) + x * Math.sin(roll),
                        z * Math.cos(tilt + .63 * turn), i % 9 ? .94 : .81);
                    if (t >= length) drop(b, speed + (front ? .58 : 0));
                }
            };
        });
    }
}

export function eclipseSpell(b, a, beat) {
    const step = beat % 4;
    if (step === 0) {
        const x = Math.max(108, Math.min(492, a.nearestPlayer(b.x, b.y).x));
        b.data.shadow = x;
        const side = x < mid ? -1 : 1;
        b.pose = { start: a.bp, duration: 3, side };
        bossMoveTo(b, x, 177, 2 * a.framesPerBeat);
        pearls(a, b, side, a.anchor + .5, x);
        a.fx('totality');
        a.sfx('tan2');
    }
    if (step === 2) {
        // The glint marks the *old* shadow. Moving late baits the next one.
        a.fx('slingshot');
        a.F.cue(b.data.shadow, b.y, Math.PI / 2, 'yellow', a.framesPerBeat * 1.5, 245);
    }
    if (step === 3) {
        const width = 1 + a.d;
        for (let i = -width; i <= width; i++) {
            for (let j = 0; j < 5 + a.d; j++) a.F.add({
                x: b.data.shadow + i * 13, y: b.y,
                type: i ? 'rice' : 'starL', color: i ? 'yellow' : 'white',
                spd: 3.19 + .27 * j, trail: !i
            });
        }
        a.sfx('tan');
    }
}

// Start with the spread visible in the launch velocity and taper it to
// zero at full size. Starting at rest makes upper corners fall, reverse
// as the cube opens, then fall again.
const spread = u => u * (3 - u * u) / 2;

// The temple turns as one solid until its last vertex passes the player.
// Each bit selects a coordinate sign. Flipping one bit walks one edge, so
// the three incident edges all terminate on the very same corner bullet.
export function temple(a, e, side, release, solo = false, inner = false) {
    const n = inner ? 5 : solo ? [5, 8, 10, 12][a.d] : 4 + a.d;
    const r = inner ? 57 : solo ? 109 : 86;
    const cx = mid + side * (solo ? 43 : 106);
    const fall = (3.29 + .48 * a.d) * a.framesPerBeat;
    const hand = inner ? -side : side;
    const vertices = [];
    let last, x0, y0, x, y, length, ch, sh, cv, sv, cr, sr;
    // Calculate one shared transform per tick. The pivot stays in the
    // caster's hands until launch. Ease the turn where players cross it.
    function transform(shot, bp) {
        if (last === bp) return;
        if (last === undefined) { x0 = shot.x; y0 = shot.y; }
        last = bp;
        const t = Math.max(0, bp - release);
        const u = Math.min(1, t / 2.5);
        const open = ease(u) + 1.2 * u * (1 - u) ** 2;
        // Bring in the spin over a whole bar, independently of expansion.
        // The top edge can now open without snapping back across the caster.
        const turn = t + 2 * Math.max(0, 1 - t / 4) ** 2;
        const yaw = hand * (.32 + .225 * turn + 1.16 * (1 - Math.exp(-turn * .6)));
        const pitch = (inner ? 1 : -1) * (.36 + .20 * Math.sin(.73 * turn + .1));
        const roll = hand * .19 * Math.sin(.64 * turn - .9);
        ch = Math.cos(yaw); sh = Math.sin(yaw);
        cv = Math.cos(pitch); sv = Math.sin(pitch);
        cr = Math.cos(roll); sr = Math.sin(roll);
        length = r * open;
        x = mix(x0, cx + hand * 19 * Math.sin(turn * .58), open);
        y = y0 + t * fall;
    }
    function bead(v, axis = 0, f = 0) {
        const X = v & 1 ? 1 : axis === 1 ? 2 * f - 1 : -1;
        const Y = v & 2 ? 1 : axis === 2 ? 2 * f - 1 : -1;
        const Z = v & 4 ? 1 : axis === 4 ? 2 * f - 1 : -1;
        const b = a.F.add({
            x: e.x, y: e.y, spd: 0, keepAlive: true,
            type: inner ? 'ball' : axis ? 'star' : 'starL',
            color: !axis || inner ? 'white' : axis === 4 ? 'magenta' : Z < 0 ? 'yellow' : 'cyan',
            update(p, c) {
                transform(p, c.bp);
                if (y > 1060) { p.dead = true; return; }
                const u = X * ch + Z * sh, depth = Z * ch - X * sh;
                const v = Y * cv - depth * sv, z = Y * sv + depth * cv;
                project(p, x, y, length * (cr * u - sr * v), length * (sr * u + cr * v),
                    length * z, inner ? .8 : axis ? .9 : .7);
            }
        });
        if (b) b.rib = true;
        return b;
    }
    for (let v = 0; v < 8; v++) vertices.push(bead(v));
    for (const axis of [1, 2, 4]) for (let v = 0; v < 8; v++) {
        if (v & axis) continue;
        let prev = vertices[v];
        for (let i = 1; i < n; i++) {
            const b = bead(v, axis, i / n);
            if (!b) return;
            b.link = prev;
            if (i === n - 1) b.endLink = vertices[v | axis];
            prev = b;
        }
    }
}

export function templeSpell(b, a, beat) {
    const step = beat % 4;
    const side = beat % 8 < 4 ? -1 : 1;
    if (step === 0) {
        b.pose = { start: a.bp, duration: 3.5, side };
        bossMoveTo(b, mid + side * 51, 179, a.framesPerBeat * 2);
        temple(a, b, side, a.anchor + .5, true);
        if (a.d === 3) temple(a, b, side, a.anchor + .5, true, true);
        a.fx('zodiac', { index: (beat / 4 * 5) % 12 });
        a.sfx('tan2');
    }
    if (step === 2) {
        a.fx('zodiac', { index: (6 + (beat - 2) / 4 * 5) % 12 });
        for (const dir of [-1, 1]) {
            a.F.cue(b.x + dir * 119, b.y, Math.PI / 2, dir < 0 ? 'cyan' : 'yellow', a.framesPerBeat * .5, 95);
        }
    }
    // The organ pipes answer in octaves, closing the empty wings. Notes
    // settle into parallel lines above the player before the cube arrives.
    if (!a.d && step !== 0 || a.d === 1 && step % 2 || step === 3 && a.d < 3) return;
    const axis = mid + side * 51;
    const release = a.anchor + .5;
    const speed = 3.8 + .29 * a.d;
    const fall = speed * a.framesPerBeat;
    for (const dir of [-1, 1]) {
        const reach = dir < 0 ? axis : W - axis;
        const n = Math.round((reach - 118) / [42, 33, 25, 16][a.d]);
        const start = dir < 0 ? 32 : W - 32;
        strand(a, { x: start, y: 120 }, n, i => {
            const shift = (beat * 3 % 8 + .5) / 8;
            const x = axis + dir * (132 + (reach - 130) * ((i + shift) / n));
            const extra = 88 + 38 * (1 - i / n) - fall;
            return {
                type: 'rice', color: dir < 0 ? 'cyan' : 'yellow',
                update(p, c) {
                    const t = Math.max(0, c.bp - release);
                    const u = Math.min(1, t / 2);
                    const open = spread(u);
                    const rate = .75 * (1 - u * u); // d(spread(t / 2)) / dt
                    p.x = mix(start, x, open);
                    p.y = 120 + fall * t + extra * open;
                    p.ang = Math.atan2(fall + extra * rate, (x - start) * rate);
                    if (t >= 2) {
                        // BulletField integrates the new speed on this same tick.
                        p.y -= speed;
                        drop(p, speed);
                    }
                }
            };
        });
    }
}
