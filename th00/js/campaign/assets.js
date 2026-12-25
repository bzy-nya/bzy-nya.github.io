// Asset registry for 「东方星蚀夜 ～ Frozen Astral Orrery」.
// Loads atlases (bullets / items / pickups / hud / effects), character sheets,
// portraits, scene textures and the soundtrack cue sheet.

const ROOT = 'assets/images/astral/';

export const A = {
    ready: false,
    atlases: {},
    images: {},
    sprites: {},
    portraits: {},
    cues: {},
    textures: {}
};

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`image ${src}`));
        img.src = src;
    });
}

function tryImage(src) {
    return loadImage(src).catch(() => null);
}

async function loadJSON(src) {
    const res = await fetch(src);
    if (!res.ok) throw new Error(`json ${src}`);
    return res.json();
}

async function loadAtlas(name) {
    const meta = await loadJSON(`${ROOT}${name}.json`);
    const image = await loadImage(`${ROOT}${meta.image}`);
    A.atlases[name] = { meta, image, frames: meta.frames, animations: meta.animations || {} };
}

export const PORTRAIT_IDS = ['cirno', 'daiyousei', 'ruri', 'ruriko', 'souma', 'akane', 'yura', 'sorane'];
export const BOSS_IDS = ['ruri', 'ruriko', 'souma', 'akane', 'yura', 'sorane'];

let loadPromise = null;

export function loadCampaignAssets(shared) {
    if (loadPromise) return loadPromise;
    loadPromise = (async () => {
        A.images.cirno = shared.cirnoSprite;
        A.images.enemy = shared.enemySpriteSheet;
        const tasks = ['bullets', 'items', 'pickups', 'hud', 'effects'].map(loadAtlas);
        tasks.push(loadJSON(`${ROOT}sprites/sprites.json`).then(async (meta) => {
            await Promise.all(Object.entries(meta).map(async ([id, m]) => {
                A.sprites[id] = { ...m, image: await loadImage(`${ROOT}${m.image}`) };
            }));
        }));
        tasks.push(...PORTRAIT_IDS.map(async (id) => {
            const variants = {};
            const base = await tryImage(`${ROOT}portraits/${id}.png`);
            variants.normal = base;
            variants.happy = (await tryImage(`${ROOT}portraits/${id}_happy.png`)) || base;
            variants.upset = (await tryImage(`${ROOT}portraits/${id}_upset.png`)) || base;
            A.portraits[id] = variants;
        }));
        tasks.push(loadJSON('assets/music/astral/cues.json')
            .then((list) => { list.forEach((c) => { A.cues[c.id] = c; }); }));
        await Promise.all(tasks);
        A.ready = true;
    })().catch((err) => {
        loadPromise = null;
        throw err;
    });
    return loadPromise;
}

// Draws one atlas frame centred on its pivot.
export function drawFrame(ctx, atlas, key, x, y, scale = 1, rot = 0, alpha = 1) {
    const at = A.atlases[atlas];
    const f = at && at.frames[key];
    if (!f) return;
    const opacity = ctx.globalAlpha;
    if (alpha !== 1) ctx.globalAlpha = opacity * alpha;
    if (rot === 0) {
        ctx.drawImage(at.image, f.x, f.y, f.w, f.h, x - f.cx * scale, y - f.cy * scale, f.w * scale, f.h * scale);
    } else {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.drawImage(at.image, f.x, f.y, f.w, f.h, -f.cx * scale, -f.cy * scale, f.w * scale, f.h * scale);
        ctx.restore();
    }
    if (alpha !== 1) ctx.globalAlpha = opacity;
}

export function frameOf(atlas, key) {
    const at = A.atlases[atlas];
    return at ? at.frames[key] : null;
}

export function animFrame(atlas, name, index) {
    const list = A.atlases[atlas]?.animations?.[name];
    if (!list || list.length === 0) return null;
    return list[Math.max(0, Math.min(list.length - 1, index))];
}
