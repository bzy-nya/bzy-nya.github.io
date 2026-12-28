// The same set of stone profiles is used on every gravity plane. Each
// building is a single indexed prototype; its copies share the same draw.
import { THREE as T } from '../lib.js';

const PI = Math.PI,
    TAU = 2 * PI;
const ASHLAR = 0,
    FLUTED = 1,
    BRONZE = 2,
    SLATE = 3,
    EMITTER = 4,
    ROAD = 5,
    COPING = 6,
    FROST = 7;
const block = new T.BoxGeometry(1, 1, 1);
const gem = new T.OctahedronGeometry(1);
const V = (x, y, z) => new T.Vector3(x, y, z);

class Order {
    constructor() {
        this.p = [];
        this.n = [];
        this.uv = [];
        this.id = [];
        this.index = [];
    }
    part(geo, kind, x = 0, y = 0, z = 0, w = 1, h = 1, d = 1, rx = 0, ry = 0, rz = 0) {
        const { position, normal, uv } = geo.attributes;
        const offset = this.id.length;
        const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz));
        const v = V();
        for (let i = 0; i < position.count; i++) {
            v.set(position.getX(i) * w, position.getY(i) * h, position.getZ(i) * d).applyQuaternion(q);
            this.p.push(v.x + x, v.y + y, v.z + z);
            v.set(normal.getX(i) / w, normal.getY(i) / h, normal.getZ(i) / d)
                .applyQuaternion(q)
                .normalize();
            this.n.push(v.x, v.y, v.z);
            this.uv.push(uv.getX(i), uv.getY(i));
            this.id.push(kind);
        }
        if (geo.index) for (const j of geo.index.array) this.index.push(offset + j);
        else for (let j = 0; j < position.count; j++) this.index.push(offset + j);
    }
    box(kind, ...args) {
        this.part(block, kind, ...args);
    }
    rail(kind, from, to, w, d = w) {
        const a = V(...from),
            b = V(...to),
            line = b.clone().sub(a);
        const mid = a.add(b).multiplyScalar(0.5);
        const e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), line.clone().normalize()));
        this.box(kind, mid.x, mid.y, mid.z, w, line.length(), d, e.x, e.y, e.z);
    }
    build() {
        const g = new T.BufferGeometry();
        for (const [k, v, size] of [
            ['position', this.p, 3],
            ['normal', this.n, 3],
            ['uv', this.uv, 2],
            ['finish', this.id, 1]
        ]) {
            g.setAttribute(k, new T.Float32BufferAttribute(v, size));
        }
        g.setIndex(this.index);
        return g;
    }
}

const vertexShader = /*glsl*/ `
    attribute float finish;
    varying vec3 vW,vN,vLocal;
    varying vec2 vUV;
    varying float vKind,vSignal,vBank;
    void main(){
        mat4 pose=modelMatrix*instanceMatrix;
        vec4 p=pose*vec4(position,1.);
        vW=p.xyz;
        vLocal=position;
        vN=normalize(mat3(pose)*normal);
        vUV=uv;
        vKind=finish;
        vSignal=instanceColor.r;
        vBank=instanceColor.g;
        gl_Position=projectionMatrix*viewMatrix*p;
    }`;

