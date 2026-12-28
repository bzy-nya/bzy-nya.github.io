// Stage I–III. Each cast is measured from the beat that starts the gesture,
// so the moving parts and the scene hit their marks on the same downbeat.
import { W } from './bullets.js';
import { bossMoveTo } from './boss.js';
import { dv } from './danmaku.js';

const DOWN = Math.PI / 2;
const ease = t => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, t)))) / 2;

// Ruri strings the fireflies around the player's position. The central lamp
// is the first to shed its dew. The light travels outwards along the thread,
// leaving the centre open again while the side lamps are still dripping.
export function lanterns(b, a, v) {
    const side = v % 2 ? -1 : 1;
    const hand = b.x + side * 23, y = b.y + 4;
    const start = a.anchor;
    const pitch = dv(a.d, 62, 49, 38, 32);
    const drops = dv(a.d, 2, 3, 6, 7);
    const focus = a.nearestPlayer(hand, y).x;
    b.pose = { start: a.bp, duration: 3, side };
    a.fx('motif', { part: 'entry', side, index: v, strength: .8 });
    a.sfx('tan');
    for (let i = Math.ceil((10 - focus) / pitch); i <= (W - 10 - focus) / pitch; i++) {
        const x = focus + i * pitch;
        const dist = Math.abs(x - focus);
        const low = 412 - 160 * Math.sin(dist / W * DOWN);
        const open = start + 3 + .5 * Math.floor(dist / 85);
        const up = open + drops * .5;
        let next = 0;
        a.F.add({ x: hand, y, spd: 0, type: i ? 'star' : 'starL', color: 'yellow', trail: true,
            update(lamp, c) {
                const out = ease((c.bp - start - .5) / (open - start - 1));
                const back = ease((c.bp - up) / 3);
                lamp.x = hand + (x - hand) * out + side * 25 * Math.sin(out * Math.PI);
                lamp.y = y + (low - y) * out - 480 * back;
                if (c.bp >= open - .5 && !next) lamp.hint = DOWN;
                if (next >= drops || c.bp < open + next * .5) return;
                lamp.hint = null;
                // Tilt the tassels together. A gap stays a gap all the way
                // to the bottom, even as the last few drops drift sideways.
                const sway = side * Math.sin(Math.PI * next / (drops - 1));
                const ang = DOWN - sway * .11;
                c.F.add({ x, y: low, type: next ? 'drop' : 'star', color: next ? 'cyan' : 'white',
                    ang, spd: 2.12, accel: .045, maxSpd: 3.25 + .22 * c.d, delay: 0 });
                if (!i && !(next % 2)) {
                    c.fx('rise', { x: (focus - W / 2) * .3, n: 9 });
                    c.sfx('tan2');
                }
                next++;
            } });
    }
    a.after(5, () => bossMoveTo(b, W / 2 + side * 82, 177, 2 * a.framesPerBeat));
}

// Ruriko pours a white beam into one wall. Each facet returns a different
// colour. The missing facets meet again at the exit, which is mirrored
// across the centre on the answering bar.
const SPECTRUM = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'magenta'];
export function lookingGlass(b, a, v) {
    const side = v % 2 ? 1 : -1;
    const x = b.x + side * 23, y = b.y;
    const wall = side < 0 ? 14 : W - 14;
    const count = dv(a.d, 10, 12, 14, 17);
    const rows = dv(a.d, 2, 3, 4, 5);
    const gate = Math.round(count * (v % 4 < 2 ? .37 : .7));
    b.pose = { start: a.bp, duration: 2.5, side };
    a.fx('motif', { part: v % 2 ? 'answer' : 'entry', side, index: v, strength: .84 });
    a.sfx('tan');
    function beam(j) {
        const hit = a.anchor + 2;
        // Sweep across one lane during the echo. Following the cut-out
        // gives more room than sitting between two fixed columns.
        const slide = .62 * (j / (rows - 1) - .5) + .18 * Math.sin(Math.floor(v / 2) * 1.7);
        for (let i = 0; i <= count; i++) {
            if (i === gate) continue;
            const u = i / count;
            const goal = 12 + (W - 24) * (side < 0 ? u + slide / count : 1 - u - slide / count);
            const mirrorY = 358 - 236 * u;
            const color = SPECTRUM[Math.round(6 * u)];
            a.F.add({ x, y, spd: 0, ang: Math.atan2(mirrorY - y, wall - x),
                type: j ? 'rice' : 'kunai', color: 'white', trail: !j,
                update(p, c) {
                    if (c.bp < hit) {
                        const t = Math.max(0, 1 - (hit - c.bp) / 1.5);
                        p.x = x + (wall - x) * t;
                        p.y = y + (mirrorY - y) * t;
                        return;
                    }
                    // Outermost facets have farther to travel. All rays
                    // leave the bend together, parallel below the crease.
                    const t = Math.min(1, (c.bp - hit) / 4);
                    p.color = color;
                    p.x = wall + (goal - wall) * (2 * t - t * t);
                    p.y = mirrorY + (564 - mirrorY) * t;
                    p.ang = Math.atan2(564 - mirrorY, 2 * (goal - wall) * (1 - t));
                    if (t < 1) return;
                    p.spd = 3.35 + c.d * .32;
                    p.update = null;
                } });
        }
    }
    beam(0);
    for (let j = 1; j < rows; j++) a.after(j * .5, () => beam(j));
    a.after(2, () => {
        a.fx('prism', { x: wall, y: 240 });
        a.sfx('tan2');
        bossMoveTo(b, W / 2 + side * 68, 177, 1.5 * a.framesPerBeat);
    });
}

