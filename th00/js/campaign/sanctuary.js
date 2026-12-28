// The nave, compass and tilted sky each teach a different part of the
// final instrument's motion before the twelve stones start to sing.
import { project } from './spatial.js';

const sides = [-1, 1];
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

// A pair of concertina doors. The white jambs part first. Each pair of
// panels then swings about a common vertical hinge, one towards the eye,
// the other away. They settle half a beat before the next pair opens.
export function portico(e, a, v, reprise) {
    const start = a.anchor + .5;
    a.fx('portico', { start });
    const axis = 300 + (reprise ? -1 : 1) * [0, -89, 73, 0][v % 4];
    const gap = 55 - 8 * a.d;
    const speed = 3.32 + .32 * a.d;
    const height = 48;
    for (const side of sides) {
        const post = axis + side * gap;
        const reach = 304 - side * (post - 300);
        const fold = side * (v % 2 ? -1 : 1) * (reprise ? -1 : 1);
        const ink = reprise ? 'magenta' : 'cyan';
        const panels = Math.ceil(reach / (2 * [43, 29, 18, 14][a.d]));
        const shaft = 4 + a.d;
        let last, hinge, span, cx, cy, open, x0, y0;
        function transform(p, bp) {
            if (bp === last) return;
            if (last == null) { x0 = p.x; y0 = p.y; }
            last = bp;
            const t = Math.max(0, bp - start);
            open = ease(t / 2.5);
            const yaw = 1.36 - .87 * ease((t - .5) / 3);
            hinge = fold * open * reach * .41 * Math.sin(yaw);
            span = side * open * reach * Math.cos(yaw) / Math.cos(.49);
            cx = x0 + (post - x0) * open;
            cy = y0 + speed * a.framesPerBeat * t;
        }
        function bead(f, h, type, color, size, prev) {
            const ridge = 1 - Math.abs(2 * f - 1);
            const b = a.F.add({ x: e.x, y: e.y, spd: 0, type, color,
                update(p, c) {
                    transform(p, c.bp);
                    const z = hinge * ridge;
                    project(p, cx, cy, span * f, open * (height * h + 30 * f) - .29 * z, z, size);
                    if (c.bp >= start + 3.5) {
                        p.link = null;
                        p.spd = speed;
                        p.y -= speed;
                        p.update = null;
                    }
                } });
            if (b) b.link = prev;
            return b;
        }
        const posts = [];
        for (let i = 0; i <= shaft; i++) {
            const tip = i === 0 || i === shaft;
            posts.push(bead(0, 2 * i / shaft - 1, tip ? 'starL' : 'ball',
                tip ? 'white' : 'yellow', tip ? .74 : .9, posts.at(-1)));
        }
        for (const h of sides) {
            let prev = posts[h < 0 ? 0 : shaft];
            for (let i = 1; i <= 2 * panels; i++) {
                const joint = i === panels;
                prev = bead(i / (2 * panels), h, joint || h < 0 ? 'star' : 'ball',
                    joint ? 'yellow' : ink, joint ? 1.14 : .89, prev);
                if (joint && h < 0) {
                    let root = prev;
                    for (let j = 1; j < shaft; j++) {
                        root = bead(.5, 2 * j / shaft - 1, 'ball', ink, .76, root);
                    }
                }
            }
        }
    }
}

