// Player characters: Cirno (TH16 sheet) and Daiyousei (pixel-matched sheet).
// Imperishable-Night style pairing (focus swaps character), options by
// power level, Cirno's freeze and Daiyousei's teleport special moves.

import { A, drawFrame } from './assets.js';
import { W, H, S } from './bullets.js';
import { GAME_CONSTANTS } from '../core/config.js';

export const CHARS = {
    cirno: {
        id: 'cirno',
        name: '琪露诺',
        en: 'Cirno',
        speed: 6.4,
        focusSpeed: 2.9,
        special: 'freeze',
        bombName: '冻符「Perfect Freeze」',
        bombNameFocus: '冰符「Icicle Fall -Astral-」',
        color: '#7fdcff'
    },
    daiyousei: {
        id: 'daiyousei',
        name: '大妖精',
        en: 'Daiyousei',
        speed: 6.0,
        focusSpeed: 2.6,
        special: 'teleport',
        bombName: '翠符「妖精们的避难所」',
        bombNameFocus: '翠符「妖精们的避难所」',
        color: '#86f08a'
    }
};

export const TEAMS = {
    pair_cirno: { label: '琪露诺 ＆ 大妖精', sub: '高速：琪露诺　低速：大妖精', fast: 'cirno', slow: 'daiyousei' },
    pair_daiyousei: { label: '大妖精 ＆ 琪露诺', sub: '高速：大妖精　低速：琪露诺', fast: 'daiyousei', slow: 'cirno' },
    solo_cirno: { label: '琪露诺', sub: '单人出击', fast: 'cirno', slow: 'cirno' },
    solo_daiyousei: { label: '大妖精', sub: '单人出击', fast: 'daiyousei', slow: 'daiyousei' },
    coop: { label: '双人同屏', sub: '1P 琪露诺 · 键盘　　2P 大妖精 · 鼠标　　双方自动射击', coop: true }
};

export const HITBOX = 3;
export const GRAZE_R = 26;

// keyCodes
const K = {
    left: 37, up: 38, right: 39, down: 40, a: 65, d: 68, w: 87, s: 83,
    shift: 16, z: 90, x: 88, c: 67, q: 81, space: 32
};

export function createPlayer(slot, fast, slow, x, y, coop = false) {
    return {
        slot, coop, fast, slow, char: fast,
        x, y, vx: 0, focus: false,
        power: 1.0,
        alive: true, invuln: 180, dying: 0, respawn: 0,
        shotCd: 0, anim: 0, dir: 0, dirTime: 0,
        opts: [], gauge: 50,
        charge: 0, specialCd: 0, teleTrail: [],
        bombT: 0, bombChar: null, bombFocus: false,
        input: {}, pointer: null, pilotKeys: null
    };
}

function stickAxis(value) {
    return Number.isFinite(value) && Math.abs(value) > GAME_CONSTANTS.INPUT.GAMEPAD_DEADZONE ? value : 0;
}

