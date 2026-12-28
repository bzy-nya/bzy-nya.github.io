import { GAME_CONSTANTS } from '../core/config.js';

// The guide is a small SVG, redrawn only on layout changes. The live input
// display changes the class on existing keycaps, never the game input itself.
const label = (x, y, value, size = 14, align = 'middle', cls = '') =>
    `<text class="${cls}" x="${x}" y="${y}" text-anchor="${align}" font-size="${size}">${value}</text>`;

function cap(x, y, w, text, code, tone = '', h = 21) {
    const size = text.length > 2 ? 12 : 15;
    const binding = code ? `data-code="${code}"` : '';
    return `<g transform="translate(${x} ${y})"><g class="cap ${code ? tone : 'unused'}" ${binding}>
        <rect class="key-base" width="${w}" height="${h + 3}" rx="3"/>
        <rect class="surface" width="${w}" height="${h}" rx="3"/>
        ${label(w / 2, h / 2 + 1, text, size, 'middle', 'key-face')}
    </g></g>`;
}

function arrows(x, y, width = 28) {
    return ['↑','←','↓','→'].map((s, i) =>
        cap(x + [1,0,1,2][i] * (width + 4), y + (i ? 27 : 0), width, s, [38,37,40,39][i], 'motion')
    ).join('');
}

function frame(x, y, w, h) {
    return `<rect class="chassis" x="${x}" y="${y}" width="${w}" height="${h}" rx="7"/>
        <path class="rim" d="M${x + 6} ${y + h - 4}h${w - 12}"/>`;
}

// All text is from the fixed binding lists below. A colour on the legend
// corresponds to the same group of keys on the board.
function binding(x, y, key, action, tone = '') {
    const keys = Array.isArray(key) ? key : [key];
    const caps = keys.map(k => {
        const w = keys.length === 4 ? 17 : Math.max(21, [...k].reduce((n, c) => n + (c.charCodeAt(0) > 127 ? 13 : 8), 9));
        const face = `<rect class="surface" x="${x}" y="${y - 10}" width="${w}" height="19" rx="3"/>
            ${label(x + w / 2, y + .5, k, 12, 'middle', 'key-face')}`;
        x += w + 3;
        return face;
    }).join('');
    return `<g class="legend ${tone}">${caps}${label(x + 3, y, action, 14, 'start')}</g>`;
}

function keyboard(campaign, auto, music) {
    const combat = campaign && !music;
    const movement = 'WASD';
    const rows = ['QWERTY', 'ASDFGH', 'ZXCVBN'];
    const letters = rows.map((row, i) => [...row].map((s, j) => {
        const used = s === 'Z' || (!auto && (movement.includes(s) || (combat && 'XC'.includes(s))));
        return cap([55,64,76][i] + 30 * j, 9 + i * 27, 26, s,
            used ? s.charCodeAt(0) : 0, movement.includes(s) ? 'motion' : 'action');
    }).join('')).join('');
    const indicators = auto ? label(301, 20, '●  AI', 16, 'middle', 'ai-mark')
        : [0,1,2].map(i => `<rect x="${289 + i * 17}" y="22" width="10" height="5" rx="1" fill="${['#e74f72','#e9b64d','#18bd90'][i]}"/>`).join('');
    let svg = frame(2, 2, 356, 122) + letters + indicators
        + cap(11, 9, 40, 'Esc', 27) + cap(11, 36, 49, 'Tab')
        + cap(11, 63, 61, 'Shift', music ? 0 : 16, 'modifier')
        + cap(11, 90, 45, 'Ctrl', combat ? 17 : 0)
        + cap(60, 90, 38, 'Alt') + cap(102, 90, 116, music ? 'Space' : '─', music ? 32 : 0, 'modifier')
        + cap(222, 90, 30, music ? 'L' : 'Fn', music ? 76 : 0)
        + arrows(257, 63);
    if (music) {
        svg += cap(255, 36, 25, '−', 189) + cap(284, 36, 25, '+', 187) + cap(313, 36, 36, '↵', 13);
        return svg + binding(3,143,['↑','↓'],'选曲','motion') + binding(117,143,'Z','播放','action')
            + binding(222,143,'Space','暂停 / 继续','modifier')
            + binding(3,168,['←','→'],'进度','motion') + binding(117,168,['−','+'],'音量') + binding(222,168,'L','循环方式','modifier');
    }
    svg += cap(255, 36, 94, 'Enter', campaign ? 13 : 0)
        + binding(3,143,auto ? ['←','↑','↓','→'] : [...movement],'移动','motion') + binding(137,143,'Shift','低速','modifier')
        + binding(252,143,'Esc', campaign ? '返回/暂停' : '暂停')
        + binding(3,168,'Z', auto ? '射击' : '开始 / 射击','action');
    if (auto) svg += label(137,168,'亮起的键为 AI 当前操作',14,'start','ai-mark');
    else if (combat) svg += binding(137,168,'X','符卡','action') + binding(252,168,'C','特技','action');
    else svg += binding(137,168,['←','↑','↓','→'],'移动','motion');
    return svg;
}

