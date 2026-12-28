// Geometry shared by the first three flight scripts and their scenery.
// The game world is 600 x 800. Flight times are beats, including the pickup.
import { descending, stairFile } from './tower-flight.js';
import { lakeFlight } from './lake.js';
import { canopy } from './canopy.js';

const halfWidth = 300;

// Flights converge on the scored station before the launch flash.
export function emerge(a, kind, x, y, leave, source) {
    if (kind === 'stair') return descending(a.anchor, x, y, leave);
    if (kind === 'lake') return lakeFlight(a, x, y, leave, source);
    const side = Math.sign(x - halfWidth);
    a.fx('motif', { part: 'entry', side, strength: .57, index: a.anchor });
    const p = source === 'mirror' && a.origin?.(side);
    const mirror = p?.mirror && Math.hypot(p.x - x, p.y - y) < 258 ? p : null;
    if (mirror) a.fx('castOff', { socket: mirror.socket });
    return canopy(a.anchor, x, y, leave, Math.abs(x - halfWidth) >= 136, side || (a.anchor % 32 ? 1 : -1), mirror);
}

// Opposing files pass above and below each other. Skimmers level out
// above the lake while the stairs carry their escorts up a half turn.
export function crossing(start, dir, lane = 0, api, kind) {
    if (kind === 'stair') return stairFile(start, dir, lane);
    const x0 = halfWidth - dir * (halfWidth + 32);
    const y0 = 110 + (kind === 'lake' ? 96 : 28) * lane;
    if (kind === 'prism') api?.fx('motif', { part: 'entry', side: -dir, strength: .45, index: start });
    return {
        x: x0, y: y0,
        motion(e, a) {
            const beats = Math.max(0, a.bp - start);
            const t = beats / 8;
            const crest = Math.sin(Math.PI * t);
            const x = x0 + dir * 664 * t;
            const offset = kind === 'lake' ? -29 * crest : 0;
            const y = y0 + (92 + 29 * dir) * crest + 32 * t + offset;
            e.x = x;
            e.y = y;
            e.depthScale = 1;
            e.leaving = t > .8;
        }
    };
}

// Fly a narrow layer of props just ahead of the camera. One local unit
// projects to one playfield pixel, including camera bank and lens changes.
export function placeRig(group, { eye, target, roll, fov }) {
    const depth = 46;
    group.position.set(...eye);
    group.lookAt(2 * eye[0] - target[0], 2 * eye[1] - target[1], 2 * eye[2] - target[2]);
    group.rotateZ(roll);
    group.translateZ(-depth);
    group.scale.setScalar(depth * Math.tan(fov / 2) / 400);
}
