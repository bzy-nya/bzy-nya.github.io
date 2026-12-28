// Stage enemies: TH17 fairies (small / large) and yin-yang familiars from
// enemy.png, scripted motion presets and death bursts.

import { A, drawFrame } from './assets.js';
import { W, H, S } from './bullets.js';
import { traceTakeoff } from './takeoff.js';

const SMALL_ROW = { blue: 320, red: 352, green: 384, yellow: 416 };
// Each palette has three 48 px rows: idle, turn, fly.
const BIG_ROW = { red: 0, blue: 144 };
const ORB_X = { red: 1, green: 33, blue: 65, purple: 97 };

export function createEnemy(spec) {
    const kind = spec.kind || 'fairy';
    const base = kind === 'bigFairy' ? 60 : kind === 'orb' ? 14 : 10;
    const x0 = spec.x ?? W / 2;
    const y0 = spec.y ?? -40;
    return {
        kind,
        color: spec.color || 'blue',
        x: x0, y: y0, depthScale: spec.depthScale ?? 1,
        px: x0, vx: 0, vy: 0, dir: 0, dirTime: 0,
        hp: spec.hp ?? base, maxHp: spec.hp ?? base,
        r: kind === 'bigFairy' ? 22 : kind === 'orb' ? 14 : 14,
        t: 0, poseFrame: 0,
        motion: spec.motion || null,
        think: spec.think || null,
        drops: spec.drops || (kind === 'bigFairy' ? { power: 3, point: 3 } : { power: 1, point: 1 }),
        dead: false,
        flash: 0,
        charge: 0,
        firing: 0,
        invuln: spec.invuln || 0,
        data: {},
        spin: 0,
        offscreenOk: 50
    };
}

// ---------------------------------------------------------------------------
// Motion presets — each returns (e) => void and uses e.t (frames alive)
// ---------------------------------------------------------------------------
const easeOut = (u) => 1 - (1 - u) * (1 - u);

export const M = {
    // Fly from (x0,y0) to (x1,y1) over `dur`, hover `hold`, then leave toward angle.
    enterStop(x0, y0, x1, y1, dur = 50, hold = 90, exitAng = -Math.PI / 2, exitAcc = 0.06) {
        return (e) => {
            const t = e.t;
            if (t <= dur) {
                const u = easeOut(t / dur);
                e.x = x0 + (x1 - x0) * u;
                e.y = y0 + (y1 - y0) * u;
                e.leaving = false;
            } else if (t > dur + hold) {
                const k = t - dur - hold;
                const sp = Math.min(5, k * exitAcc);
                e.x += Math.cos(exitAng) * sp;
                e.y += Math.sin(exitAng) * sp;
                e.leaving = true;
            }
        };
    },
    // Straight line with optional angular velocity (curving swoop).
    line(ang, spd, angVel = 0, accel = 0) {
        return (e) => {
            if (e.t === 1) { e.data.ang = ang; e.data.spd = spd; }
            e.data.ang += angVel;
            e.data.spd += accel;
            e.x += Math.cos(e.data.ang) * e.data.spd;
            e.y += Math.sin(e.data.ang) * e.data.spd;
        };
    },
    // Descend, then sweep sideways (the classic stage-1 "S" entry).
    swoop(dirX, downFrames = 40, spd = 3.2) {
        return (e) => {
            const t = e.t;
            if (t < downFrames) {
                e.y += spd * (1 - t / downFrames) + 0.6;
                e.x += dirX * spd * (t / downFrames) * 0.6;
            } else {
                e.x += dirX * spd;
                e.y += Math.sin((t - downFrames) * 0.05) * 0.6 - 0.2;
            }
        };
    },
    // Sine weave downward.
    weave(spd = 1.6, amp = 2.2, freq = 0.05) {
        return (e) => {
            e.y += spd;
            e.x += Math.cos(e.t * freq) * amp;
        };
    },
    // Orbit around a moving centre (familiars).
    orbit(cx, cy, rad, w, phase = 0) {
        return (e) => {
            const a = phase + e.t * w;
            e.x = (typeof cx === 'function' ? cx() : cx) + Math.cos(a) * rad;
            e.y = (typeof cy === 'function' ? cy() : cy) + Math.sin(a) * rad;
        };
    }
};

