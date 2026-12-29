// Stage 1 — 雾之湖・逆星之夜 (Misty Lake beneath inverted stars)
// Reflective lake with a moonlit glint path, meandering heightfield banks,
// wind-swayed reeds and trees, lily pads, fireflies, layered fbm mist and
// stars that rise out of the water on the beat.

import * as THREE from '../../../vendor/three/three.module.js';
import { Reflector } from '../../../vendor/three/addons/objects/Reflector.js';
import { shots, poseCamera } from '../engine.js';
import {
    NOISE, loadTex, makeSky, makeTerrain, makeBillboards, makeMotes, makeMist, makeDecals, makeFarBand,
    ParticlePool, sparkTex, rand
} from '../lib.js';

// Channel centre meanders through the lake (shared by terrain, plants, pads).
const channel = z => 34 * Math.sin(z * .0042) + 12 * Math.sin(z * .0113 + 1.7);
const MEANDER = /* glsl */`
float meander(float z){ return sin(z*0.0042)*34.0 + sin(z*0.0113 + 1.7)*12.0; }
float bankH(vec2 p){
  float c = meander(p.y);
  float d = abs(p.x - c);
  float shore = smoothstep(52.0, 120.0, d);
  float hills = fbm3(vec3(p*0.006, 1.7))*26.0 + snoise(vec3(p*0.03, 3.1))*3.0;
  float lip = smoothstep(46.0, 60.0, d) * 3.0;
  return -8.0 + lip + shore*(14.0 + max(hills, -6.0) + smoothstep(140.0, 360.0, d)*30.0);
}
`;