function mouse() {
    return `<path class="wire" d="M56 25C56 10 69 17 70 0"/>
        <rect class="chassis" x="9" y="23" width="94" height="140" rx="45"/>
        <rect class="surface" x="13" y="26" width="86" height="132" rx="42"/>
        <g class="action" data-code="m1"><path class="surface" d="M52 26Q13 30 13 68V86H52Z"/></g>
        <g class="motion" data-code="m2"><path class="surface" d="M60 26Q99 30 99 68V86H60Z"/></g>
        <g class="modifier" data-code="m4"><rect class="surface" x="49" y="40" width="14" height="32" rx="7"/>
        <path class="groove" d="M53 51h6m-6 5h6m-6 5h6"/></g>
        <path class="groove" d="M56 106v31m-15-16h30m-20-10 5-5 5 5m-10 21 5 5 5-5m-15-16-5 5 5 5m20-10 5 5-5 5"/>`;
}

function mouseGuide(campaign) {
    return `<g transform="translate(24 5)">${mouse()}</g>`
        + binding(172, 25, '移动', '跟随指针')
        + binding(172, 57, '左键', '开始 / 射击', 'action')
        + (campaign ? binding(172, 89, '中键', '符卡', 'modifier') + binding(172, 121, '右键', '特技', 'motion')
            + binding(172, 153, 'Shift', '低速') + binding(274, 153, 'Esc', '暂停')
            : binding(172, 89, 'Esc', '暂停'));
}

function gamepad(campaign) {
    const buttons = ['A','B','X','Y'].map((s, i) => {
        const x = [246,263,229,246][i], y = [74,57,57,40][i];
        return `<g class="${i === 0 ? 'action' : i === 1 && campaign ? 'modifier' : i === 2 && campaign ? 'motion' : 'unused'}" data-code="g${i}">
            <circle class="surface" cx="${x}" cy="${y}" r="11"/>${label(x,y+1,s,13,'middle','key-face')}</g>`;
    }).join('');
    return `<g transform="translate(0 -2)">
        <g class="modifier" data-code="g6"><rect class="surface" x="89" y="6" width="50" height="30" rx="8"/>${label(114,16,'L2',13,'middle','key-face')}</g>
        <rect class="chassis" x="221" y="6" width="50" height="30" rx="8"/>
        <path class="chassis" d="M121 22H239Q275 16 285 54L299 104Q303 136 277 129L234 101H126L83 129Q57 136 61 104L75 54Q85 16 121 22Z"/>
        <path class="rim" d="M68 111Q66 128 83 121L119 97 M292 111Q294 128 277 121L241 97"/>
        <g class="${campaign ? 'motion' : ''}" data-code="dpad"><path class="surface" d="M108 38h12v13h13v12h-13v13h-12V63H95V51h13Z"/></g>
        <g data-code="stick" class="motion"><circle class="surface" cx="149" cy="82" r="16"/><circle class="groove" cx="149" cy="82" r="10"/></g>
        <circle class="surface" cx="211" cy="82" r="16"/><circle class="groove" cx="211" cy="82" r="10"/>
        <g data-code="g9"><rect class="surface" x="155" y="34" width="50" height="21" rx="9"/>${label(180,45,'Start',12,'middle','key-face')}</g>
        ${buttons}</g>`
        + binding(3,144,'左摇杆','移动','motion') + binding(133,144,'L2','低速','modifier') + binding(240,144,'Start','暂停')
        + binding(3,169,'A','开始 / 射击','action')
        + (campaign ? binding(133,169,'B','符卡','modifier') + binding(240,169,'X','特技','motion') : '');
}

function pair() {
    const row = (str, x, y, tone) => [...str].map((s, i) =>
        cap(x + 33 * i, y, 29, s, s.charCodeAt(0), tone)).join('');
    return frame(2, 4, 223, 96) + cap(48,12,29,'Q',81,'modifier') + row('W', 81, 12, 'motion') + row('ASD', 44, 39, 'motion')
        + cap(10,12,34,'Esc',27) + cap(10,39,30,'⇥') + cap(10,66,59,'Shift',16,'modifier')
        + row('XC', 73, 66, 'action') + arrows(145,39,21)
        + label(179,22,'1P',16,'middle','p1-ink')
        + `<g transform="translate(245 0) scale(.61)">${mouse()}</g>` + label(334,23,'2P',16,'middle','p2-ink')
        + binding(3,119,['W','A','S','D'],'移动','motion') + binding(116,119,'X','符卡','action')
        + binding(3,143,['Shift','Q'],'低速','modifier') + binding(116,143,'C','冻结','action')
        + binding(233,119,'左键','低速','action') + binding(233,143,'右键','瞬移','motion')
        + binding(233,167,['中键','空格'],'符卡','modifier') + label(98,168,'双方自动射击',14);
}

