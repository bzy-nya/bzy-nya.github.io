// Boss runtime: phase list (non-spell / spell card), HP & timer, capture
// bonus, TH-style random repositioning, magic circle and sprite rendering.

import { A } from './assets.js';
import { renderSeal } from './boss-seals.js';
import { W, SPAWN_FRAMES } from './bullets.js';

const HP_SCALE = [0.8, 1, 1.15, 1.3];
export const PHASE_INVULN_FRAMES = 50;

// The active card is still outstanding. During the intermission pi still
// points at the completed card, so start at the following phase.
export function remainingSpells(b) {
    let left = 0;
    for (let i = Math.max(0, b.pi + (b.gap ? 1 : 0)); i < b.def.phases.length; i++) {
        if (b.def.phases[i].kind === 'spell') left++;
    }
    return left;
}

// Midboss sections end on a bar line. Where a plain multiplier would skip
// the first volley or outlast the interlude, author the solo HP per rank.
export function phaseHealth(phase, d, midboss, coop) {
    const hp = midboss && d >= 2 && phase.highRankHp
        ? phase.highRankHp[d - 2]
        : phase.hp * HP_SCALE[d] * (midboss ? 0.9 : 1);
    return Math.round(hp * (coop ? 1.38 : 1));
}

export function createBoss(def, x = W / 2, y = -60) {
    return {
        def,
        id: def.id,
        name: def.name,
        x, y, px: x, lean: 0, castAge: null, castWindup: SPAWN_FRAMES,
        mv: null, pose: null,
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

// The raised hand peaks on the eighth note when the volley leaves its flash.
// Sustained streams get a recovery interval instead of restarting every half-beat.
const CAST_RECOVERY = 12;

export function startBossCast(b, windup = SPAWN_FRAMES) {
    if (b.castAge !== null) return;
    b.castAge = 0;
    b.castWindup = windup;
}

export function stepBossMotion(b) {
    b.anim++;
    if (b.castAge !== null && ++b.castAge >= 8 * b.castWindup / 3 + CAST_RECOVERY) b.castAge = null;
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

export function renderBoss(g, b, frame, accent = 0, bp = 0) {
    const u = b.pose && !b.gap && !b.leaving ? (bp - b.pose.start) / b.pose.duration : -1;
    const held = u >= 0 && u < 1;
    const casting = b.phase && !b.gap && !b.leaving && b.castAge !== null && b.castAge < 8 * b.castWindup / 3;
    // Keep the fine lines behind the sprite quiet, with a pulse on release.
    if (b.circleAlpha > 0.01) {
        const release = held ? Math.min(1, 4 * u, 4 * (1 - u)) :
            casting ? Math.max(0, 1 - Math.abs(b.castAge - b.castWindup) / b.castWindup) : 0;
        renderSeal(g, b, frame, accent, release);
    }
    const sh = A.sprites[b.id];
    if (!sh?.image) return;
    // The asymmetric costume, hands and props keep their own side in every pose.
    let row;
    if (held) row = b.pose.side < 0 ? sh.rows.castLeft : b.pose.side > 0 ? sh.rows.castRight : sh.rows.cast;
    else if (casting) row = b.lean < -2 ? sh.rows.castLeft : b.lean > 2 ? sh.rows.castRight : sh.rows.cast;
    else if (b.lean < -1) row = b.lean < -4 ? sh.rows.left : sh.rows.leanLeft;
    else if (b.lean > 1) row = b.lean > 4 ? sh.rows.right : sh.rows.leanRight;
    else row = sh.rows.idle;
    // Reach, sustain on the two apex frames, recover on the final beat.
    const f = held ? Math.floor(u < .25 ? 12 * u : u < .75 ? 3 + (u - .25) * 4 : 5 + (u - .75) * 12) :
        casting ? Math.floor(3 * b.castAge / b.castWindup) : Math.floor(b.anim / 6) % sh.frames;
    g.save();
    g.imageSmoothingEnabled = false;
    g.translate(Math.round(b.x), Math.round(b.y));
    if (b.flash > 0) g.filter = `brightness(${1 + .075 * b.flash})`;
    // Boss frames are authored at canvas resolution.
    const { frameW: w, frameH: h } = sh;
    g.drawImage(sh.image, f * w, row * h, w, h, -w / 2, -h / 2, w, h);
    g.restore();
}
