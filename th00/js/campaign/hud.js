// Touhou-style presentation layer: score HUD, boss bar / timer / spell name,
// spell-card declaration cut-in, dialogue, stage title, BGM caption, banners.

import { A, drawFrame, frameOf } from './assets.js';
import { W, H } from './bullets.js';

const SERIF = '"Noto Serif SC", "Songti SC", "STSong", serif';
const LATIN = '"Hoefler Text", "Georgia", "Times New Roman", serif';

function digits(g, str, x, y, scale = 1, align = 'left', set = 'digit') {
    const map = { ',': 'comma', '.': 'period', '/': 'slash', '%': 'percent' };
    let w = 0;
    const keys = [];
    for (const ch of str) {
        const k = `${set}.${map[ch] || ch}`;
        const f = frameOf('hud', k);
        if (!f) continue;
        keys.push([k, f]);
        w += (f.w - (set === 'digit' ? 2 : 3)) * scale;
    }
    let cx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    for (const [k, f] of keys) {
        drawFrame(g, 'hud', k, cx + f.cx * scale, y, scale);
        cx += (f.w - (set === 'digit' ? 2 : 3)) * scale;
    }
    return w;
}

function fmtScore(n) {
    return Math.floor(n).toString().padStart(9, '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function stars(g, kind, count, x, y, scale) {
    const n = Math.min(8, count);
    for (let i = 0; i < n; i++) drawFrame(g, 'hud', `${kind}.full`, x + i * 17 * scale, y, scale);
}

function pieceStar(g, kind, pieces, total, x, y, scale) {
    if (pieces <= 0) return;
    const list = A.atlases.hud.animations[`${kind}.${total}`];
    if (!list) return;
    drawFrame(g, 'hud', list[Math.min(list.length - 1, pieces)], x, y, scale);
}

export function renderHud(g, s) {
    // soft top shade so the HUD reads over any background
    const grad = g.createLinearGradient(0, 0, 0, 92);
    grad.addColorStop(0, 'rgba(4, 6, 18, 0.62)');
    grad.addColorStop(1, 'rgba(4, 6, 18, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, 92);

    const sc = 0.92;
    drawFrame(g, 'hud', 'label.hiScore', 14 + 37 * sc, 16, sc);
    digits(g, fmtScore(Math.max(s.hiScore, s.score)), 92, 16, sc * 0.95);
    drawFrame(g, 'hud', 'label.score', 14 + 25 * sc, 40, sc);
    digits(g, fmtScore(s.score), 92, 40, sc * 0.95);

    const rx = W - 186;
    drawFrame(g, 'hud', 'label.player', rx + 31 * sc - 4, 16, sc);
    stars(g, 'life', s.lives, rx + 60, 16, 0.9);
    pieceStar(g, 'life', s.lifePieces, 3, rx + 60 + Math.min(8, s.lives) * 15.3, 16, 0.9);
    drawFrame(g, 'hud', 'label.spell', rx + 24 * sc - 4, 40, sc);
    stars(g, 'bomb', s.bombs, rx + 60, 40, 0.9);
    pieceStar(g, 'bomb', s.bombPieces, 3, rx + 60 + Math.min(8, s.bombs) * 15.3, 40, 0.9);

    const ss = 0.72;
    let x = 16;
    drawFrame(g, 'hud', 'label.power', x + 29 * ss, 64, ss);
    x += 60 * ss;
    digits(g, `${s.power.toFixed(2)}/4.00`, x, 64, ss);
    x = 196;
    drawFrame(g, 'hud', 'label.graze', x + 27 * ss, 64, ss);
    digits(g, `${s.graze}`, x + 56 * ss, 64, ss);
    x = 320;
    drawFrame(g, 'hud', 'label.point', x + 26 * ss, 64, ss);
    digits(g, `${s.pointItems}`, x + 54 * ss, 64, ss);
    x = 430;
    drawFrame(g, 'hud', 'label.value', x + 26 * ss, 64, ss);
    digits(g, `${s.pointValue.toLocaleString('en-US')}`, x + 54 * ss, 64, ss);
}

// Special-move gauge (冷气 / 妖力) in the lower-left corner.
export function renderGauge(g, players) {
    const start = players.length > 1 ? 66 : 45;
    const bottom = players.length > 1 ? H - 34 : H - 18;
    players.forEach((p, i) => {
        const y = bottom + i * 16;
        const label = (p.coop ? p.slot + 'P  ' : '') + (p.char === 'cirno' ? '冷气' : '妖力');
        const col = p.char === 'cirno' ? [150, 225, 255] : [150, 245, 150];
        g.save();
        for (const pilot of players) {
            if (!pilot.alive) continue;
            const distance = Math.hypot(Math.max(0, pilot.x - start - 100), pilot.y - y);
            g.globalAlpha = Math.min(g.globalAlpha, Math.max(.15, (distance - 14) / 55));
        }
        g.font = `600 12px ${SERIF}`;
        g.fillStyle = 'rgba(0,0,0,0.6)';
        g.fillText(label, 13, y + 5);
        g.fillStyle = `rgb(${col.join(',')})`;
        g.fillText(label, 12, y + 4);
        g.fillStyle = 'rgba(0,0,0,0.45)';
        g.fillRect(start - 1, y - 3, 102, 7);
        g.fillStyle = `rgba(${col.join(',')},0.9)`;
        g.fillRect(start, y - 2, p.gauge, 5);
        g.restore();
    });
}

// ---------------------------------------------------------------------------
// Boss presentation
// ---------------------------------------------------------------------------
export function renderBossBar(g, b, starsLeft, frame) {
    const y = 84;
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

    // name + remaining spell stars
    g.save();
    g.font = `italic 600 14px ${SERIF}`;
    g.textBaseline = 'middle';
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(0,0,0,0.85)';
    g.fillStyle = '#ffffff';
    g.strokeText(b.name, 28, y + 20);
    g.fillText(b.name, 28, y + 20);
    const nw = g.measureText(b.name).width;
    for (let i = 0; i < starsLeft; i++) drawFrame(g, 'hud', 'bomb.full', 40 + nw + i * 14, y + 20, 0.62);
    g.restore();

    // timer (top centre)
    const sec = Math.max(0, b.timer / 60);
    const urgent = sec < 10;
    const str = urgent ? sec.toFixed(2) : String(Math.floor(sec)).padStart(2, '0');
    g.save();
    if (urgent && Math.floor(frame / 30) % 2 === 0) g.filter = 'hue-rotate(-40deg) saturate(1.6)';
    digits(g, str, W / 2, 30, 0.85, 'center', 'timer');
    g.restore();
}

export const SPELL_SLIDE_END = 70;
export function renderSpellName(g, dec, frame) {
    if (!dec) return;
    // dec: { name, t, bonus, history, failed }
    const t = dec.t;
    const slide = Math.min(1, Math.max(0, (t - 30) / (SPELL_SLIDE_END - 30)));
    const e = 1 - (1 - slide) ** 3;
    const y = (H * 0.46) * (1 - e) + 105 * e;
    const a = Math.min(1, t / 14);
    g.save();
    g.globalAlpha *= a;
    g.font = `700 17px ${SERIF}`;
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    const tw = g.measureText(dec.name).width;
    const rx = W - 18;
    // underline flourish
    const lg = g.createLinearGradient(rx - tw - 40, 0, rx, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.3, 'rgba(255,190,220,0.9)');
    lg.addColorStop(1, 'rgba(255,255,255,0.95)');
    g.fillStyle = lg;
    g.fillRect(rx - tw - 40, y + 12, tw + 40, 1.5);
    g.lineWidth = 3.5;
    g.strokeStyle = 'rgba(30, 6, 24, 0.9)';
    g.strokeText(dec.name, rx, y);
    g.fillStyle = '#ffffff';
    g.fillText(dec.name, rx, y);
    if (e >= 1) {
        g.font = `italic 600 11px ${LATIN}`;
        const bonusText = dec.failed ? 'Bonus  Failed' : `Bonus  ${dec.bonus.toLocaleString('en-US')}`;
        const hist = `History  ${dec.history[0]}/${dec.history[1]}`;
        g.lineWidth = 3;
        g.strokeStyle = 'rgba(0,0,0,0.8)';
        g.fillStyle = dec.failed ? '#c9a3b6' : '#ffe9a8';
        g.strokeText(`${bonusText}     ${hist}`, rx, y + 24);
        g.fillText(`${bonusText}     ${hist}`, rx, y + 24);
    }
    g.restore();
}

export function renderCutin(g, cut) {
    if (!cut) return;
    const img = A.portraits[cut.id]?.normal;
    const t = cut.t;
    if (!img || t > 100) return;
    const k = t / 100;
    const alpha = t < 15 ? t / 15 : t > 70 ? Math.max(0, (100 - t) / 30) : 1;
    const h = 520;
    const w = img.width * (h / img.height);
    const x = W - w * 0.9 + 120 * (1 - k) - 160 * k;
    const y = 140 + 160 * (1 - k);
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
            digits(g, b.value.toLocaleString('en-US'), W / 2, b.y + 32, 0.95, 'center');
            g.restore();
        }
    }
}

