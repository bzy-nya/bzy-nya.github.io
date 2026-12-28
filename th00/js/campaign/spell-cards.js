// Display numbers follow the campaign order. Records use the spell name so
// newly inserted phases never reassign completed challenges.
import { A } from './assets.js';
import { BOSSES } from './stages.js';
import { CAST, STAGE_INFO } from './story.js';
import { HAN } from './typography.js';

const bossSections = {
    2: ['a1', 'climax'],
    3: ['a1', 'b', 'climax'],
    4: ['a1', 'b', 'c', 'climax']
};
let number = 0;
export const CARD_PAGES = Object.entries(STAGE_INFO).map(([stage, info]) => {
    const def = BOSSES[info.bossId];
    const spells = def.phases.filter(p => p.kind === 'spell');
    const page = [];
    function add(phase, mid, section) {
        page.push({
            stageN: Number(stage), phase, mid, number: ++number,
            trackId: mid ? info.stage : info.boss, section,
            id: def.id + ':' + phase.name
        });
    }
    for (const phase of def.midboss) if (phase.kind === 'spell') add(phase, true, 'midboss');
    spells.forEach((phase, i) => add(phase, false, bossSections[spells.length]?.[i] ?? 'a1'));
    return page;
});

export function selectedCard(m) {
    return CARD_PAGES[m.stage][m.cardIndex];
}

const TAB_Y = 108, TAB_X = 30, TAB_W = 90;
const ROW_Y = 400, ROW_H = 60;

export function cardInput(m, { up, down, left, right, ok }, point) {
    const page = CARD_PAGES[m.stage];
    let stage = m.stage;
    if (point) {
        if (point.y < 76 && point.x >= 460) return 'back';
        if (point.x < TAB_X || point.x >= TAB_X + TAB_W * CARD_PAGES.length) return;
        if (Math.abs(point.y - TAB_Y) < 27) {
            stage = Math.floor((point.x - TAB_X) / TAB_W);
        } else {
            const i = Math.round((point.y - ROW_Y) / ROW_H);
            if (i < 0 || i >= page.length || Math.abs(point.y - ROW_Y - ROW_H * i) > 27) return;
            m.cardIndex = i;
            return 'start';
        }
    } else if (left || right) {
        stage = (m.stage + (left ? -1 : 1) + CARD_PAGES.length) % CARD_PAGES.length;
    } else if (up || down) {
        m.cardIndex = (m.cardIndex + (up ? -1 : 1) + page.length) % page.length;
        return 'select';
    } else if (ok) return 'start';
    if (stage !== m.stage) {
        m.stage = stage;
        m.cardIndex = 0;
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

function rule(g, y) {
    const line = g.createLinearGradient(10, 0, 590, 0);
    line.addColorStop(0, '#ffdc9b00');
    line.addColorStop(.5, '#ffdc9bb8');
    line.addColorStop(1, '#ffdc9b00');
    g.fillStyle = line;
    g.fillRect(10, y, 580, 1);
}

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
        const scale = 544 / art.height;
        g.save();
        g.beginPath();
        g.rect(0, 137, 600, 663);
        g.clip();
        g.drawImage(art, 458 - gaze.x * scale, 234 - gaze.y * scale, art.width * scale, art.height * scale);
        g.restore();
    } else if (art) g.drawImage(art, 285, 114, 364, 364 * art.height / art.width);
    const shade = g.createLinearGradient(0, 0, 0, 800);
    shade.addColorStop(0, '#030b29a8');
    if (gaze) shade.addColorStop(.171, '#071330ff');
    shade.addColorStop(gaze ? .2 : .18, '#030b2900');
    shade.addColorStop(.29, '#07133000');
    shade.addColorStop(.435, '#071330ed');
    shade.addColorStop(.85, '#07132af4');
    shade.addColorStop(1, '#04091bfc');
    g.fillStyle = shade;
    g.fillRect(0, 0, 600, 800);
}

