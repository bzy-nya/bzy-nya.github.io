// Boss runtime: phase list (non-spell / spell card), HP & timer, capture
// bonus, TH-style random repositioning, magic circle and sprite rendering.

import { A, drawFrame } from './assets.js';
import { W, S, SPAWN_FRAMES } from './bullets.js';

export function createBoss(def, x = W / 2, y = -60) {
    return {
        def,
        id: def.id,
        name: def.name,
        x, y, px: x, lean: 0, castAge: null,
        mv: null,
        pi: -1,
        phase: null,
        hp: 1, maxHp: 1,
        timer: 0,
        t: 0,
        phaseT: 0,
        gap: 0,
        invuln: 0,
        captured: true,
        anim: 0,
        flash: 0,
        data: {},
        done: false,
        circleAlpha: 0
    };
}

export function bossMoveTo(b, x, y, frames = 50) {
    b.mv = { x0: b.x, y0: b.y, x1: x, y1: y, t: 0, d: Math.max(1, frames) };
}

// TH-style hop toward the player's side within the upper band.
export function bossWander(b, api, frames = 55, band = [130, 520, 110, 220]) {
    const p = api.nearestPlayer(b.x, b.y);
    let tx = b.x + (p.x > b.x ? 1 : -1) * (40 + Math.random() * 70);
    if (Math.random() < 0.3) tx = b.x - (tx - b.x);
    tx = Math.max(band[0], Math.min(band[1], tx));
    const ty = band[2] + Math.random() * (band[3] - band[2]);
    bossMoveTo(b, tx, ty, frames);
}

// The raised hand peaks at frame 12, when a normal volley leaves its spawn flash.
// Sustained streams get a recovery interval instead of restarting every half-beat.
const CAST_STEP = SPAWN_FRAMES / 3;
const CAST_DURATION = 8 * CAST_STEP;
const CAST_RECOVERY = 12;

export function startBossCast(b) {
    if (b.castAge === null) b.castAge = 0;
}

export function stepBossMotion(b) {
    b.anim++;
    if (b.castAge !== null && ++b.castAge >= CAST_DURATION + CAST_RECOVERY) b.castAge = null;
    if (b.flash > 0) b.flash--;
    if (b.mv) {
        const m = b.mv;
        m.t++;
        const u = Math.min(1, m.t / m.d);
        const e = 1 - (1 - u) ** 3;
        b.x = m.x0 + (m.x1 - m.x0) * e;
        b.y = m.y0 + (m.y1 - m.y0) * e;
        if (u >= 1) b.mv = null;
    }
    const d = Math.abs(b.x - b.px) < 0.25 ? 0 : Math.sign(b.x - b.px);
    b.lean += Math.sign(6 * d - b.lean);
    b.px = b.x;
}

// A line engraving for each spellcaster. The outer marks expand on the
// downbeat while the inner ring follows the wind-up of the actual volley.
const SEALS = {
    ruri: [5, '#a2e8ff', 'M0 -47 Q-29 -76 0 -99 Q29 -76 0 -47 M0 -70 L0 -94'],
    ruriko: [7, '#c8b7ff', 'M0 -53 L-21 -69 L0 -98 L21 -69 Z M-21 -69 H21 M0 -53 V-98'],
    souma: [12, '#ffc978', 'M0 -62 V-91 M-6 -76 V-84 M6 -76 V-84 M0 -89 l4 -5 l-4 -5 l-4 5 Z'],
    akane: [8, '#ffadb4', 'M-29 -72 Q0 -42 29 -72 Q0 -102 -29 -72 M0 -64 V-94'],
    yura: [9, '#caa9ff', 'M-24 -67 Q0 -48 24 -67 Q2 -58 -24 -67 M-6 -74 L0 -102 L6 -74 Z'],
    sorane: [12, '#ffe2ac', 'M-11 -71 L0 -96 L11 -71 Z M-5 -76 L0 -65 L5 -76 Z']
};
const engravings = new Map();
function drawSeal(g, b, frame, accent, release) {
    const [n, color, profile] = SEALS[b.id];
    if (!engravings.has(b.id)) engravings.set(b.id, new Path2D(profile));
    const spell = b.phase?.kind === 'spell';
    const size = (spell ? 1 : .79) + .038 * accent + .08 * release;
    g.save();
    g.translate(b.x, b.y);
    g.scale(size, size);
    g.rotate(frame * (spell ? -.0032 : .0037));
    g.strokeStyle = color;
    g.lineWidth = 1.3;
    g.globalAlpha = b.circleAlpha * (spell ? .48 : .22) * (.8 + .2 * accent);
    for (let i = 0; i < n; i++) {
        g.stroke(engravings.get(b.id));
        g.rotate(2 * Math.PI / n);
    }
    if (spell) {
        g.beginPath();
        g.arc(0, 0, 64, 0, 2 * Math.PI);
        g.moveTo(67, 0);
        g.arc(0, 0, 67, 0, 2 * Math.PI);
        g.stroke();
        g.globalAlpha *= .7;
        g.beginPath();
        g.arc(0, 0, 99, 0, 2 * Math.PI);
        g.stroke();
    }
    g.restore();
}

export function renderBoss(g, b, frame, accent = 0) {
    const casting = b.phase && !b.gap && !b.leaving && b.castAge !== null && b.castAge < CAST_DURATION;
    // Keep the fine lines behind the sprite quiet, with a pulse on release.
    if (b.circleAlpha > 0.01) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        const release = casting ? Math.max(0, 1 - Math.abs(b.castAge - SPAWN_FRAMES) / SPAWN_FRAMES) : 0;
        drawSeal(g, b, frame, accent, release);
        const pulse = 1 + accent * .04 + release * .06;
        drawFrame(g, 'effects', 'bossCircle', b.x, b.y, 0.47 * pulse, frame * 0.01, (0.24 + release * 0.09) * b.circleAlpha);
        drawFrame(g, 'effects', 'bossAura', b.x, b.y + 4, 0.78, 0, 0.19 * b.circleAlpha);
        g.restore();
    }
    const sh = A.sprites[b.id];
    if (!sh?.image) return;
    // The asymmetric costume, hands and props keep their own side in every pose.
    let row;
    if (casting) row = b.lean < -2 ? sh.rows.castLeft : b.lean > 2 ? sh.rows.castRight : sh.rows.cast;
    else if (b.lean < -1) row = b.lean < -4 ? sh.rows.left : sh.rows.leanLeft;
    else if (b.lean > 1) row = b.lean > 4 ? sh.rows.right : sh.rows.leanRight;
    else row = sh.rows.idle;
    const f = casting ? Math.floor(b.castAge / CAST_STEP) : Math.floor(b.anim / 6) % sh.frames;
    g.save();
    g.imageSmoothingEnabled = false;
    g.translate(Math.round(b.x), Math.round(b.y));
    if (b.flash > 0) g.filter = `brightness(${1 + .075 * b.flash})`;
    const dw = sh.frameW * S;
    const dh = sh.frameH * S;
    g.drawImage(sh.image, f * sh.frameW, row * sh.frameH, sh.frameW, sh.frameH, -dw / 2, -dh / 2, dw, dh);
    g.restore();
}
