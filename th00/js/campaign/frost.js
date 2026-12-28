// One piece of ice for the whole barrage. A texel is two screen pixels.
// The transparent gutter lets the bevel sample past the playfield edges.
const W = 302, H = 402;
let ice;

// Scatter fracture centres once in screen space. Cache just the faces the
// freeze has reached, spreading the cost over the first few volleys.
function facets() {
    let seed = 7981;
    const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    const pitch = 11;
    const cols = Math.ceil(W / pitch) + 2;
    const rows = Math.ceil(H / pitch) + 2;
    const cells = Array.from({ length: cols * rows }, (_, i) => ({
        x: (i % cols - 1 + rand()) * pitch, y: (Math.floor(i / cols) - 1 + rand()) * pitch,
        shade: Math.floor(rand() * 4)
    }));
    const tex = new Int8Array(W * H).fill(-1);
    return index => {
        if (tex[index] >= 0) return tex[index];
        const x = index % W, y = Math.floor(index / W);
        const base = Math.floor(y / pitch) * cols + Math.floor(x / pitch);
        let nearest = Infinity, next = Infinity, face;
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
            const p = cells[base + i * cols + j];
            const d = (x - p.x) ** 2 + (y - p.y) ** 2;
            if (d < nearest) {
                next = nearest;
                nearest = d;
                face = p;
            } else if (d < next) next = d;
        }
        const glint = x - face.x + (y - face.y) * .64;
        const shade = face.shade + (glint < -2 ? 2 : glint < 1 ? 1 : 0);
        tex[index] = next - nearest < 4 ? 6 : shade;
        return tex[index];
    };
}

function prepare() {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const frame = ctx.createImageData(W, H);
    const pixels = new Uint32Array(frame.data.buffer);
    return { canvas, ctx, frame, pixels, tex: facets(), mask: new Uint8Array(W * H) };
}

// Take the union before shading. The final frames open the fault lines
// inside a crystal and pull the outer edge back towards the frozen shot.
function grow(mask, b) {
    const age = Math.max(0, (b.frostLife ?? b.frozen + 12) - b.frozen - (b.frostDelay || 0));
    if (!age) return;
    const x = Math.round(b.x / 2) + 1, y = Math.round(b.y / 2) + 1;
    const tall = b.frost === 'icicle';
    const hand = (Math.abs(x * 311 + y * 137) % 17 - 8) * .035;
    const bevel = (Math.abs(x * 29 - y * 51) % 15 - 7) * .039;
    const radius = (8 + b.r * .6) * (1 - Math.max(0, 1 - age / 12) ** 2)
        * (.55 + .45 * Math.min(1, b.frozen / 6));
    const rx = radius * (tall ? .68 : 1), ry = radius * (tall ? 1.53 : .93);
    const phase = b.frozen <= 6 ? 3 : b.frozen <= 12 ? 2 : 1;
    for (let j = Math.max(1 - y, -Math.floor(ry)); j <= Math.min(H - 2 - y, ry); j++) {
        const u = j / ry;
        const half = rx * Math.min(1 + .26 * bevel * u,
            tall ? 1.34 - Math.abs(u + .13) * 1.15 : 1.43 - Math.abs(u) + bevel * u);
        const centre = x + j * hand;
        const start = Math.max(1, Math.ceil(centre - half));
        const end = Math.min(W - 2, Math.floor(centre + half));
        for (let k = start, i = (y + j) * W + k; k <= end; k++, i++) {
            if (phase > mask[i]) mask[i] = phase;
        }
    }
}

// Convert RGBA to native words once, for one store per ice texel.
const colors = new Uint32Array(new Uint8Array([
    [61, 93, 213, 182], [73, 132, 235, 174], [85, 173, 246, 165],
    [112, 204, 255, 164], [141, 224, 255, 178], [188, 247, 255, 186],
    [178, 232, 255, 175], [236, 255, 255, 246], [71, 83, 208, 235],
    [125, 165, 255, 215], [220, 252, 255, 216]
].flat()).buffer);

export function drawFrost(g, list) {
    let started = false;
    for (const b of list) {
        if (!(b.frozen > 0) || !b.frost || b.dead) continue;
        if (!started) {
            ice ??= prepare();
            ice.mask.fill(0);
            started = true;
        }
        grow(ice.mask, b);
    }
    if (!started) return;
    const { frame, pixels, tex, mask, ctx, canvas } = ice;
    pixels.fill(0);
    for (let i = W + 1; i < mask.length - W - 1; i++) {
        if (!mask[i]) continue;
        let ink = tex(i);
        if (!mask[i - W] || !mask[i - 1]) ink = 7;
        else if (!mask[i + W] || !mask[i + 1]) ink = 8;
        else if (!mask[i - 2 * W - 1]) ink = 10;
        else if (!mask[i + 2 * W + 1]) ink = 9;
        else if (mask[i] > 1 && ink === 6) ink = mask[i] === 3 ? 8 : 7;
        else if (mask[i] === 3) ink = Math.min(5, ink + 2);
        pixels[i] = colors[ink];
    }
    ctx.putImageData(frame, 0, 0);
    g.save();
    g.imageSmoothingEnabled = false;
    g.globalCompositeOperation = 'source-over';
    g.drawImage(canvas, -2, -2, W * 2, H * 2);
    g.restore();
}