// ---------------------------------------------------------------------------
// Dialogue
// ---------------------------------------------------------------------------
function wrapLines(g, text, maxW) {
    const out = [];
    let line = '';
    for (const ch of text) {
        const test = line + ch;
        if (g.measureText(test).width > maxW && line) {
            out.push(line);
            line = ch;
        } else line = test;
    }
    if (line) out.push(line);
    return out;
}

export function renderDialogue(g, dlg, cast) {
    if (!dlg) return;
    const line = dlg.lines[dlg.index];
    if (!line) return;
    const h = 470;
    const drawP = (id, side, active, mood) => {
        const set = A.portraits[id];
        const img = set?.[mood] || set?.normal;
        if (!img) return;
        const w = img.width * (h / img.height);
        const enter = Math.min(1, (dlg.appear[id] || 0) / 14);
        const off = (1 - enter) * 60;
        const back = active ? 0 : 46;
        const x = side === 'left' ? -30 - off - back : W - w + 30 + off + back;
        const y = H - h + (active ? 0 : 18);
        g.save();
        g.globalAlpha = enter;
        if (!active) g.filter = 'brightness(0.5)';
        g.drawImage(img, x, y, w, h);
        g.restore();
    };
    // draw inactive first, active last
    const speakers = Object.keys(dlg.appear);
    const ordered = speakers.filter((s) => s !== line.who).concat(line.who);
    for (const id of ordered) {
        if (!dlg.appear[id]) continue;
        const side = cast[id]?.side || 'left';
        drawP(id, side, id === line.who, dlg.moods[id] || 'normal');
    }
    // text box
    const bx = 18;
    const by = H - 156;
    const bw = W - 36;
    const bh = 118;
    g.save();
    g.fillStyle = 'rgba(6, 8, 20, 0.66)';
    g.fillRect(bx, by, bw, bh);
    g.strokeStyle = 'rgba(220, 230, 255, 0.35)';
    g.lineWidth = 1;
    g.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    const who = cast[line.who];
    g.font = `700 14px ${SERIF}`;
    g.fillStyle = who?.color || '#ffffff';
    g.textBaseline = 'top';
    g.fillText(who?.name || '', bx + 16, by + 12);
    g.font = `500 17px ${SERIF}`;
    g.fillStyle = '#ffffff';
    const shown = line.text.slice(0, Math.floor(dlg.chars));
    const lines = wrapLines(g, shown, bw - 34);
    lines.slice(0, 3).forEach((l, i) => g.fillText(l, bx + 16, by + 36 + i * 25));
    if (dlg.chars >= line.text.length && Math.floor(dlg.t / 20) % 2 === 0) {
        g.fillStyle = 'rgba(255,255,255,0.7)';
        g.fillText('▼', bx + bw - 26, by + bh - 24);
    }
    g.restore();
}

