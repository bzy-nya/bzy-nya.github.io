// The last four phrases use the existing stones of the instrument.
// Until they finish, keep its whole face clear of both colonnades.
const step = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const house = Math.PI / 6;

export function alignment(section, beat) {
    if (section !== 'b') return null;
    const weight = step(beat / 20) * step((64 - beat) / 8);
    const u = step((beat - 20) / 36);
    return {
        weight, turn: (u - .5) * .46, offset: 2,
        x: 300 + 21 * Math.sin((u - .5) * Math.PI),
        y: 242 + 12 * Math.sin(Math.PI * u),
        radius: 127 + 21 * u
    };
}

export function socket(p, slot) {
    const angle = slot * house + p.turn;
    return {
        index: (slot - p.offset + 12) % 12,
        x: p.x + Math.sin(angle) * p.radius,
        y: p.y - Math.cos(angle) * p.radius
    };
}
