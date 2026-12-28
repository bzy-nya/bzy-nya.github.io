// One fairy lifts off a lily. Red escorts skim the reeds and treetops,
// while gold fairies appear against the moonlit sky.
import { lift } from './takeoff.js';

export function lakeFlight(a, x, y, hold, route = 'cloud') {
    const born = a.anchor;
    const bank = Math.abs(x - 300) < 80 ? 0 : Math.sign(x - 300);
    const hand = Math.sign(x - 300) || 1;
    const pad = route === 'lily' && a.origin?.(bank);
    const disc = route === 'moon' && a.origin?.('moon');
    // The pickup lasts a beat and a half. Don't rush across the entire
    // field if a pan has moved the chosen landmark to the opposite bank.
    const lily = pad && Math.hypot(pad.x - x, pad.y - y) < 344;
    const moon = disc && Math.hypot(disc.x - x, disc.y - y) < 250;
    const shore = route === 'shore' || route === 'treetop' || (route === 'lily' && !lily && Math.abs(x - 300) > 130);
    const point = lily ? pad : moon ? disc : null;
    // When the camera is looking down, the sky file crosses the upper
    // edge. Never manufacture a surface contact over an invisible pad.
    const x0 = point ? point.x : shore ? 300 + hand * 340 : x + hand * 56;
    const y0 = point ? point.y : route === 'treetop' ? 83 : shore ? y + 97 : -44;
    const from = lily && { ...pad, bank, kind: 'lake', attached: true };
    if (lily) a.fx('surface', { ...pad, side: hand });
    const toSide = !shore && route !== 'orb' && Math.abs(x - 300) >= 145;
    return {
        x: x0, y: y0, depthScale: moon ? .34 : lily ? .44 : 1,
        motion(e, c) {
            const t = c.bp - born;
            if (t < 1.5 && lily) return lift(e, c, from, t, x, y);
            // A backlit fairy grows out of the disc. Other silhouettes
            // enter at full size and already have velocity at the edge.
            const u = Math.min(1, Math.max(0, t / 1.5));
            const v = moon ? u * u * (3 - 2 * u) : u * (1.5 - .5 * u * u);
            const bend = 4 * v * (1 - v);
            const leave = Math.min(1, Math.max(0, (t - hold) / 2.5));
            const out = leave * leave * (1.5 - .5 * leave);
            e.x = x + (x0 - x) * (1 - v) - (shore ? 0 : hand * 20 * bend)
                + (toSide ? 300 + hand * 350 - x : -hand * 70) * out;
            e.y = y + (y0 - y) * (1 - v) + (moon ? -30 : route === 'treetop' ? -9 : shore ? 24 : 0) * bend
                - (toSide ? 60 : y + 52) * out;
            e.depthScale = moon ? .34 + .66 * v : 1;
            if (t > hold) e.leaving = true;
            if (out === 1) { e.gone = true; e.depthScale = 0; }
        }
    };
}

// Each five-note line spells a shallow arch. The first is picked up by
// one lily, answered at the bank and then in the disc when it is visible.
export function lakeVoice(a, i, side) {
    const k = i % 5;
    const route = ['lily', 'treetop', 'moon', 'cloud', 'cloud'][k];
    const x = 300 + side * (213 - 45 * k);
    const y = 166 - 48 * Math.sin(k * Math.PI / 4);
    return {
        ...lakeFlight(a, x, y, 2.5, route),
        color: route === 'moon' ? 'yellow' : route === 'treetop' ? 'red' : 'blue'
    };
}