export function readInput(p, keys, coop, autoFire, pad = null) {
    const i = p.input;
    i.stickX = i.stickY = 0;
    if (!coop || p.slot === 1) {
        i.l = keys[K.left] || keys[K.a]; i.r = keys[K.right] || keys[K.d];
        i.u = keys[K.up] || keys[K.w]; i.dn = keys[K.down] || keys[K.s];
        i.focus = keys[K.shift] || (coop && keys[K.q]);
        i.shoot = coop || keys[K.z] || autoFire;
        i.bomb = keys[K.x];
        i.special = keys[K.c];
        if (!coop && pad && pad.connected !== false) {
            const held = index => !!pad.buttons?.[index]?.pressed;
            i.l ||= held(14); i.r ||= held(15);
            i.u ||= held(12); i.dn ||= held(13);
            i.stickX = stickAxis(pad.axes?.[0]);
            i.stickY = stickAxis(pad.axes?.[1]);
            i.focus ||= held(6);
            i.shoot ||= held(0);
            i.bomb ||= held(1);
            i.special ||= held(2);
        }
        if (!coop && p.pointer && !autoFire) {
            const pointer = p.pointer;
            i.focus ||= !!pointer.focus;
            i.shoot ||= !!pointer.shoot;
            i.bomb ||= !!pointer.bomb;
            i.special ||= !!(pointer.special || pointer.specialTap);
            // Mouse taps can begin and end between ticks. Keep the held
            // special separately so Cirno can charge until button release.
            pointer.bomb = pointer.specialTap = false;
        }
    } else {
        const pointer = p.pointer;
        i.focus = !!pointer?.focus;
        i.shoot = true;
        i.bomb = keys[K.space] || !!pointer?.bomb;
        i.special = !!pointer?.special;
        // A short click may start and finish between two simulation ticks.
        if (pointer) pointer.bomb = pointer.special = false;
    }
    i.bombEdge = i.bomb && !i._bomb; i._bomb = i.bomb;
    i.specEdgeDown = i.special && !i._spec;
    i.specEdgeUp = !i.special && i._spec;
    i._spec = i.special;
}

function optionLayout(p) {
    const n = Math.max(1, Math.min(4, Math.floor(p.power)));
    const out = [];
    const ch = p.char;
    for (let k = 0; k < n; k++) {
        const t = n === 1 ? 0 : (k / (n - 1)) * 2 - 1; // -1..1
        if (p.focus) {
            out.push([t * (ch === 'cirno' ? 14 : 20), -26 - (1 - Math.abs(t)) * 6]);
        } else if (ch === 'cirno') {
            out.push([t * 34, 6 + Math.abs(t) * 10]);
        } else {
            out.push([t * 38, -4 - Math.abs(t) * 12]);
        }
    }
    return out;
}

function selectForm(p, focus, world) {
    p.focus = focus;
    if (p.coop) return;
    const want = focus ? p.slow : p.fast;
    if (want === p.char) return;
    p.char = want;
    p.charge = 0;
    world.onSwap?.(p);
}

