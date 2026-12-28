// Stage VI. Singers enter in procession and hold a part for several bars.
// All flight coordinates are in the playfield, independent of camera roll.
import { fan, dv } from './danmaku.js';
import { project, temple } from './spatial.js';
import { alignment, socket } from './resonance.js';

const down = Math.PI / 2;
const sides = [-1, 1];
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

// Follow the curve of a side aisle. Only the soloist uses the central
// arch, and leaves diagonally so the next soloist can enter from above.
export function processional(a, side, hold, y, radius = 158) {
    const born = a.anchor;
    const hand = side || (born % 32 < 16 ? 1 : -1);
    const x0 = 300 + (side ? side * 344 : -hand * 42);
    const y0 = side ? y - 79 : -46;
    return {
        x: x0, y: y0,
        motion(e, c) {
            const t = c.bp - born;
            const enter = ease(t / 3);
            const leave = ease((t - hold) / 3.5);
            const breath = Math.sin((t - 3) * Math.PI / 8);
            const x = 300 + side * radius - hand * (side ? 23 : 32) * breath;
            const h = y + 9 * Math.sin((t - 3) * Math.PI / 5 + side);
            e.x = x0 + (x - x0) * enter + (side ? 300 + side * 346 - x : hand * 142) * leave;
            e.y = y0 + (h - y0) * enter + (side ? -38 : -48 - h) * leave;
            if (side) e.y += 99 * enter * (1 - enter) - 164 * leave * (1 - leave);
            if (t >= hold) e.leaving = true;
            if (t >= hold + 3.5) e.gone = true;
        }
    };
}

// Coloured stars outline the phrase. Slower white notes repeat its contour.
function antiphon(e, a, side, i, type) {
    const ink = side < 0 ? 'cyan' : 'yellow';
    const center = down + side * (.32 + .26 * Math.sin(i * Math.PI / 4));
    const n = dv(a.d, 5, 8, 10, 12);
    for (let j = 0; j < n; j++) {
        const u = 2 * j / (n - 1) - 1;
        const ang = center + .76 * u;
        const speed = 3.97 - .67 * u * u;
        a.F.add({ x: e.x, y: e.y, ang, spd: speed, type: j % 3 ? type : 'star',
            color: ink, trail: j === 0 || j === n - 1 });
        if (j % 2 === 0 || a.d >= 2) {
            a.F.add({ x: e.x, y: e.y, ang, spd: speed * .74, type: 'rice', color: 'white' });
        }
    }
    if (i % 3 === 1) fan(a.F, e.x, e.y, 3 + a.d * 2, a.aim(e.x, e.y), .93, 4.65, 'scale', ink);
}

// Leave the soloist's revolving cube legible. The two aisles play short
// pipes in contrary motion, bending towards the unoccupied half on each
// handoff. Their low end lands first and marks the approaching row.
function pipes(e, a, side, occupied, i) {
    const n = [5, 8, 11, 14][a.d];
    const edge = (side === occupied ? 168 : 58) + 32 * Math.sin(i * Math.PI / 3);
    const speed = 3.35 + .25 * a.d;
    for (let j = 0; j < n; j++) {
        const u = j / (n - 1);
        const x = 300 + side * (290 - (290 - edge) * u);
        const shot = a.F.add({ x: e.x, y: e.y, spd: 0, type: j === 0 ? 'ball' : 'rice',
            color: j % 3 ? (side > 0 ? 'yellow' : 'cyan') : 'white',
            update(b, c) {
                if (b.age === 1) b.data = b.x;
                const t = Math.min(1, b.age / (2 * c.framesPerBeat));
                const prev = b.x;
                b.x = b.data + (x - b.data) * ease(t);
                if (t < 1) {
                    const dy = speed + 1.6 * (1 - u) * (1 - t);
                    b.y += dy;
                    b.ang = Math.atan2(dy, b.x - prev);
                } else {
                    b.update = null;
                    b.ang = down;
                    b.spd = speed;
                }
            } });
        if (!shot) return;
    }
}

// An echo is played by the same actor, only if it survived. The player
// can lure the leading voice away from the answering fan.
export function overtone(e, a, i, side) {
    if (a.d < 2) return;
    const n = a.d === 3 ? 15 : 11;
    const center = down + side * (.23 + .28 * Math.sin(i * Math.PI / 6));
    for (let k = 0; k < n; k++) {
        const f = k / (n - 1) - .5;
        if (Math.abs(f) < .07) continue;
        const ang = center + 1.94 * f;
        a.F.add({ x: e.x, y: e.y, ang, spd: 3.31 + .85 * Math.abs(f),
            type: 'rice', color: side < 0 ? 'cyan' : 'yellow' });
        if (a.d === 3 || !(k % 2)) {
            a.F.add({ x: e.x, y: e.y, ang: ang + side * .06, spd: 2.67,
                type: 'scale', color: 'white' });
        }
    }
}

