import { drawRuriEyes } from './portrait-eyes.js';
import { drawRuriInk } from './portrait-ink.js';
import { finishPortrait } from './portrait-brush.js';
import { faces, expression } from './portrait-moods.js';

// The players and Ruri still use their 1254 × 1254 sheets. Follow the
// space between their props, keeping coordinates local to the sheet.
const plates = [
    ['a', 'cirno', 'daiyousei', 'M627 0V480L631 636L623 795L622 1254'],
    ['b', 'ruri', null, 'M623 0V1254']
];

const expressions = {
    cirno: {
        eyes: 'M278 412Q303 357 366 367Q379 375 374 421L353 440L296 443Z M409 373Q417 357 446 342L451 351L447 390L450 405L422 415Q405 392 409 373',
        smile: 'M288 421Q325 367 366 404Q330 380 295 429Z M413 389Q425 352 448 369L445 375Q431 364 414 397Z',
        mouth: [402,461,39,39,-.21], cheek: [357,448], angry: true
    },
    daiyousei: {
        eyes: 'M894 431L919 375Q947 357 976 365L986 405L969 443L909 446Z M1017 379L1033 345L1062 340L1074 376L1062 415L1029 419Z',
        smile: 'M899 422Q937 359 975 409Q939 379 906 430Z M1024 392Q1043 350 1066 373L1065 380Q1043 363 1026 402Z',
        mouth: [1014,461,30,11,-.14], cheek: [976,444]
    },
    // Gaze is the midpoint between the eyes on the source plate. Keep it
    // fixed as the portrait moves between dialogue, selection and cut-in.
    ruri: {
        gaze: [283,397],
        eyes: 'M211 380L216 363Q233 362 238 365Q256 367 268 394L273 423Q265 441 237 439Q228 424 211 380Z M305 382Q319 347 352 351Q381 354 400 390Q387 434 324 433L313 416Z',
        hair: ['#3155cd','M219 355L221 371L225 377L221 363Z M237 356L240 365L253 371L245 358Z M351 347L361 360L374 363L364 350Z'],
        strands: 'M218 350Q217 365 225 376L222 365M235 350L239 365L254 372L243 358M348 344Q356 363 375 364L364 349M210 374Q210 387 219 405M375 364Q389 370 401 391',
        mouth: [301,469,42,39,-.24], cheek: [276,420], tear: [373,428]
    },
};

function clearEyes(g, face, skin) {
    g.fillStyle = skin;
    g.fill(new Path2D(face.eyes));
    // Some lashes cross the bangs.
    // Continue those lines over the skin before inking the new eyes.
    g.fillStyle = face.hair[0];
    g.fill(new Path2D(face.hair[1]));
    g.lineWidth = 1.65;
    g.strokeStyle = '#28111ebd';
    g.stroke(new Path2D(face.strands));
}

function emote(g, face, mood, skin) {
    const [x,y,w,h,angle] = face.mouth;
    const ink = face.gaze ? '#2a181a' : '#281522';
    if (mood === 'happy') {
        if (face.smile) {
            g.fillStyle = skin;
            g.fill(new Path2D(face.eyes));
            g.fillStyle = ink;
            g.fill(new Path2D(face.smile));
        }
        if (h > 14) return;
    }
    g.translate(x, y);
    g.rotate(angle);
    g.beginPath();
    g.ellipse(0, 0, w * .68, h * .69 + 2, 0, 0, 2 * Math.PI);
    g.fillStyle = skin;
    g.fill();
    g.strokeStyle = ink;
    g.lineWidth = face.gaze ? 1.95 : 3.2;
    g.lineJoin = 'round';
    g.beginPath();
    if (mood === 'happy') {
        g.moveTo(-16,-5);
        g.quadraticCurveTo(0,0,17,-6);
        g.quadraticCurveTo(1,35,-16,-5);
    } else if (face.angry) {
        g.moveTo(-18,10);
        g.quadraticCurveTo(-6,-24,17,-8);
        g.lineTo(13,9);
        g.quadraticCurveTo(-4,4,-18,10);
    } else {
        g.moveTo(-14,4);
        g.quadraticCurveTo(0,-7,14,4);
        g.stroke();
        if (!face.tear) return;
        g.rotate(-angle);
        g.translate(face.tear[0] - x, face.tear[1] - y);
        g.fillStyle = '#beeaf5';
        g.strokeStyle = '#426485';
        g.lineWidth = 1.25;
        g.beginPath();
        g.moveTo(-2,-8);
        g.bezierCurveTo(-3,-4,-8,6,-1,8);
        g.bezierCurveTo(6,9,6,2,-2,-8);
        g.fill();
        g.stroke();
        g.fillStyle = '#fff';
        g.beginPath();
        g.ellipse(-2,3,1.3,2.4,.15,0,Math.PI * 2);
        g.fill();
        return;
    }
    g.fillStyle = '#d86b5b';
    g.fill();
    g.stroke();
}