export function updatePlayer(p, world) {
    const inp = p.input;
    const lastKeys = p.pilotKeys;
    p.pilotKeys = null;
    p.anim++;
    if (p.specialCd > 0) p.specialCd--;
    if (p.invuln > 0) p.invuln--;

    if (p.respawn > 0) {
        p.respawn--;
        p.y += (H - 90 - p.y) * 0.08;
        if (p.respawn === 0) p.alive = true;
        return;
    }
    if (!p.alive) return;

    // A death-bomb must read Shift on the cast tick too.
    if (p.dying > 0) {
        p.dying--;
        if (inp.bombEdge) {
            selectForm(p, !!inp.focus, world);
            if (world.tryBomb(p)) {
                p.dying = 0;
                return;
            }
        }
        if (p.dying === 0) world.killPlayer(p);
        return;
    }

    // The pilot's input must select the character before resolving speed,
    // options and shots, just like holding Shift on the keyboard.
    const pilot = world.autoplay?.(p);
    selectForm(p, pilot ? pilot.focus : !!inp.focus, world);

    const pointer = !pilot && p.pointer;
    let mx = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
    let my = (inp.dn ? 1 : 0) - (inp.u ? 1 : 0);
    const stick = !pointer && !pilot && !mx && !my && !!(inp.stickX || inp.stickY);
    if (pilot) {
        mx = pilot.mx;
        my = pilot.my;
        // Show held inputs even during shot cooldown or at a screen edge.
        // Planner moves can be shared, so keep a separate record per pilot.
        const keys = p.pilotKeys = lastKeys ?? {};
        keys.mx = mx;
        keys.my = my;
        keys.focus = p.focus;
        keys.shoot = !!inp.shoot && !world.noShoot;
    } else if (pointer) {
        mx = pointer.x - p.x;
        my = pointer.y - p.y;
    } else if (stick) {
        mx = inp.stickX;
        my = inp.stickY;
    }
    const ch = CHARS[p.char];
    const sp = p.focus ? ch.focusSpeed : ch.speed;
    // Keep the keyboard speed and collision cadence, even on a large flick.
    let step = sp;
    if (pointer) step /= Math.max(sp, Math.hypot(mx, my));
    else if (stick) step /= Math.max(1, Math.hypot(mx, my));
    else if (mx && my) step *= Math.SQRT1_2;
    const ox = p.x;
    p.x = Math.max(14, Math.min(W - 14, p.x + mx * step));
    p.y = Math.max(34, Math.min(H - 26, p.y + my * step));
    const dir = Math.sign(p.x - ox);
    if (dir !== p.dir) { p.dir = dir; p.dirTime = 0; } else p.dirTime++;

    // options follow smoothly
    const lay = optionLayout(p);
    while (p.opts.length < lay.length) p.opts.push({ x: p.x, y: p.y });
    p.opts.length = lay.length;
    for (let k = 0; k < lay.length; k++) {
        const o = p.opts[k];
        o.x += (p.x + lay[k][0] - o.x) * 0.35;
        o.y += (p.y + lay[k][1] - o.y) * 0.35;
    }

    // bombs
    if (inp.bombEdge) world.tryBomb(p);

    // special move
    if (ch.special === 'freeze') {
        if (inp.special && p.gauge >= 20 && p.specialCd === 0) {
            p.charge = Math.min(60, p.charge + 1);
        }
        if ((inp.specEdgeUp || (p.charge >= 60 && !inp.special)) && p.charge > 0) {
            world.freezeBurst(p, 70 + p.charge * 1.6);
            p.gauge = Math.max(0, p.gauge - 20 - p.charge * 0.25);
            p.charge = 0;
            p.specialCd = 30;
        }
        if (!inp.special && p.charge > 0 && !inp.specEdgeUp) p.charge = 0;
    } else if (inp.specEdgeDown && p.gauge >= 25 && p.specialCd === 0) {
        let dx = pointer ? pointer.x - p.x : mx;
        let dy = pointer ? pointer.y - p.y : my;
        // A stationary right click uses the same upward escape as C. Do
        // not steer straight back into the bullets until the mouse moves.
        const stationary = !dx && !dy;
        if (stationary) dy = -1;
        const l = Math.hypot(dx, dy);
        const from = { x: p.x, y: p.y };
        const reach = p.focus ? 90 : 130;
        const dist = pointer && !stationary ? Math.min(reach, l) : reach;
        p.x = Math.max(14, Math.min(W - 14, p.x + (dx / l) * dist));
        p.y = Math.max(34, Math.min(H - 26, p.y + (dy / l) * dist));
        if (pointer && stationary) { pointer.x = p.x; pointer.y = p.y; }
        p.teleTrail.push({ x0: from.x, y0: from.y, x1: p.x, y1: p.y, t: 0 });
        p.invuln = Math.max(p.invuln, 40);
        p.gauge -= 25;
        p.specialCd = 24;
        world.teleportBurst(p, from);
    }
    for (let k = p.teleTrail.length - 1; k >= 0; k--) {
        if (++p.teleTrail[k].t > 24) p.teleTrail.splice(k, 1);
    }

    // shooting
    if (p.shotCd > 0) p.shotCd--;
    if (inp.shoot && p.shotCd === 0 && !world.noShoot) {
        fire(p, world);
        p.shotCd = 4;
    }
}