// One singer per part. The central voice carries the projected figure
// on the long downbeats. All other notes pass between the two wings.
export function choir(a, lead, beats, type = 'scale', arches = false) {
    const start = a.anchor;
    const notes = beats <= 8 ? [3, 4, 5] : beats <= 12 ? [3, 4, 5.5, 6, 8, 9, 10] :
        [3, 4, 5, 6.5, 7, 8, 10, 11, 12.5, 13, 14];
    for (const side of (arches ? [lead, -lead, 0] : [lead, -lead])) {
        const delay = side === lead ? 0 : side ? 1 : 2;
        a.after(delay, () => {
            const until = beats - delay - 1;
            const height = side ? (side === lead ? 187 : 155) : 114;
            a.fx('motif', { part: 'entry', side, index: 1 + side, strength: .57 });
            a.spawn({
                kind: 'fairy', color: side < 0 ? 'blue' : side > 0 ? 'red' : 'yellow',
                hp: 119 + a.d * 15, drops: { point: 4, power: 2 },
                ...processional(a, side, until, height, 168),
                think(e, c) {
                    if (!c.onHalf || e.leaving) return;
                    const beat = c.anchor + .5 - start;
                    const i = notes.indexOf(beat);
                    const first = c.F.list.length;
                    if (!side) {
                        if (beat !== 5 && beat !== 11) return;
                        temple(c, e, (beat === 5 ? 1 : -1) * lead, start + beat);
                    } else if (i >= 0 && side === (i % 2 ? -lead : lead)) {
                        if (arches) pipes(e, c, side, beat < 10 ? lead : -lead, i);
                        else antiphon(e, c, side, i, type);
                    } else if (c.d >= 2 && beat >= 4 && beat % 2 === (side === lead ? 0 : 1)) {
                        overtone(e, c, Math.floor(beat / 2), side);
                    } else return;
                    const shot = c.F.list[first];
                    if (shot) shot.onLaunch = () => {
                        c.fx('motif', { part: 'answer', side, index: Math.floor(beat), strength: side ? .65 : 1 });
                        c.sfx(side ? 'tan' : 'tan2');
                    };
                }
            });
        });
    }
}

// Four stones per voice. Hollow notes trace each orbit first. Only the
// descending notes become live, peeling away from one end to the other.
const bands = [
    { type: 'star',  color: 'yellow',  light: 1,  axis: 0 },
    { type: 'rice',  color: 'cyan',    light: -1, axis: 1 },
    { type: 'scale', color: 'magenta', light: 2,  axis: -1 }
];

// Local coordinates in the rotating instrument. The double orbit passes
// above and below the same point. The corona twists around an empty eye.
function orbit(phrase, axis, theta, t) {
    const s = Math.sin(theta), c = Math.cos(theta);
    const precession = .34 * Math.sin(.72 * t);
    if (phrase === 0 || (!axis && phrase === 1)) {
        const r = axis ? 156 : 179;
        const tilt = axis ? 1.16 + .22 * Math.sin(.98 * t) : (phrase ? 1.08 : .26);
        const roll = axis * .84 + precession;
        const u = r * s, v = -r * c * Math.cos(tilt);
        return { x: u * Math.cos(roll) - v * Math.sin(roll),
            y: u * Math.sin(roll) + v * Math.cos(roll), z: r * c * Math.sin(tilt) };
    }
    if (phrase === 1) {
        const roll = axis * (.77 + precession);
        const u = 161 * s, v = -156 * c * s;
        return { x: u * Math.cos(roll) - v * Math.sin(roll),
            y: u * Math.sin(roll) + v * Math.cos(roll), z: 122 * c };
    }
    if (phrase === 2) {
        // Three intertwined orbits roll past one another like the three
        // nested courses in the sanctuary. Alternate over and under.
        const knot = 3 * theta + axis * Math.PI * 2 / 3 - t * .85;
        const radius = 130 + 42 * Math.cos(knot);
        return { x: radius * s, y: -radius * c, z: 82 * Math.sin(knot) };
    }
    const crest = 6 * theta - t * 1.42;
    const r = axis ? 143 + axis * 34 * Math.cos(crest) : 97 + 5 * Math.sin(t * Math.PI);
    return { x: r * s, y: -r * c, z: 51 * axis * Math.sin(crest) };
}

