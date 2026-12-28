// Sample the outside and the open spaces between locks and sleeves.
// One circuit per boundary. Coordinates are in the native canvas frame.
export function walkOutline(g, visit) {
    const { width, height } = g.canvas;
    const rgba = g.getImageData(0, 0, width, height).data;
    const stride = width + 2;
    const mask = new Uint8Array(stride * (height + 2));
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            mask[(y+1)*stride+x+1] = rgba[(y*width+x)*4+3] >= 146 ? 1 : 0;
        }
    }
    const step = [1, stride, -1, -stride];
    // Walk clockwise, keeping painted pixels on the right. Mark top
    // edges as visited so holes and disconnected props get one pass each.
    for (let start = stride; start < mask.length - stride; start++) {
        if (mask[start] !== 1 || mask[start-stride]) continue;
        const line = [];
        let p = start, dir = 0, n = 0;
        do {
            if (dir === 0) mask[p] = 2;
            if (!(n++ % 6)) line.push(p % stride - 1, (p / stride | 0) - 1);
            p += step[dir];
            const right = p + (dir === 0 ? 0 : dir === 1 ? -1 : dir === 2 ? -1-stride : -stride);
            if (!mask[right]) dir = (dir + 1) & 3;
            else if (mask[right - step[(dir+1)&3]]) dir = (dir+3)&3;
        } while (p !== start || dir !== 0);
        if (line.length < 14) continue;
        visit(line);
    }
}

// Paint a ribbon of ink rather than an even-width stroked path. The pen
// rolls with the direction of travel. Pressure peaks at a different point
// on each stroke, then drops to a fine tip on the lift.
export function makePen(g, seed) {
    // Separate, repeatable sequences per painting. No new marks on a
    // change of expression, a pause, or a fresh run of the same stage.
    const roll = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    const between = (lo, hi) => lo + roll() * (hi - lo);
    const guide = document.createElementNS('http://www.w3.org/2000/svg', 'path');

    function pull(path, xy, width, from, to, bow, tooth) {
        const back = [];
        const peak = between(.16, .63), weight = width * between(.84, 1.28);
        let drag = 0;
        for (let i = from; i <= to; i += 2) {
            const a = Math.max(i - 2, from), b = Math.min(i + 2, to);
            const dx = xy[b] - xy[a], dy = xy[b+1] - xy[a+1];
            const length = Math.hypot(dx, dy) || 1;
            const nx = -dy / length, ny = dx / length;
            const t = (i - from) / (to - from);
            const p = t < peak ? t / peak : (1 - t) / (1 - peak);
            const pressure = .08 + Math.sqrt(p) * (.93 + .25 * nx + .19 * ny);
            const half = weight * pressure * between(.37, .7);
            drag = .56 * drag + between(-tooth, tooth);
            const drift = bow * (4 * t * (1 - t)) + drag;
            const x = xy[i] + nx * drift, y = xy[i+1] + ny * drift;
            if (i === from) path.moveTo(x, y);
            else path.lineTo(x + nx * half, y + ny * half);
            back.push(x - nx * half, y - ny * half);
        }
        for (let i = back.length - 2; i >= 0; i -= 2) path.lineTo(back[i], back[i+1]);
        path.closePath();
    }

    // Some long strokes are picked up again before the first has ended.
    // The finer return stroke swings away from the original and rejoins it.
    function trace(main, fine, xy, width, edge = false) {
        const end = xy.length - 2;
        for (let start = 0; start < end - 2;) {
            const last = Math.min(end, start + 2 * Math.floor(between(13, 37)));
            const size = width * (edge ? between(.68, 1.4) : 1);
            const scale = Math.min(1, (last - start) / 22);
            const tilt = between(-1, 1);
            pull(main, xy, size, start, last, tilt * scale * 2.8, size * .29);
            if (scale > .45 && roll() < (edge ? .85 : .49)) {
                const cut = Math.floor((last - start) * .19);
                const a = start + 2 * Math.floor(roll() * cut);
                const b = last - 2 * Math.floor(roll() * cut);
                const swing = (tilt < 0 ? 1 : -1) * between(3, edge ? 8.2 : 5.2);
                pull(fine, xy, size * .54, a, b, swing * scale, .88);
            }
            if (last === end) break;
            start = last - 2 * Math.floor(between(0, 5));
        }
    }

    function draw(color, paths) {
        const main = new Path2D(), fine = new Path2D();
        paths(main, fine);
        g.fillStyle = color;
        g.fill(main);
        g.save();
        g.globalAlpha *= .8;
        g.fill(fine);
        g.restore();
    }

    function ink(d, width = 2.8, color = '#130c1bef') {
        draw(color, (main, fine) => {
            for (const stroke of d.split('M')) {
                if (!stroke.trim()) continue;
                guide.setAttribute('d', 'M' + stroke);
                const len = guide.getTotalLength();
                const count = Math.max(4, Math.ceil(len / 4));
                const points = [];
                for (let i = 0; i <= count; i++) {
                    const { x, y } = guide.getPointAtLength(len * i / count);
                    points.push(x, y);
                }
                trace(main, fine, points, width);
            }
        });
    }

    function outline() {
        draw('#170f1df5', (main, fine) => {
            walkOutline(g, xy => {
                if (xy.length < 24) return;
                xy.push(xy[0], xy[1]);
                trace(main, fine, xy, 4.65, true);
            });
        });
    }
    return { ink, outline };
}