// At maximum bank the celestial north is horizontal. The corona splits
// into hanging blades. A missing group under the moon marks the crossing.
export function coronaBlades(e, a, v) {
    const start = a.anchor;
    const shadow = 300 + 90 * (v - 1);
    const gap = 71 - 10 * a.d;
    const total = 8 + 4 * a.d;
    const left = Math.round(total * (shadow - gap) / (600 - 2 * gap));
    const accents = new Set([0]); // voice() already sounds the leading note.
    if (!v) a.fx('transit', { start });
    for (const side of sides) {
        const count = side < 0 ? left : total - left;
        const span = (side < 0 ? shadow : 600 - shadow) - gap - 18;
        const color = side < 0 ? 'yellow' : 'cyan';
        for (let j = 0; j < count; j++) {
            const i = v === 1 ? j : count - j - 1;
            const f = i / (count - 1);
            const x = shadow + side * (gap + span * f);
            const y = 172 + 79 * (1 - f) + 15 * (i % 2);
            // Outer ranks strike first, then answer from the shadow on
            // the middle bar. Each blade stays rigid down to its pommel.
            const rank = Math.round(j * 3 / (count - 1));
            const release = start + 1.5 + .5 * rank;
            const delay = Math.ceil((release - a.bp) * a.framesPerBeat);
            const speed = 3.75 + .27 * a.d + .42 * f;
            function stone(dx, dy, type, ink, size, prev) {
                const b = a.F.add({ x: e.x, y: e.y, ang: Math.PI / 2, spd: speed,
                    type, color: ink, scale: size, delay, launchBeat: release, trail: type === 'knife',
                    prepare(p, c) {
                        const t = ease((c.bp - start) / 1.36);
                        const unfold = ease((c.bp - start - .4) / .95);
                        p.x = e.x + (x - e.x) * t + dx * unfold;
                        p.y = e.y + (y - e.y) * t + dy * unfold;
                        if (c.bp >= release) p.link = null;
                    } });
                if (b) b.link = prev;
                return b;
            }
            const tip = stone(0, 55, 'knife', color, 1);
            const guard = stone(0, 32, 'star', color, 1, tip);
            const grip = stone(0, 16, 'rice', 'white', .9, guard);
            stone(0, 0, 'ball', color, .69, grip);
            for (const s of sides) stone(s * 11, 29, 'pellet', color, .86, guard);
            if (tip && !accents.has(rank)) {
                accents.add(rank);
                tip.onLaunch = () => a.sfx('tan');
            }
        }
    }
}

// The singer opens one four-point compass. Its four facets share a
// tilted plane until the accent, then separate as rigid kites. The low
// pair clears a passage first, the high points peel out to the aisles.
export function compass(e, a, v) {
    const start = a.anchor + .5;
    const hand = v % 2 ? -1 : 1;
    const shift = v < 2 ? 61 : 89;
    const centre = 300 + hand * shift;
    const speed = 3.78 + .19 * a.d;
    const near = 1 + a.d, far = [3, 4, 6, 8][a.d];
    let last, x0, y0, x, y, open, cy, sy, cp, sp, time, split = false;

    function transform(p, c) {
        if (last === c.bp) return;
        if (last == null) { x0 = p.x; y0 = p.y; }
        last = c.bp;
        time = Math.max(0, c.bp - start);
        const u = Math.min(1, time / 2.35);
        open = ease(u) + .94 * u * (1 - u) ** 2;
        const yaw = hand * (.84 - .97 * ease((time - .8) / 2.2));
        const pitch = .56 - .24 * ease((time - 1) / 2);
        cy = Math.cos(yaw); sy = Math.sin(yaw);
        cp = Math.cos(pitch); sp = Math.sin(pitch);
        x = x0 + (centre - x0) * open;
        y = y0 + speed * a.framesPerBeat * time;
        if (!split && time >= 2.5) {
            split = true;
            a.fx('motif', { part: 'answer', side: hand, index: v, strength: .8 });
            a.sfx('tan');
        }
    }

    for (const side of sides) for (const row of sides) {
        const low = row > 0;
        const ink = side * row === hand ? 'yellow' : 'cyan';
        // Reserve room for the outward point and its full white sprite.
        const outside = side === hand ? 184 - shift : 163;
        const reach = low ? 52 - 6 * a.d : outside;
        const duration = low ? 1.15 : 1.85;
        function bead(r, w, type, color, size) {
            const X = side * (r - w) * Math.SQRT1_2;
            const Y = row * (r + w) * Math.SQRT1_2;
            const b = a.F.add({ x: e.x, y: e.y, spd: 0, type, color,
                update(p, c) {
                    transform(p, c);
                    const slip = side * reach * ease((time - 2.5) / duration);
                    const z = -X * sy;
                    project(p, x + slip, y, open * X * cy,
                        open * (Y * cp - z * sp), open * (z * cp + Y * sp), size);
                    if (time >= 2.5 + duration) {
                        p.update = null;
                        p.spd = speed;
                        p.y -= speed;
                    }
                } });
            if (b) b.rib = true;
            return b;
        }
        const root = bead(15, 0, 'star', ink, .94);
        const point = bead(127, 0, 'starL', 'white', .72);
        for (const dir of sides) {
            const shoulder = bead(45, dir * 29, 'star', ink, 1);
            let prev = root;
            for (let i = 1; i < near; i++) {
                const b = bead(15 + 30 * i / near, dir * 29 * i / near, 'ball', ink, .78);
                if (!b) return;
                b.link = prev;
                prev = b;
            }
            if (!shoulder) return;
            shoulder.link = prev;
            prev = shoulder;
            for (let i = 1; i < far; i++) {
                const b = bead(45 + 82 * i / far, dir * 29 * (1 - i / far), 'star', ink, .83);
                if (!b) return;
                b.link = prev;
                prev = b;
            }
            prev.endLink = point;
        }
        for (let i = 1; i <= a.d + 1; i++) {
            bead(23 + 75 * i / (a.d + 2), 0, 'ball', 'white', .64);
        }
    }
}

