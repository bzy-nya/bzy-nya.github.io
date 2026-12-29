// Display numbers follow the campaign order. Records use the spell name so
// newly inserted phases never reassign completed challenges.
import { A } from './assets.js';
import { BOSSES, spellName } from './stages.js';
import { CAST, STAGE_INFO } from './story.js';
import { HAN } from './typography.js';
import { DIFFS, lettering } from './menu-lettering.js';

let number = 0;
export const CARD_PAGES = Object.entries(STAGE_INFO).map(([stage, info]) => {
    const def = BOSSES[info.bossId];
    const spells = [...def.midboss, ...def.phases].filter(phase => phase.kind === 'spell');
    return spells.flatMap(phase => DIFFS.map((_, difficulty) => ({
        stageN: Number(stage), phase, mid: def.midboss.includes(phase), number: ++number,
        trackId: info.boss, id: def.id + ':' + phase.name, difficulty
    })));
});

export function selectedCard(m) {
    return CARD_PAGES[m.cardStage][m.cardIndex];
}

export function renderCardChoice(g, card) {
    const rank = DIFFS[card.difficulty];
    g.save();
    g.textBaseline = 'middle';
    g.shadowColor = '#030a22';
    g.shadowBlur = 7;
    text(g, 'No. ' + pad(card.number), 43, 88, 'italic 21px ' + LATIN, GOLD);
    text(g, rank.name, 131, 88, 'italic bold 23px ' + LATIN, rank.color);
    text(g, spellName(card.phase, card.difficulty), 40, 130, '700 31px ' + HAN, WHITE, 'left', 520);
    text(g, '选择机体', 43, 171, '18px ' + HAN, ICE);
    g.restore();
}

const TAB_Y = 105, TAB_X = 30, TAB_W = 90;
const LIST_TOP = 296, ROW_H = 46, VISIBLE = 9;
const LIST_BOTTOM = LIST_TOP + VISIBLE * ROW_H;

function moveCard(m, direction, wrap) {
    const count = CARD_PAGES[m.cardStage].length;
    const next = m.cardIndex + direction;
    const outside = next < 0 || next >= count;
    if (outside && !wrap) return;
    m.cardIndex = (next + count) % count;
    // Leave two rows of context ahead of the cursor. Jump directly to
    // the opposite end on a tap, but stop at the edge on a held key.
    const top = Math.max(m.cardIndex - VISIBLE + 3, Math.min(m.cardTop, m.cardIndex - 2));
    m.cardTop = Math.max(0, Math.min(count - VISIBLE, top));
    if (outside || m.cardIndex < m.cardScroll || m.cardIndex >= m.cardScroll + VISIBLE) {
        m.cardScroll = m.cardTop;
    }
    return 'select';
}

function scrollRows(m, rows) {
    const last = CARD_PAGES[m.cardStage].length - VISIBLE;
    const top = Math.max(0, Math.min(last, m.cardTop + rows));
    if (top === m.cardTop) return;
    m.cardIndex += top - m.cardTop;
    m.cardTop = top;
    return 'select';
}

// Driven by the same 60 Hz simulation for keyboard and controller. The
// initial press is already dispatched by the input handler.
export function tickCards(m, direction) {
    if (!direction || direction !== m.cardDirection) m.cardHeld = 0;
    m.cardDirection = direction;
    let action;
    if (direction && ++m.cardHeld >= 18 && (m.cardHeld - 18) % 5 === 0) {
        action = moveCard(m, direction, false);
    }
    const delta = m.cardTop - m.cardScroll;
    m.cardScroll = Math.abs(delta) < .01 ? m.cardTop : m.cardScroll + delta * .34;
    return action;
}

export function cardInput(m, { up, down, left, right, ok }, point) {
    let stage = m.cardStage;
    if (point) {
        if (point.phase === 'wheel') return scrollRows(m, point.rows);
        if (point.y < 76 && point.x >= 460) return 'back';
        if (Math.abs(point.y - TAB_Y) < 27) {
            if (point.x < TAB_X || point.x >= TAB_X + TAB_W * CARD_PAGES.length) return;
            stage = Math.floor((point.x - TAB_X) / TAB_W);
        } else if (point.y >= LIST_TOP && point.y < LIST_BOTTOM && point.x >= 12) {
            if (point.x >= 568) {
                if (point.y < LIST_TOP + ROW_H) return scrollRows(m, -1);
                if (point.y >= LIST_BOTTOM - ROW_H) return scrollRows(m, 1);
                return;
            }
            // Hit-test the rows as drawn, including a partially scrolled row.
            m.cardIndex = Math.floor((point.y - LIST_TOP) / ROW_H + m.cardScroll);
            m.cardTop = Math.min(m.cardIndex, Math.max(m.cardTop, m.cardIndex - VISIBLE + 1));
            return 'team';
        }
    } else if (left || right) {
        stage = (m.cardStage + (left ? -1 : 1) + CARD_PAGES.length) % CARD_PAGES.length;
    } else if (up || down) {
        m.cardHeld = 0;
        return moveCard(m, up ? -1 : 1, true);
    } else if (ok) return 'team';
    if (stage !== m.cardStage) {
        m.cardStage = stage;
        m.cardIndex = m.cardTop = m.cardScroll = m.cardHeld = 0;
        return 'select';
    }
}