function fire(p, world) {
    const S2 = world.shots;
    const pw = p.power;
    const focus = p.focus;
    if (p.char === 'cirno') {
        // main icicle pair
        for (const ox of [-7, 7]) S2.push({ x: p.x + ox, y: p.y - 22, vx: 0, vy: -16, dmg: 2.2, kind: 'cirnoMain' });
        p.opts.forEach((o, k) => {
            if (focus) {
                S2.push({ x: o.x, y: o.y - 8, vx: 0, vy: -15, dmg: 2.0 + pw * 0.12, kind: 'cirnoNeedle' });
            } else {
                const spread = (k - (p.opts.length - 1) / 2) * 0.09;
                S2.push({ x: o.x, y: o.y - 6, vx: Math.sin(spread) * 13, vy: -Math.cos(spread) * 13, dmg: 1.5, kind: 'cirnoIce' });
            }
        });
    } else {
        for (const ox of [-6, 6]) S2.push({ x: p.x + ox, y: p.y - 20, vx: 0, vy: -15, dmg: 2.0, kind: 'daiMain' });
        p.opts.forEach((o, k) => {
            if (focus) {
                if (p.anim % 8 < 4) S2.push({ x: o.x, y: o.y, vx: 0, vy: -9, dmg: 2.6, kind: 'daiStar', homing: true });
            } else {
                const spread = (k - (p.opts.length - 1) / 2) * 0.22 + (k % 2 ? 0.04 : -0.04);
                S2.push({ x: o.x, y: o.y - 4, vx: Math.sin(spread) * 12, vy: -Math.cos(spread) * 12, dmg: 1.35, kind: 'daiLeaf' });
            }
        });
    }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
// Cirno's 45 px crops start at y = 13, 61, 109. The gaps keep her bow and
// shoes inside the same crop and her torso fixed relative to the hitbox.
const CIRNO_SHEET = { frameW: 32, frameH: 45, originX: 10, originY: 13, rowStride: 48 };

function animIndex(p) {
    const tick = Math.floor(p.anim / 5);
    if (p.dir === 0) {
        const loop = [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1];
        return [0, loop[tick % loop.length]];
    }
    const g = p.dir < 0 ? 1 : 2;
    const t = Math.floor(p.dirTime / 4);
    if (t < 8) return [g, t];
    const loop = [4, 5, 6, 7, 6, 5];
    return [g, loop[(t - 8) % loop.length]];
}

export function renderPlayer(g, p, frame) {
    if (!p.alive && p.respawn <= 0) return;
    // Open corners indicate the mouse destination while P2 is catching up.
    // The reticle vanishes near the hitbox and never covers its centre.
    if (p.pointer && Math.hypot(p.pointer.x - p.x, p.pointer.y - p.y) > 18) {
        g.save();
        g.translate(Math.round(p.pointer.x), Math.round(p.pointer.y));
        g.beginPath();
        for (let k = 0; k < 4; k++) {
            g.moveTo(3, 8); g.lineTo(8, 8); g.lineTo(8, 3);
            g.rotate(Math.PI / 2);
        }
        g.lineWidth = 3.5;
        g.strokeStyle = 'rgba(0,20,27,.83)';
        g.stroke();
        g.lineWidth = 1.5;
        g.strokeStyle = '#afffe5';
        g.stroke();
        g.restore();
    }
    // teleport afterimages
    for (const tr of p.teleTrail) {
        const k = 1 - tr.t / 24;
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (let s = 0; s <= 5; s++) {
            const u = s / 5;
            drawFrame(g, 'effects', 'graze.2', tr.x0 + (tr.x1 - tr.x0) * u, tr.y0 + (tr.y1 - tr.y0) * u, 2, 0, k * 0.55);
        }
        g.restore();
    }
    const blink = p.invuln > 0 && (p.invuln >> 2) % 2 === 0;
    const [grp, idx] = animIndex(p);
    const sheet = p.char === 'cirno' ? CIRNO_SHEET : A.sprites.daiyousei_player;
    const image = p.char === 'cirno' ? A.images.cirno : sheet?.image;
    g.save();
    if (blink) g.globalAlpha = 0.45;
    g.imageSmoothingEnabled = false;
    if (image) {
        const sx = sheet.originX + idx * sheet.frameW;
        const sy = sheet.originY + grp * (sheet.rowStride ?? sheet.frameH);
        const dw = sheet.frameW * S;
        const dh = sheet.frameH * S;
        g.drawImage(image, sx, sy, sheet.frameW, sheet.frameH, Math.round(p.x - dw / 2), Math.round(p.y - dh / 2 - 2), dw, dh);
    }
    g.restore();
    // options
    const ok = p.char === 'cirno' ? 'option.cirno' : 'option.daiyousei';
    for (const o of p.opts) {
        drawFrame(g, 'effects', `${ok}.${(frame >> 3) % 4}`, o.x, o.y, S);
    }
    // freeze charge ring
    if (p.charge > 0) {
        const r = 70 + p.charge * 1.6;
        g.save();
        g.strokeStyle = `rgba(170, 235, 255, ${0.25 + p.charge / 120})`;
        g.lineWidth = 2;
        g.setLineDash([6, 6]);
        g.lineDashOffset = -frame;
        g.beginPath();
        g.arc(p.x, p.y, r, 0, Math.PI * 2);
        g.stroke();
        g.restore();
    }
}

// Keep the focus marker visible over dense enemy patterns.
export function renderFocus(g, p, frame) {
    if (p.alive && !p.respawn && (p.focus || p.dying > 0)) {
        drawFrame(g, 'effects', 'focusRing', p.x, p.y, .83, frame * 0.05, .65);
        drawFrame(g, 'effects', 'focusRing', p.x, p.y, .83, -frame * 0.05, .36);
        drawFrame(g, 'effects', 'hitbox', p.x, p.y, 1.0);
    }
}

// Friendly fire uses slender, translucent icicles / leaves. The occupied
// volume is at the tip, with a colour wash trailing back toward the shooter.
// Cache six tiny stamps so full-power co-op doesn't build gradients per shot.
const shotStamps = new Map();
function makeShot(kind) {
    const ice = kind.startsWith('cirno');
    const main = kind.endsWith('Main');
    const needle = kind === 'cirnoNeedle';
    const guided = kind === 'daiStar';
    const sprite = document.createElement('canvas');
    sprite.width = 24;
    sprite.height = 64;
    const c = sprite.getContext('2d');
    c.translate(12, 12);
    const color = ice ? '#5bcaff' : '#75f497';
    const r = needle ? 2 : main ? 3.2 : 4;
    const tail = main ? 45 : needle ? 50 : 30;
    const streak = c.createLinearGradient(0, -6, 0, tail);
    streak.addColorStop(0, color + 'd0');
    streak.addColorStop(.4, color + '67');
    streak.addColorStop(1, color + '00');
    c.fillStyle = streak;
    c.beginPath();
    c.moveTo(0, -9);
    c.lineTo(r + 1, 0);
    c.lineTo(0, tail);
    c.lineTo(-r - 1, 0);
    c.fill();
    c.beginPath();
    c.moveTo(0, -10);
    if (ice) {
        c.lineTo(r, 4);
        c.lineTo(0, 10);
        c.lineTo(-r, 4);
    } else {
        c.quadraticCurveTo(-r * 2, 0, 0, 9);
        c.quadraticCurveTo(r * 2, 0, 0, -10);
    }
    c.fillStyle = guided ? '#fff29f' : color;
    c.fill();
    c.beginPath();
    c.moveTo(0, -9);
    c.lineTo(-r * .7, 3);
    c.lineTo(0, 7);
    c.fillStyle = '#edffff';
    c.fill();
    if (guided) {
        c.beginPath();
        c.moveTo(-8, 0); c.lineTo(0, -2); c.lineTo(8, 0); c.lineTo(0, 2);
        c.fill();
    }
    shotStamps.set(kind, sprite);
    return sprite;
}

export function renderShots(g, shots, density) {
    g.save();
    g.globalAlpha = .67 - .28 * density;
    for (const s of shots) {
        const image = shotStamps.get(s.kind) || makeShot(s.kind);
        if (s.vx === 0 && s.vy < 0) g.drawImage(image, s.x - 12, s.y - 12);
        else {
            g.save();
            g.translate(s.x, s.y);
            g.rotate(Math.atan2(s.vx, -s.vy));
            g.drawImage(image, -12, -12);
            g.restore();
        }
    }
    g.restore();
}
