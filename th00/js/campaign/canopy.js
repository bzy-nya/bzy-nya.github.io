import { lift } from './takeoff.js';

// The canopy frames three lanes. The outer voices skim the banks, the
// inner voices dive from above. They leave through the other opening.
export function canopy(start, x, y, hold, fromSide, hand = Math.sign(x - 300) || 1, mirror) {
    const from = mirror && { ...mirror, bank: hand, kind: 'prism', attached: true };
    const x0 = fromSide ? 300 + hand * 337 : x - hand * 64;
    const y0 = fromSide ? y - 70 : -42;
    const dx = fromSide ? 72 * hand : 300 + hand * 350 - x;
    const dy = fromSide ? -48 - y : -64;
    return {
        x: from?.x ?? x0, y: from?.y ?? y0, depthScale: from ? .44 : 1,
        motion(e, a) {
            const t = a.bp - start;
            if (from && t < 1.5) return lift(e, a, from, t, x, y);
            e.depthScale = 1;
            // Enter with forward velocity and coast to a stop before the flash.
            const v = Math.max(0, 1 - t / 1.5);
            const left = .5 * v * v * (3 - v);
            const h = Math.min(1, Math.max(0, (t - hold) / 3));
            const out = .5 * h * h * (3 - h);
            const dip = 4 * left * (1 - left);
            e.x = x + (x0 - x) * left + dx * out - (fromSide ? 0 : hand * 21 * dip);
            e.y = y + (y0 - y) * left + dy * out + (fromSide ? 28 * dip : 80 * out * (1 - out));
            if (t > hold) e.leaving = true;
            if (out === 1) e.gone = true;
        }
    };
}