export function renderCards(R, g, rank, team) {
    const m = R.menu, page = CARD_PAGES[m.stage], card = selectedCard(m);
    const info = STAGE_INFO[card.stageN], boss = CAST[info.bossId];
    const mode = R.game.settings.inputMode;
    g.save();
    g.textBaseline = 'middle';
    backdrop(g, info.bossId);
    g.shadowColor = '#7aaeff';
    g.shadowBlur = 12;
    text(g, 'Spell Cards', 35, 44, 'italic 700 40px ' + LATIN, WHITE, 'left', 240);
    g.shadowBlur = 0;
    text(g, '符卡练习', 295, 46, '700 21px ' + HAN, GOLD);
    const back = mode === 'mouse' ? '‹  返回' : mode === 'gamepad' ? 'B  返回' : 'Esc  返回';
    text(g, back, 560, 46, '16px ' + HAN, WHITE, 'right');
    rule(g, 77);
    CARD_PAGES.forEach((cards, i) => {
        const x = TAB_X + TAB_W * (i + .5);
        const on = i === m.stage;
        text(g, STAGE_INFO[cards[0].stageN].label, x, TAB_Y, (on ? 'italic bold 19px ' : 'italic 17px ') + LATIN, on ? GOLD : ICE, 'center', 74);
        if (on) {
            g.fillStyle = GOLD;
            g.fillRect(x - 34, TAB_Y + 18, 68, 2);
        }
    });
    g.shadowColor = '#02091e';
    g.shadowBlur = 6;
    text(g, info.title, 40, 179, '700 20px ' + HAN, GOLD);
    text(g, boss.name, 37, 227, '900 38px ' + HAN, WHITE);
    text(g, boss.title, 40, 266, '17px ' + HAN, boss.color);
    text(g, rank.name, 40, 313, 'italic bold 20px ' + LATIN, rank.color);
    text(g, team.label, 150, 313, '16px ' + HAN, WHITE);
    g.shadowBlur = 0;
    rule(g, 336);
    text(g, 'No.', 64, 354, 'italic 15px ' + LATIN, GOLD, 'center');
    text(g, '符卡名', 147, 354, '14px ' + HAN, ICE);
    text(g, '收取 / 挑战', 558, 354, '14px ' + HAN, ICE, 'right');
    page.forEach((item, i) => {
        const y = ROW_Y + i * ROW_H, on = i === m.cardIndex;
        const [wins, tries] = R.cardHistory[item.id + ':' + m.diff] || [0, 0];
        if (on) highlight(g, 14, y, 572, 52);
        text(g, pad(item.number), 64, y, 'italic 20px ' + LATIN, on ? GOLD : ICE, 'center');
        text(g, item.mid ? '道中' : 'Boss', 110, y, item.mid ? '15px ' + HAN : 'italic 16px ' + LATIN, on ? GOLD : ICE, 'center');
        text(g, item.phase.name, 147, y, '700 21px ' + HAN, on ? WHITE : '#cfddf7', 'left', 305);
        text(g, wins + ' / ' + tries, 558, y, 'bold 17px ' + LATIN, wins ? GOLD : on ? WHITE : ICE, 'right', 94);
    });

    rule(g, 675);
    text(g, 'Time   ' + card.phase.time + ' s', 40, 702, 'italic 18px ' + LATIN, GOLD);
    text(g, 'Bonus   ' + card.phase.bonus.toLocaleString('en-US'), 560, 702, 'italic 18px ' + LATIN, GOLD, 'right');
    const assisted = R.game.settings.autoplay || R.game.settings.observer;
    text(g, assisted ? '自动或观战模式下不记录成绩' : '满火力开始　·　无残机　·　不可使用 Bomb', 300, 738, '15px ' + HAN, ICE, 'center');
    const hint = mode === 'mouse' ? '点击上方切换关卡　　点击符卡开始练习' :
        '← → 关卡　　↑ ↓ 符卡　　' + (mode === 'gamepad' ? 'A' : 'Z / Enter') + ' 开始练习';
    text(g, hint, 300, 776, '16px ' + HAN, WHITE, 'center');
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
    return result.cursor === 0 ? 'start' : 'back';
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
    text(g, card.phase.name, 300, 283, '700 29px ' + HAN, WHITE, 'center', 522);
    rule(g, 315);
    const label = { capture: '符卡收取', hit: '被弹', timeout: '时间到' }[result.outcome];
    text(g, label, 300, 360, '900 38px ' + HAN, result.outcome === 'capture' ? GOLD : '#ffb8cb', 'center');
    const record = assisted ? '本次演示不计入记录' : '收取 / 挑战　' + spellDec.history.join(' / ');
    text(g, record, 300, 411, '17px ' + HAN, ICE, 'center');
    rule(g, 440);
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
