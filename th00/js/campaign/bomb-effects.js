// Bombs use the same low-resolution animation cels as options, impacts
// and grazing. The ice sheet itself is rendered in the bullet pass.
import { drawFrame } from './assets.js';
import { familiarAngle } from './bomb.js';

const tau = Math.PI * 2;
const fract = v => v - Math.floor(v);

export function bombBurst(bursts, b, kind, hit = false) {
    // Limit only the visual debris. Share one burst when a whole fan
    // freezes at its origin, but leave one reward per bullet.
    if (b.x < -24 || b.x > 624 || b.y < -24 || b.y > 824) return;
    if (!hit && bursts.length >= 192) return;
    for (let i = bursts.length - 1; i >= 0 && !bursts[i].t; i--) {
        const q = bursts[i];
        if (q.x === b.x && q.y === b.y && q.kind === kind && q.hit === hit) return;
    }
    const seed = fract(b.x * .0321 + b.y * .0757);
    bursts.push({ x: b.x, y: b.y, kind, hit, seed, t: 0, life: hit ? 18 : 13 + Math.floor(10 * seed) });
}

export function stepBursts(bursts) {
    let n = 0;
    for (const p of bursts) if (++p.t < p.life) bursts[n++] = p;
    bursts.length = n;
}

function burst(g, p) {
    const u = p.t / p.life;
    const wind = p.kind === 'petal';
    const a = tau * p.seed;
    const r = (1 - (1 - u) ** 3) * (p.hit ? 63 : 13 + 19 * p.seed);
    if (p.hit) {
        g.globalCompositeOperation = 'lighter';
        drawFrame(g, 'effects', 'bombFlash', p.x, p.y, .54 + u, a + u, .55 * (1 - u));
        g.globalCompositeOperation = 'source-over';
    } else {
        drawFrame(g, 'bullets', 'cancel.' + Math.floor(u * 16), p.x, p.y, .7, a, .65);
    }
    const n = p.hit ? 12 : 3;
    for (let i = 0; i < n; i++) {
        const dir = a + i * 2.4 + (wind ? u : 0);
        const x = p.x + Math.cos(dir) * r;
        const y = p.y + Math.sin(dir) * r + (wind ? -34 : 24) * u * u;
        const scale = (p.hit ? 1.65 : .86) * (1 - .66 * u);
        const frame = (i + (p.t >> 1)) & 3;
        drawFrame(g, 'effects', (wind ? 'option.daiyousei.' : 'option.cirno.') + frame,
            x, y, scale, dir + u * 4, .94 * (1 - u * u));
    }
}

// One pixel-painted tip and its afterimage. The narrow end is the
// leading edge used by the collision pass. Positive y points down.
let spear;
function icicle(g, x, y, angle, scale, alpha) {
    if (!spear) {
        spear = document.createElement('canvas');
        spear.width = 15; spear.height = 78;
        const pen = spear.getContext('2d');
        for (let row = 0; row < 78; row++) {
            const w = Math.ceil(6 * Math.min(row / 48, (78 - row) / 30));
            const rim = Math.round(1.7 * Math.sin(row * .15));
            pen.globalAlpha = Math.min(1, row / 45);
            pen.fillStyle = '#5844db'; pen.fillRect(6 - w, row, w * 2 + 2, 1);
            pen.fillStyle = '#50bdff'; pen.fillRect(7 - w, row, 2 * w, 1);
            pen.fillStyle = '#b9ffff'; pen.fillRect(7 - w, row, w, 1);
            pen.fillStyle = '#fff'; pen.fillRect(6 + rim, row, row > 68 ? 1 : 2, 1);
        }
    }
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.scale(scale, scale);
    g.globalAlpha *= alpha;
    g.drawImage(spear, -7, -78);
    g.restore();
}