const fragmentShader = /*glsl*/ `
    uniform float uTime,uScroll,uPulse,uOpen,uDawn,uChime,uShade;
    uniform vec3 uChord;
    uniform highp sampler2DShadow uSilhouette;
    uniform mat4 uSunView;
    varying vec3 vW,vN,vLocal;
    varying vec2 vUV;
    varying float vKind,vSignal,vBank;
    float visibility(vec3 n){
        vec3 s=(uSunView*vec4(vW+n*.74,1.)).xyz*.5+.5;
        s.z-=.00055;
        vec2 k=vec2(.73/1280.,.27/1280.);
        float v=texture(uSilhouette,s+vec3(k,0.))+texture(uSilhouette,s-vec3(k,0.));
        k=vec2(-k.y,k.x);
        v+=texture(uSilhouette,s+vec3(k,0.))+texture(uSilhouette,s-vec3(k,0.));
        float edge=max(abs(s.x-.5),abs(s.y-.5));
        return mix(v*.25,1.,smoothstep(.38,.49,edge));
    }
    float ink(float d,float w){
        float aa=max(.00001,.63*fwidth(d));
        return (1.-smoothstep(w-aa,w+aa,abs(d)))*min(1.,w*1.6/aa);
    }
    vec3 pavement(vec3 stone,vec3 p,float pulse){
        // The entire inlay is drawn in stone coordinates. The two halves
        // fit together when the stair closes and can separate independently.
        float x=abs(p.x), z=p.z;
        float metal=ink(x-33.,.28)+.7*ink(x-31.,.13);
        float seam=ink(x-37.,.36)+ink(z-22.,.17);
        float ray=abs(z)+.57*x;
        float radius=length(vec2(x,z));
        float facet=ink(ray-11.,.27)+ink(ray-13.,.11)+ink(radius-16.,.2);
        float arm=ink(x-24.,.29)*smoothstep(3.,7.,abs(z));
        float node=length(vec2(x-24.,abs(z)-4.));
        float splice=ink(node-2.,.31)+ink(x-4.,.22)*smoothstep(12.,18.,abs(z));
        float lamp=(1.-smoothstep(.6,1.3,node))+.68*ink(ray-6.,.46);
        float rail=smoothstep(29.,30.,x)*(1.-smoothstep(34.,35.,x));
        vec3 blue=vec3(.029,.078,.115);
        float track=1.-smoothstep(25.5,26.,x);
        vec3 c=mix(stone,blue,.83*rail+.5*seam);
        c=mix(c,blue+vec3(.08,.14,.19)*(.65+.35*cos(z*.14)),track*.88);
        c=mix(c,vec3(.77,.394,.096),clamp(metal+.66*facet+.8*(arm+splice)+ink(x-25.75,.4),0.,1.));
        c+=vec3(.045,.65,.59)*lamp*(.4+.67*pulse);
        return c;
    }
    void main(){
        vec3 n=normalize(vN), e=normalize(cameraPosition-vW);
        float d=distance(cameraPosition,vW);
        vec3 key=normalize(vec3(-.67,.76,.48));
        float l=dot(n,key);
        float light=visibility(n);
        float rim=1.-clamp(dot(n,e),0.,1.);
        vec3 accent=vec3(.034,.65,.68);
        // Flat bands of cool bounce, warm porcelain sun and a fine contour.
        vec3 base=mix(vec3(.034,.051,.14),vec3(.49,.75,1.),l*.5+.5);
        base=mix(base,vec3(1.62,1.57,1.49),smoothstep(.01,.78,l));
        base+=vec3(.08,.02,.08)*smoothstep(0.,260.,vW.y);
        float bounce=.88+.12*cos(.013*vW.x+.018*vW.y-.004*(vW.z-uScroll));
        float side=.5+.5*sin(.009*vW.y+.013*vW.x+.011*(vW.z-uScroll));
        base*=bounce;
        base+=vec3(.025,.075,.075)*side+vec3(.10,.024,.015)*uDawn;
        vec2 pix=min(vUV,1.-vUV)/max(fwidth(vUV),vec2(.0001));
        float outline=(1.-smoothstep(.03,1.15,min(pix.x,pix.y)))*(1.-smoothstep(285.,850.,d));
        float pulse=.5+.5*cos(.052*(vW.z-uScroll)-uTime*2.7);
        float gloss=pow(max(0.,dot(n,normalize(e+key))),18.);
        vec3 col=base;
        if(vKind<.5){
            col*=1.-.69*outline;
        }else if(vKind<1.5){
            float a=vUV.x*100.531;
            float band=1.-smoothstep(.75,3.8,fwidth(a));
            float flute=.5+.5*cos(a);
            float cap=min(vUV.y,1.-vUV.y);
            col*=.68+.46*band*(.8*flute+.67*pow(flute,8.));
            col*=.59+.41*smoothstep(0.,.12,cap);
            col+=vec3(.11,.18,.21)*rim*rim;
        }else if(vKind<2.5){
            float reflected=abs(reflect(-e,n).y);
            col=vec3(.69,.367,.12)*(.27+.66*(l*.5+.5)+.74*smoothstep(.24,.56,reflected));
            col+=vec3(1.,.73,.34)*(gloss+.22*rim);
            col*=1.-.38*outline;
        }else if(vKind<3.5){
            col=vec3(.013,.036,.068)+base*vec3(.023,.077,.089);
            col+=accent*(.1*pow(rim,2.)+.13*gloss);
        }else if(vKind<4.5){
            col=mix(accent,uChord,.12+.76*vSignal)*(1.13+.48*pulse+.26*uChime+3.1*vSignal);
            col+=vec3(.21,.45,.46)*(.4+.58*l+rim);
        }else if(vKind<5.5){
            col=pavement(base,vLocal,pulse);
            col*=.62+.23*smoothstep(0.,45.,abs(vLocal.x));
            col*=1.-.46*outline;
        }else if(vKind<6.5){
            float f=abs(fract(vLocal.x*.05882)-.5);
            float y=abs(vUV.y-.5);
            float keyline=ink(max(f,y)-.34,.04)+ink(max(f,y)-.15,.04);
            col=mix(vec3(.034,.076,.114),vec3(.74,.49,.21),.8*keyline);
        }else{
            col=base*(.64+.35*rim)+accent*.17;
        }
        if(abs(vKind-4.)>.5)col*=mix(vec3(.265,.369,.635),vec3(1.),light);
        // A struck house catches light first in its inlay, then along
        // the edges of its porcelain. The masonry itself never kicks.
        if(abs(vBank)>.5){
            vec3 note=vBank<0.?vec3(.06,1.3,1.96):vec3(1.95,1.1,.08);
            if(vBank>1.5)note=vec3(1.7,.34,1.88);
            float stroke=1.-smoothstep(1.,8.,abs(vLocal.y-(100.+14.*vSignal)));
            col+=note*vSignal*(.28+stroke*.56+rim*.27);
            if(abs(vKind-4.)<.5)col=note*(.35+vSignal*3.);
        }
        col*=1.-.53*smoothstep(.78,1.,rim);
        float depth=smoothstep(90.,865.,d);
        vec3 shade=mix(vec3(.125,.122,.31),vec3(.26,.205,.41),uDawn);
        col=mix(col,shade,depth*(abs(vKind-4.)<.5?.52:.83));
        col*=1.-.79*smoothstep(645.,1300.,d);
        col*=1.-uShade*.41;
        gl_FragColor=vec4(col,1.);
    }`;

