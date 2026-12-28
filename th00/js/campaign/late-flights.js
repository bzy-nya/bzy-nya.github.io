// Only the distant part of an approach follows the camera.
// From the first attack onwards, position and timing only depend on the score.
import { W } from './bullets.js';
import { dv } from './danmaku.js';
import { departure, lift } from './takeoff.js';

const C = W / 2;
const PI = Math.PI;
const mix = (x, y, u) => x + (y - x) * u;
function ease(t) {
    const u = Math.max(0, Math.min(1, t));
    return u * u * (3 - 2 * u);
}

// The bridge attendants draw apart like a loom. The two suns revolve
// on opposite sides of the limb.
export function arrival(a, kind, x, y, beats) {
    const side = Math.sign(x - C);
    const from = departure(a, kind, side);
    const start = a.anchor;
    const hand = side || (start % 8 ? -1 : 1);
    return {
        x: from.x, y: from.y, depthScale: 0,
        motion(e, api) {
            const t = api.bp - start;
            if (t < 1.5) return lift(e, api, from, t, x, y);
            e.depthScale = 1;
            const age = Math.min(t - 1.5, beats);
            const p = 2 * PI * age / 8;
            const sway = ease(age) * Math.sin(p);
            if (kind === 'bridge') {
                e.x = x + (side ? 14 : 8) * hand * sway;
                e.y = y + 10 * Math.sin(p * 2) * ease(age);
            } else {
                e.x = x + hand * 29 * sway;
                e.y = y + hand * 10 * (1 - Math.cos(p));
            }
            if (t <= beats + 1.5) return;
            e.leaving = true;
            const exit = ease((t - beats - 1.5) / 2.5);
            e.x += hand * 97 * exit;
            e.y = mix(e.y, -60, exit);
            if (exit === 1) e.gone = true;
        }
    };
}

// The shuttle bird is half a beat ahead on this same path. Leave vertical
// clearance at the crossing for the two different-coloured flights.
function arc(t, side, i) {
    const u = (t - .5) / 8;
    return {
        x: C + side * 325 * (1 - 2 * u),
        y: 145 + side * 39 + 32 * Math.sin(2 * PI * u + .36 * i) + 18 * Math.cos(PI * u)
    };
}

function flyby(a, kind, side, i) {
    const start = a.anchor;
    a.fx('motif', { part: 'entry', side, index: i, strength: .57 });
    if (kind === 'bridge') {
        a.fx('magpie', { dir: -side, route: bp => arc(bp - start + .5, side, i) });
        return {
            ...arc(0, side, i),
            motion(e, api) {
                const t = api.bp - start;
                Object.assign(e, arc(t, side, i));
                if (t > 6) e.leaving = true;
                if (t > 8.7) e.gone = true;
            }
        };
    }

    const from = departure(a, kind, side);
    const rank = i % 3;
    const radius = 146 + 21 * rank;
    const y = 130 + rank * 22;
    return {
        x: from.x, y: from.y, depthScale: 0,
        motion(e, api) {
            const t = api.bp - start;
            if (t < 1.5) return lift(e, api, from, t, C + side * radius, y);
            e.depthScale = 1;
            // The dark and bright banks exchange places on opposite arcs.
            const u = ease((t - 1.5) / 5.5);
            e.x = C + side * radius * Math.cos(PI * u);
            e.y = y + side * 51 * Math.sin(PI * u);
            // Follow the same tangent across the opposing bank after
            // the answer, even as the moon moves behind the arcade.
            if (t <= 5.5) return;
            e.leaving = true;
            const exit = ease((t - 5.5) / 3.25);
            e.x = mix(e.x, C - side * 340, exit);
            e.y -= side * 62 * exit;
            if (exit === 1) e.gone = true;
        }
    };
}
// An eighth-note pickup lets the first attack sound on beat two. For the
// answer only, the fairy takes a fresh aim as it winds up the projectile.
function sing(e, a, kind, side, i, type, color, answer, reprise) {
    const n = reprise ? 3 + a.d : dv(a.d, 3, 5, 6, 7);
    const speed = 2.88 + .17 * a.d;
    const aim = answer ? a.aim(e.x, e.y) : PI / 2 + side * (.28 + .03 * i);
    const first = a.F.list.length;
    for (let j = 0; j < n; j++) {
        const f = j * 2 / (n - 1) - 1;
        const b = { x: e.x, y: e.y, type, color };
        if (kind === 'bridge') {
            // A V in velocity space. The outside feathers trail the head.
            b.ang = aim + f * (answer ? .39 : .56);
            b.spd = speed * (1.17 - .32 * Math.abs(f));
        } else {
            // A solar prominence curls for one beat, then escapes along
            // the tangent. The trailing edge is slower and bends further.
            const turn = side * (answer ? -.39 : .52) * (1 + f * .27);
            b.ang = aim - turn + f * (answer ? .37 : .59);
            b.spd = speed * (1.03 - .17 * f);
            b.trail = j === 0;
            const release = a.half / 2 + .5;
            b.update = (shot, ctx) => {
                const u = Math.min(1, Math.max(0, ctx.bp - release));
                shot.ang = b.ang + turn * Math.sin(u * PI / 2);
                if (u === 1) shot.update = null;
            };
        }
        a.F.add(b);
    }
    if (!answer && !reprise) a.F.add({ x: e.x, y: e.y, ang: aim, spd: kind === 'bridge' ? 4.23 : 2.18, type: 'ball', color: 'white' });
    const lead = a.F.list[first];
    if (!lead) return;
    lead.onLaunch = () => {
        a.sfx('tan');
        const bank = Math.sign(lead.x - C);
        a.fx('motif', { part: 'answer', side: bank, index: i, strength: answer ? .6 : .81 });
    };
}

// A pair of release beats per singer. Start the approach two beats before
// the call, sample aim on the eighth immediately preceding the answer.
// A single note is the lighter, point-only reprise after an early midboss.
export function flight(a, kind, colors, type, score, bank = 0) {
    score.forEach(([call, response], i) => {
        const reprise = response == null;
        for (const side of [-1, 1]) {
            if (bank && side !== bank) continue;
            const color = colors[side > 0 ? 1 : 0];
            a.after(call - 2, () => {
                const start = a.anchor;
                a.spawn({
                    kind: 'fairy', hp: 12 + a.d * 2,
                    drops: reprise ? { point: 2 } : undefined,
                    color: ['purple', 'cyan', 'lightblue'].includes(color) ? 'blue' : color,
                    ...flyby(a, kind, side, i),
                    think(e, api) {
                        if (!api.onHalf || e.leaving) return;
                        const beat = api.half / 2 - start - 1.5;
                        if (beat === 0 || (!reprise && beat === response - call)) {
                            sing(e, api, kind, side, i, type, color, beat > 0, reprise);
                        }
                    }
                });
            });
        }
    });
}
