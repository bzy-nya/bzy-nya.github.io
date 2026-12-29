// The main loop and soundtrack are stopped here. Redraw only on input,
// from the captured frame, without stepping either the scene or the game.
import { W, H } from './bullets.js';
import { sfx } from './sfx.js';
import { spellName } from './stages.js';
import { HAN } from './typography.js';

const GOLD = '#f6d69d';
const PALE = '#f1f5ff';
function pauseEntries(run) {
    const retry = run.card ? '重试本卡' : run.practice ? '重试本关' : '重新开始';
    const entries = [
        ['resume', '继续游戏', 'Resume'],
        ['retry', retry, 'Retry', run.card || run.practice ? retry : '从第一面重新开始']
    ];
    if (run.card) entries.push(['cards', '返回符卡列表', 'Cards']);
    entries.push(['title', '返回标题', 'Title'], ['exit', '退出游戏', 'Exit', '退出到弹幕模式选择']);
    return entries;
}

const text = (g, value, x, y, font, color, align = 'center') => {
    g.font = font;
    g.textAlign = align;
    g.fillStyle = color;
    g.fillText(value, x, y);
};

function star(g, x, y, size) {
    g.beginPath();
    for (let k = 0; k < 8; k++) {
        const a = Math.PI * k / 4;
        const r = (k % 2 ? .27 : 1) * size;
        g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
    }
    g.closePath();
    g.fill();
}

function rule(g, y) {
    const gradient = g.createLinearGradient(98, y, 502, y);
    gradient.addColorStop(0, '#9cb2ef00');
    gradient.addColorStop(.5, '#d7bc96bf');
    gradient.addColorStop(1, '#9cb2ef00');
    g.fillStyle = gradient;
    g.fillRect(98, y, 404, 1);
    g.fillStyle = GOLD;
    star(g, W / 2, y, 4);
}

function canopy(g) {
    const shadow = g.createLinearGradient(0, 0, 0, H);
    for (const [pos, a] of [[0, .32], [.26, .85], [.55, .94], [.74, .89], [1, .32]]) {
        shadow.addColorStop(pos, 'rgba(5,10,30,' + a + ')');
    }
    g.fillStyle = shadow;
    g.fillRect(0, 0, W, H);
    g.save();
    g.translate(W / 2, 382);
    g.lineWidth = 1;
    g.strokeStyle = '#88a5ee35';
    for (const r of [223, 239, 244]) {
        g.beginPath();
        g.arc(0, 0, r, 0, 2 * Math.PI);
        g.stroke();
    }
    g.fillStyle = '#c9d6ff80';
    for (let i = 0; i < 96; i++) {
        g.fillRect(-.5, 226, 1, i % 4 ? 4 : 9);
        if (!(i % 8)) star(g, 0, 241, 5);
        g.rotate(Math.PI / 48);
    }
    g.restore();
}

export function openPause(R, difficulty) {
    const still = document.createElement('canvas');
    still.width = W;
    still.height = H;
    const g = still.getContext('2d');
    g.filter = 'blur(3px)';
    g.drawImage(R.game.context.canvas, -4, -4, W + 8, H + 8);
    g.filter = 'none';
    canopy(g);
    const run = R.run;
    text(g, 'P A U S E', 300, 196, 'italic 18px Georgia,serif', GOLD);
    text(g, '游戏暂停', 300, 246, '700 36px ' + HAN, PALE);
    const title = run.card ? spellName(run.card.phase, run.d) : run.info.title;
    text(g, title + '　·　' + difficulty + (run.practice ? '　练习' : ''), 300, 279, '16px ' + HAN, '#c6d5f3');
    rule(g, 301);
    rule(g, 546);
    R.pauseMenu = {
        cursor: 0, confirm: null, yes: false, still,
        entries: pauseEntries(run), top: run.card ? 328 : 342, step: run.card ? 47 : 53
    };
    paint(R);
}

function paint(R) {
    const g = R.game.context;
    const { cursor, confirm, yes, still, entries, top, step } = R.pauseMenu;
    g.save();
    g.drawImage(still, 0, 0);
    g.textBaseline = 'middle';
    if (confirm) {
        const [, title, , target = title] = entries[cursor];
        text(g, target + '？', 300, 365, '700 24px ' + HAN, PALE);
        text(g, '本次进度将结束', 300, 407, '16px ' + HAN, '#c1cbea');
        for (const [i, s] of ['取消', '确定'].entries()) {
            const x = 225 + i * 150;
            const on = yes === !!i;
            text(g, s, x, 475, (on ? '700 ' : '') + '22px ' + HAN, on ? GOLD : '#b4c1e0');
            if (on) star(g, x - 40, 475, 8);
        }
    } else {
        for (let i = 0; i < entries.length; i++) {
            const y = top + i * step;
            const on = cursor === i;
            const [, title, english] = entries[i];
            if (on) {
                const band = g.createLinearGradient(103, 0, 497, 0);
                band.addColorStop(0, '#8eace800');
                band.addColorStop(.5, '#7795d044');
                band.addColorStop(1, '#8eace800');
                g.fillStyle = band;
                g.fillRect(103, y - 22, 394, 44);
                g.fillStyle = GOLD;
                star(g, 169, y, 10);
            }
            text(g, title, 198, y,
                (on ? '700 24px ' : '21px ') + HAN, on ? PALE : '#a9b7d3', 'left');
            text(g, english, 412, y, 'italic 18px Georgia,serif', on ? GOLD : '#93a4c7', 'right');
        }
    }
    text(g, (confirm ? '← → 选择' : '↑ ↓ 选择') + '　 Z / Enter 确定　 Esc ' + (confirm ? '取消' : '继续'),
        300, 578, '14px ' + HAN, '#e1e7fc');
    g.restore();
}

// Invoked directly by the input events because there is no animation tick.
export function pauseInput(R, code, point) {
    const m = R.pauseMenu;
    const { entries, top, step } = m;
    const back = code === 27 || code === 88;
    let ok = code === 90 || code === 13;
    const direction = [37, 38, 65, 87].includes(code) ? -1 : [39, 40, 68, 83].includes(code) ? 1 : 0;
    if (point) {
        if (m.confirm) {
            if (Math.abs(point.y - 475) > 26 || Math.abs(point.x - 300) > 142 || Math.abs(point.x - 300) < 10) return;
            m.yes = point.x > 300;
        } else {
            const i = Math.round((point.y - top) / step);
            if (i < 0 || i >= entries.length || Math.abs(point.x - 300) > 158 || Math.abs(point.y - top - i * step) > 23) return;
            m.cursor = i;
        }
        ok = true;
    }
    if (!ok && !back && !direction) return;
    if (m.confirm) {
        if (ok && m.yes) return m.confirm;
        if (back || ok) m.confirm = null;
        else m.yes = !m.yes;
    } else if (back || (ok && !m.cursor)) return 'resume';
    else if (ok) {
        m.confirm = entries[m.cursor][0];
        m.yes = false;
    } else m.cursor = (m.cursor + direction + entries.length) % entries.length;
    sfx(ok ? 'ok' : 'select');
    paint(R);
}