// Doric echinus with a fluted, slightly tapered shaft, necking and abacus.
const drum = new T.CylinderGeometry(0.82, 1, 1, 32, 1, true);
const echinus = new T.LatheGeometry(
    [
        [0.8, 0],
        [0.85, 0.18],
        [1.16, 0.41],
        [1.27, 0.78],
        [1.28, 1]
    ].map(([r, h]) => new T.Vector2(r, h)),
    20
);
const torus = new T.TorusGeometry(1, 0.055, 6, 40);
function column(b, x, y, z, r, h, detail) {
    b.box(ASHLAR, x, y + 0.31 * r, z, 2.77 * r, 0.62 * r, 2.77 * r);
    b.box(BRONZE, x, y + 0.71 * r, z, 2.36 * r, 0.18 * r, 2.36 * r);
    b.part(drum, FLUTED, x, y + (h - 1.05 * r) * 0.5, z, r, h - 2.65 * r, r);
    b.part(echinus, ASHLAR, x, y + h - 1.87 * r, z, r, r, r);
    b.box(ASHLAR, x, y + h - 0.47 * r, z, 2.78 * r, 0.94 * r, 2.78 * r);
    if (detail) {
        const band = new T.CylinderGeometry(0.91, 0.91, 0.2, 20);
        for (const dy of [1.93, 2.32]) b.part(band, BRONZE, x, y + h - dy * r, z, r, r, r);
        b.box(SLATE, x, y + 0.31 * h, z + r * 0.96, 0.49 * r, 0.36 * h, 0.13 * r);
        b.box(EMITTER, x, y + 0.31 * h, z + r * 1.04, 0.105 * r, 0.32 * h, 0.066 * r);
    }
}

