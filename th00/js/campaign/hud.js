// Touhou-style presentation layer: score HUD, boss bar / timer / spell name,
// spell-card declaration cut-in, dialogue, stage title, BGM caption, banners.

import { A, drawFrame, frameOf } from './assets.js';
import { W, H } from './bullets.js';
import { HAN, dialogueLines } from './typography.js';

const LATIN = '"Hoefler Text", "Georgia", "Times New Roman", serif';
const NUMBERS = 'Georgia, "Times New Roman", serif';
const GOLD = '#ecc98e';
const IVORY = '#fff6df';
const WHITE = '#f4f8ff';
const STAGE = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
const RANK_COLOR = ['#a4f6c6', '#a8e0ff', '#ffd09b', '#fface0'];

function gradient(g, x0, y0, x1, y1, ...colors) {
    const paint = g.createLinearGradient(x0, y0, x1, y1);
    colors.forEach((color, i) => paint.addColorStop(i / (colors.length - 1), color));
    return paint;
}

function line(g, color, ...points) {
    g.beginPath();
    g.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
    g.strokeStyle = color;
    g.lineWidth = 1;
    g.stroke();
}

function star(g, x, y, size, color, height = 1.35) {
    g.beginPath();
    for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const r = (i % 2 ? .29 : 1) * size;
        g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * height);
    }
    g.closePath();
    g.fillStyle = color;
    g.fill();
}

function circle(g, r, color) {
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.strokeStyle = color;
    g.lineWidth = 1;
    g.stroke();
}

function ticks(g, radius, count, color) {
    g.save();
    g.beginPath();
    for (let i = 0; i < count; i++) {
        g.moveTo(0, -radius);
        g.lineTo(0, -radius + (i % 5 ? 2 : 5));
        g.rotate(2 * Math.PI / count);
    }
    g.strokeStyle = color;
    g.lineWidth = 1;
    g.stroke();
    g.restore();
}

function text(g, value, x, y, font, color, align = 'left', spacing = 0, limit = W, outline = false) {
    g.save();
    g.font = font;
    g.letterSpacing = spacing + 'px';
    g.textAlign = align;
    g.textBaseline = 'middle';
    if (outline) {
        g.lineJoin = 'round';
        g.lineWidth = 3.1;
        g.strokeStyle = 'rgba(2,7,24,.93)';
        g.shadowColor = '#030718';
        g.shadowBlur = 3;
        g.strokeText(value, x, y, limit);
        g.shadowBlur = 0;
    }
    g.fillStyle = color;
    g.fillText(value, x, y, limit);
    g.restore();
}