const WATER_SHADER = {
    name: 'AstralLake',
    uniforms: {
        color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
        uWaterTex: { value: null }, uTime: { value: 0 }, uScroll: { value: 0 }, uPulse: { value: 0 },
        uMoonDir: { value: new THREE.Vector3() }, uMoonColor: { value: new THREE.Color() }, uMoonAmt: { value: 1 },
        uDistort: { value: 0.03 }, uReflect: { value: 0.85 }, uTint: { value: new THREE.Color(0x1a3a66) },
        uRipples: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0)) },
        ...THREE.UniformsLib.fog
    },
    vertexShader: /* glsl */`
        uniform mat4 textureMatrix;
        varying vec4 vUvR; varying vec3 vW;
        #include <fog_pars_vertex>
        void main(){
          vUvR = textureMatrix * vec4(position, 1.0);
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          vec4 mvPosition = viewMatrix * w;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
    fragmentShader: /* glsl */`
        ${NOISE}
        uniform vec3 color; uniform sampler2D tDiffuse; uniform sampler2D uWaterTex;
        uniform float uTime; uniform float uScroll; uniform float uPulse; uniform vec3 uMoonDir; uniform vec3 uMoonColor; uniform float uMoonAmt;
        uniform float uDistort; uniform float uReflect; uniform vec3 uTint; uniform vec4 uRipples[8];
        varying vec4 vUvR; varying vec3 vW;
        #include <fog_pars_fragment>
        float wh(vec2 q){ return fbm3(vec3(q*0.035, uTime*0.22))*1.2 + snoise(vec3(q*0.14, uTime*0.55))*0.35 + snoise(vec3(q*0.5, uTime*1.1))*0.08; }
        void main(){
          // Slow moving wavelets, independent of the banks. At the opening
          // grazing angle a single fast glint can fill the whole foreground.
          vec2 p = vec2(vW.x, vW.z - .23*uScroll);
          float e = 0.8;
          vec3 n = normalize(vec3(wh(p - vec2(e,0.0)) - wh(p + vec2(e,0.0)), 2.2, wh(p - vec2(0.0,e)) - wh(p + vec2(0.0,e))));
          // A short impulse sends longer waves ahead of a tighter train.
          // Refract the reflected scene at each crest. No emissive ring.
          vec2 lake = vW.xz - vec2(0., uScroll);
          vec2 px = dFdx(lake), py = dFdy(lake);
          float slope = 0., liftLight = 0.;
          for (int i = 0; i < 8; i++) {
            vec4 r = uRipples[i];
            float age = uTime - r.z;
            if (age <= 0. || age > 1.8) continue;
            vec2 dv = lake - r.xy;
            float d = length(dv);
            // Glow through the water around the lily as the fairy lifts off.
            // Overlapping wakes should be no brighter than one takeoff.
            if (r.w > .5 && age < .85 && d < 24.) {
              float fade = smoothstep(0., .14, age) * (1. - smoothstep(.19, .85, age));
              liftLight = max(liftLight, fade * exp(-.012 * d*d));
            }
            float front = d - age * 17.;
            if (front > 5. || front < -14.) continue;
            vec2 axis = dv / max(.3,d);
            float band = max(abs(dot(axis,px)), abs(dot(axis,py)));
            float phase = front * (.98 - .036 * front);
            float packet = smoothstep(-14., -2., front) * (1. - smoothstep(.5, 5., front));
            float damping = smoothstep(0., .09, age) * exp(-age*1.5) * (1. - smoothstep(1.,1.8,age));
            float aa = 1. - smoothstep(.65, 2.8, band * (.98 - .072 * front));
            float ripple = mix(.074, .17, r.w) * packet * damping * aa * sin(phase);
            slope += ripple;
            n.xz += axis * ripple;
          }
          // A distant water pixel covers several wave crests. Suppress the
          // unresolved normal variation before sampling the reflected sky.
          float detail = 1.0 - smoothstep(.7, 5.5, length(fwidth(p)));
          n = normalize(vec3(n.x * detail, n.y, n.z * detail));
          vec4 uvr = vUvR;
          uvr.xy += n.xz * uDistort * uvr.w * 3.0;
          vec3 refl = texture2DProj(tDiffuse, uvr).rgb;
          vec3 V = normalize(cameraPosition - vW);
          float fres = 0.06 + 0.94 * pow(1.0 - max(dot(V, n), 0.0), 4.0);
          fres = clamp(fres * uReflect + 0.12, 0.0, 1.0);
          vec3 wt = texture2D(uWaterTex, p/70.0 + n.xz*0.03).rgb;
          vec3 base = mix(uTint, wt * 1.2, 0.5) * 0.8;
          vec3 col = mix(base, refl, fres);
          // A glancing slope reflects a sliver of pale sky. The back
          // face folds down into the deeper tint of the lake.
          col = mix(col, vec3(.32,.43,.58), clamp(slope*1.35,0.,.20));
          col = mix(col, uTint*.42, clamp(-slope*3.,0.,.42));
          col += vec3(.018,.075,.126) * liftLight * (.55 + .45 * smoothstep(-.1,.12,n.z + .36*n.x));
          vec3 L = normalize(uMoonDir); vec3 Hh = normalize(L + V);
          float nh = max(dot(n, Hh), 0.0);
          float dist = length(cameraPosition - vW);
          float glint = detail * smoothstep(12.,56.,dist);
          col += uMoonColor * (pow(nh, 340.)*.61*glint + pow(nh, 90.)*.07) * uMoonAmt;
          float sp = smoothstep(0.86, 1.0, snoise(vec3(p*0.32, uTime*1.4)));
          col += vec3(.75,.88,1.) * sp * (.08 + uPulse*.26) * detail * (1.-smoothstep(60.,480.,dist));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`
};

export default {
    id: 1,
    origin({ state, D }, side, project) {
        if (side === 'moon') {
            // Same camera-centred direction as makeSky, including bank
            // and sway. Avoid the HUD and fall back to the upper edge.
            const m = state.sky.material.uniforms.uMoonDir.value;
            const [x, y, z] = D.cam.eye;
            const p = project(x + m.x * 700, y + m.y * 700, z + m.z * 700);
            return p && p.y >= 88 && p.x >= 40 && p.x <= 560 ? p : undefined;
        }
        // Looking down after the midboss, the far pads are visible too.
        // Pick by river bank so both halves of a duet get distinct sources
        // even when a bend carries the entire channel to one side of frame.
        let water;
        if (D.sec === 'c') {
            const z = D.cam.target[2] - 22;
            const wx = channel(z - D.z) + side * 30;
            const p = project(wx, 0, z, -.1);
            if (p) water = { ...p, wx, wz: z - D.z };
        }
        let best, cost = Infinity;
        for (const pad of state.lilies) {
            if (water && side && side * pad.x < 10) continue;
            const z = 120 - THREE.MathUtils.euclideanModulo(120 - pad.z - D.z, 900);
            const x = pad.x + channel(z - D.z);
            const h = .5 + .25 * Math.sin(D.f / 50 + pad.x * .1 + pad.z * .07);
            const p = project(x, h, z, -.44);
            if (!p) continue;
            if (water) {
                if (p.y < 300 || p.y > 394) continue;
            } else if (p.y < 392 || (side && side * (p.x - 300) < 15)) continue;
            const d = water ? Math.hypot(p.y - water.y, p.x - water.x) : Math.hypot(p.y - 488, p.x - 300 - side * 115);
            if (d < cost) { cost = d; best = { ...p, wx: x, wz: z - D.z }; }
        }
        // A gap in the lilies exposes open water. Give the wake its world
        // position just like a pad so it scrolls away with the reflection.
        if (water && cost > 62) return water;
        return cost < 120 ? best : undefined;
    },
    shots: shots({
        eye: [0, 70, 60], target: [0, 6, -190],
        fog: { near: 160, far: 1100, color: [0.15, 0.2, 0.31] },
        post: { bloom: 0.6, threshold: 0.78, radius: 0.5, exposure: 0.82, sat: 1.08, contrast: 1.06, vignette: 0.5, ca: 0.5, grain: 0.03, lift: [0.0, 0.01, 0.03], gain: [0.96, 1.0, 1.08] },
        p: { mist: 0.45, rise: 0, moon: 1, flies: 0.5, lily: 0.6, reflect: 0.85 }
    }, {
        title: { eye: [0, 24, 60], target: [0, 30, -220], speed: 0.45, sway: 0.4, p: { mist: 0.65 } },
        intro: { eye: [0, 9, 60], target: [0, 16, -240], fov: 1.12, speed: 1.5, sway: 0.5, fog: { near: 90, far: 700 }, p: { mist: 0.85 }, dur: 120 },
        a1: { eye: [0, 70, 60], target: [0, 6, -190], dur: 420 },
        a2: { eye: [-50, 92, 70], target: [30, 0, -170], roll: -0.08, speed: 1.0, dur: 420, p: { lily: 0.9 } },
        b: { eye: [36, 44, 62], target: [-14, 10, -200], roll: 0.07, speed: 1.7, sway: 1, dur: 260, p: { flies: 1 }, post: { bloom: 0.75 } },
        midboss: { eye: [0, 110, 84], target: [0, 0, -140], speed: 0.35, fog: { near: 40, far: 520, color: [0.16, 0.19, 0.3] }, dur: 220, p: { mist: 1, flies: 0.25, reflect: 0.6 }, post: { sat: 0.9, exposure: 0.9 } },
        c: { eye: [0, 160, 30], target: [0, 0, -100], speed: 1.0, fog: { near: 260, far: 1000 }, dur: 360, p: { mist: 0.2, lily: 1 } },
        climax: { eye: [0, 34, 72], target: [0, 52, -220], fov: 1.16, speed: 1.8, sway: 1.25, dur: 260, p: { rise: 1, mist: 0.3, reflect: 1 }, post: { bloom: 0.95, threshold: 0.65, gain: [1.0, 1.02, 1.12] } },
        outro_loop: { eye: [0, 60, 84], target: [0, 70, -220], speed: 0.3, sway: 0.5, dur: 300, p: { rise: 0.5, mist: 0.5 } },
        boss: { eye: [0, 64, 84], target: [0, 66, -220], speed: 0.22, sway: 0.55, dur: 320, p: { rise: 0.35, mist: 0.5 }, post: { bloom: 0.8 } },
        clear: { eye: [0, 190, 90], target: [0, 130, -220], speed: 0.4, sway: 0.3, dur: 360, p: { rise: 0.8 }, post: { bloom: 0.9, exposure: 0.95 } }
    }),

    build({ scene, U, renderer }) {
        U.uMoonDir.value.set(-0.22, 0.3, -1).normalize();
        U.uMoonColor.value.setRGB(0.78, 0.86, 1.0);
        U.uAmbient.value.setRGB(0.16, 0.2, 0.32);
        const r = rand(11);
        const st = { impacts: [], lens: new THREE.PerspectiveCamera(), ray: new THREE.Vector3() };

        st.sky = makeSky(U, { tex: loadTex('s1_sky', { repeat: true }), top: 0x040818, horizon: 0x324566, texV: [-0.02, 0.55], moon: 1, moonSize: 0.026, halo: 0.28, stars: 1 });
        scene.add(st.sky);
        scene.add(makeFarBand(U, { tex: loadTex('s1_far'), radius: 1400, height: 275, y: -65, repeats: 3, tint: 0x8aa0b8, fogMix: 0.22, fogColor: scene.fog.color }));

        // Water
        const water = new Reflector(new THREE.PlaneGeometry(5000, 5000), {
            shader: WATER_SHADER, textureWidth: 360, textureHeight: 480, clipBias: 0.003, multisample: 0
        });
        water.rotation.x = -Math.PI / 2;
        water.position.set(0, 0, -2000);
        const wu = water.material.uniforms;
        for (const k of ['uTime', 'uScroll', 'uPulse', 'uMoonDir', 'uMoonColor']) wu[k] = U[k];
        wu.uWaterTex.value = loadTex('s1_water');
        water.material.fog = true;
        water.material.needsUpdate = true;
        scene.add(water);
        st.water = water;
        st.ripple = 0;

        // Banks
        scene.add(makeTerrain(U, {
            tex: loadTex('s1_shore'), texScale: 55, width: 1300, depth: 1700, segX: 130, segZ: 170, zNear: 160,
            height: `${MEANDER}\nfloat H(vec2 p){ return bankH(p); }`,
            tint: 0xb8c8c0, rim: 0x5577aa, rimStrength: 0.18,
            colorFn: `
              float wl = smoothstep(2.5, -1.0, vH);
              base = mix(base, base*vec3(0.55,0.65,0.75), wl);
              base += vec3(0.02,0.05,0.04) * fbm3(vec3(vP*0.02, 0.0));`
        }));

        const place = (yOff) => `b.x += meander(sp.y); b.y += bankH(vec2(b.x, sp.y)) + ${yOff.toFixed(1)};`;
        // Trees (two kinds) up on the banks
        for (const [file, seed] of [['s1_tree', 1], ['s1_tree_b', 2]]) {
            const rr = rand(100 + seed);
            const items = Array.from({ length: 34 }, (_, i) => {
                const side = i % 2 ? 1 : -1;
                const h = 90 + rr() * 70;
                return { x: side * (118 + rr() * 220), z: -rr() * 1200, w: h * 0.75, h, tint: new THREE.Color().setHSL(0.52 + rr() * 0.06, 0.25, 0.55 + rr() * 0.2) };
            });
            scene.add(makeBillboards(U, { tex: loadTex(file, { repeat: false }), items, period: 1200, near: 150, sway: 0.25, alphaTest: 0.45, rimStrength: 0.4, bottomDark: 0.35, defs: MEANDER, place: place(-4) }));
        }
        // Reeds at the waterline
        for (const [file, seed] of [['s1_reeds', 3], ['s1_reeds_b', 4]]) {
            const rr = rand(200 + seed);
            const items = Array.from({ length: 90 }, (_, i) => {
                const side = i % 2 ? 1 : -1;
                const h = 20 + rr() * 18;
                return { x: side * (46 + rr() * 22), z: -rr() * 900, w: h * 0.8, h, tint: new THREE.Color().setHSL(0.4, 0.2, 0.7 + rr() * 0.3) };
            });
            scene.add(makeBillboards(U, { tex: loadTex(file, { repeat: false }), items, period: 900, near: 120, sway: 0.9, alphaTest: 0.55, rimStrength: 0.5, bottomDark: 0.4, defs: MEANDER, place: 'b.x += meander(sp.y); b.y = -1.5;' }));
        }

        // Lily pads + glowing flowers
        const pads = Array.from({ length: 70 }, () => ({ x: (r() - 0.5) * 90, z: -r() * 900, s: 8 + r() * 10, rot: r() * 6.28 }));
        st.lilies = pads;
        st.pads = makeDecals(U, { tex: loadTex('s1_lily', { repeat: false }), items: pads, y: 0.5, period: 900, near: 120, bob: 0.25, defs: MEANDER, place: 'b.x += meander(sp.y);', tint: 0xc8d8e0 });
        scene.add(st.pads);
        st.blooms = makeMotes(U, { count: 50, area: [80, 1, 900], center: [0, 1.4, -330], period: 900, near: 120, size: 7, colors: [0xbfe4ff, 0xe8d4ff, 0xfff2c8], drift: [0.4, 0.3, 0.4], twinkle: 0.6, defs: MEANDER, place: 'p.x += meander(sp.y);' });
        scene.add(st.blooms);

        // Fireflies over banks and water
        st.flies = makeMotes(U, { count: 160, area: [320, 50, 900], center: [0, 26, -330], period: 900, near: 120, size: 5, colors: [0xa8ffd8, 0xc8f0ff, 0xfff8b0], drift: [10, 6, 10], twinkle: 1 });
        scene.add(st.flies);

        // Mist
        st.mist1 = makeMist(U, { y: 6, opacity: 0.2, scale: 0.006, speed: 0.03, color: 0x7f92b8 });
        st.mist2 = makeMist(U, { y: 20, opacity: 0.12, scale: 0.004, speed: 0.02, color: 0x8a9cc0, scrollMul: 1.3 });
        st.mist3 = makeMist(U, { y: 42, opacity: 0.0, scale: 0.005, speed: 0.04, color: 0x95a6c8, scrollMul: 1.6 });
        scene.add(st.mist1, st.mist2, st.mist3);

        // Rising "inverted" stars
        st.rise = new ParticlePool(600, { tex: sparkTex(), scale: 520 });
        scene.add(st.rise.points);
        return st;
    },

    onSection(st, D) {
        if (D.f !== 1) return;
        st.rise.list.length = 0;
        st.impacts.length = 0;
        st.ripple = 0;
        for (const r of st.water.material.uniforms.uRipples.value) r.set(0, 0, -100, 0);
    },

    update(st, D) {
        const p = D.cur.p;
        // The channel swings by up to 46 units. Straight low shots would
        // run through the reed cards on the inside of a bend.
        const follow = 1 - THREE.MathUtils.smoothstep(D.cur.eye[1], 40, 78);
        const z = D.cam.eye[2] - D.z;
        D.cam.eye[0] += (channel(z) - D.cur.eye[0]) * follow;
        D.cam.target[0] += (channel(z - 176) - D.cur.target[0]) * follow;
        // Lean out over the right bank as the red escorts pass. The
        // nearer trees slip left of the moon for the soloist's pickup.
        if (D.sec === 'climax') {
            const bar = D.sectionBar;
            const turn = THREE.MathUtils.smoothstep(bar, 4, 8) * (1 - THREE.MathUtils.smoothstep(bar, 10, 14));
            D.cam.eye[0] += 17 * turn;
            D.cam.eye[1] += 10 * turn;
            D.cam.target[0] += 4 * turn;
            D.cam.target[1] += 7 * turn;
        }
        // Resolve the contact after the camera has followed the channel.
        // The wake then belongs to the water and scrolls past the camera.
        if (st.impacts.length) {
            const { lens, ray } = st;
            poseCamera(lens, D.cam);
            const unit = Math.tan(D.cam.fov / 2) / 400;
            for (const { name, x, y, side, landing, wx, wz } of st.impacts) {
                if (wx == null || wz == null) {
                    ray.set((x - 300) * unit, (400 - y) * unit, -1).applyQuaternion(lens.quaternion);
                    if (ray.y >= -.01) continue;
                    ray.multiplyScalar(-lens.position.y / ray.y).add(lens.position);
                } else {
                    // Above water, even half a unit of parallax can move
                    // the footprint several metres away from the pad.
                    ray.set(wx, 0, wz + D.z);
                }
                const zs = ray.z - D.z;
                if (Math.abs(ray.x - channel(zs)) > 51) continue;
                if (name === 'rise') riseStar(st, D, ray.x, ray.z);
                // xy lake coordinates, z birth time, w fairy takeoff flag.
                st.water.material.uniforms.uRipples.value[st.ripple++ % 8].set(ray.x, zs, D.f / 60, landing ? 0 : 1);
                // Lift a few droplets from the pad. They travel with the
                // water and fall back under gravity within half a second.
                if (!landing) for (let i = -2; i <= 2; i++) {
                    st.rise.add({ start: D.f, xs: ray.x, zs, drift: 4 * i + 2 * side,
                        height: 6 - 1.6 * Math.abs(i), size: 1.25, r: .52, g: .74, b: .88 });
                }
            }
            st.impacts.length = 0;
        }
        st.water.material.uniforms.uReflect.value = p.reflect;
        st.water.material.uniforms.uMoonAmt.value = p.moon;
        st.flies.material.uniforms.uAmount.value = p.flies;
        st.mist1.material.uniforms.uOpacity.value = 0.06 + 0.22 * p.mist;
        st.mist2.material.uniforms.uOpacity.value = 0.16 * p.mist;
        st.mist3.material.uniforms.uOpacity.value = Math.max(0, p.mist - 0.7) * 0.8;
        st.blooms.material.uniforms.uOpacity.value = .36 + D.pulse * .18;
        const z0 = D.z;
        st.rise.update((s) => {
            if (s.start !== undefined) {
                const t = (D.f - s.start) / 30;
                if (t >= 1) return false;
                s.z = s.zs + z0;
                s.x = s.xs + s.drift * t;
                s.y = .6 + 4 * s.height * t * (1 - t);
                s.a = .56 * Math.sin(Math.PI * t);
                return true;
            }
            s.vy = Math.min(s.vy + 0.01, 1.5);
            s.y += s.vy;
            s.z = s.zs + (z0 - s.z0);
            s.x = s.xs + Math.sin(D.f * 0.03 + s.ph) * 3;
            s.a = .48 * Math.min(1, (s.y - 0.5) / 5, (300 - s.y) / 140, (120 - s.z) / 45)
                * (0.76 + 0.24 * Math.sin(D.f * 0.085 + s.ph));
            return s.y < 300 && s.z < 120;
        });
    },

    onBeat(st, D, beat, down) {
        const p = D.cur.p;
        if (p.rise > 0.3) for (let i = 0; i < (down ? 10 : 4) * p.rise; i++) riseStar(st, D);
    },

    onEvent(st, D, e) {
        if (e.name === 'surface' || e.name === 'rise' && e.landing) st.impacts.push(e);
        else if (e.name === 'rise') for (let i = 0; i < e.n; i++) riseStar(st, D, e.x);
    }
};

const PAL = [[0.8, 0.92, 1], [1, 0.94, 0.72], [0.78, 0.84, 1], [1, 1, 1]];
function riseStar(st, D, xHint, depth) {
    const c = PAL[(Math.random() * PAL.length) | 0];
    const z = depth ?? -30 - Math.random() * 320;
    const x = depth != null ? xHint : (xHint ?? channel(z - D.z)) + (Math.random() - 0.5) * (xHint != null ? 60 : 86);
    st.rise.add({ xs: x, x, y: 0.5, zs: z, z, z0: D.z, vy: 0.2 + Math.random() * 0.6, size: 1.5 + Math.random() * 2.7, ph: Math.random() * 6, r: c[0], g: c[1], b: c[2], a: 1 });
}