// Show a wake behind each directed attack. Shortening the trail over
// the last frames lets the contact flash read even over dense ice.
function bolt(g, b, kind) {
    const green = kind === 'petal';
    const fall = kind === 'icicle';
    const x = b.target.x, y = b.target.y;
    for (let j = 14; j >= 0; j--) {
        const u = (b.age - j * .34) / b.duration;
        if (u < 0) continue;
        const k = 1 - u;
        const px = k * k * b.x + 2 * k * u * b.mx + u * u * x;
        const py = k * k * b.y + 2 * k * u * b.my + u * u * y;
        const dx = k * (b.mx - b.x) + u * (x - b.mx);
        const dy = k * (b.my - b.y) + u * (y - b.my);
        const angle = Math.atan2(dy, dx);
        const v = 1 - j / 15;
        if (j === 0) {
            if (fall) icicle(g, px, py, angle - Math.PI / 2, b.main ? 1.85 : 1.12, 1);
            else drawFrame(g, 'effects', 'option.' + (green ? 'daiyousei.' : 'cirno.') + ((b.age >> 1) & 3),
                px, py, (b.boss && b.main ? 3.2 : 1.9), angle + b.age * .2);
        } else {
            drawFrame(g, 'bullets', green ? 'spawn.green' : 'spawn.cyan', px, py,
                v * (b.boss ? 1.56 : 1.1), angle, .48 * v);
        }
    }
}

function sanctuary(g, f) {
    const { x, y, radius, t } = f;
    // The thin bright tips stay exactly on the clear boundary. Their
    // wakes recede into the protected side. The last light fades inward.
    const n = 12;
    const opacity = Math.min(1, (f.life - t) / 10);
    g.globalAlpha *= opacity;
    for (let i = 0; i < n; i++) {
        const angle = familiarAngle(f, i);
        for (let j = 38; j >= 0; j--) {
            const a = angle - .0137 * j;
            const r = radius - j * (.44 + .35 * Math.sin(.18 * t + i));
            const px = x + r * Math.cos(a), py = y + r * Math.sin(a);
            if (px < -40 || px > 640 || py < -40 || py > 840) continue;
            const k = 1 - j / 39;
            drawFrame(g, 'bullets', j < 5 ? 'spawn.yellow' : j % 3 ? 'spawn.green' : 'spawn.cyan',
                px, py, 1.28 * k + .24, a, .18 + .19 * k);
            if (j === 0 || j === 17) {
                drawFrame(g, 'effects', 'option.daiyousei.' + (((t + i * 3) >> 2) & 3),
                    px, py, j ? 1 : 1.98, a, j ? .58 : .99);
            }
        }
    }
    // Smaller motes detach from the leading lights into the sanctuary.
    for (let i = 0; i < 80; i++) {
        const age = (t + 13 * i) % 46;
        const a = i * 2.4 + .036 * (t - age) + .21 * Math.sin(.13 * age + i);
        const r = radius * (1 - age / 51);
        const px = x + r * Math.cos(a), py = y + r * Math.sin(a);
        drawFrame(g, 'effects', 'option.daiyousei.' + ((age >> 2) & 3), px, py,
            .6 + .4 * Math.sin(.53 * age), a - age * .16, .7 * (1 - age / 46));
    }
}

export function renderBombFx(g, run) {
    if (!run.bombFx.length && !run.bombBursts.length) return;
    g.save();
    g.imageSmoothingEnabled = false;
    for (const f of run.bombFx) {
        g.save();
        if (f.kind === 'petal') sanctuary(g, f);
        else if (f.kind === 'icicle') {
            for (const d of f.rain) icicle(g, d.x, d.y, -d.lean, 1.2 + (d.speed - 23) * .1, .87);
        } else {
            // The first impulse travels out from the pilot. Let the actual
            // frozen barrage carry the rest of the spell, even if sparse.
            for (let j = 0; j < 42; j++) {
                const u = f.t / 52;
                if (u >= 1) break;
                const a = j * 2.4 + .26 * u;
                const r = f.t * (15 + j % 9);
                drawFrame(g, 'effects', 'option.cirno.' + (((f.t + j) >> 1) & 3),
                    f.x + r * Math.cos(a), f.y + r * Math.sin(a),
                    1 + .68 * Math.sin(j), a + u * 3, 1 - u);
            }
        }
        g.restore();
        for (const b of f.bolts) bolt(g, b, f.kind);
    }
    for (const p of run.bombBursts) burst(g, p);
    g.restore();
}