export function stepEnemy(e, api) {
    const oldY = e.y;
    e.t++;
    if (e.firing > 0) e.firing--;
    if (e.flash > 0) e.flash--;
    if (e.invuln > 0) e.invuln--;
    if (e.motion) e.motion(e, api);
    traceTakeoff(e, api);
    if (e.think) {
        const { list, cues } = api.F;
        const before = list.length, guides = cues.length;
        e.think(e, api);
        // Only a charge in the actor's hands follows it. A prism, shuttle
        // or other remote emitter keeps its own position and lifetime.
        for (let i = guides; i < cues.length; i++) {
            const cue = cues[i];
            if (!cue.source && cue.x === e.x && cue.y === e.y) cue.source = e;
        }
        for (let i = before; i < list.length; i++) {
            const shot = list[i];
            if (!shot.source && shot.x === e.x && shot.y === e.y && shot.delay) shot.source = e;
        }
    }
    if (e.charge > 0) e.charge = e.leaving ? 0 : e.charge - 1;
    e.vx = e.x - e.px;
    e.vy = e.y - oldY;
    // The escapement catches wings and spinning familiars, while the
    // music clock and a player's opportunity to clear a charge continue.
    if (!api.clockHeld) {
        const d = Math.abs(e.vx) < .3 ? 0 : Math.sign(e.vx);
        if (d !== e.dir) { e.dir = d; e.dirTime = 0; } else e.dirTime++;
        e.poseFrame++;
        e.spin += .12;
    }
    e.px = e.x;
    if (e.t > 30 && (e.x < -80 || e.x > W + 80 || e.y < -100 || e.y > H + 60)) e.gone = true;
}

// Contact, targeting and player fire all switch on at the same depth.
export function inPlane(e) {
    return (e.depthScale ?? 1) >= .8;
}

export function renderEnemy(g, e) {
    const img = A.images.enemy;
    if (!img) return;
    g.save();
    g.imageSmoothingEnabled = false;
    if (e.depthScale !== 1) {
        g.translate(e.x, e.y);
        g.scale(e.depthScale, e.depthScale);
        g.translate(-e.x, -e.y);
        g.globalAlpha *= Math.min(1, e.depthScale ** 2 / .64);
    }
    if (e.firing > 0) {
        const u = 1 - e.firing / 9;
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha *= .75 * (1 - u);
        g.strokeStyle = e.color === 'red' ? '#ffa888' : e.color === 'yellow' ? '#ffe28f' : '#90eeff';
        g.lineWidth = 2.2 * (1 - u) + .5;
        g.beginPath();
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4 + e.spin * .18;
            const r = e.r + u * 23;
            g.moveTo(e.x + r * Math.cos(a), e.y + r * Math.sin(a));
            g.lineTo(e.x + (r + 9) * Math.cos(a), e.y + (r + 9) * Math.sin(a));
        }
        g.stroke();
        g.restore();
    }
    if (e.charge > 0) {
        const r = e.r + 10;
        g.save();
        g.translate(e.x, e.y);
        g.rotate(e.poseFrame * .043);
        g.strokeStyle = '#b7ebff';
        g.globalAlpha *= .67 * Math.min(1, e.t / 12, e.charge / 9);
        g.lineWidth = 1.5;
        for (let k = 0; k < 4; k++) {
            g.beginPath();
            g.arc(0, 0, r, -.43, .43);
            g.stroke();
            g.rotate(Math.PI / 2);
        }
        g.restore();
    }
    if (e.kind === 'orb') {
        const sx = ORB_X[e.color] ?? 1;
        g.translate(e.x, e.y);
        g.rotate(e.spin);
        g.drawImage(img, sx, 257, 30, 30, -15 * S, -15 * S, 30 * S, 30 * S);
        g.restore();
        return;
    }
    let sx;
    let sy;
    let fw;
    let fh;
    let frame;
    const tick = Math.floor(e.poseFrame / 6);
    if (e.kind === 'bigFairy') {
        fw = 48; fh = 48;
        const row = e.dir === 0 ? 0 : (e.dirTime < 12 ? 1 : 2);
        frame = row === 1 ? Math.min(3, Math.floor(e.dirTime / 3)) : tick % 4;
        sx = 320 + frame * 48;
        sy = (BIG_ROW[e.color] ?? BIG_ROW.red) + row * fh;
    } else {
        fw = 32; fh = 32;
        if (e.dir === 0) frame = tick % 5;
        else if (e.dirTime < 9) frame = 5 + Math.min(2, Math.floor(e.dirTime / 3));
        else frame = 8 + (tick % 4);
        sx = frame * 32;
        sy = SMALL_ROW[e.color] ?? 320;
    }
    const dw = fw * S;
    const dh = fh * S;
    g.translate(Math.round(e.x), Math.round(e.y));
    if (e.dir < 0) g.scale(-1, 1);
    if (e.flash > 0) g.filter = `brightness(${1 + .085 * e.flash})`;
    g.drawImage(img, sx, sy, fw, fh, -dw / 2, -dh / 2, dw, dh);
    g.restore();
}

export function renderDeaths(g, deaths) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const d of deaths) {
        drawFrame(g, 'effects', `enemyDeath.${Math.min(7, d.t >> 1)}`, d.x, d.y, d.big ? 2.2 : 1.4);
    }
    g.restore();
}
