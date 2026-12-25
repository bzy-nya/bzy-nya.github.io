// Enemy bullet system with the standard etama vocabulary: spawn flash,
// directional sprites, graze / collision, cancel-to-star-item and
// Cirno's freeze state.

import { A, drawFrame } from './assets.js';
import { renderTelegraphs, stepTail } from './telegraph.js';

export const W = 600;
export const H = 800;
export const S = 1.5; // atlas pixel -> screen pixel

// hit radius in atlas px, sprite orientation mode, draw layer (higher on top)
export const TYPES = {
    bubble: { r: 13, orient: 'none', layer: 0 },
    orb: { r: 6.5, orient: 'none', layer: 1 },
    starL: { r: 6, orient: 'spin', layer: 1 },
    butterfly: { r: 5, orient: 'dir', layer: 1 },
    knife: { r: 3.5, orient: 'dir', layer: 2 },
    ball: { r: 3.2, orient: 'none', layer: 3 },
    rice: { r: 2.3, orient: 'dir', layer: 3 },
    scale: { r: 2.4, orient: 'dir', layer: 3 },
    kunai: { r: 2.3, orient: 'dir', layer: 3 },
    amulet: { r: 2.6, orient: 'dir', layer: 3 },
    drop: { r: 2.6, orient: 'dir', layer: 3 },
    star: { r: 3.0, orient: 'spin', layer: 3 },
    pellet: { r: 1.8, orient: 'none', layer: 4 }
};

const LARGE = new Set(['knife', 'starL', 'orb', 'butterfly', 'bubble']);
const COLOR8 = { darkred: 'red', purple: 'magenta', darkblue: 'blue', lightblue: 'cyan', darkgreen: 'green', lime: 'green', darkyellow: 'yellow', orange: 'yellow' };

export const SPAWN_FRAMES = 12;

export function normColor(type, color) {
    if (LARGE.has(type)) return COLOR8[color] || color;
    return color;
}

export class BulletField {
    constructor() {
        this.list = [];
        this.cancels = []; // cancel animations
        this.emitters = new Set();
        this.cues = [];
        this.limit = 1800;
    }

    clear() {
        this.list.length = 0;
        this.cancels.length = 0;
        this.cues.length = 0;
    }

    cue(x, y, ang, color, frames = 22, length = 120, spread = 0) {
        const duration = Math.max(1, Math.round(frames));
        this.cues.push({ x, y, ang, color, length, spread, duration, left: duration });
    }

    // spec: { x, y, ang, spd, type, color, accel, minSpd, maxSpd, angVel, delay, update, scale }
    add(spec) {
        if (this.list.length >= this.limit) return null;
        const type = TYPES[spec.type] ? spec.type : 'ball';
        const t = TYPES[type];
        const delay = Math.max(0, Math.round(spec.delay ?? (spec.noSpawn ? 0 : SPAWN_FRAMES)));
        const b = {
            x: spec.x, y: spec.y,
            ang: spec.ang ?? Math.PI / 2,
            spd: spec.spd ?? 2,
            accel: spec.accel || 0,
            minSpd: spec.minSpd ?? -Infinity,
            maxSpd: spec.maxSpd ?? Infinity,
            angVel: spec.angVel || 0,
            type,
            color: normColor(type, spec.color || 'red'),
            r: t.r * S * (spec.scale || 1) * 0.92,
            scale: (spec.scale || 1) * S,
            delay, warmup: delay, grace: 0,
            trail: spec.trail ? new Float32Array(18) : null,
            pathLength: 0,
            opening: 0,
            hint: spec.hint ?? null,
            keepAlive: !!spec.keepAlive,
            age: 0,
            spin: 0,
            grazed: false,
            frozen: 0,
            dead: false,
            update: spec.update || null,
            data: spec.data || null,
            layer: t.layer,
            orient: t.orient
        };
        this.list.push(b);
        return b;
    }