function temple(processional = false) {
    const b = new Order();
    const h = processional ? 127 : 95;
    const cols = processional ? [-184, -135, -86, 86, 135, 184] : [-135, -81, -27, 27, 81, 135];
    const w = cols.at(-1) + 24;
    const depth = processional ? 68 : 97;
    for (const z of [-depth * 0.5, depth * 0.5]) for (const x of cols) column(b, x, 0, z, 10, h, processional || z > 0);
    for (let i = 0; i < 4; i++) b.box(ASHLAR, 0, -1.7 - i * 3.5, 0, 2 * w + i * 10, 3.49, depth + 48 + i * 10);
    // The soffit repeats the steps on its underside, on a smaller scale.
    for (let i = 0; i < 4; i++) b.box(i === 2 ? SLATE : ASHLAR, 0, -19 - i * 10, 0, 2 * w - i * 37, 9.98, depth + 30 - i * 14);
    b.box(ASHLAR, 0, h + 4, 0, w * 2, 8, depth + 36);
    b.box(BRONZE, 0, h + 8.9, 0, w * 2 + 2, 1.8, depth + 38);
    b.box(COPING, 0, h + 15, 0, w * 2, 10.4, depth + 35);
    b.box(ASHLAR, 0, h + 24, 0, w * 2 + 14, 8, depth + 52);
    const tri = new T.Shape();
    const rise = w * 0.256;
    tri.moveTo(-w, 0);
    tri.lineTo(w, 0);
    tri.lineTo(0, rise);
    tri.closePath();
    const wall = new T.ExtrudeGeometry(tri, { depth: depth + 29, bevelEnabled: false });
    b.part(wall, SLATE, 0, h + 28, -depth * 0.5 - 14.5);
    for (const sign of [-1, 1]) {
        const end = w + 12;
        b.rail(ASHLAR, [0, h + rise + 29, 0], [sign * end, h + 26, 0], 7, depth + 51);
        b.rail(BRONZE, [0, h + rise + 33.3, 0], [sign * end, h + 30.3, 0], 1.6, depth + 53);
        b.rail(ASHLAR, [0, h + rise + 38, 0], [sign * end, h + 35, 0], 7.6, depth + 60);
    }
    for (const side of [-1, 1]) {
        const z = side * (depth * 0.5 + 15.2),
            y = h + 28 + rise * 0.39;
        b.part(torus, BRONZE, 0, y, z, rise * 0.355, rise * 0.355, rise * 0.355);
        b.part(gem, EMITTER, 0, y, z, 5, 11, 5);
        for (const s of [-1, 1]) {
            b.rail(BRONZE, [s * 0.125 * w, y, z], [s * 0.38 * w, y, z], 1.45);
            b.rail(BRONZE, [s * 0.38 * w, y, z], [s * 0.49 * w, y - rise * 0.2, z], 1.45);
            b.rail(EMITTER, [s * 0.49 * w, y - rise * 0.2, z], [s * 0.69 * w, y - rise * 0.2, z], 1.24);
            b.part(gem, BRONZE, s * 0.28 * w, y, z, 4, 4, 4);
        }
    }
    return b.build();
}

function stair() {
    const b = new Order();
    for (let i = 0; i < 22; i++) {
        b.box(ASHLAR, 0, i * 4.5, 91 - i * 8.6, 64, 6, 8.61);
        b.box(i % 6 === 0 ? EMITTER : SLATE, 0, i * 4.5 + 1, 95.4 - i * 8.6, 61, 1.2, 0.52);
    }
    for (const x of [-30, 30]) {
        b.rail(ASHLAR, [x, -5, 96], [x, 94, -96], 9, 10);
        b.rail(BRONZE, [x, 1, 96], [x, 100, -96], 2, 2);
    }
    return b.build();
}

function walk(side) {
    const b = new Order();
    const x = side * 22;
    b.box(ROAD, x, -2.02, 0, 43.81, 4, 45.73);
    b.box(ASHLAR, x, -5.7, 0, 41, 3.25, 44.5);
    b.box(SLATE, x, -8, 0, 38, 1.28, 44.5);
    b.box(BRONZE, side * 42, 0.31, 0, 3.2, 1.18, 45.7);
    b.box(EMITTER, side * 39, 0.12, 0, 0.68, 0.44, 45.7);
    b.box(ASHLAR, side * 46, 0, 0, 4.7, 5.1, 45.77);
    return b.build();
}

