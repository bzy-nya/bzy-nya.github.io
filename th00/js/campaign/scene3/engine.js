// three.js stage-scene engine: renderer + post (bloom, tone mapping, grade,
// vignette, chromatic aberration, grain, flash) and the music-driven camera
// director. Stage modules live in ./stages/sN.js.

import * as THREE from '../../vendor/three/three.module.js';
import { EffectComposer } from '../../vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../../vendor/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../../vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from '../../vendor/three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from '../../vendor/three/addons/postprocessing/OutputPass.js';
import { createUniforms } from './lib.js';

export const RW = 540;
export const RH = 720;

// ---------------------------------------------------------------------------
// Shot helpers
// ---------------------------------------------------------------------------
export const BASE_SHOT = {
    eye: [0, 95, 60], target: [0, 0, -170], fov: 1.05, roll: 0, speed: 0.9, sway: 0.6,
    fog: { near: 200, far: 900, color: [0.07, 0.1, 0.2] },
    post: { bloom: 0.9, threshold: 0.55, radius: 0.55, exposure: 1.0, sat: 1.06, contrast: 1.06, vignette: 0.5, ca: 0.5, grain: 0.03, lift: [0, 0, 0], gain: [1, 1, 1] },
    dur: 200,
    p: {}
};

const lerp = (a, b, u) => a + (b - a) * u;
const smooth = (u) => u * u * (3 - 2 * u);

export function mix(a, b, u) {
    if (b === undefined) return a;
    if (Array.isArray(a)) return a.map((v, i) => lerp(v, b[i] ?? v, u));
    if (a && typeof a === 'object') {
        const o = {};
        for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = k in a ? mix(a[k], b[k], u) : b[k];
        return o;
    }
    return typeof a === 'number' ? lerp(a, b ?? a, u) : (u < 0.5 ? a : b);
}

export function shots(base, map) {
    const out = { default: mix(BASE_SHOT, base, 1) };
    for (const [k, v] of Object.entries(map)) out[k] = mix(out.default, v, 1);
    return out;
}

// ---------------------------------------------------------------------------
// Director: blends camera shots per music section, sway, beats, events
// ---------------------------------------------------------------------------
export class Director {
    constructor(stage) {
        this.stage = stage;
        this.cur = structuredClone(stage.shots.default);
        this.from = this.cur;
        this.to = this.cur;
        this.u = 1;
        this.dur = 1;
        this.sec = null;
        this.z = 0;
        this.f = 0;
        this.pulse = 0;
        this.barPulse = 0;
        this.lastBeat = null;
        this.beat = 0;
        this.shake = 0;
        this.flash = 0;
        this.afterglow = 0;
        this.flashCol = [1, 1, 1];
        this.v = {};
        this.secFrames = 0;
    }

    setShot(name) {
        const s = this.stage.shots[name] || this.stage.shots.default;
        this.from = structuredClone(this.cur);
        this.to = s;
        this.u = 0;
        this.dur = s.dur || 200;
        this.secFrames = 0;
    }