    // Moves bullets, returns nothing; collision is handled by the caller.
    step(ctx) {
        for (let i = this.cues.length - 1; i >= 0; i--) {
            if (--this.cues[i].left < 0) this.cues.splice(i, 1);
        }
        const L = this.list;
        const count = L.length;
        let w = 0;
        for (let i = 0; i < count; i++) {
            const b = L[i];
            if (b.dead) continue;
            if (b.frozen > 0) {
                b.frozen--;
                if (b.frozen === 0) {
                    b.dead = true;
                    ctx.onShatter?.(b);
                    continue;
                }
                L[w++] = b;
                continue;
            }
            if (b.delay > 0) {
                b.delay--;
                L[w++] = b;
                continue;
            }
            // A split in the player's immediate vicinity needs enough
            // travel time to read, even when it skips the launch flash.
            if (!b.age && b.warmup < 17 && ctx.players) {
                for (const p of ctx.players) {
                    if (p.alive && (p.x-b.x)**2 + (p.y-b.y)**2 < (52 + b.r)**2) {
                        b.grace = 17 - b.warmup;
                        break;
                    }
                }
            }
            if (b.grace) b.grace--;
            const x = b.x, y = b.y;
            b.age++;
            if (b.update) b.update(b, ctx);
            if (b.dead) continue;
            b.spd += b.accel;
            if (b.spd < b.minSpd) b.spd = b.minSpd;
            if (b.spd > b.maxSpd) b.spd = b.maxSpd;
            b.ang += b.angVel;
            b.x += Math.cos(b.ang) * b.spd;
            b.y += Math.sin(b.ang) * b.spd;
            if (b.x !== x || b.y !== y) {
                if (b.opening < 10) b.opening++;
                if (b.orient === 'spin') b.spin += 0.09;
                if (b.trail) stepTail(b, x, y);
            }
            const m = 40 * (b.scale / S);
            if (b.x < -m || b.x > W + m || b.y < -m || b.y > H + m) {
                if (!b.keepAlive || b.age > 1200) continue;
            }
            L[w++] = b;
        }
        // Children made in update() appear at the split point. Moving them
        // in this same pass would skip their first visible frame.
        for (let i = count; i < L.length; i++) L[w++] = L[i];
        L.length = w;
        for (let i = this.cancels.length - 1; i >= 0; i--) {
            const c = this.cancels[i];
            c.t++;
            if (c.t >= 16) this.cancels.splice(i, 1);
        }
    }

    cancelAll(onEach) {
        this.cues.length = 0;
        for (const b of this.list) {
            if (b.dead) continue;
            b.dead = true;
            this.cancels.push({ x: b.x, y: b.y, t: 0 });
            onEach?.(b);
        }
        this.list.length = 0;
    }

    cancelWhere(pred, onEach) {
        for (const b of this.list) {
            if (!b.dead && pred(b)) {
                b.dead = true;
                this.cancels.push({ x: b.x, y: b.y, t: 0 });
                onEach?.(b);
            }
        }
        this.list = this.list.filter((b) => !b.dead);
    }

    render(g) {
        const L = this.list;
        renderTelegraphs(g, this.cues, L);
        for (const c of this.cancels) {
            drawFrame(g, 'bullets', `cancel.${Math.min(15, c.t)}`, c.x, c.y, S * .82, 0, .66);
        }
        // A ring of 24 shots has one origin. Stacking 24 additive sprites
        // there used to blow out the fairy and flash white on every beat.
        this.emitters.clear();
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < L.length; i++) {
            const b = L[i];
            if (b.delay <= 0) continue;
            const origin = Math.round(b.y) * 4096 + Math.round(b.x);
            if (this.emitters.has(origin)) continue;
            this.emitters.add(origin);
            const k = b.delay / b.warmup;
            const light = .18 + .32 * Math.sin(Math.PI * k);
            drawFrame(g, 'bullets', `spawn.${b.color in SPAWN_OK ? b.color : 'white'}`, b.x, b.y, b.scale * (.64 + .58 * k), 0, light);
        }
        g.restore();
        for (let layer = 0; layer <= 4; layer++) {
            for (let i = 0; i < L.length; i++) {
                const b = L[i];
                if (b.layer !== layer || b.delay > 0) continue;
                let rot = 0;
                if (b.orient === 'dir') rot = b.ang + Math.PI / 2;
                else if (b.orient === 'spin') rot = b.spin;
                const alpha = b.frozen ? .38 : b.grace ? .4 + .6 * (b.age / (b.age + b.grace)) : 1;
                // Open a volley out of a compact core. Never draw less
                // than the collision diameter, even in a dense starburst.
                const size = b.warmup ? .57 + .043 * b.opening : 1;
                drawFrame(g, 'bullets', `${b.type}.${b.color}`, b.x, b.y, b.scale * size, rot, alpha);
            }
        }
        // frozen overlay: ice crystals
        let any = false;
        for (let i = 0; i < L.length; i++) if (L[i].frozen > 0) { any = true; break; }
        if (any) {
            g.save();
            g.globalCompositeOperation = 'lighter';
            for (let i = 0; i < L.length; i++) {
                const b = L[i];
                if (b.frozen <= 0) continue;
                const fl = b.frozen < 20 ? .58 + .22 * Math.cos(b.frozen * Math.PI / 10) : .8;
                drawFrame(g, 'effects', `option.cirno.${(b.frozen >> 3) % 4}`, b.x, b.y, Math.max(1.2, b.scale * 0.8), 0, fl);
            }
            g.restore();
        }
    }
}

const SPAWN_OK = { black: 1, darkred: 1, red: 1, purple: 1, magenta: 1, darkblue: 1, blue: 1, lightblue: 1, cyan: 1, darkgreen: 1, green: 1, lime: 1, darkyellow: 1, yellow: 1, orange: 1, white: 1 };

export function angleTo(x, y, tx, ty) {
    return Math.atan2(ty - y, tx - x);
}

export function hasAtlas() {
    return !!A.atlases.bullets;
}
