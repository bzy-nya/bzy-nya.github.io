// node --experimental-default-type=module th00/tests/frost.mjs
import assert from 'node:assert/strict';
import { drawFrost } from '../js/campaign/frost.js';

// Inspect the raster that would be composited over the frozen bullets.
let frame;
const context = {
    createImageData: (width, height) => ({ width, data: new Uint8ClampedArray(width * height * 4) }),
    putImageData: image => { frame = image; }
};
globalThis.document = { createElement: () => ({ getContext: () => context }) };
const g = { save() {}, restore() {}, drawImage() {} };
const shot = { x: 100, y: 120, r: 5, frost: 'snow', frozen: 25, frostLife: 60, frostDelay: 10, delay: 4 };
drawFrost(g, [{ ...shot, frozen: 0 }, { ...shot, frost: null }, { ...shot, dead: true }]);
assert.equal(frame, undefined);
const area = (...list) => {
    drawFrost(g, list);
    let count = 0;
    for (let i = 3; i < frame.data.length; i += 4) if (frame.data[i]) count++;
    return count;
};
const alpha = (x, y) => frame.data[((1 + y / 2) * frame.width + 1 + x / 2) * 4 + 3];
assert.equal(area({ ...shot, frozen: 50 }), 0);
const early = area({ ...shot, frozen: 48 });
const full = area(shot);
assert.ok(early > 0 && early < full);
assert.ok(alpha(100, 120) > 0 && alpha(100, 120) < 230);
const still = frame.data.slice();
assert.equal(area(shot, shot, shot), full);
assert.deepEqual(frame.data, still);
const joined = area(shot, { ...shot, x: 130 });
assert.ok(joined > full && joined < full * 2 && alpha(116, 120));
assert.ok(area({ ...shot, frozen: 2 }) < full);
area({ ...shot, frost: 'icicle' });
assert.ok(alpha(100, 144) && !alpha(124, 120));
area({ ...shot, x: 0 });
assert.ok(alpha(0, 120) && !alpha(598, 120));
console.log('Ice propagation, compositing, clipping and deterministic thaw passed.');