function fmtScore(n) {
    return Math.floor(n).toString().padStart(9, '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function dial(g, run, difficulty, boss) {
    g.save();
    g.translate(W / 2, 33);
    // Clip the lower ticks at the difficulty label without covering the stage.
    g.save();
    g.beginPath();
    g.rect(-40, -32, 80, 36);
    g.clip();
    circle(g, 29, '#dcbd86ad');
    circle(g, 24.5, '#7f99b789');
    ticks(g, 28, 60, '#ffda96d9');
    g.restore();
    for (const sign of [-1, 1]) star(g, sign * 31, -2, 4.7, GOLD, 1);

    if (boss) {
        const sec = Math.max(0, boss.timer / 60);
        const clock = sec < 10 ? sec.toFixed(2) : String(Math.floor(sec)).padStart(2, '0');
        text(g, clock, 0, -9, `bold ${sec < 10 ? 18 : 26}px ${NUMBERS}`, sec < 10 ? '#ff8b89' : IVORY, 'center', 0, 45, true);
    } else {
        text(g, STAGE[run.stageN], 0, -6, `italic bold 23px ${NUMBERS}`, IVORY, 'center', 0, 45, true);
    }
    const color = RANK_COLOR[run.d];
    g.beginPath();
    g.moveTo(-42, 14);
    g.lineTo(-34, 4);
    g.lineTo(34, 4);
    g.lineTo(42, 14);
    g.lineTo(34, 24);
    g.lineTo(-34, 24);
    g.closePath();
    g.lineWidth = .8;
    g.strokeStyle = '#c9a771be';
    g.stroke();
    for (const sign of [-1, 1]) star(g, sign * 34, 14, 2.7, color);
    text(g, difficulty, 0, 15, `italic bold 16px ${LATIN}`, color, 'center', .35, 57, true);
    g.restore();
}

export function renderHud(g, run, hiScore, difficulty, boss) {
    g.save();
    for (const sign of [1, -1]) {
        g.save();
        if (sign < 0) { g.translate(W, 0); g.scale(-1, 1); }
        const brass = gradient(g, 0, 0, 270, 0, '#ecbe7b15', '#edcc8f70', '#c9985566', '#f5d490b8');
        line(g, brass, 12, 7.5, 238, 7.5, 255, 18.5, 264, 18.5);
        line(g, '#e9c98e55', 231, 4.5, 247, 4.5, 262, 14.5, 275, 14.5);
        star(g, 256, 18.5, 2.5, GOLD);
        line(g, '#d2b37a8c', 224, 57.5, 239, 57.5, 253, 47.5, 265, 47.5);
        g.restore();
    }

    g.save();
    g.shadowColor = '#030718';
    g.shadowBlur = 3;
    g.shadowOffsetY = 1;
    drawFrame(g, 'hud', 'label.hiScore', 50, 23, .94);
    drawFrame(g, 'hud', 'label.score', 39, 48, .99);
    drawFrame(g, 'hud', 'label.graze', 410, 23, .94);
    drawFrame(g, 'hud', 'label.point', 526, 23, .94);
    g.restore();
    text(g, fmtScore(Math.max(hiScore, run.score)), 226, 22, `bold 17px ${NUMBERS}`, '#cee1f8', 'right', .25, 136, true);
    text(g, fmtScore(run.score), 226, 46, `bold 21px ${NUMBERS}`, WHITE, 'right', .25, 137, true);
    for (const [x, value] of [[410, run.graze], [526, run.pointItems]]) {
        text(g, value.toLocaleString('en-US'), x, 46, `bold 18px ${NUMBERS}`, WHITE, 'center', .18, 102, true);
    }
    line(g, gradient(g, 0, 15, 0, 55, '#86a9dc11', '#a2c9f066', '#86a9dc11'), 468.5, 15, 468.5, 55);
    star(g, 468.5, 35, 2.1, '#eed09ac9');
    dial(g, run, difficulty, boss);
    if (!boss) {
        const trim = gradient(g, 8, 0, W - 8, 0, '#ffcd7500', GOLD, '#f1cc8b88', GOLD, '#ffcd7500');
        line(g, trim, 8, 63.5, W - 8, 63.5);
        star(g, W / 2, 63, 4, GOLD);
    }
    g.restore();
}

// Distance to each block, so a player at the left edge only fades what it overlaps.
function edgeOpacity(players, x, y, halfWidth, halfHeight) {
    let alpha = 1;
    for (const p of players) {
        if (!p.alive) continue;
        const dx = Math.max(0, Math.abs(p.x - x) - halfWidth);
        const dy = Math.max(0, Math.abs(p.y - y) - halfHeight);
        const t = Math.max(0, Math.min(1, (Math.hypot(dx, dy) - 8) / 87));
        alpha = Math.min(alpha, .1 + .9 * t * t * (3 - 2 * t));
    }
    return alpha;
}

// Cache the outlined icons once. Both come from the supplied TH17 pickup sheet.
let cachedIcons;
function stockIcons() {
    if (cachedIcons) return cachedIcons;
    const icons = document.createElement('canvas');
    icons.width = 64;
    icons.height = 32;
    const g = icons.getContext('2d');
    for (const [sourceX, x] of [[307, 5], [371, 37]]) {
        const draw = () => g.drawImage(A.atlases.pickups.image, sourceX, 405, 32, 32, x, 5, 22, 22);
        g.shadowColor = '#030825';
        g.shadowOffsetY = 1;
        g.shadowBlur = 3;
        draw();
        g.shadowOffsetY = -.8;
        g.shadowBlur = 1.5;
        draw();
    }
    cachedIcons = icons;
    return icons;
}

function stock(g, players, life, count, pieces, bottom) {
    const n = count + Number(pieces > 0);
    if (!n) return;
    const x = life ? 20 : W - 20;
    const halfHeight = (n - 1) * 12;
    const icons = stockIcons();
    g.save();
    g.globalAlpha *= edgeOpacity(players, x, bottom - halfHeight, 12, halfHeight + 11);
    for (let i = 0; i < n; i++) {
        const y = bottom - 24 * i;
        if (i === count) {
            // Reveal the last icon clockwise from twelve o'clock, one third per piece.
            const start = -Math.PI / 2;
            g.beginPath();
            g.moveTo(x, y);
            g.arc(x, y, 24, start, start + 2 * Math.PI * pieces / 3);
            g.closePath();
            g.clip();
        }
        g.drawImage(icons, life ? 0 : 32, 0, 32, 32, x - 16, y - 16, 32, 32);
    }
    g.restore();
}

function gauge(g, player, y, players) {
    const ice = player.char === 'cirno';
    const color = ice ? '#96ddfc' : '#89efcb';
    const cost = ice ? 20 : 25;
    const offset = player.coop ? 22 : 0;
    g.save();
    g.globalAlpha *= edgeOpacity(players, 77 + offset / 2, y, 77 + offset / 2, 9);
    g.translate(0, y);
    if (player.coop) text(g, player.slot + 'P', 10, 0, `bold 12px ${NUMBERS}`, color, 'left', 0, 20, true);
    g.translate(offset, 0);
    text(g, ice ? '冷气' : '妖力', 12, 0, `700 16px ${HAN}`, color, 'left', .6, 35, true);
    g.shadowColor = '#051225';
    g.shadowOffsetY = 1;
    g.shadowBlur = 2;
    g.fillStyle = gradient(g, 0, -2, 0, 4, WHITE, color, '#43819f');
    g.fillRect(52, -2, player.gauge, 5);
    for (const v of [-3.5, 4.5]) line(g, '#daedffc7', 51, v, 154, v);
    for (let j = cost; j <= 100; j += cost) line(g, j <= player.gauge ? '#284261a8' : '#dcf2ffb5', 52.5 + j, -2, 52.5 + j, 3);
    star(g, 52 + cost, -6, 3, GOLD, 1);
    star(g, 51, 0, 3.8, '#b9e6f4');
    g.restore();
}

function power(g, player, y, players) {
    const color = player.char === 'cirno' ? '#96ddfc' : '#89efcb';
    g.save();
    g.globalAlpha *= edgeOpacity(players, player.coop ? 510 : 521, y, player.coop ? 82 : 70, 10);
    g.shadowColor = '#03071c';
    g.shadowBlur = 5;
    g.shadowOffsetY = 1;
    if (player.coop) text(g, player.slot + 'P', 430, y, `bold 12px ${NUMBERS}`, color, 'left', 0, 20, true);
    drawFrame(g, 'hud', 'label.power', 482, y);
    drawFrame(g, 'hud', 'label.power', 482, y, 1, 0, .7);
    text(g, player.power.toFixed(2), 515, y - 1, `bold 19px ${NUMBERS}`, '#fff7e2', 'left', .12, 40, true);
    text(g, '/4.00', 557, y + 1, `bold 13px ${NUMBERS}`, '#f3d9ee', 'left', 0, 34, true);
    g.restore();
}

export function renderResources(g, run) {
    if (run.dialogue) return;
    const players = run.players;
    const bottom = H - 54 - (players.length - 1) * 22;
    stock(g, players, true, run.lives, run.lifePieces, bottom - 1);
    stock(g, players, false, run.bombs, run.bombPieces, bottom);
    players.forEach((p, i) => {
        const y = H - 18 - (players.length - 1 - i) * 22;
        gauge(g, p, y, players);
        power(g, p, y, players);
    });
}

// ---------------------------------------------------------------------------
// Boss presentation
// ---------------------------------------------------------------------------
export function renderBossBar(g, b, starsLeft) {
    const y = 74;
    const x0 = 26;
    const x1 = W - 26;
    const ratio = Math.max(0, b.hp / b.maxHp);
    const spell = b.phase?.kind === 'spell';
    g.save();
    // track
    drawFrame(g, 'hud', 'bossHP.left', x0, y, 1);
    drawFrame(g, 'hud', 'bossHP.right', x1, y, 1);
    const fe = frameOf('hud', 'bossHP.empty');
    const at = A.atlases.hud;
    const inner0 = x0 + 10;
    const inner1 = x1 - 10;
    g.imageSmoothingEnabled = false;
    g.drawImage(at.image, fe.x, fe.y, fe.w, fe.h, inner0, y - 8, inner1 - inner0, 16);
    const ff = frameOf('hud', spell ? 'bossHP.spell' : 'bossHP.fill');
    g.drawImage(at.image, ff.x, ff.y, ff.w, ff.h, inner0, y - 8, (inner1 - inner0) * ratio, 16);
    g.restore();

    g.save();
    const font = `900 19px ${HAN}`;
    text(g, b.name, 21, 94, font, '#ffdea4', 'left', 1.25, 133, true);
    g.font = font;
    g.letterSpacing = '1.25px';
    const start = 34 + Math.min(133, g.measureText(b.name).width);
    for (let i = 0; i < starsLeft; i++) {
        const current = i === 0 && spell && !b.gap;
        g.shadowColor = current ? '#ffca55' : '#030718';
        g.shadowBlur = current ? 6 : 3;
        drawFrame(g, 'hud', 'bomb.full', start + 17 * i, 95, current ? .85 : .73);
    }
    g.restore();
}

export const SPELL_SLIDE_END = 70;
export function renderSpellName(g, dec, docked = false) {
    if (!dec) return;
    const slide = docked ? 1 : Math.min(1, Math.max(0, (dec.t - 30) / (SPELL_SLIDE_END - 30)));
    const y = 94 + (H * .46 - 94) * (1 - slide) ** 3;
    const edge = W - 18;
    const font = `900 21px ${HAN}`;
    g.save();
    g.globalAlpha *= Math.min(1, dec.t / 14);
    g.translate(0, y);
    g.font = font;
    g.letterSpacing = '.8px';
    const width = Math.max(211, Math.min(315, g.measureText(dec.name).width));
    const cx = edge - width / 2;

    if (slide < 1) {
        g.save();
        g.globalAlpha *= 1 - slide;
        g.translate(cx, 10);
        g.scale(1, .24);
        const r = width / 2 + 65;
        const wash = g.createRadialGradient(0, 0, 12, 0, 0, r);
        wash.addColorStop(0, '#061129b5');
        wash.addColorStop(.63, '#07132e8c');
        wash.addColorStop(1, '#07142a00');
        g.fillStyle = wash;
        g.fillRect(-r, -r, 2 * r, 2 * r);
        g.restore();
    }

    text(g, dec.name, cx, 0, font, '#fffaf2', 'center', .8, 315, true);
    const x0 = edge - width - 18;
    line(g, gradient(g, x0, 0, edge, 0, '#fbe5b400', '#ffcfbab7', '#ffe5c7d4', '#ffedc8bd'), x0, 12.5, edge, 12.5);
    star(g, edge, 12.5, 2.6, GOLD);
    if (slide === 1) {
        const labelFont = `italic bold 14px ${LATIN}`;
        const scoreFont = `bold 13px ${NUMBERS}`;
        const bonus = dec.failed ? 'Failed' : dec.bonus.toLocaleString('en-US');
        const parts = [
            ['Bonus', labelFont, dec.failed ? '#d7adbf' : '#ffe6ac', 6],
            [bonus, scoreFont, dec.failed ? '#d7adbf' : IVORY, 17],
            ['History', labelFont, '#ffe6ac', 6],
            [dec.history.join('/'), scoreFont, IVORY, 0]
        ];
        g.letterSpacing = '0px';
        const widths = parts.map(([str, face, , gap]) => {
            g.font = face;
            return g.measureText(str).width + gap;
        });
        const total = widths.reduce((a, b) => a + b, 0);
        let x = Math.min(edge - total, cx - total / 2);
        parts.forEach(([str, face, color], i) => {
            text(g, str, x, i % 2 ? 23 : 24, face, color, 'left', 0, W, true);
            x += widths[i];
        });
    }
    g.restore();
}

export function renderCutin(g, cut) {
    if (!cut) return;
    const portrait = A.portraits[cut.id];
    const img = portrait?.normal;
    const t = cut.t;
    if (!img || t > 100) return;
    const k = t / 100;
    const alpha = t < 15 ? t / 15 : t > 70 ? Math.max(0, (100 - t) / 30) : 1;
    // Keep eyes clear of both the rising spell name and the banner.
    const gaze = portrait.gaze;
    const h = gaze ? 628 : 520;
    const scale = h / img.height;
    const w = img.width * scale;
    const x = gaze ? 459 - gaze.x * scale + 162 * (1 - k) ** 9 - 60 * k
                   : W - w * 0.9 + 120 * (1 - k) - 160 * k;
    const y = gaze ? 304 - gaze.y * scale - 48 * k : 140 + 160 * (1 - k);
    g.save();
    g.globalAlpha = alpha * 0.92;
    g.drawImage(img, x, y, w, h);
    g.restore();
    // "Spell Card Attack!!" banner sweep
    if (t < 90) {
        g.save();
        g.globalAlpha = Math.min(1, t / 10) * (t > 70 ? (90 - t) / 20 : 1);
        drawFrame(g, 'hud', 'banner.spellCardAttack', W * 0.5 + (1 - k) * 60, H * 0.56, 1);
        g.restore();
    }
}

// Enemy position marker on the bottom edge.
export function renderEnemyMarker(g, x) {
    drawFrame(g, 'hud', 'enemy', Math.max(40, Math.min(W - 40, x)), H - 10, 0.8, 0, 0.85);
}

// Centre banners: Get Spell Card Bonus / Bonus Failed / Extend / Full Power ...
export function renderBanners(g, banners) {
    for (const b of banners) {
        const a = b.t < 10 ? b.t / 10 : b.t > b.life - 20 ? Math.max(0, (b.life - b.t) / 20) : 1;
        drawFrame(g, 'hud', `banner.${b.key}`, W / 2, b.y, 1, 0, a);
        if (b.value != null) {
            g.save();
            g.globalAlpha = a;
            text(g, b.value.toLocaleString('en-US'), W / 2, b.y + 32, `bold 19px ${NUMBERS}`, IVORY, 'center', 0, W, true);
            g.restore();
        }
    }
}

// ---------------------------------------------------------------------------
// Dialogue
// ---------------------------------------------------------------------------
// A soft dusk wash blends the figures into the page. A cropped armillary
// sphere sits in the margin, out of the way of the typewriter.
function dialoguePanel(g, speaker, dlg) {
    const right = speaker.side === 'right';
    const ink = speaker.color;
    const edge = right ? W - 44 : 44;
    const dir = right ? -1 : 1;
    const align = right ? 'right' : 'left';
    const top = 640;
    g.save();
    g.fillStyle = gradient(g, 0, top - 102, 0, top + 68,
        '#080e2700', '#070c241a', '#050a205f', '#060d27cf', '#060e27f5');
    g.fillRect(0, top - 102, W, H - top + 102);
    const tint = g.createRadialGradient(edge, H + 10, 0, edge, H + 10, 294);
    tint.addColorStop(0, ink + '38');
    tint.addColorStop(1, ink + '00');
    g.fillStyle = tint;
    g.fillRect(0, 0, W, H);
    g.save();
    g.translate(right ? -32 : W + 32, H + 27);
    g.rotate(-.43);
    g.globalAlpha *= .17;
    circle(g, 149, ink);
    circle(g, 140, GOLD);
    circle(g, 102, ink);
    ticks(g, 149, 108, GOLD);
    for (const r of [-.3, .92]) {
        g.beginPath();
        g.ellipse(0, 0, 177, 69, r, 0, 2 * Math.PI);
        g.strokeStyle = ink;
        g.stroke();
    }
    g.restore();

    // Small, colour-keyed rosette on the speaking side of the name rule.
    g.save();
    g.translate(edge, top + 2);
    g.shadowColor = ink;
    g.shadowBlur = 7;
    star(g, 0, 0, 9.5, IVORY, 1.65);
    g.shadowBlur = 0;
    circle(g, 11, ink + 'b0');
    g.rotate(Math.PI / 4);
    star(g, 0, 0, 12, ink + 'ba', 1);
    g.restore();
    const nx = edge + 25 * dir;
    const nameFont = `700 24px ${HAN}`;
    text(g, speaker.name, nx, top, nameFont, ink, align, 1.4, 192, true);
    g.font = nameFont;
    g.letterSpacing = '1.4px';
    const end = nx + dir * (g.measureText(speaker.name).width + 20);
    if (speaker.title) {
        star(g, end - 3 * dir, top + 2, 2.7, GOLD);
        text(g, speaker.title, end + dir * 12, top + 2, `16px ${HAN}`, '#e9e3d3', align, 1, 200, true);
    }
    const a = edge - 17 * dir, b = W - a;
    const rail = gradient(g, a, 0, b, 0, ink, '#ffe2abb0', '#d2ceef56', '#e4d3ff00');
    line(g, rail, a, top + 24.5, b, top + 24.5);
    line(g, ink + 'a8', a + dir * 4, top + 27.5, end - dir * 12, top + 27.5, end - dir * 8, top + 24.5);
    star(g, a, top + 24.5, 3.1, GOLD);

    g.font = `21px ${HAN}`;
    g.letterSpacing = '.7px';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillStyle = '#fffaf0';
    g.shadowColor = '#040718';
    g.shadowBlur = 3;
    g.shadowOffsetY = 1;
    const value = dlg.lines[dlg.index].text;
    const rows = dlg.rows ??= dialogueLines(g, value, W - 86);
    let remaining = Math.floor(dlg.chars);
    for (let i = 0; i < rows.length && remaining > 0; i++) {
        g.fillText(rows[i].slice(0, remaining), 39, top + 56 + 34 * i);
        remaining -= rows[i].length;
    }
    if (dlg.chars >= value.length) {
        const f = .5 + .5 * Math.sin(dlg.t * .082);
        g.translate(W - 44, H - 31 + 2 * f);
        g.shadowColor = ink;
        g.shadowBlur = 4;
        star(g, 0, 0, 5 + f, IVORY);
        line(g, GOLD, -10, -2, 0, 11, 10, -2);
        line(g, ink, -6, -6, 0, -13, 6, -6);
    }
    g.restore();
}

export function renderDialogue(g, dlg, cast) {
    if (!dlg) return;
    const cue = dlg.lines[dlg.index];
    if (!cue) return;
    const speaker = cast[cue.who];
    g.save();
    const open = Math.min(1, dlg.t / 12);
    g.globalAlpha *= open;
    g.fillStyle = gradient(g, 0, 112, 0, 612, '#05081d00', '#080d2538', '#0509246b');
    g.fillRect(0, 112, W, H - 112);
    // Draw the speaking side last so its props stay in the foreground.
    for (const side of speaker.side === 'left' ? ['right', 'left'] : ['left', 'right']) {
        if (!dlg.portraits[side]) continue;
        const { id, focus, u } = dlg.portraits[side];
        const imgs = A.portraits[id];
        const img = imgs?.[dlg.moods[id]] || imgs?.normal;
        if (!img) continue;
        const left = side === 'left';
        const entered = 1 - (1 - u) ** 3;
        const h = img.height > 1000 ? 624 : 530;
        const w = h * img.width / img.height;
        const inset = (img.height > 1000 ? 0 : -25) - (1 - entered) * 55 - (1 - focus) * 24;
        const x = left ? inset : W - w - inset;
        g.save();
        g.globalAlpha *= u * (.94 + .06 * focus);
        if (focus < .995) g.filter = `brightness(${.57 + .43 * focus}) saturate(${.73 + .27 * focus})`;
        const y = imgs.gaze ? 376 - imgs.gaze.y * h / img.height : H - h;
        g.drawImage(img, x, y + (1 - focus) * 14, w, h);
        g.restore();
    }
    dialoguePanel(g, speaker, dlg);
    g.restore();
}
// ---------------------------------------------------------------------------
// Stage title & BGM caption
// ---------------------------------------------------------------------------

export function renderStageTitle(g, st, stageN) {
    if (!st || st.t < 0 || st.t > 300) return;
    g.save();
    g.globalAlpha *= Math.min(1, st.t / 40, (300 - st.t) / 60);
    g.translate(W / 2, 289);
    g.save();
    g.scale(1, .34);
    const wash = g.createRadialGradient(0, 0, 8, 0, 0, 295);
    wash.addColorStop(0, '#06142fd0');
    wash.addColorStop(.58, '#07193392');
    wash.addColorStop(1, '#0a1a3600');
    g.fillStyle = wash;
    g.fillRect(-300, -300, 600, 600);
    g.restore();
    g.shadowBlur = 5;
    g.shadowColor = '#020c24';
    const stage = stageN === 6 ? 'FINAL STAGE' : 'STAGE   ' + STAGE[stageN];
    text(g, stage, 0, -42, `bold 15px ${NUMBERS}`, GOLD, 'center', 3.3, 135);
    text(g, st.title, 0, -1, `700 40px ${HAN}`, IVORY, 'center', 2.4, W - 54);
    text(g, st.sub, 0, 42, `italic 18px ${NUMBERS}`, WHITE, 'center', .35, W - 60);
    g.restore();
}

export function renderBgm(g, bgm, coop) {
    if (!bgm || bgm.t < 0 || bgm.t > 360) return;
    g.save();
    if (coop) g.translate(0, -22);
    g.globalAlpha *= Math.min(1, bgm.t / 30, (360 - bgm.t) / 60);
    g.shadowColor = '#03091b';
    g.shadowBlur = 5;
    text(g, '♫   ' + bgm.title, 554, 748, `700 15px ${HAN}`, IVORY, 'right', 0, 355);
    line(g, gradient(g, 259, 0, 554, 0, '#edc78100', GOLD), 259, 761.5, 554, 761.5);
    star(g, 553, 761.5, 3, GOLD);
    g.restore();
}
