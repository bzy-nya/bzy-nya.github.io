// Touhou-idiom danmaku helpers: rings, n-way fans, aimed lines, delayed
// redirects. All speeds are in screen px / frame at 60 fps.

const TAU = Math.PI * 2;

export function ring(F, x, y, n, ang0, spd, type, color, extra = {}) {
    const out = [];
    for (let i = 0; i < n; i++) {
        out.push(F.add({ x, y, ang: ang0 + (TAU * i) / n, spd, type, color, ...extra }));
    }
    return out;
}

// n-way fan centred on `center` with total spread `spread` (radians).
export function fan(F, x, y, n, center, spread, spd, type, color, extra = {}) {
    const out = [];
    if (n === 1) {
        out.push(F.add({ x, y, ang: center, spd, type, color, ...extra }));
        return out;
    }
    for (let i = 0; i < n; i++) {
        const a = center - spread / 2 + (spread * i) / (n - 1);
        out.push(F.add({ x, y, ang: a, spd, type, color, ...extra }));
    }
    return out;
}

// A "line" of bullets along one angle with stepped speeds (classic aimed stream).
export function line(F, x, y, ang, n, spd0, spd1, type, color, extra = {}) {
    const out = [];
    for (let i = 0; i < n; i++) {
        const s = n === 1 ? spd0 : spd0 + ((spd1 - spd0) * i) / (n - 1);
        out.push(F.add({ x, y, ang, spd: s, type, color, ...extra }));
    }
    return out;
}

// Fan of lines.
export function fanLines(F, x, y, ways, center, spread, n, spd0, spd1, type, color, extra = {}) {
    for (let w = 0; w < ways; w++) {
        const a = ways === 1 ? center : center - spread / 2 + (spread * w) / (ways - 1);
        line(F, x, y, a, n, spd0, spd1, type, color, extra);
    }
}

// Bullet that decelerates to a stop, waits, then re-aims at the player.
export function stopAndAim(stopAt, waitBeats, newSpd, accel = 0.06, jitter = 0) {
    return (b, ctx) => {
        if (ctx.bp < stopAt) return;
        // Lock when the clock stops. The cue and the eventual heading
        // agree even if the player dashes away during the rest.
        if (b.hint == null) {
            const p = ctx.nearestPlayer(b.x, b.y);
            b.hint = Math.atan2(p.y - b.y, p.x - b.x) + (jitter ? (Math.random() - .5) * jitter : 0);
        }
        if (ctx.bp < stopAt + waitBeats) {
            b.accel = 0;
            b.spd = 0;
        } else {
            b.update = null;
            b.ang = b.hint;
            b.hint = null;
            b.spd = 0;
            b.accel = accel;
            b.maxSpd = newSpd;
        }
    };
}

// Bullet that turns by `turn` radians at frame `at`.
export function turnAt(at, turn, newSpd = null) {
    return (b) => {
        if (b.age === at) {
            b.ang += turn;
            if (newSpd != null) b.spd = newSpd;
        }
    };
}

export function rand(a, b) {
    return a + Math.random() * (b - a);
}

export const DIFF = { easy: 0, normal: 1, hard: 2, lunatic: 3 };

// Pick by difficulty index.
export function dv(d, e, n, h, l) {
    return [e, n, h, l][d];
}
