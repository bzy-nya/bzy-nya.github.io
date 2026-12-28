// The camera and the score share one apparent centre. The shot accounts
// for camera roll in the sky shader, never in the collision simulation.
import { dv } from './danmaku.js';

const PI = Math.PI;
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

export function eclipseView(section, t) {
    if (section !== 'b' && section !== 'climax') return null;
    const final = section === 'climax';
    const u = final ? (t - 24) / 40 : (t - 16) / 28;
    const weight = final ? ease((t - 10) / 14) * ease((78 - t) / 14)
        : ease((t - 4) / 12) * ease((60 - t) / 16);
    return {
        weight,
        x: 300 + (final ? -27 : 21) * Math.cos(PI * u),
        y: 272 - 12 * Math.sin(2 * PI * u),
        radius: (final ? 96 : 87) + 5 * Math.sin(PI * u)
    };
}

// A landing point fixes the tangent, independent of the player's later
// movement. Both banks leave a gap in the same part of the wavefront.
function feed(e, a, orbit, hand, volley, start, release) {
    const n = dv(a.d, 11, 14, 19, 23);
    const gap = Math.round(n * (.5 + .18 * Math.sin(volley * PI / 3)));
    const from = orbit(start), to = orbit(release);
    const captured = release - start > 8;
    const color = hand > 0 ? 'yellow' : 'purple';
    let rang = false;
    for (let j = 0; j <= n; j++) {
        const d = Math.abs(j - gap);
        if (d < (a.d === 0 ? 2 : 1)) continue;
        const u = 2 * j / n - 1;
        const rim = d === (a.d === 0 ? 2 : 1);
        const layers = a.d === 0 || (a.d === 1 && j % 3) ? 1 : 2;
        for (let k = 0; k < layers; k++) {
            // The trailing line is spaced radially, never fired from a
            // hidden second source. Each bead has its own exit tangent.
            const r = to.radius + (captured ? 18 : 37) + 18 * k;
            const dx = (300 + 350 * u - to.x) * hand;
            const dy = 741 - 58 * u * u - to.y;
            const phi = Math.asin(r / Math.hypot(dx, dy)) - Math.atan2(dx, dy);
            const theta = PI / 2 + hand * phi;
            const duration = (release - start) * a.framesPerBeat;
            const speed = (dy - r * Math.sin(phi)) / Math.cos(phi) /
                ((7.1 - .38 * a.d + 1.65 * k) * a.framesPerBeat);
            const tail = speed * duration / r;
            let turn, radius;
            a.F.add({
                x: e.x, y: e.y, spd: 0, color: k ? 'white' : color,
                type: k ? 'rice' : rim ? 'star' : j % 3 ? 'scale' : 'ball',
                trail: !k && (rim || j % 3 === 0),
                update(b, c) {
                    const p = Math.max(0, Math.min(1, (c.bp - start) / (release - start)));
                    if (b.age === 1) {
                        const x = (b.x - from.x) * hand;
                        const y = b.y - from.y;
                        const angle = -PI - Math.atan2(y, -x);
                        turn = phi - angle + (captured ? 2 * PI : 0);
                        radius = Math.hypot(x, y);
                    }
                    // Smooth inward fall, one extra revolution in the
                    // reprise, then match the radial and tangential velocity
                    // of the departing shot at the musical accent.
                    const q = 1 - p;
                    const angle = phi - q * (turn * (1 + p * (.36 - 1.36 * p)) + tail * p * p);
                    const dist = r + (radius - r) * q * q;
                    const centre = orbit(Math.min(c.bp, release));
                    const x = centre.x + hand * Math.cos(angle) * dist;
                    const y = centre.y + Math.sin(angle) * dist;
                    b.ang = Math.atan2(y - b.y, x - b.x);
                    b.x = x;
                    b.y = y;
                    if (p < 1) {
                        if (c.bp >= release - 1 && !k) b.hint = theta;
                        return;
                    }
                    b.ang = theta;
                    b.hint = null;
                    b.update = null;
                    b.spd = speed;
                    // BulletField integrates one full step after update().
                    // The preceding fraction of this tick was still curved.
                    const curved = Math.max(0, 1 - (c.bp - release) * c.framesPerBeat);
                    b.x -= Math.cos(theta) * speed * curved;
                    b.y -= Math.sin(theta) * speed * curved;
                    if (!rang) {
                        // Only surviving bullets ring the limb. No scheduled
                        // re-spawn after a bomb or freeze.
                        rang = true;
                        c.fx('slingshot', { hand });
                        c.sfx('tan2');
                    }
                }
            });
        }
    }
    a.sfx('tan');
}

// A short pass first, with one bar between successive right-hand
// answers. At totality the bass moves to the offbeats (+2.5 / +3.5).
// The slow bank has to play first to arrive one beat after the fast bank.
export function slingshot(a, final = false) {
    const born = a.anchor;
    const section = final ? 'climax' : 'b';
    const offset = final ? 20 : 12;
    // Both banks and all their beads sample the same camera track.
    let tick, centre;
    const orbit = bp => {
        if (bp !== tick) {
            tick = bp;
            centre = eclipseView(section, bp - born + offset);
        }
        return centre;
    };
    for (const hand of [-1, 1]) {
        const long = final && hand === 1;
        const first = final ? long ? 4.5 : 8.5 : hand > 0 ? 4 : 6;
        const duration = long ? 11 : 6;
        const count = final ? 8 : 5;
        const leave = first + 4 * (count - 1) + 1;
        a.spawn({
            kind: 'bigFairy', color: hand === 1 ? 'red' : 'blue',
            x: 300 - hand * 348, y: 118,
            hp: (final ? 416 : 304) + 32 * a.d,
            motion(e, c) {
                const t = c.bp - born;
                const z = orbit(c.bp);
                const enter = ease(t / 3.5);
                const exit = ease((t - leave) / 3.5);
                const phase = PI * (t - 4) / 12;
                const x = z.x - hand * (207 + Math.sin(phase) * 13);
                const y = z.y + hand * 55 * Math.cos(phase);
                e.x = x + (300 - hand * 348 - x) * (1 - enter + exit);
                e.y = 118 + (y - 118) * enter - 103 * exit;
                if (t >= leave) e.leaving = true;
                if (exit === 1) e.gone = true;
            },
            think(e, c) {
                if (!c.onHalf) return;
                const at = c.half / 2 + .5;
                const i = (at - born - first) / 4;
                if (i < 0 || i >= count || !Number.isInteger(i)) return;
                feed(e, c, orbit, hand, i, at, at + duration);
            }
        });
    }
}