const LATIN = 'Georgia,"Times New Roman",serif';
const WHITE = '#f6f9ff', GOLD = '#ffe0a6', ICE = '#bfd7f2';
const pad = n => String(n).padStart(2, '0');
const text = (g, str, x, y, font, color, align = 'left', max = 600) => {
    g.textAlign = align;
    g.font = font;
    g.fillStyle = color;
    g.fillText(str, x, y, max);
};

function highlight(g, x, y, w, h) {
    const shade = g.createLinearGradient(x, 0, x + w, 0);
    shade.addColorStop(0, '#89b6ff00');
    shade.addColorStop(.13, '#709fec8a');
    shade.addColorStop(.87, '#4778c967');
    shade.addColorStop(1, '#6d99ff00');
    g.fillStyle = shade;
    g.fillRect(x, y - h / 2, w, h);
    text(g, '✦', x + 16, y, '20px serif', GOLD, 'center');
}

function backdrop(g, id) {
    g.fillStyle = '#040c2388';
    g.fillRect(0, 0, 600, 800);
    const { normal: art, gaze } = A.portraits[id] || {};
    if (art && gaze) {
        // Frame the face in the gap between the stage tabs and the table.
        const scale = 445 / art.height;
        g.save();
        g.beginPath();
        g.rect(0, 130, 600, 670);
        g.clip();
        g.drawImage(art, 458 - gaze.x * scale, 194 - gaze.y * scale, art.width * scale, art.height * scale);
        g.restore();
    } else if (art) g.drawImage(art, 285, 114, 364, 364 * art.height / art.width);
    const shade = g.createLinearGradient(0, 0, 0, 800);
    shade.addColorStop(0, '#030b29a8');
    if (gaze) shade.addColorStop(.1625, '#071330ff');
    shade.addColorStop(.19, '#030b2900');
    shade.addColorStop(.26, '#07133000');
    shade.addColorStop(.345, '#071330ed');
    shade.addColorStop(.85, '#07132af4');
    shade.addColorStop(1, '#04091bfc');
    g.fillStyle = shade;
    g.fillRect(0, 0, 600, 800);
}

