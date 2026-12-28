// Logical playfield pixels. The simulation owns the frost and the travelling
// attacks. Rendering samples the same positions, even on a paused frame.
const sq = (p, x, y) => (p.x - x) ** 2 + (p.y - y) ** 2;
const VOLLEY = 12, FLIGHT = 18;
const freeze = (b, kind, wait, life) => {
    b.frost = kind;
    b.frostDelay = wait;
    b.frostLife = b.frozen = life;
};

export function castBomb(owner, name, field, boss) {
    const { x, y, char, focus } = owner;
    const ice = char === 'cirno';
    const f = { owner, char, focus, x, y, name, t: 0, life: ice ? 150 : 130,
        kind: !ice ? 'petal' : focus ? 'icicle' : 'snow',
        bossPhase: boss?.phase, bolts: [], rain: [], radius: 0 };
    if (ice) {
        // Stop time for these bullets immediately. The opaque ice and the
        // shatter follow the distance from the caster or the falling sleet.
        for (const b of field.list) {
            const distance = Math.sqrt(sq(b, x, y));
            const wave = focus ? Math.min(distance, Math.max(0, b.y) + 32 * (1 + Math.cos(.052 * b.x))) : distance;
            const wait = Math.min(34, Math.floor(wave / 23));
            freeze(b, f.kind, wait, 60 + Math.floor(wait * .85));
        }
        field.cues.length = 0;
    }
    return f;
}

// Successive combs fall from the top. Each icicle freezes the whole strip
// it travelled this tick so a fast tip cannot skip a stationary shot.
function fall(f) {
    if (f.t % 11 === 1 && f.t <= 111) {
        const shift = (f.t * 37) % 70;
        for (let i = -1; i < 10; i++) {
            f.rain.push({ x: i * 70 + shift, y: -18 - ((i + 11) * 47 + f.t) % 97,
                speed: 23 + (i + 11 + f.t) % 7, lean: .09 * Math.sin(i * 6.7 + f.t * .1) });
        }
    }
    for (const drop of f.rain) {
        drop.x += drop.lean * drop.speed;
        drop.y += drop.speed;
    }
    f.rain = f.rain.filter(drop => drop.y < 970);
}

// Advance before collision for BOTH pilots. The sanctuary covers the
// visible wavefront, including its initial burst at point blank range.
export function clearBomb(f, field, cancel) {
    f.x = f.owner.x;
    f.y = f.owner.y;
    f.t++;
    if (f.kind === 'petal') {
        const t = Math.min(1, f.t / 80);
        f.radius = 54 + 466 * (1 - (1 - t) ** 1.65);
        const inside = b => sq(b, f.x, f.y) <= f.radius ** 2;
        field.cancelWhere(inside, cancel, { flash: false });
        field.cues = field.cues.filter(q => !inside(q));
    } else if (f.kind === 'icicle') {
        fall(f);
        for (const b of field.list) {
            if (b.frozen) continue;
            if (sq(b, f.x, f.y) < 92 ** 2 || f.rain.some(drop =>
                Math.abs(b.x - drop.x) < 40 + b.r && b.y <= drop.y && b.y > drop.y - drop.speed - 12)) {
                freeze(b, f.kind, 0, 27);
            }
        }
    } else if (!(f.t % 10)) {
        for (const b of field.list) if (!b.frozen) freeze(b, f.kind, 0, 40);
        field.cues.length = 0;
    }
}

export function familiarAngle(f, index) {
    return index * Math.PI / 6 + .036 * f.t;
}

// Pick a visible light on the side of the wave facing the boss.
function familiar(f, target, hand) {
    let best = f, distance = Infinity;
    for (let i = 0; i < 12; i++) {
        const a = familiarAngle(f, i);
        const x = f.x + f.radius * Math.cos(a), y = f.y + f.radius * Math.sin(a);
        if (x < 0 || x > 600 || y < 0 || y > 800) continue;
        const d = sq(target, x - hand * 145, y);
        if (d < distance) { distance = d; best = { x, y }; }
    }
    return best;
}

// One moving point per shot. Flight and trails use a quadratic arc between
// the casting position, a launch tangent and the current position of the foe.
function launch(f, target, boss, hand, shards) {
    const petal = f.kind === 'petal', rain = f.kind === 'icicle';
    const origin = rain ? { x: target.x + hand * 96, y: -52 } : petal ? familiar(f, target, hand) : f;
    const reach = petal ? 103 : 151;
    // The broken ice comes back as a volley. Resolve damage once at
    // contact, independent of how much ice there was to throw.
    const count = boss ? (shards.length > 4 ? 5 : 3) : 1;
    for (let j = 0; j < count; j++) {
        const { x, y } = shards.pop() || origin;
        const arc = count === 1 ? hand : hand * (2 * j / (count - 1) - 1);
        f.bolts.push({ x, y, mx: x + arc * (rain ? 85 : reach), my: rain ? y + 34 : y - 183,
            target, phase: target.phase, boss, age: 0, duration: FLIGHT, main: j === 0 });
    }
}

export function strikeBomb(f, run, hit) {
    if (f.t % VOLLEY === 1 && f.t + FLIGHT - 1 <= f.life) {
        const hand = (f.t - 1) % (2 * VOLLEY) ? 1 : -1;
        const shards = f.kind === 'snow'
            ? run.bombBursts.filter(p => p.kind === 'snow' && !p.hit && p.t <= 11) : [];
        for (const b of [run.midboss, run.boss]) {
            if (b?.phase && b.phase === f.bossPhase && !b.leaving && !b.done && !b.gap) {
                launch(f, b, true, hand, shards);
            }
        }
        if (f.kind !== 'petal') {
            for (const e of run.enemies) {
                if (e.gone || e.dead || e.depthScale < .8 || e.y < -16) continue;
                launch(f, e, false, e.x > f.x ? 1 : -1, shards);
            }
        }
    }
    if (f.kind === 'petal' && f.t % 6 === 0) {
        for (const e of run.enemies) if (sq(e, f.x, f.y) <= f.radius ** 2) hit(e, false, 14);
    }
    let n = 0;
    for (const bolt of f.bolts) {
        const b = bolt.target;
        if (b.dead || b.gone || b.done || b.leaving || b.phase !== bolt.phase || b.gap) continue;
        if (++bolt.age < bolt.duration) f.bolts[n++] = bolt;
        else if (bolt.main) {
            // Bundle the old four-frame hits into each volley. Credit the
            // final partial interval on the last impact, including its score.
            if (bolt.boss) {
                const start = f.t === FLIGHT ? 0 : f.t - VOLLEY;
                const end = f.t + VOLLEY > f.life ? f.life : f.t;
                const hits = Math.floor(end / 4) - Math.floor(start / 4);
                hit(b, true, hits * (f.kind === 'petal' ? 9 : 8), hits);
            } else hit(b, false, 24);
        }
    }
    f.bolts.length = n;
}