    step(sc, hooks) {
        this.f++;
        this.secFrames++;
        const bp = sc.bp ?? this.f / 25;
        this.bp = bp;
        const sec = sc.sec || 'title';
        if (sec !== this.sec) {
            const first = this.sec === null;
            this.sec = sec;
            this.sectionStart = sc.startBeat ?? Math.floor(bp);
            this.setShot(sec);
            if (first) { this.cur = structuredClone(this.to); this.u = 1; }
            hooks.onSection?.(sec);
        }
        if (this.u < 1) {
            this.u = Math.min(1, this.u + 1 / this.dur);
            this.cur = mix(this.from, this.to, smooth(this.u));
        }
        const meter = sc.bpb || 4;
        this.sectionBar = (bp - this.sectionStart) / meter;
        const beat = Math.floor(bp);
        this.beatPhase = bp - beat;
        // Let light build into the accent. Gameplay still receives a discrete
        // beat, but exposure and camera position are continuous at the crest.
        this.pulse = sc.dynamics?.pulse ?? 0.79 * (0.5 + 0.5 * Math.cos(this.beatPhase * Math.PI * 2)) ** 3;
        this.barPulse = sc.dynamics?.barPulse ?? 0.9 * (0.5 + 0.5 * Math.cos(bp * Math.PI * 2 / meter)) ** (4 * meter);
        if (beat !== this.lastBeat && bp >= 0) {
            const down = beat % meter === 0;
            this.beat = beat;
            hooks.onBeat?.(beat, down);
        }
        this.lastBeat = beat;
        for (const e of sc.events || []) {
            if (e.name === 'shake') this.shake = Math.max(this.shake, e.amp || 6);
            else if (e.name === 'flash') { this.flash = Math.max(this.flash, e.amp || 1); this.flashCol = e.color || [1, 1, 1]; }
            else if (e.name === 'spell') { this.flash = Math.max(this.flash, 0.55); this.flashCol = [1, 0.9, 1]; this.shake = Math.max(this.shake, 3); }
            hooks.onEvent?.(e);
        }
        if (this.hold > 0) this.hold--;
        else this.z += this.stage.scrollSpeed?.(this) ?? this.cur.speed;
        this.shake *= 0.88;
        this.afterglow += (this.flash - this.afterglow) * .28;
        this.flash *= 0.9;

        const c = this.cur;
        const f = this.f;
        const A = c.sway;
        const dx = (Math.sin(f * 0.0123) * 7 + Math.sin(f * 0.0311 + 1.3) * 2.2) * A;
        const dy = (Math.sin(f * 0.0171 + 0.7) * 3.5 + Math.sin(f * 0.043) * 1.0) * A + this.pulse * 0.6 * A;
        const bank = -Math.cos(f * 0.0123) * 0.035 * A + Math.sin(f * 0.0089) * 0.02 * A;
        const sh = this.shake;
        const jx = Math.sin(f * .72) * sh * .26;
        const jy = Math.cos(f * .59) * sh * .21;
        this.cam = {
            fov: c.fov,
            eye: [c.eye[0] + dx + jx, c.eye[1] + dy + jy, c.eye[2]],
            target: [c.target[0] + dx * 0.4 + jx * 0.5, c.target[1] + dy * 0.3 + jy * 0.5, c.target[2]],
            roll: c.roll + bank + Math.sin(f * .52) * sh * .0011
        };
    }
}