function landing() {
    const b = new Order();
    for (const x of [-42, 42]) {
        column(b, x, 0, 0, 10, 131, true);
        b.box(ASHLAR, x, -6, 0, 42, 12, 76);
        b.box(BRONZE, x, -13, 0, 39, 2, 70);
    }
    b.box(ASHLAR, 0, 135, 0, 131, 8, 45);
    b.box(COPING, 0, 145, 0, 131, 12, 39);
    b.box(ASHLAR, 0, 154, 0, 142, 6, 55);
    b.box(ASHLAR, 0, -21, 0, 126, 14, 66);
    b.box(SLATE, 0, -29, 0, 109, 3, 54);
    b.box(ASHLAR, 0, -45, 0, 77, 29, 44);
    return b.build();
}

// Twelve separate porcelain sounders. The triangular fork and each brass
// trace connect a crystal to the inner race without filling the aperture.
function sounder() {
    const b = new Order();
    const arc = (r, from, to, w, d, kind, z) => {
        const steps = 10;
        for (let i = 0; i < steps; i++) {
            const start = from + ((to - from) * i) / steps,
                end = from + ((to - from) * (i + 1)) / steps;
            b.rail(kind, [Math.sin(start) * r, Math.cos(start) * r, z], [Math.sin(end) * r, Math.cos(end) * r, z], w, d);
        }
    };
    arc(103, -PI / 12, PI / 12, 1.66, 2.4, BRONZE, 0);
    arc(110, -0.227, 0.227, 9, 10, ASHLAR, 0);
    arc(111, -0.215, 0.215, 2, 1.7, SLATE, 5);
    arc(121, -0.18, 0.18, 2, 4, BRONZE, 0);
    for (const s of [-1, 1]) {
        b.rail(BRONZE, [s * 22, 109, 6], [s * 7, 124, 6], 1.7);
        b.rail(FROST, [s * 20, 111, 1], [0, 139, 1], 4, 6);
        b.rail(SLATE, [s * 23, 108, -1], [0, 142, -1], 5, 5);
        b.rail(EMITTER, [s * 8, 111, 6.1], [s * 18, 111, 6.1], 1.4);
    }
    b.part(gem, EMITTER, 0, 119, 6, 6.3, 11, 5);
    return b.build();
}

// The instrument stays in the apse. During an axial shot the camera
// looks straight through it. Keep the crystal faces in the same plane
// used by the score, behind all of the foreground colonnades.
function frameDial(dial) {
    const view = new T.Object3D();
    const center = V();
    return (v, cam) => {
        const p = v.alignment;
        dial.quaternion.identity();
        if (p?.weight) {
            view.position.set(...cam.eye);
            view.lookAt(...cam.eye.map((x, i) => 2 * x - cam.target[i]));
            view.rotateZ(cam.roll);
            const depth = 605;
            const units = depth * Math.tan(cam.fov / 2) / 400;
            const size = p.radius * units / 119;
            center.set((p.x - 300) * units, (400 - p.y) * units, -depth - size * 6)
                .applyQuaternion(view.quaternion).add(view.position);
            v.instrument.lerp(center, p.weight);
            dial.quaternion.slerp(view.quaternion, p.weight);
            v.aperture = T.MathUtils.lerp(v.aperture, size, p.weight);
        }
        dial.position.copy(v.instrument);
    };
}
function gnomon() {
    const b = new Order();
    for (const s of [-1, 1]) {
        b.rail(BRONZE, [s * 42, 124, -4], [0, 174, -4], 3);
        b.rail(ASHLAR, [s * 31, 123, -6], [s * 5, 155, -6], 8, 9);
        b.rail(EMITTER, [s * 24, 127, -0.5], [s * 5, 151, -0.5], 1.33);
        b.rail(SLATE, [s * 34, 127, -12], [s * 4, 166, -12], 9, 8);
    }
    b.part(gem, BRONZE, 0, 171, 0, 9, 19, 6);
    b.part(gem, EMITTER, 0, 171, 3, 5, 11, 6);
    return b.build();
}

function orbit() {
    const b = new Order();
    b.part(new T.TorusGeometry(148, 1.15, 6, 128), BRONZE);
    b.part(new T.TorusGeometry(155, 0.62, 5, 128), EMITTER);
    for (let i = 0; i < 3; i++) {
        const a = (i * TAU) / 3;
        b.part(gem, FROST, Math.sin(a) * 151, Math.cos(a) * 151, 0, 7, 12, 8, 0, 0, -a);
    }
    return b.build();
}

