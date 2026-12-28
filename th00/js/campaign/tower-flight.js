// Stage III. A passage through the lift, followed by a look back down the
// well. Angles, catches and releases are expressed in the music's beats.
const half = 300;
const smooth = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);

// The upper landings pass down the screen. The high sentries bank once
// into the lift, unlike the chimes, which ride vertical cables.
export function descending(start, x, y, leave, onCable = false) {
    const side = Math.sign(x - half) || 1;
    const x0 = x + (onCable ? 0 : side * 52);
    return {
        x: x0, y: -42,
        motion(e, a) {
            const t = a.bp - start;
            const u = smooth(t / (onCable ? 1.5 : 2));
            const exit = smooth((t - leave) / 2.75);
            e.x = x0 + (x - x0) * u + (onCable ? 0 : side * (88 * exit - 24 * Math.sin(Math.PI * u)));
            e.y = -42 + (y + 42) * (u - exit);
            e.leaving = t > leave;
            if (exit === 1) e.gone = true;
        }
    };
}

// Falling files follow the descending side of the helix, then escape at
// the opposite rail. Leave the incoming end open for the next musician.
export function stairFile(start, dir, lane) {
    const x0 = half - dir * (258 - lane * 34);
    return {
        x: x0, y: -36,
        motion(e, a) {
            const u = Math.max(0, Math.min(1, (a.bp - start) / 8));
            const bend = u * u * (1.7 - .7 * u);
            e.x = x0 + (half + dir * 338 - x0) * bend;
            e.y = -36 + (212 + 48 * lane) * Math.sin(Math.PI * u) + 116 * u;
            e.leaving = u > .8;
            if (u === 1) e.gone = true;
        }
    };
}

// Project a pair of launch points far below the player. Keep one point
// per side on a common helix; the playback clock, never frame count or
// camera wobble, determines when they reach the collision plane.
export function ascend(a, side, x, y, leave) {
    const start = a.anchor;
    const origin = a.origin?.(side);
    const p = origin?.well ? origin : { x: half + side * 42, y: 370 };
    a.fx('motif', { part: 'entry', side, strength: .52 });
    return {
        x: p.x, y: p.y, depthScale: .16,
        motion(e, c) {
            const t = c.bp - start;
            const u = smooth(t / 3);
            const bow = Math.sin(Math.PI * u);
            const out = smooth((t - leave) / 2.75);
            e.x = p.x + (x - p.x) * u + side * (48 * bow + out * 85);
            e.y = p.y + (y - p.y) * u + 25 * bow - (y + 40) * out;
            e.depthScale = .16 + .84 * u;
            e.leaving = t > leave;
            if (out === 1) e.gone = true;
        }
    };
}

// One half-swing per bar. On a marked bar the pawl catches at the
// turning point one beat early. Position and velocity are continuous at
// both ends of that rest, and the next bar starts in phase.
export function pendulum(side, beat, strikes) {
    const bar = Math.floor(beat / 4);
    const span = strikes.includes(4 * (bar + 1)) ? 3 : 4;
    const phase = bar + Math.min(1, (beat - bar * 4) / span);
    const pivot = half + side * 148;
    const angle = -side * .43 * Math.cos(phase * Math.PI);
    const reach = 234 * smooth(Math.min(beat / 2, (17 - beat) / 2));
    return { pivot, angle, reach, phase, x: pivot + reach * Math.sin(angle), y: -40 + reach * Math.cos(angle) };
}

// Catch the moving field one beat before the accent. Only the marked
// hands re-aim during that beat. Bombs and ice can still clear the field.
export function catchBeat(a, at) {
    const release = a.anchor + at;
    const held = [];
    a.after(at - 1, () => {
        a.fx('freeze');
        a.clockHeld = true;
        for (const b of a.F.list) {
            if (!b.age || b.dead || b.frozen || b.strike === release) continue;
            const { spd, accel, minSpd, angVel, update } = b;
            held.push([b, { spd, accel, minSpd, angVel, update }]);
            b.spd = b.accel = b.minSpd = b.angVel = 0;
            b.update = null;
        }
    });
    a.after(at, () => {
        a.clockHeld = false;
        for (const [b, motion] of held) if (!b.dead) Object.assign(b, motion);
        a.fx('tick');
        a.sfx('tan2');
    });
}