// ---------------------------------------------------------------------------
// Renderer + post
// ---------------------------------------------------------------------------
const GradeShader = {
    uniforms: {
        tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.5 }, uGrain: { value: 0.03 }, uCA: { value: 0.5 },
        uFlash: { value: new THREE.Vector3() }, uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) },
        uSat: { value: 1 }, uContrast: { value: 1 }, uFlight: { value: new THREE.Vector3() }
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse; uniform float uTime; uniform float uVignette; uniform float uGrain; uniform float uCA;
        uniform vec3 uFlash; uniform vec3 uLift; uniform vec3 uGain; uniform float uSat; uniform float uContrast;
        uniform vec3 uFlight;
        varying vec2 vUv;
        void main(){
          vec2 d = vUv - 0.5;
          float r2 = dot(d, d);
          vec2 o = d * r2 * uCA * 0.06;
          vec3 col = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
          // A short exposure along the travel axis, only towards the edges.
          // Sprites and shots are drawn after this background pass.
          if(uFlight.z>0.){
            vec2 ray = vUv - uFlight.xy;
            vec2 stride = ray * (uFlight.z / 6.) * smoothstep(.18, .62, length(ray));
            col *= .25;
            for(int i=1;i<=6;i++){
              col += texture2D(tDiffuse, vUv - float(i)*stride).rgb * (.23-.03*float(i));
            }
          }
          col = col * uGain + uLift;
          float l = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(vec3(l), col, uSat);
          col = (col - 0.5) * uContrast + 0.5;
          float v = smoothstep(0.95, 0.25, length(d * vec2(1.15, 0.95)));
          col *= mix(1.0 - uVignette, 1.0, v);
          col += uFlash;
          float n = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
          col += (n - .5) * uGrain * (.53 + .08*sin(uTime*1.6+n*6.28));
          gl_FragColor = vec4(col, 1.0);
        }`
};

let engine = null;

export function getEngine() {
    if (engine) return engine;
    const canvas = document.createElement('canvas');
    canvas.width = RW; canvas.height = RH;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(RW, RH, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    const camera = new THREE.PerspectiveCamera(60, RW / RH, 1, 3000);
    const rt = new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(renderer, rt);
    const renderPass = new RenderPass(new THREE.Scene(), camera);
    const bloom = new UnrealBloomPass(new THREE.Vector2(RW / 2, RH / 2), 0.9, 0.55, 0.55);
    // Let highlights enter the bloom pass gradually. With the default .01
    // knee, most of a lamp can switch its entire halo on/off in one frame.
    bloom.highPassUniforms.smoothWidth.value = .32;
    // A clipped lantern must not be smeared across the entire blur kernel
    // by the sampler clamping every off-screen tap to the last lit pixel.
    for (const rt of [bloom.renderTargetBright, ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical]) {
        rt.texture.wrapS = rt.texture.wrapT = THREE.MirroredRepeatWrapping;
    }
    const output = new OutputPass();
    const grade = new ShaderPass(GradeShader);
    composer.addPass(renderPass);
    composer.addPass(bloom);
    composer.addPass(output);
    composer.addPass(grade);
    engine = { THREE, canvas, renderer, camera, composer, renderPass, bloom, grade };
    return engine;
}

// Build a stage instance (scene graph + director) from a stage module.
export function instantiate(stageModule) {
    const E = getEngine();
    const U = createUniforms();
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x101830, 200, 900);
    const ctx = { THREE, scene, U, renderer: E.renderer, camera: E.camera };
    const state = stageModule.build(ctx) || {};
    const D = new Director(stageModule);
    return { module: stageModule, scene, U, state, D, ctx };
}

const tmpTarget = new THREE.Vector3();

export function poseCamera(cam, pose) {
    cam.fov = (pose.fov * 180) / Math.PI;
    cam.near = 1; cam.far = 3000;
    cam.updateProjectionMatrix();
    cam.position.set(...pose.eye);
    tmpTarget.set(...pose.target);
    cam.up.set(0, 1, 0);
    cam.lookAt(tmpTarget);
    cam.rotateZ(pose.roll);
    cam.updateMatrixWorld();
}

// Simulation consumes the same clock sample as the bullets. A second draw of
// a paused frame must not advance shots or replay a one-off event.
export function advanceInstance(inst, sc) {
    const { module: S, U, state, D } = inst;
    D.step(sc, {
        onSection: (sec) => S.onSection?.(state, D, sec),
        onBeat: (b, down) => S.onBeat?.(state, D, b, down),
        onEvent: (e) => S.onEvent?.(state, D, e)
    });
    U.uTime.value = D.f / 60;
    U.uScroll.value = D.z;
    U.uPulse.value = D.pulse;
    S.update?.(state, D, inst.ctx);
}

export function renderInstance(inst, g, sc) {
    if (sc) advanceInstance(inst, sc);
    const E = getEngine();
    const { scene, D } = inst;
    const cam = E.camera;
    poseCamera(cam, D.cam);
    scene.traverse((o) => { if (o.userData.followCamera) o.position.copy(cam.position); });

    const fog = D.cur.fog;
    scene.fog.color.setRGB(...fog.color);
    scene.fog.near = fog.near;
    scene.fog.far = fog.far;

    const P = D.cur.post;
    E.bloom.strength = P.bloom + inst.U.uPulse.value * (P.bloomPulse ?? 0.08);
    E.bloom.threshold = Math.max(0, P.threshold - .105);
    E.bloom.radius = P.radius;
    E.renderer.toneMappingExposure = P.exposure;
    const gu = E.grade.uniforms;
    gu.uTime.value = inst.U.uTime.value;
    gu.uVignette.value = P.vignette;
    gu.uGrain.value = P.grain;
    gu.uCA.value = P.ca + D.shake * 0.08;
    gu.uSat.value = P.sat;
    gu.uContrast.value = P.contrast;
    // The grove scrolls along world Z, even when the lens is banked.
    const flight = gu.uFlight.value;
    if (P.flightBlur) {
        flight.copy(cam.position);
        flight.z -= 1;
        flight.project(cam);
        flight.set(.5 + .5 * flight.x, .5 + .5 * flight.y, P.flightBlur);
    } else flight.z = 0;
    gu.uLift.value.set(...P.lift);
    gu.uGain.value.set(...P.gain);
    const fl = Math.min(0.19, D.afterglow * 0.29);
    gu.uFlash.value.set(D.flashCol[0] * fl, D.flashCol[1] * fl, D.flashCol[2] * fl);

    // Stage-specific GPU passes run on draws only, never on a catch-up tick.
    inst.module.beforeRender?.(inst.state, inst.ctx);
    E.renderPass.scene = scene;
    E.renderPass.camera = cam;
    E.composer.render();
    g.save();
    g.imageSmoothingEnabled = true;
    g.drawImage(E.canvas, 0, 0, 600, 800);
    g.restore();
}