// The only moving pieces are the instances. Scroll is measured at their
// common base, so the pediment, drums and foundation cross the seam as one.
export function sanctuary(scene, U) {
    const material = new T.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader });
    const dial = new T.Group();
    scene.add(dial);
    const frame = frameDial(dial);
    const tmp = new T.Object3D(),
        color = new T.Color();
    const batches = [];
    function batch(geometry, count, parent = scene) {
        const mesh = new T.InstancedMesh(geometry, material, count);
        mesh.frustumCulled = false;
        mesh.layers.enable(1);
        mesh.count = 0;
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.setColorAt(0, color);
        batches.push(mesh);
        parent.add(mesh);
        return (x, y, z, scale = 1, yaw = 0, roll = 0, pitch = 0, signal = 0, bank = 0) => {
            if (scale < 0.001) return;
            tmp.position.set(x, y, z);
            tmp.rotation.set(pitch, yaw, roll, 'ZYX');
            tmp.scale.setScalar(scale);
            tmp.updateMatrix();
            mesh.setMatrixAt(mesh.count, tmp.matrix);
            mesh.setColorAt(mesh.count++, color.setRGB(signal, bank, 0));
        };
    }
    const gate = batch(temple(true), 1);
    const shrine = batch(temple(), 14);
    const pair = batch(landing(), 44);
    const stairs = batch(stair(), 50);
    const panels = [batch(walk(-1), 34), batch(walk(1), 34)];
    const scales = batch(sounder(), 12, dial),
        needles = batch(gnomon(), 3, dial),
        courses = batch(orbit(), 2, dial);
    const smooth = T.MathUtils.smoothstep;
    const wrap = (z, period) => 390 - T.MathUtils.euclideanModulo(390 - z, period);
    // Let remote copies peel away from the aperture before they recycle.
    // A scaled-down black building against the lightning reads as a speck.
    const emerge = (z) => smooth(z, -1260, -830);
    const retreat = (z) => 0.003 * Math.max(0, -z - 596) ** 2;
    return (v, cam) => {
        const { travel, gateZ, phase, time: t } = v;
        const open = U.uOpen.value;
        // The two aisles part slowly as the camera draws level with
        // the eye. Keep the whole upper arc clear of passing lintels.
        const clearance = v.alignment?.weight || 0;
        for (const mesh of batches) mesh.count = 0;

        // A single monumental entrance, crossed once in the overture.
        if (gateZ < 330) gate(0, -0.7, gateZ);
        // Gold-edged steps separate into two helical flights. Keep the
        // area nearest the player free of high-contrast moving edges.
        for (let i = 0; i < 34; i++) {
            const z = wrap(travel - i * 46, 46 * 34);
            const amount = smooth(z, -1174, -905);
            if (z > 228 || !amount) continue;
            for (let s = 0; s < 2; s++) {
                const side = s * 2 - 1;
                const wave = Math.sin((i * TAU) / 17 + phase * 1.12 + side * 0.29);
                const split = open * (0.67 + 0.33 * wave);
                const turn = side * split * 0.5;
                panels[s](side * (14 + 25 * split) * split, split * (-33 + 26 * wave), z, amount, 0, turn, 0);
            }
        }

        // The middle distance is a broken colonnade. Heights and spacing
        // differ across the two banks, while landings meet a stair flight.
        for (const side of [-1, 1]) {
            for (let i = 0; i < 10; i++) {
                const z = wrap(travel - i * 176 + (side < 0 ? 0 : 38), 1760);
                if (z > 246 || !emerge(z)) continue;
                const k = (i + (side < 0 ? 0 : 3)) % 5;
                if (z > gateZ - 121) continue;
                const perspective = Math.max(0, -z - 102);
                const xx = side * (123 + open * 64 + (k === 3 ? 31 : 0) + perspective * perspective * .00076
                    + retreat(z) + clearance * (22 + .32 * perspective));
                const yy = [-5, -5, -5, -72, -147][k] + open * (44 * Math.sin(i * 1.8 + t * 0.41) - 40);
                const tilt = -side * open * (0.28 + 0.47 * Math.sin(i * 0.68 + t * 0.28));
                if (k !== 3) {
                    pair(xx, yy, z, emerge(z), side * 0.16, tilt);
                }
                if (k === 1 || k === 3) stairs(xx, yy - 103, z + 108, emerge(z), 0, tilt);
            }
            // Repeated sanctuaries and staircases on perpendicular planes.
            // Their slower parallax gives the exterior a different scale.
            for (let i = 0; i < 6; i++) {
                const z = wrap(travel * 0.49 - i * 314 + side * 64, 1884);
                const size = emerge(z) * (1 - smooth(z, 296, 389));
                if (!size) continue;
                const j = (i + (side < 0 ? 1 : 0)) % 3;
                const y = [279, -250, 128][j];
                const turn = j === 0 ? PI : j === 1 ? 0 : (side * PI) / 2;
                const away = retreat(z);
                const x = side * ([356, 312, 397][j] + open * 52 + away + 130 * clearance);
                shrine(x, y, z, 0.85 * size, -side * (0.35 + 0.23 * j), turn);
                stairs(x - side * 110, y + (j === 0 ? 90 : -92), z + 64, 1.04 * size, -side * 1.19, turn);
                pair(side * (375 + away), -y * 0.81, z - 79, 1.5 * size, 0.08, (-side * PI) / 2);
                stairs(side * (319 + away), -y * 0.81 + 80, z + 47, 1.28 * size, 0.46, (-side * PI) / 2);
            }
        }

        // An open planetary instrument. The storm can always be seen
        // through it; the twelve contacts are separate from the outer orbit.
        frame(v, cam);
        const scale = v.aperture;
        const p = v.alignment, lock = p?.weight || 0;
        const scatter = (1 - smooth(v.tune, 0, 1)) * (1 - lock);
        const rotation = p ? T.MathUtils.lerp(phase * .13, p.turn + p.offset * PI / 6, lock) : phase * .13;
        for (let i = 0; i < 12; i++) {
            const power = U.uHouses.value[i],
                a = (i * TAU) / 12 + rotation;
            const r = scatter * (372 + 82 * Math.sin(i * 3.47 + phase * .6));
            scales(
                Math.sin(a) * r,
                Math.cos(a) * r,
                0,
                scale,
                0,
                -a + scatter * phase * 0.38,
                scatter * 0.68,
                power, v.bank[i]
            );
        }
        for (let i = 0; i < 3; i++) {
            const a = phase * 0.24 + (i * TAU) / 3;
            const r = scatter * 498;
            needles(-Math.sin(a) * r, Math.cos(a) * r, 0, scale, 0, a);
        }
        for (let s of [-1, 1]) {
            courses(
                0, 0, 0,
                scale * (1 + 4 * scatter),
                s * (0.63 + 0.17 * Math.sin(phase * 0.4)),
                phase * 0.19 + s * 0.75,
                0.34
            );
        }
        for (const mesh of batches) {
            mesh.instanceMatrix.needsUpdate = true;
            mesh.instanceColor.needsUpdate = true;
        }
    };
}