// ---------------------------------------------------------------------------
// Stage title & BGM caption
// ---------------------------------------------------------------------------
export function renderStageTitle(g, st) {
    if (!st || st.t < 0 || st.t > 300) return;
    const t = st.t;
    const a = t < 40 ? t / 40 : t > 240 ? Math.max(0, (300 - t) / 60) : 1;
    g.save();
    g.globalAlpha = a;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const cy = H * 0.36;
    g.shadowColor = 'rgba(0,0,0,0.9)';
    g.shadowBlur = 8;
    g.font = `italic 600 24px ${LATIN}`;
    g.fillStyle = '#e8f0ff';
    g.fillText(st.label, W / 2, cy - 44);
    g.font = `700 32px ${SERIF}`;
    g.fillStyle = '#ffffff';
    g.fillText(st.title, W / 2, cy);
    g.font = `italic 15px ${LATIN}`;
    g.fillStyle = '#cfd9f2';
    g.fillText(st.sub, W / 2, cy + 38);
    g.restore();
}

export function renderBgm(g, bgm) {
    if (!bgm || bgm.t > 360) return;
    const t = bgm.t;
    const a = t < 30 ? t / 30 : t > 300 ? Math.max(0, (360 - t) / 60) : 1;
    g.save();
    g.globalAlpha = a;
    g.textAlign = 'right';
    g.font = `500 13px ${SERIF}`;
    g.shadowColor = 'rgba(0,0,0,0.95)';
    g.shadowBlur = 5;
    g.fillStyle = '#ffffff';
    g.fillText(`♪BGM：${bgm.title}`, W - 14, H - 40);
    g.restore();
}
