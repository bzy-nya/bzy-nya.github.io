// The declaration runs on the bomb clock. These mattes use the untrimmed
// 627 × 1254 halves of the player portrait sheet, including the top margin.
import { A, drawFrame } from './assets.js';
import { HAN } from './typography.js';

const ramp = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const rigs = {
    cirno: {
        neck: [337, 510], scale: .555, x: 178, y: 337,
        head: 'M0 0H627V366L523 403L484 470L430 536L398 539L368 520L366 514L308 503L301 515L273 539Q232 516 215 535L182 538L154 509L109 435L0 384Z',
        wings: [
            [175, 555, 'M0 389L103 434L144 503L180 554L168 565L55 535Z'],
            [168, 609, 'M0 620L76 575L168 597L172 611L150 604L131 622L146 647L93 687L0 657Z'],
            [147, 759, 'M0 902L0 847L72 735L124 727L165 778L129 838Z'],
            [450, 546, 'M431 544L489 469L512 422L588 384L625 382L554 499Q523 477 507 504L493 521L485 534L493 542L451 563Z'],
            [548, 596, 'M552 585L627 616V638L564 693L535 675Z'],
            [444, 747, 'M432 737L493 742L548 745L626 888L489 839Z']
        ],
        tint: '#b2ecff', dark: '#172d61'
    },
    daiyousei: {
        neck: [335, 509], scale: .477, x: 163, y: 315,
        head: 'M145 0H598V189L586 222L589 295L565 367L496 470L482 500L430 539L397 542L362 520L360 513L305 501L301 517L274 539Q234 511 205 537L182 535L156 492L137 469L121 430L92 382L104 300Z',
        wings: [
            [183, 593, 'M0 186L123 201L81 350L105 423L135 476L156 502L183 569Q156 594 149 629L156 662L193 685L167 698L35 619L0 517Z'],
            [469, 592, 'M442 567L484 502L505 468L555 393L591 327L592 248L589 221L627 215V502L532 660L481 688L492 638L460 603Z']
        ],
        tint: '#caf2bc', dark: '#183d45'
    }
};

// The raised fist and both sleeves stay with the torso. Each crystal
// turns on its own root, behind the hand, with a lag from top to bottom.
function mattes(rig) {
    if (rig.body) return;
    rig.face = new Path2D(rig.head);
    rig.body = new Path2D();
    rig.body.rect(0, 0, 627, 1254);
    rig.body.addPath(rig.face);
    for (const wing of rig.wings) {
        wing[2] = new Path2D(wing[2]);
        rig.body.addPath(wing[2]);
    }
}

function layer(g, img, mask, x, y, angle) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.translate(-x, -y);
    g.clip(mask, 'evenodd');
    g.drawImage(img, 0, 0);
    g.restore();
}

function actor(g, rig, face, ice, t, enter, lift) {
    if (!face?.normal) return;
    const breath = Math.sin((t - 17) * .083);
    const settle = Math.sin(Math.PI * ramp(t / 35));
    const sheet = face.normal.width === 627 && face.normal.height === 1254;
    g.save();
    g.translate(rig.x - 212 * enter + 8 * settle + 12 * lift,
        rig.y + 65 * enter - 5 * breath - 36 * lift);
    g.rotate(-.07 * enter + .01 * breath);
    // The old single portraits have entirely different silhouettes.
    if (!sheet) {
        g.drawImage(face.normal, -300, -253, 560, 840);
        g.restore();
        return;
    }
    mattes(rig);
    const scale = rig.scale * (1 - .06 * enter + .021 * breath + .04 * lift);
    g.scale(scale, scale);
    g.translate(-rig.neck[0], -rig.neck[1]);
    for (const [x, y, path] of rig.wings) {
        const flap = ice ? .047 * Math.sin(.14 * t - y / 84) : .064 * Math.sin(.115 * t - 1);
        layer(g, face.normal, path, x, y, Math.sign(x - 313) * (flap + .075 * enter));
    }
    layer(g, face.normal, rig.body, 0, 0, 0);
    // Keep an overlap of the actual pencil shading below the jaw.
    const [x, y] = rig.neck;
    g.drawImage(face.normal, x - 28, y - 10, 54, 18, x - 28, y - 10, 54, 18);
    const happy = ice ? t < 14 || t >= 61 : t >= 29;
    const nod = .024 * Math.sin((t - 13) * .078) - .036 * enter;
    layer(g, happy ? face.happy ?? face.normal : face.normal, rig.face, x, y, nod);
    g.restore();
}