export function renderCards(R, g) {
    const m = R.menu, page = CARD_PAGES[m.cardStage], card = selectedCard(m);
    const info = STAGE_INFO[card.stageN], boss = CAST[info.bossId];
    const mode = R.game.settings.inputMode;
    g.save();
    g.textBaseline = 'middle';
    backdrop(g, info.bossId);
    lettering(g, 'Spell Cards', 33, 42, 31, 'left', true);
    text(g, '符卡练习', 295, 46, '700 21px ' + HAN, GOLD);
    const back = mode === 'mouse' ? '‹  返回' : mode === 'gamepad' ? 'B  返回' : 'Esc  返回';
    text(g, back, 560, 46, '16px ' + HAN, WHITE, 'right');
    CARD_PAGES.forEach((cards, i) => {
        const x = TAB_X + TAB_W * (i + .5);
        const on = i === m.cardStage;
        text(g, i === 5 ? 'Finale' : STAGE_INFO[cards[0].stageN].label, x, TAB_Y, (on ? 'italic bold 19px ' : 'italic 17px ') + LATIN, on ? GOLD : ICE, 'center', 74);
        if (on) text(g, '✦', x, TAB_Y + 19, '13px serif', GOLD, 'center');
    });
    g.shadowColor = '#02091e';
    g.shadowBlur = 6;
    text(g, info.title, 40, 162, '700 17px ' + HAN, GOLD);
    text(g, boss.name, 37, 202, '900 32px ' + HAN, WHITE);
    text(g, boss.title, 40, 237, '16px ' + HAN, boss.color);
    g.shadowBlur = 0;
    text(g, 'No.', 55, 276, 'italic 16px ' + LATIN, GOLD, 'center');
    text(g, '难度', 90, 276, '15px ' + HAN, ICE);
    text(g, '符卡名', 190, 276, '15px ' + HAN, ICE);
    text(g, '收取 / 挑战', 558, 276, '15px ' + HAN, ICE, 'right');
    g.save();
    g.beginPath();
    g.rect(0, LIST_TOP, 600, LIST_BOTTOM - LIST_TOP);
    g.clip();
    const first = Math.floor(m.cardScroll);
    for (let i = first; i < Math.min(page.length, first + VISIBLE + 1); i++) {
        const item = page[i], on = i === m.cardIndex, rank = DIFFS[item.difficulty];
        const y = LIST_TOP + (i - m.cardScroll + .5) * ROW_H;
        const [wins, tries] = R.cardHistory[item.id + ':' + item.difficulty] || [0, 0];
        if (on) highlight(g, 12, y, 556, ROW_H - 2);
        text(g, pad(item.number), 55, y, 'italic 20px ' + LATIN, on ? GOLD : ICE, 'center');
        text(g, rank.name, 90, y, 'italic bold 20px ' + LATIN, rank.color, 'left', 85);
        text(g, spellName(item.phase, item.difficulty), 190, y, (on ? '700 ' : '') + '20px ' + HAN, on ? WHITE : '#cfddf7', 'left', 271);
        text(g, wins + ' / ' + tries, 558, y, 'bold 18px ' + LATIN, wins ? GOLD : on ? WHITE : ICE, 'right', 90);
    }
    g.restore();
    if (m.cardTop > 0) text(g, '▲', 580, LIST_TOP + ROW_H / 2, '15px serif', GOLD, 'center');
    if (m.cardTop + VISIBLE < page.length) text(g, '▼', 580, LIST_BOTTOM - ROW_H / 2, '15px serif', GOLD, 'center');
    text(g, card.mid ? '道中' : 'Boss', 40, 746, '700 17px ' + HAN, ICE);
    text(g, 'Time   ' + card.phase.time + ' s', 130, 746, 'italic 18px ' + LATIN, GOLD);
    text(g, 'Bonus   ' + card.phase.bonus.toLocaleString('en-US'), 560, 746, 'italic 18px ' + LATIN, GOLD, 'right');
    const assisted = R.game.settings.autoplay || R.game.settings.observer;
    if (assisted) text(g, '自动或观战模式下不记录成绩', 300, 777, '15px ' + HAN, ICE, 'center');
    g.restore();
}

const resultY = 480;
export function resultInput(run, { up, down, left, right, ok }, point) {
    const result = run.cardResult;
    if (point) {
        if (Math.abs(point.y - resultY) > 25 || Math.abs(point.x - 300) > 182) return;
        result.cursor = point.x > 300 ? 1 : 0;
    } else if (up || down || left || right) {
        result.cursor = 1 - result.cursor;
        return 'select';
    } else if (!ok) return;
    return result.cursor === 0 ? 'retry' : 'back';
}

export function renderCardResult(R, g, rank) {
    const { card, cardResult: result, spellDec, assisted } = R.run;
    g.save();
    g.textBaseline = 'middle';
    const veil = g.createLinearGradient(0, 0, 0, 800);
    for (const [p, color] of [[0, '#02091966'], [.34, '#050e24f5'], [.64, '#050e24f5'], [1, '#02091966']]) {
        veil.addColorStop(p, color);
    }
    g.fillStyle = veil;
    g.fillRect(0, 0, 600, 800);
    text(g, 'No. ' + pad(card.number) + '     ·     ' + rank.name, 300, 235, 'italic 20px ' + LATIN, rank.color, 'center');
    text(g, spellName(card.phase, card.difficulty), 300, 283, '700 29px ' + HAN, WHITE, 'center', 522);
    const label = { capture: '符卡收取', hit: '被弹', timeout: '时间到' }[result.outcome];
    text(g, label, 300, 360, '900 38px ' + HAN, result.outcome === 'capture' ? GOLD : '#ffb8cb', 'center');
    const record = assisted ? '本次演示不计入记录' : '收取 / 挑战　' + spellDec.history.join(' / ');
    text(g, record, 300, 411, '17px ' + HAN, ICE, 'center');
    for (const [i, title] of ['重试本卡', '返回列表'].entries()) {
        const x = 210 + 180 * i, on = result.cursor === i;
        if (on) highlight(g, x - 82, resultY, 164, 44);
        text(g, title, x, resultY, '700 21px ' + HAN, on ? WHITE : ICE, 'center');
    }
    const mode = R.game.settings.inputMode;
    const hint = mode === 'mouse' ? '点击选择' : mode === 'gamepad' ? 'A 确定　 B 返回列表' : 'Z / Enter 确定　 X / Esc 返回列表';
    text(g, hint, 300, 539, '15px ' + HAN, ICE, 'center');
    g.restore();
}
