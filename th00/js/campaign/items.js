// Items: power, point, cancel stars, full power, life / bomb pieces.
// TH physics: pop upward, fall with gravity; auto-collect above the
// point-of-collection line, while bombing, or when bullets are cancelled.

import { drawFrame, frameOf } from './assets.js';
import { W, H, S } from './bullets.js';

export const POC_Y = 210;

export class ItemField {
    constructor() {
        this.list = [];
        this.popups = [];
    }

    clear() {
        this.list.length = 0;
        this.popups.length = 0;
    }

    spawn(kind, x, y, { auto = false, spread = 1, spell = null } = {}) {
        if (this.list.length > 900) return;
        const big = kind === 'powerBig' || kind === 'fullPower' || kind === 'life' || kind === 'bomb';
        this.list.push({
            kind, x, y,
            vx: kind === 'star' ? 0 : (Math.random() - 0.5) * 2.4 * spread,
            vy: kind === 'star' ? -1.2 : -3.4 - Math.random() * 1.2,
            auto, age: 0, spin: 0, big, spell
        });
    }

    burst(kind, n, x, y, radius = 24) {
        for (let i = 0; i < n; i++) {
            this.spawn(kind, x + (Math.random() - 0.5) * radius * 2, y + (Math.random() - 0.5) * radius);
        }
    }

    popup(x, y, text, color = '#ffffff') {
        if (this.popups.length > 60) this.popups.shift();
        this.popups.push({ x, y, text, color, t: 0 });
    }

    autoCollectAll() {
        for (const it of this.list) it.auto = true;
    }

    // players: array of {x, y, alive}; onCollect(item, player)
    step(players, onCollect, forceAuto = false) {
        const L = this.list;
        let w = 0;
        for (let i = 0; i < L.length; i++) {
            const it = L[i];
            it.age++;
            let target = null;
            let best = Infinity;
            for (const p of players) {
                if (!p.alive) continue;
                const d = (p.x - it.x) ** 2 + (p.y - it.y) ** 2;
                if (d < best) { best = d; target = p; }
                if (p.y < POC_Y && !p.dying) it.auto = true;
            }
            if (forceAuto) it.auto = true;
            if (target && best < (target.focus ? 60 * 60 : 34 * 34)) {
                // magnet radius
                it.magnet = true;
            }
            if ((it.auto || it.magnet) && target && it.age > 6) {
                const a = Math.atan2(target.y - it.y, target.x - it.x);
                const sp = it.auto ? 13 : 7;
                it.x += Math.cos(a) * sp;
                it.y += Math.sin(a) * sp;
                if (best < 20 * 20) {
                    onCollect(it, target);
                    continue;
                }
            } else {
                it.vy = Math.min(it.vy + 0.1, it.kind === 'star' ? 2.0 : 2.7);
                it.vx *= 0.96;
                it.x += it.vx;
                it.y += it.vy;
                if (it.age < 30) it.spin += 0.3;
                if (target && best < 20 * 20) {
                    onCollect(it, target);
                    continue;
                }
            }
            if (it.y > H + 24) continue;
            L[w++] = it;
        }
        L.length = w;
        for (let i = this.popups.length - 1; i >= 0; i--) {
            const p = this.popups[i];
            p.t++;
            p.y -= 0.6;
            if (p.t > 40) this.popups.splice(i, 1);
        }
    }

    render(g) {
        for (const it of this.list) {
            const arrow = it.y < -8;
            const key = arrow ? `arrow.${it.kind}` : it.kind;
            if (it.spell && !arrow) {
                // A whole volley can converge here. Give the tiny reward a
                // comet tail in the spell's colour instead of obscuring the pilot.
                g.save();
                g.translate(it.x, it.y);
                g.rotate(Math.atan2(it.vy, it.vx));
                const length = Math.hypot(it.vx, it.vy) * 2.8;
                g.fillStyle = it.spell === 'petal' ? '#b5ffbd7d' : '#89eaff7d';
                g.beginPath();
                g.moveTo(0, -2);
                g.lineTo(-length, 0);
                g.lineTo(0, 2);
                g.fill();
                drawFrame(g, 'items', 'star', 0, 0, .66, 0, .86);
                g.restore();
            } else if (frameOf('pickups', key)) {
                // The large P and its arrow have a dedicated high-resolution pair.
                const scale = it.kind === 'powerBig' ? 1 : S;
                g.save();
                g.imageSmoothingEnabled = false;
                drawFrame(g, 'pickups', key, Math.round(it.x), arrow ? 12 : Math.round(it.y), scale);
                g.restore();
            } else if (arrow) {
                drawFrame(g, 'items', key, it.x, 12, S);
            } else {
                const rot = it.age < 30 ? it.spin : 0;
                drawFrame(g, 'items', it.kind, it.x, it.y, S, rot);
            }
        }
        g.save();
        g.font = 'bold 11px "JetBrains Mono", monospace';
        g.textAlign = 'center';
        for (const p of this.popups) {
            g.globalAlpha = Math.max(0, 1 - p.t / 40);
            g.fillStyle = p.color;
            g.fillText(p.text, p.x, p.y);
        }
        g.restore();
    }
}

export function clampX(x) {
    return Math.max(10, Math.min(W - 10, x));
}