// Souma winds a real pendulum. Each apex stamps a twelve-hour wheel
// into the field. Its missing teeth precess as it falls. The short red
// seconds hand samples the player once, then points along its locked line.
export function zodiacPendulum(b, a, v) {
    const start = a.anchor;
    const x = b.x, y = b.y + 8;
    const side = v % 2 ? -1 : 1;
    const arm = 244;
    const angle = t => side * .65 * Math.cos(Math.PI * t / 4);
    b.pose = { start: a.bp, duration: 2.5, side };
    // Keep the pivot continuous across bar lines. Only wind up pieces
    // that were removed by a bomb or freeze during the preceding swing.
    const parts = b.data.pendulum ??= [];
    for (let k = 1; k <= 24; k++) {
        if (parts[k] && !parts[k].dead) continue;
        const needle = k <= 12, length = arm * Math.min(k / 12, 1);
        const offset = (k - 12) * Math.PI / 6;
        parts[k] = a.F.add({ x, y, type: k === 12 ? 'orb' : needle ? 'rice' : 'star',
            color: needle ? 'yellow' : 'cyan', spd: 0, delay: 0,
            update(p, c) {
                const t = c.bp - start;
                const wind = ease(t);
                const theta = angle(Math.max(0, t - 1));
                const dial = offset + (4 * v + t - 1) * Math.PI / 6;
                p.ang = DOWN - theta;
                p.x = b.x + wind * (length * Math.sin(theta) + (needle ? 0 : 44 * Math.cos(dial)));
                p.y = b.y + 8 + wind * (length * Math.cos(theta) + (needle ? 0 : 44 * Math.sin(dial)));
            } });
    }
    a.after(1, () => {
        a.fx('tick');
        a.fx('motif', { part: v % 2 ? 'answer' : 'entry', side, index: v, strength: .75 });
        a.sfx('tan');
        imprintWheel(a, v, side, x + arm * Math.sin(angle(0)), y + arm * Math.cos(angle(0)));
    });
    a.after(3, () => {
        const bx = x, by = y + arm;
        const aim = a.aim(bx, by);
        a.F.cue(bx, by, aim, 'red', a.framesPerBeat, 145);
        a.fx('tick');
        for (let i = 0; i < 3 + a.d; i++) {
            a.F.add({ x: bx, y: by, type: 'knife', color: 'red', ang: aim, spd: 3 + .48 * i,
                delay: a.framesPerBeat, trail: !i });
        }
    });
}

function imprintWheel(a, v, side, x, y) {
    const start = a.anchor + .5;
    const ticks = dv(a.d, 2, 3, 4, 5);
    const gap = (v * 5 + 3) % 6;
    function mark(theta, radius, type, color) {
        // Share the twelve star positions during the flash, then part
        // the smaller ticks as the wheel opens.
        const origin = Math.round(theta * 6 / Math.PI) * Math.PI / 6;
        a.F.add({ x: x + 44 * Math.cos(origin), y: y + 44 * Math.sin(origin), type, color, spd: 0,
            update(p, c) {
                const t = c.bp - start;
                const open = ease(t / 2), r = 44 + (radius - 44) * open;
                p.ang = origin + (theta - origin) * open + side * t * .19;
                p.x = x + r * Math.cos(p.ang);
                p.y = y + r * Math.sin(p.ang) + Math.max(0, t - 1) * (68 + 7 * c.d);
            } });
    }
    for (let i = 0; i < 12 * ticks; i++) {
        if (Math.floor(i / ticks) % 6 === gap) continue;
        const major = i % ticks === 0;
        mark(i * Math.PI / (6 * ticks), 150, major ? 'knife' : 'ball', major ? 'yellow' : 'blue');
    }
    // On the higher ranks a pair of opposed hands cuts the interior of
    // the dial. Keep both of the missing sectors unobstructed.
    if (a.d >= 2) {
        const hands = a.d === 3 ? 4 : 2;
        for (let h = 0; h < hands; h++) {
            const theta = (gap + 2) * Math.PI / 6 + h * Math.PI * 2 / hands;
            for (let r = 32; r < 138; r += 18) mark(theta, r, 'rice', 'white');
        }
    }
}