// The same quarter roll as the sanctuary (A2, bars 2..15). Fade the
// bank out along the aisles so the familiars can leave by either side.
function horizon(bar) {
    return bar < 2 || bar > 15 ? 0 : 1.46 * Math.sin(Math.PI * (bar - 2) / 13) ** 2;
}

export function bankedPair(path, start, offset) {
    const fly = path.motion;
    path.motion = (e, c) => {
        fly(e, c);
        const x = e.x - 300;
        const bank = horizon((offset + c.bp - start) / 4);
        const travel = Math.max(0, Math.min(1, (344 - Math.abs(x)) / 177));
        const arm = Math.sign(x) * 167 * travel;
        e.x += arm * (Math.cos(bank) - 1);
        e.y += arm * .58 * Math.sin(bank) + 35 * travel * (1 - Math.cos(bank));
    };
    return path;
}

// Each star and its tail travel along the same straight ray. After
// totality the echo leads, and a pair of flanking rays fans out behind
// the bright point. The middle of the fork is now open behind the tip.
export function meteors(e, a, v, side, reprise) {
    const n = 2 + a.d;
    const length = [4, 5, 6, 6][a.d];
    const hand = reprise ? -side : side;
    const color = side < 0 ? 'cyan' : 'magenta';
    const spacing = 540 / n;
    const offset = (hand > 0 ? [0, -.38, .32, -.18] : [.42, -.14, .12, -.46])[v % 4];
    for (let i = 0; i < n; i++) {
        const x = 300 + spacing * (i + offset - (n - 1) / 2);
        const angle = Math.atan2(710 - e.y, x - e.x);
        const swift = (i + v + (hand > 0 ? 1 : 0)) % 2 === 0;
        const speed = 4.65 + .22 * a.d + (swift ? .72 : 0);
        a.F.cue(e.x, e.y, angle, color, a.F.spawnFrames, swift ? 164 : 110);
        a.F.add({ x: e.x, y: e.y, ang: angle, spd: speed, type: 'starL',
            color, scale: .77, trail: true });
        const fork = reprise || (a.d >= 2 && swift);
        for (let j = 1; j < length; j++) {
            const u = j / (length - 1);
            const spread = fork ? .102 * u : 0;
            for (const dir of fork ? sides : [0]) {
                a.F.add({ x: e.x, y: e.y, ang: angle + dir * spread, spd: speed * (1 - .24 * u),
                    type: j === 1 ? 'star' : 'rice', color: j === 1 ? 'white' : color,
                    scale: 1.1 - .35 * u });
            }
        }
    }
}