// A fixed orthographic sun keeps the contact shadows steady when the main
// camera banks. Only stonework casts; neither stars nor motes write depth.
export function sunMap(U) {
    const map = new T.WebGLRenderTarget(1280, 1280);
    map.depthTexture = new T.DepthTexture(1280, 1280, T.UnsignedIntType);
    map.depthTexture.compareFunction = T.LessEqualCompare;
    map.depthTexture.minFilter = map.depthTexture.magFilter = T.LinearFilter;
    const eye = new T.OrthographicCamera(-521, 521, 521, -521, 1, 1900);
    const center = V(0, 39, -208);
    eye.position.copy(V(-0.67, 0.76, 0.48).normalize().multiplyScalar(912).add(center));
    eye.layers.set(1);
    eye.lookAt(center);
    eye.updateMatrixWorld(true);
    U.uSunView = { value: new T.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse) };
    U.uSilhouette = { value: map.depthTexture };
    const depth = new T.MeshBasicMaterial({ colorWrite: false });
    return ({ scene, renderer }) => {
        const target = renderer.getRenderTarget(),
            prior = scene.overrideMaterial;
        try {
            scene.overrideMaterial = depth;
            renderer.setRenderTarget(map);
            renderer.render(scene, eye);
        } finally {
            scene.overrideMaterial = prior;
            renderer.setRenderTarget(target);
        }
    };
}
