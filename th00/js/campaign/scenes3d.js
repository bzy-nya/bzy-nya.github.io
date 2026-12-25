// Stage backgrounds for 「东方星蚀夜」 — façade over the three.js scene engine
// (./scene3). Keeps the API the controller uses.

import { Director, getEngine, instantiate, advanceInstance, renderInstance } from './scene3/engine.js';
import { texturesReady } from './scene3/lib.js';
import s1 from './scene3/stages/s1.js';
import s2 from './scene3/stages/s2.js';
import s3 from './scene3/stages/s3.js';
import s4 from './scene3/stages/s4.js';
import s5 from './scene3/stages/s5.js';
import s6 from './scene3/stages/s6.js';

const MODULES = { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5, 6: s6 };
const instances = new Map();

function get(n) {
    const key = MODULES[n] ? n : 1;
    if (!instances.has(key)) {
        getEngine();
        const inst = instantiate(MODULES[key]);
        inst.loading = texturesReady().then(() => { inst.ready = true; });
        instances.set(key, inst);
    }
    return instances.get(key);
}

export function prepareStageScene(n) {
    return get(n).loading;
}

export function stageSceneReady(n) {
    return get(n).ready === true;
}

export function resetStageScene(n) {
    const inst = instances.get(n);
    if (inst) inst.D = new Director(inst.module);
}

export function advanceStageScene(n, frame, sc) {
    const inst = get(n);
    if (inst.D.frame === frame) return;
    inst.D.frame = frame;
    advanceInstance(inst, sc);
}

// Menus and the standalone viewer supply the clock here. In combat it is
// already advanced by the simulation, including ticks without a repaint.
export function renderStageScene(g, n, frame, sc) {
    if (sc) advanceStageScene(n, frame, sc);
    renderInstance(get(n), g);
}
