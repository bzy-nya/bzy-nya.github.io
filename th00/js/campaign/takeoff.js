// A landmark is sampled in the simulated camera, never in the render pass.
// When it goes out of shot use a real entrance across the frame boundary.
const mix = (a, b, u) => a + (b - a) * u;
const smooth = t => t * t * (3 - 2 * t);

// The lake takes almost half the frame to cross. Cruise through the
// middle of the ascent, easing at the water and at the crest.
function ascent(t) {
    const ramp = .16;
    if (t < ramp) return t * t / (2 * ramp * (1 - ramp));
    if (t > 1 - ramp) return 1 - (1 - t) ** 2 / (2 * ramp * (1 - ramp));
    return (t - ramp / 2) / (1 - ramp);
}

export function departure(a, kind, side) {
    // Bridge lamps hang on the parapets, never on the middle of the road.
    const bank = kind === 'bridge' && !side ? (a.anchor % 8 ? -1 : 1) : side;
    const point = a.origin?.(bank);
    if (!point) {
        return kind === 'bridge' || kind === 'prism'
            ? { x: 300 + 336 * (bank || 1), y: kind === 'bridge' ? 156 : 104, bank, kind }
            : { x: 300 + bank * (kind === 'stair' ? 188 : 128), y: -40, bank, kind };
    }
    if (point.socket) a.fx('castOff', { socket: point.socket });
    return { ...point, bank, kind, attached: true };
}

// The first quarter beat rides the source, e.g. a moving lamp or crystal.
// Break contact on a change of landmark, then follow the scored approach.
// All paths settle at the firing position before the half-beat flash.
export function lift(e, a, p, t, x, y) {
    if (p.attached && t < .55) {
        const next = a.origin?.(p.bank);
        if (!next || Math.hypot(next.x - p.x, next.y - p.y) > 15) p.attached = false;
        else {
            const follow = 1 - smooth(Math.max(0, t / .55));
            p.x = mix(p.x, next.x, follow);
            p.y = mix(p.y, next.y, follow);
        }
    }
    const time = Math.min(1, Math.max(0, t / 1.5));
    const u = p.kind === 'lake' ? ascent(time) : smooth(time);
    const bow = 4 * u * (1 - u);
    const hand = p.bank || Math.sign(x - p.x) || 1;
    // Bend a short approach less than a long one. A fixed-size loop can
    // throw an actor past both its landmark and its firing position.
    const arc = Math.min(1, Math.hypot(x - p.x, y - p.y) / 210);
    let dx = 0, dy = 0;
    switch (p.kind) {
    case 'lake': // First rise straight out of the reflection, then fan out.
        dx = (p.x - x) * .08;
        break;
    case 'prism': // Drop under the branch before sweeping back up.
        dx = -hand * 14 * arc; dy = 25 * arc;
        break;
    case 'stair': // Sweep around the spindle to the next landing.
        dx = hand * 32 * arc; dy = 17 * arc;
        break;
    case 'bridge': // Slip below the lamp, then lift with the birds.
        dx = hand * 12 * arc; dy = 26 * arc;
        break;
    case 'eclipse': // Prominences curl outward along the solar limb.
        dx = hand * 28 * arc; dy = -19 * arc;
        break;
    }
    e.x = mix(p.x, x, u) + dx * bow;
    e.y = mix(p.y, y, u) + dy * bow;
    // Keep a readable silhouette at takeoff. Delay the final approach to
    // retain the original crossing of the collision plane at ~1.05 beats.
    e.depthScale = .44 + .56 * smooth(time * Math.sqrt(time));
}

// Keep the actual takeoff path for a short reflection, thread or plume.
// Sampling on ticks also keeps the light stationary during pause.
export function traceTakeoff(e, a) {
    if (e.t === 1 && e.depthScale < .8) {
        e.wake = { born: a.bp, xy: new Float32Array(96), length: 0 };
    }
    const w = e.wake;
    if (!w) return;
    if (a.bp - w.born >= 1.65 || e.leaving) {
        e.wake = null;
        return;
    }
    if (w.length < w.xy.length) {
        w.xy[w.length++] = e.x;
        w.xy[w.length++] = e.y;
    }
}

const inks = [null, '#8ee5ff', '#d2b6ff', '#ffca76', '#ff9385', '#ffae55'];

// Keep these soft streaks below all collision sprites. The apparent source
// stays visible while the actor is small and fades before its charge.
export function renderTakeoffs(g, run) {
    const n = run.stageN;
    if (n === 1) return; // Lake contacts are drawn in the water itself.
    for (const e of run.enemies) {
        const w = e.wake;
        if (!w || w.length < 4) continue;
        const u = Math.max(0, (run.bp - w.born) / 1.65);
        if (u >= 1) continue;
        const { xy, length } = w;
        const ink = n === 4 && e.color === 'blue' ? '#85dafa' : inks[n];
        const rise = Math.min(1, u * 7) * (1 - u);
        g.save();
        g.globalCompositeOperation = 'lighter';
        const glow = g.createRadialGradient(xy[0], xy[1], 0, xy[0], xy[1], 32);
        glow.addColorStop(0, ink);
        glow.addColorStop(1, ink + '00');
        g.fillStyle = glow;
        g.globalAlpha = rise * (n === 2 ? .24 : .57);
        g.fillRect(xy[0] - 33, xy[1] - 33, 66, 66);
        g.lineCap = 'round';
        g.lineJoin = 'round';
        // Split a prism into spectral fringes. The two edges of the solar
        // plume open like a loop. The loom instead leaves one silk thread.
        for (const k of (n === 2 ? [-1, 0, 1] : n === 5 ? [-1, 1] : [0])) {
            g.beginPath();
            const start = 2 * Math.floor(Math.max(0, 2 * u - 1) * (length / 2 - 1));
            for (let j = start; j < length; j += 2) {
                const v = (j - start) / Math.max(2, length - 2 - start);
                const split = k * (n === 5 ? 13 : 5) * Math.sin(Math.PI * v);
                g.lineTo(xy[j] + split, xy[j + 1] + (n === 2 ? split : 0));
            }
            g.strokeStyle = n === 2 ? ['#ff887d', '#a8ffcb', '#70bcff'][k + 1] : ink;
            g.lineWidth = n === 4 ? 1.25 : 2;
            g.globalAlpha = rise * .62;
            g.stroke();
            g.lineWidth = n === 4 ? 4 : 9;
            g.globalAlpha = rise * .11;
            g.stroke();
        }
        g.restore();
    }
}
