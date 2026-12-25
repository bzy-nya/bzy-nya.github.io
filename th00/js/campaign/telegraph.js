// Warnings are hollow and use the colour of the approaching shot.
// Solid, white-cored sprites are reserved for active enemy bullets.
const PALETTE = {
    red: '#ff778e', darkred: '#ff7899', purple: '#cd96ff', magenta: '#ff97ef',
    darkblue: '#829eff', blue: '#8faeff', lightblue: '#82dcff', cyan: '#73fffc',
    darkgreen: '#67eeac', green: '#70ffc0', lime: '#c4ff7e', darkyellow: '#efb373',
    yellow: '#ffe671', orange: '#ffad58', white: '#f1f8ff', black: '#ada6ee'
};
const tint = color => PALETTE[color] || PALETTE.white;

function chevron(g, x, r) {
    g.moveTo(x - r, -r * .73);
    g.lineTo(x, 0);
    g.lineTo(x - r, r * .73);
}

function guide(g, cue) {
    const { x, y, ang, color, length, spread, left, duration } = cue;
    const t = 1 - left / duration;
    const lit = Math.min(1, (t + .04) * 5);
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    const compact = length < 90;
    const radius = (11 + 13 * (1 - t) ** 2) * (compact ? .58 : 1);
    const tip = length * (.7 + .3 * lit);
    const edge = Math.sin(spread / 2) * tip;
    const run = Math.cos(spread / 2) * tip;
    g.strokeStyle = tint(color);
    g.lineWidth = 1.5;
    g.globalAlpha = lit * .33;
    g.beginPath();
    if (spread) {
        g.moveTo(run, -edge);
        g.lineTo(0, 0);
        g.lineTo(run, edge);
        g.stroke();
        g.fillStyle = tint(color);
        g.globalAlpha = lit * .06;
        g.fill();
    } else {
        g.setLineDash([6, 8]);
        g.lineDashOffset = -28 * t;
        g.moveTo(radius, 0);
        g.lineTo(tip, 0);
        g.stroke();
        g.setLineDash([]);
    }
    g.globalAlpha = lit * (compact ? .65 : .87);
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, radius, .54, Math.PI * 2 - .54);
    chevron(g, radius + 8, 8);
    if (!compact) chevron(g, radius + 16, 8);
    g.stroke();
    g.restore();
}

// Retain a short path in screen space, including the actual bend when
// the bullet turns. Its thin transparent tail never resembles a laser.
export function stepTail(b, x, y) {
    const trail = b.trail;
    b.pathLength = Math.min(trail.length, b.pathLength + 2);
    trail.copyWithin(2, 0, trail.length - 2);
    trail[0] = x;
    trail[1] = y;
}

export function renderTelegraphs(g, cues, list) {
    for (const cue of cues) guide(g, cue);
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (const b of list) {
        if (b.dead || b.delay || b.frozen) continue;
        const t = b.trail;
        if (t && b.pathLength) {
            g.strokeStyle = tint(b.color);
            const end = b.pathLength;
            for (let i = 0; i < end; i += 6) {
                g.lineWidth = (1 - i / t.length) * Math.min(b.r, 6);
                g.globalAlpha = .32 * (1 - i / t.length);
                g.beginPath();
                g.moveTo(i ? t[i - 2] : b.x, i ? t[i - 1] : b.y);
                for (let j = i; j < Math.min(end, i + 6); j += 2) g.lineTo(t[j], t[j + 1]);
                g.stroke();
            }
        }
        if (!Number.isFinite(b.hint)) continue;
        g.save();
        g.translate(b.x, b.y);
        g.rotate(b.hint);
        g.beginPath();
        chevron(g, Math.max(12 + b.r, b.r * 2.45 + 6), 5);
        g.globalAlpha = .73;
        g.strokeStyle = '#090927';
        g.lineWidth = 3.6;
        g.stroke();
        g.strokeStyle = tint(b.color);
        g.lineWidth = 1.9;
        g.stroke();
        g.restore();
    }
    g.restore();
}