function isolate(sheet, id, right, seam) {
    const width = id === 'cirno' || id === 'daiyousei' ? sheet.width / 2 : 674;
    const normal = document.createElement('canvas');
    normal.width = width;
    normal.height = sheet.height;
    const g = normal.getContext('2d');
    const shift = right ? width - sheet.width : 0;
    const edge = right ? sheet.width : 0;
    g.translate(shift, 0);
    g.clip(new Path2D(seam + `H${edge}V0Z`));
    g.drawImage(sheet, 0, 0);
    if (id === 'ruri') drawRuriInk(g);
    // Sample the painted cheek on each plate. The small pen strokes
    // should stay visible under closed eyelids, even in a close-up.
    const face = expressions[id];
    const grain = document.createElement('canvas');
    grain.width = grain.height = 10;
    grain.getContext('2d').drawImage(sheet, ...face.cheek, 10, 10, 0, 0, 10, 10);
    // Keep the entire torso registered between lines. Build each
    // expression once, on demand, in the same frame as the normal pose.
    const frames = { normal };
    let clean;
    if (face.gaze) {
        const [x,y] = face.gaze;
        frames.gaze = { x: x + shift, y };
        // Retain a small unpainted strip so different eyelid shapes and
        // pupil positions can change without painting over previous ink.
        g.save();
        clearEyes(g, face, g.createPattern(grain, 'repeat'));
        clean = document.createElement('canvas');
        clean.width = 274;
        clean.height = 144;
        clean.getContext('2d').drawImage(normal, 137 - x - shift, 72 - y);
        drawRuriEyes(g, 'normal');
        g.restore();
    }
    return withMoods(frames, (ctx, mood) => {
        ctx.translate(shift, 0);
        if (clean) {
            const x = face.gaze[0] - 137, y = face.gaze[1] - 72;
            ctx.clearRect(x, y, clean.width, clean.height);
            ctx.drawImage(clean, x, y);
            drawRuriEyes(ctx, mood);
        }
        emote(ctx, face, mood, ctx.createPattern(grain, 'repeat'));
    });
}

// Full paintings for stages II–VI. Add pen and chalk just once,
// keeping the painted eyes. Register all moods to that same canvas.
function painting(image, id) {
    const normal = document.createElement('canvas');
    normal.width = image.width;
    normal.height = image.height;
    const g = normal.getContext('2d');
    g.drawImage(image, 0, 0);
    finishPortrait(g, id);
    const face = faces[id];
    const frames = { normal, gaze: { x: face.x, y: face.y } };
    return withMoods(frames, (ctx, mood) => expression(ctx, normal, face, mood));
}

function withMoods(frames, paint) {
    const { normal } = frames;
    for (const mood of ['happy', 'upset']) {
        let held;
        Object.defineProperty(frames, mood, { get() {
            if (held) return held;
            held = normal.cloneNode();
            const ctx = held.getContext('2d');
            ctx.drawImage(normal, 0, 0);
            paint(ctx, mood);
            return held;
        } });
    }
    return frames;
}

async function fallback(load, id) {
    const [normal, happy, upset] = await Promise.all(['','_happy','_upset'].map(s => load(id + s + '.png')));
    return { normal, happy: happy ?? normal, upset: upset ?? normal };
}

export async function loadPortraits(target, load) {
    const sheets = plates.map(async ([key, left, right, seam]) => {
        const image = await load('folio-' + key + '.webp');
        for (const id of [left, right]) {
            if (!id) continue;
            target[id] = image ? isolate(image, id, id === right, seam) : await fallback(load, id);
        }
    });
    const portraits = Object.keys(faces).map(async id => {
        const image = await load(id + '-dialogue.webp');
        target[id] = image ? painting(image, id) : await fallback(load, id);
    });
    await Promise.all([...sheets, ...portraits]);
}