// Assign lanes in the left-to-right order seen by the player. The back
// half of a tilted orbit must not cross the front half to reach its lane.
function planFigure(d, phrase) {
    const n = dv(d, 8, 12, 16, 20);
    const dial = alignment('b', 30 + 8 * phrase);
    const seam = [0, -89, 84, 0][phrase];
    const parts = Array.from({ length: 12 }, () => []);
    bands.forEach(({ type, axis }, group) => {
        const dir = (phrase % 2 ? -1 : 1) * (axis || 1);
        const order = (group + phrase) % 3;
        const row = [];
        for (let port = group; port < 12; port += 3) {
            for (let j = 0; j < n; j++) {
                const f = (j + .5) / n;
                const angle = port * Math.PI / 6 + dir * (f - .5) * down + dial.turn;
                const { x, y, z } = orbit(phrase, axis, angle, 5);
                const note = { type, z, f, angle, dir, size: axis ? .87 : .92 };
                project(note, dial.x, dial.y, x, y, z, note.size);
                note.peel = 5.36 + .52 * order + .75 * (1 - f);
                // The falling wave keeps its front and rear rows distinct.
                const bearing = angle + .27 * axis;
                note.arrival = 11.84 + .68 * order - .24 * d + .97 * Math.cos(bearing)
                    + .61 * Math.sin(2 * bearing + phrase * down);
                row.push(note);
                parts[port].push(note);
            }
        }
        row.sort((a, b) => a.x - b.x);
        const margin = 47 - 7 * d;
        row.forEach((note, i) => {
            // Stagger the three voices by a third of a lane so a rest
            // in one part doesn't leave a permanent safe column.
            const lane = 350 * (2 * (i + .5 + axis / 3) / row.length - 1);
            note.target = 300 + lane + Math.sign(lane - seam) * margin * (1 - Math.abs(lane - seam) / 420);
        });
    });
    return { parts, dial };
}

function quarter(a, source, port, phrase, open, born, figure) {
    const { type, color, axis } = bands[port % 3];
    const { parts, dial } = figure;
    const notes = parts[port];
    let previous;
    for (const note of notes) {
        const { angle, dir, x, y, z, size, target, peel, arrival, f } = note;
        const release = open + peel;
        const duration = arrival - peel;
        const length = Math.min(5.1 - (born - open), 3.64 + .86 * (1 - f));
        // Horizontal motion is over before the crossing. The initial ray
        // is the tangent of the two ease curves at the moment of release.
        const settle = .7;
        const angleOut = Math.atan2(1.84 * (710 - y), 3 * (target - x) / (settle * settle));
        const shot = a.F.add({ x: source.x, y: source.y, spd: 0, ang: angleOut,
            type, color, trail: note === notes.at(-1), launchBeat: release,
            delay: Math.ceil((release - a.bp) * a.framesPerBeat),
            prepare(b, c) {
                const u = ease((c.bp - born) / length);
                const clock = 5 - .64 * (1 - u);
                const p = orbit(phrase, axis, angle - dir * .2 * (1 - u), clock);
                project(b, source.x + (dial.x - source.x) * u, source.y + (dial.y - source.y) * u,
                    p.x * u, p.y * u, p.z * u, size);
            },
            update(b, c) {
                const t = (c.bp - release) / duration;
                const turn = ease(t / settle);
                const fall = t * t * (1.84 - .84 * t);
                const px = b.x, py = b.y;
                b.link = null;
                // Interpolate in screen space so shrinking perspective
                // changes the hit circle without dragging a shot sideways.
                project(b, x + (target - x) * turn, y + (710 - y) * fall, 0, 0, z * (1 - turn), size);
                if (b.y > py) b.ang = Math.atan2(b.y - py, b.x - px);
                if (t >= 1) {
                    b.update = null;
                    b.ang = down;
                    b.spd = 1.16 * (710 - y) / (duration * c.framesPerBeat);
                    b.y -= b.spd; // BulletField integrates the first free step this tick.
                }
            } });
        if (shot) shot.link = previous;
        previous = shot;
    }
}

export function response(a) {
    const start = a.anchor;
    // The cadence answers the first phrase off the beat and resolves on
    // the downbeat. Opposite stones sound together, once per two bars.
    const timings = [[0, 1, 2, 2.5, 3, 3.5], [0, .5, 1, 1.5, 2, 3],
        [0, 1, 1.5, 2, 2.5, 3], [0, .5, 1, 2, 2.5, 3.5]];
    timings.forEach((times, phrase) => {
        const offset = 24 + phrase * 8;
        const figure = planFigure(a.d, phrase);
        times.forEach((delay, i) => {
            const beat = offset + delay;
            const port = (phrase % 2 ? 6 - i : i) % 6;
            const pair = [port, port + 6];
            a.after(beat - 1.5, () => {
                for (const k of pair) {
                    const { index } = socket(alignment('b', beat), k);
                    a.fx('resonate', { index, release: start + beat, side: bands[k % 3].light });
                }
            });
            a.after(beat, () => {
                const p = alignment('b', a.bp - start);
                for (const k of pair) quarter(a, socket(p, k), k, phrase, start + offset, start + beat, figure);
                a.sfx(i % 3 ? 'tan' : 'tan2');
            });
        });
    });
}
