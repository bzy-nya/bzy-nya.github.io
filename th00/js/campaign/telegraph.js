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

// A moving spectrum on the seed shows both edges of the coming fan.
// The colour order agrees with the refracted shots, including reflections.
function spectrum(g, b) {
    const { angle, spread, flip, progress } = b.refraction;
    const r = 20 + 26 * progress;
    g.save();
    g.translate(b.x, b.y);
    g.rotate(angle);
    if (flip) g.scale(1, -1);
    const h = r * Math.sin(spread / 2);
    const film = g.createLinearGradient(0, -h, 0, h);
    film.addColorStop(0, '#ff798e');
    film.addColorStop(.28, '#ffe986');
    film.addColorStop(.5, '#aaffb9');
    film.addColorStop(.7, '#6ddfff');
    film.addColorStop(1, '#ea9cff');
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, r, -spread / 2, spread / 2);
    g.closePath();
    g.globalAlpha = .25 * progress;
    g.fillStyle = film;
    g.fill();
    g.globalAlpha = .87 * progress;
    g.lineWidth = 1.7;
    g.strokeStyle = film;
    g.stroke();
    g.restore();
}

// A rib is a guide between two actual beads, never an extra hitbox.
// Keep it in the lower field as the cube turns. An ice clear can break
// either end of this segment without drawing across the missing bead.
function rib(g, b, q) {
    if (!q || q.dead || q.frozen || q.delay) return;
    g.strokeStyle = tint(b.color);
    g.globalAlpha = Math.min(.62, .33 * b.scale) * Math.min(1, b.opening / 10);
    g.lineWidth = Math.min(1.7, b.scale);
    g.beginPath();
    g.moveTo(q.x, q.y);
    g.lineTo(b.x, b.y);
    g.stroke();
}

// A forming constellation is hollow and harmless. A short ray on the
// leading bead shows the actual outgoing tangent just before the attack.
function constellation(g, b) {
    const q = b.link;
    const charge = 1 - Math.min(1, b.delay / 16);
    g.strokeStyle = tint(b.color);
    if (q?.prepare && !q.dead && !q.frozen) {
        g.globalAlpha = .52;
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(q.x, q.y);
        g.lineTo(b.x, b.y);
        g.stroke();
    }
    g.globalAlpha = .63 + .36 * charge;
    g.lineWidth = 1.3 + .7 * charge;
    g.beginPath();
    g.arc(b.x, b.y, b.r * (.83 + .45 * charge), 0, Math.PI * 2);
    g.stroke();
    if (b.trail && charge > 0) {
        g.beginPath();
        g.moveTo(b.x, b.y);
        g.lineTo(b.x + 27 * charge * Math.cos(b.ang), b.y + 27 * charge * Math.sin(b.ang));
        g.stroke();
    }
}

export function renderTelegraphs(g, cues, list) {
    for (const cue of cues) {
        if (!cue.source?.dead && !cue.source?.gone) guide(g, cue);
    }
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (const b of list) {
        if (b.dead || b.frozen) continue;
        if (b.delay) {
            if (b.prepare) constellation(g, b);
            continue;
        }
        if (b.rib) {
            rib(g, b, b.link);
            rib(g, b, b.endLink);
            continue;
        }
        if (b.refraction) spectrum(g, b);
        // A faint thread describes the solid while it turns. Break it on
        // release, on a missing vertex and before entering the lower field.
        const q = b.link || b.silk;
        if (q && !q.dead && !q.frozen && !q.delay && (b.silk || q.update) && b.y < 545 && q.y < 545) {
            g.strokeStyle = tint(b.color);
            g.globalAlpha = b.silk ? .56 : .44 * Math.min(1, (545 - Math.max(b.y, q.y)) / 90, b.opening / 10);
            g.lineWidth = 1.35;
            g.beginPath();
            g.moveTo(q.x, q.y);
            if (b.silk) g.quadraticCurveTo((b.x + q.x) / 2, (b.y + q.y) / 2 + 4, b.x, b.y);
            else g.lineTo(b.x, b.y);
            g.stroke();
        }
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