// Composite the figure separately so the skirt washes out into the
// battlefield without erasing any of the bullets below the cut-in.
let paper;
export function castPortrait(g, fx) {
    const { t, char } = fx;
    const rig = rigs[char];
    const enter = (1 - Math.min(1, t / 22)) ** 3;
    const lift = ramp((t - 66) / 25);
    if (!paper) {
        const canvas = document.createElement('canvas');
        canvas.width = 600;
        canvas.height = 638;
        paper = canvas.getContext('2d');
    }
    paper.clearRect(0, 0, 600, 638);
    const wash = paper.createRadialGradient(170, 353, 35, 182, 328, 311);
    wash.addColorStop(0, rig.dark + 'ce');
    wash.addColorStop(.59, rig.dark + '78');
    wash.addColorStop(1, rig.dark + '00');
    paper.fillStyle = wash;
    paper.fillRect(0, 0, 600, 638);
    actor(paper, rig, A.portraits[char], char === 'cirno', t, enter, lift);
    paper.save();
    paper.globalCompositeOperation = 'destination-in';
    const fade = paper.createLinearGradient(0, 60, 46, 638);
    fade.addColorStop(0, '#0000');
    fade.addColorStop(.061, '#000');
    fade.addColorStop(char === 'cirno' ? .83 : .89, '#000');
    fade.addColorStop(.99, '#0000');
    paper.fillStyle = fade;
    paper.fillRect(0, 0, 600, 638);
    paper.restore();
    g.save();
    g.globalAlpha *= ramp(t / 9) * (1 - lift);
    g.drawImage(paper.canvas, 0, 0);
    g.restore();
}

export function castTitle(g, fx) {
    const { t, char, name } = fx;
    const tint = rigs[char].tint;
    const out = ramp((t - 67) / 24);
    const u = ramp((t - 4) / 16);
    g.save();
    g.globalAlpha *= u * (1 - out);
    g.translate(434 + 148 * (1 - u) + 35 * out, 395 + 29 * (1 - u) - 13 * Math.sin(Math.PI * u) - out * 33);
    g.rotate(-.09 - .061 * (1 - u));
    const shade = g.createLinearGradient(-192, 0, 197, 0);
    shade.addColorStop(0, '#060f2b00');
    shade.addColorStop(.11, '#060f2b15');
    shade.addColorStop(.31, '#060f2bd0');
    shade.addColorStop(.89, '#060f2ba6');
    shade.addColorStop(1, '#060f2b00');
    g.fillStyle = shade;
    // A broad, tapered stroke leaves both the face and the fist clear.
    g.beginPath();
    g.moveTo(-190, -13);
    g.bezierCurveTo(-103, -51, 35, -44, 197, -35);
    g.lineTo(159, -30);
    g.lineTo(190, -26);
    g.lineTo(190, 39);
    g.quadraticCurveTo(49, 32, -171, 45);
    g.lineTo(-147, 39);
    g.lineTo(-189, 40);
    g.fill();
    drawFrame(g, 'hud', 'banner.spellCardAttack', 0, -21, .89);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `bold 24px ${HAN}`;
    g.lineJoin = 'round';
    g.lineWidth = 4;
    g.strokeStyle = '#09102d';
    g.strokeText(name, 0, 19, 305);
    g.fillStyle = '#fffbee';
    g.shadowColor = tint;
    g.shadowBlur = 4;
    g.fillText(name, 0, 19, 305);
    g.restore();
}