function duoAI() {
    return [0,1].map(i => `<g data-pilot="${i}" transform="translate(0 ${i * 91})">
        ${frame(2,2,356,83)}
        ${label(47,30,(i+1)+'P',19,'middle',i ? 'p2-ink' : 'p1-ink')}${label(47,57,'● AI',13,'middle','ai-mark')}
        ${cap(94,16,65,'Shift',16,'modifier',26)}${cap(170,16,48,'Z',90,'action',26)}
        ${label(126,62,'低速')}${label(194,62,'射击')}${arrows(244,16,30)}
        </g>`).join('');
}

function pilotPressed(p, code) {
    if (!p) return false;
    switch (code) {
        case 37: return p.mx < 0;
        case 39: return p.mx > 0;
        case 38: return p.my < 0;
        case 40: return p.my > 0;
        case 16: return p.focus;
        case 90: return p.shoot;
        default: return false;
    }
}

export function createControlGuide(root) {
    let layout, keys;
    function draw(mode, campaign, auto) {
        let picture, description;
        if (mode === 'music') {
            picture = keyboard(true, false, true);
            description = '上下选曲，Z 播放，空格暂停，左右调整进度，加减调节音量，L 循环，Esc 返回';
        } else if (mode === 'coop') {
            picture = auto ? duoAI() : pair();
            description = auto ? '1P 和 2P 的 AI 按键，方向键移动，Shift 低速，Z 射击'
                : '双方自动射击。1P 方向键或 WASD 移动，Q 或 Shift 低速，X 符卡，C 冻结。2P 鼠标移动，左键低速，右键瞬移，中键或空格施放符卡';
        } else if (mode === 'mouse') {
            picture = mouseGuide(campaign);
            description = '鼠标移动，左键开始或射击，Esc 暂停' + (campaign ? '，Shift 低速，中键符卡，右键特技' : '');
        } else if (mode === 'gamepad') {
            picture = gamepad(campaign);
            description = '左摇杆移动，A 开始或射击，L2 低速，Start 暂停' + (campaign ? '，B 符卡，X 特技' : '');
        } else {
            picture = keyboard(campaign, auto, false);
            description = (auto ? 'AI 实时按键。' : '') + '方向键或 WASD 移动，Z 开始或射击，Shift 低速，Esc 返回或暂停'
                + (campaign ? '，X 符卡，C 特技，Ctrl 快进对话' : '');
        }
        root.dataset.device = mode;
        root.classList.toggle('automatic', auto);
        root.innerHTML = `<svg role="img" aria-label="${description}" viewBox="0 0 360 182">${picture}</svg>`;
        keys = Array.from(root.querySelectorAll('[data-code]'), el => ({
            el, code: el.dataset.code, pilot: Number(el.closest('[data-pilot]')?.dataset.pilot || 0), down: false
        }));
    }

    return (game, campaign, coop, input, pad, mouseButtons) => {
        const R = game.campaign;
        const auto = game.settings.autoplay && R?.state !== 'music';
        const mode = R?.state === 'music' ? 'music' : coop ? 'coop' : auto ? 'keyboard' : game.settings.inputMode;
        const next = mode + campaign + auto;
        if (layout !== next) {
            layout = next;
            draw(mode, campaign, auto);
        }
        const run = R?.run;
        const live = game.state.isRunning && !game.state.isGameOver && !game.state.isStageClear &&
            (!campaign || (R?.state === 'play' && !run.preparing && !run.dialogue &&
                (run.phase === 'stage' || run.phase === 'boss')));
        for (const key of keys) {
            let down;
            if (auto) {
                const player = campaign ? run?.players[key.pilot] : game.scene.player;
                down = live && pilotPressed(player?.pilotKeys, +key.code);
            } else if (key.code === 'stick') {
                const zone = GAME_CONSTANTS.INPUT.GAMEPAD_DEADZONE;
                down = pad && (Math.abs(pad.axes?.[0]) > zone || Math.abs(pad.axes?.[1]) > zone);
            } else if (key.code === 'dpad') {
                down = [12,13,14,15].some(i => pad?.buttons?.[i]?.pressed);
            } else if (key.code[0] === 'g') {
                down = pad?.buttons?.[+key.code.slice(1)]?.pressed;
            } else if (key.code[0] === 'm') {
                down = mouseButtons & +key.code.slice(1);
            } else {
                down = input.keys[+key.code];
            }
            if (!!down === key.down) continue;
            key.down = !!down;
            key.el.classList.toggle('is-down', key.down);
        }
    };
}
