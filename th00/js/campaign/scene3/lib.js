// Shared building blocks for the three.js stage scenes of 「东方星蚀夜」.
// Everything here is stage-agnostic: textures, GLSL chunks, sky dome,
// scrolling heightfield terrain, instanced billboards, particles, mist,
// rim lighting, scroll-wrapping for instanced meshes and a tiny env map.

import * as THREE from '../../vendor/three/three.module.js';

export { THREE };

export const TEX_ROOT = 'assets/images/astral/textures/';

// ---------------------------------------------------------------------------
// Shared per-frame uniforms (one set per stage; engine updates them)
// ---------------------------------------------------------------------------
export function createUniforms() {
    return {
        uTime: { value: 0 },
        uScroll: { value: 0 },
        uPulse: { value: 0 },
        uMoonDir: { value: new THREE.Vector3(-0.3, 0.45, -1).normalize() },
        uMoonColor: { value: new THREE.Color(0.75, 0.85, 1.0) },
        uAmbient: { value: new THREE.Color(0.18, 0.22, 0.34) }
    };
}

// ---------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------
const texCache = new Map();
const loader = new THREE.TextureLoader();
const pending = new Set();

export function texturesReady() {
    return Promise.all(pending);
}

export function loadTex(file, { repeat = true, srgb = true, anisotropy = 4 } = {}) {
    const key = `${file}|${repeat}|${srgb}`;
    if (texCache.has(key)) return texCache.get(key);
    const url = file.includes('/') ? file : `${TEX_ROOT}${file}.png`;
    let t;
    const ready = new Promise((resolve) => {
        t = loader.load(url, resolve, undefined, () => {
            console.warn('[astral] Missing scene texture', url);
            resolve();
        });
    });
    pending.add(ready);
    ready.then(() => pending.delete(ready));
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisotropy;
    texCache.set(key, t);
    return t;
}

export function canvasTex(w, h, draw, { srgb = true, repeat = false } = {}) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
}

let glowT = null;
export function glowTex() {
    if (glowT) return glowT;
    glowT = canvasTex(128, 128, (g, s) => {
        const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        gr.addColorStop(0, 'rgba(255,255,255,1)');
        gr.addColorStop(0.2, 'rgba(255,255,255,0.6)');
        gr.addColorStop(0.5, 'rgba(255,255,255,0.15)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    });
    return glowT;
}

let sparkT = null;
export function sparkTex() {
    if (sparkT) return sparkT;
    sparkT = canvasTex(128, 128, (g) => {
        const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        gr.addColorStop(0, 'rgba(255,255,255,0.9)');
        gr.addColorStop(0.15, 'rgba(255,255,255,0.35)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
        g.fillStyle = '#fff';
        g.beginPath();
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            const r = i % 2 ? 5 : 62;
            g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
        }
        g.closePath(); g.fill();
    });
    return sparkT;
}

// Normal map from a colour texture's luminance (Sobel), for bricks / stone.
export function normalFromImage(file, strength = 2.5) {
    const out = new THREE.Texture();
    out.wrapS = out.wrapT = THREE.RepeatWrapping;
    const img = new Image();
    img.onload = () => {
        const w = img.width; const h = img.height;
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const src = g.getImageData(0, 0, w, h).data;
        const lum = new Float32Array(w * h);
        for (let i = 0; i < w * h; i++) lum[i] = (src[i * 4] * 0.3 + src[i * 4 + 1] * 0.59 + src[i * 4 + 2] * 0.11) / 255;
        const o = g.createImageData(w, h);
        const L = (x, y) => lum[((y + h) % h) * w + ((x + w) % w)];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const dx = (L(x + 1, y) - L(x - 1, y)) * strength;
            const dy = (L(x, y + 1) - L(x, y - 1)) * strength;
            const nz = 1 / Math.sqrt(dx * dx + dy * dy + 1);
            const k = (y * w + x) * 4;
            o.data[k] = (-dx * nz * 0.5 + 0.5) * 255;
            o.data[k + 1] = (dy * nz * 0.5 + 0.5) * 255;
            o.data[k + 2] = (nz * 0.5 + 0.5) * 255;
            o.data[k + 3] = 255;
        }
        g.putImageData(o, 0, 0);
        out.image = c;
        out.needsUpdate = true;
    };
    img.src = `${TEX_ROOT}${file}.png`;
    return out;
}

// ---------------------------------------------------------------------------
// GLSL chunks
// ---------------------------------------------------------------------------
export const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p){ float a=0.5; float s=0.0; for(int i=0;i<5;i++){ s+=a*snoise(p); p*=2.02; a*=0.5; } return s; }
float fbm3(vec3 p){ float a=0.5; float s=0.0; for(int i=0;i<3;i++){ s+=a*snoise(p); p*=2.03; a*=0.5; } return s; }
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*0.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
`;

// z-wrapping: keeps an endless row of objects within [near - period, near]
export const WRAP = /* glsl */`
uniform float uScroll; uniform float uPeriod; uniform float uNear; uniform float uScrollMul;
float wrapZ(float z){ return uNear - mod(uNear - (z + uScroll * uScrollMul), uPeriod); }
// Measure from the wrap seam, not the camera. Fog alone would still leave
// a solid silhouette in front of the sky on the very first frame.
float entry(float z){ return smoothstep(.01,.21,1.+(z-uNear)/uPeriod); }
`;

// ---------------------------------------------------------------------------
// Sky dome: painted panorama + procedural gradient, twinkling stars, moon halo
// ---------------------------------------------------------------------------
export function makeSky(U, {
    tex = null, top = 0x050a1c, horizon = 0x2a3a5c, texV = [0.0, 0.62], texStrength = 1,
    stars = 1, moon = 0, moonSize = 0.02, halo = 0.25, aurora = 0, auroraColors = null, radius = 1800
} = {}) {
    if (tex) tex.wrapT = THREE.ClampToEdgeWrapping;
    const mat = new THREE.ShaderMaterial({
        uniforms: {
            ...U,
            uTex: { value: tex || glowTex() },
            uHasTex: { value: tex ? 1 : 0 },
            uTexV: { value: new THREE.Vector2(...texV) },
            uTexStrength: { value: texStrength },
            uTop: { value: new THREE.Color(top) },
            uHorizon: { value: new THREE.Color(horizon) },
            uStars: { value: stars },
            uMoon: { value: moon },
            uMoonSize: { value: moonSize },
            uHalo: { value: halo },
            uAurora: { value: aurora },
            uAur1: { value: new THREE.Color(auroraColors?.[0] ?? 0xff6fb0) },
            uAur2: { value: new THREE.Color(auroraColors?.[1] ?? 0x5ff0ff) },
            uBright: { value: 1 }
        },
        vertexShader: /* glsl */`
            varying vec3 vDir;
            void main(){ vDir = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w*0.9999; }`,
        fragmentShader: /* glsl */`
            ${NOISE}
            uniform sampler2D uTex; uniform float uHasTex; uniform vec2 uTexV; uniform float uTexStrength;
            uniform vec3 uTop; uniform vec3 uHorizon; uniform float uStars; uniform float uTime;
            uniform vec3 uMoonDir; uniform vec3 uMoonColor; uniform float uMoon; uniform float uMoonSize; uniform float uHalo;
            uniform float uAurora; uniform vec3 uAur1; uniform vec3 uAur2; uniform float uBright; uniform float uPulse;
            varying vec3 vDir;
            void main(){
              vec3 d = normalize(vDir);
              float el = clamp(d.y, -0.2, 1.0);
              vec3 col = mix(uHorizon, uTop, pow(clamp(el*1.3,0.0,1.0), 0.6));
              if (uHasTex > 0.5) {
                float u = atan(d.x, -d.z) / 6.28318 + 0.5;
                // TextureLoader places the horizon at v=0. Stay inside the
                // vertical mip borders while wrapping the panorama horizontally.
                float v = clamp((el - uTexV.x) / (uTexV.y - uTexV.x), 0.004, 0.996);
                vec3 t = texture2D(uTex, vec2(u*2.0, v)).rgb;
                float k = smoothstep(uTexV.y + 0.15, uTexV.y - 0.05, el) * uTexStrength;
                col = mix(col, t, k);
              }
              // stars: hashed cells on the sphere, twinkling
              vec3 sp = d * 134.0;
              vec3 cell = floor(sp);
              float h = fract(sin(dot(cell, vec3(127.1,311.7,74.7)))*43758.5453);
              vec3 f = fract(sp) - 0.5;
              vec3 q = f + (vec3(h, fract(h*7.0), fract(h*13.0))-.5)*.49;
              float area = .013 + .12*dot(fwidth(sp), fwidth(sp));
              float star = exp(-dot(q,q)/area)*(.013/area)*step(.97,h);
              star *= .76 + .24*sin(uTime*(.8+h*1.6) + h*40.);
              col += vec3(0.9,0.95,1.0) * star * uStars * smoothstep(0.02, 0.25, el);
              // aurora ribbons
              if (uAurora > 0.0) {
                float a = atan(d.x, -d.z);
                float band = sin(a*3.0 + snoise(vec3(a*1.5, el*4.0, uTime*0.05))*2.0 + uTime*0.08);
                float y0 = 0.28 + 0.08*band;
                float r = exp(-pow((el - y0)*14.0, 2.0)) * (0.5 + 0.5*snoise(vec3(a*6.0, el*30.0, uTime*0.2)));
                vec3 ac = mix(uAur1, uAur2, 0.5 + 0.5*sin(a*2.0 + uTime*0.1));
                col += ac * r * uAurora * (0.8 + uPulse*0.4);
              }
              // moon halo + disc
              if (uMoon > 0.0) {
                float md = dot(d, normalize(uMoonDir));
                float ang = acos(clamp(md, -1.0, 1.0));
                col += uMoonColor * uHalo * uMoon * exp(-ang*6.0);
                col += uMoonColor * 0.25 * uMoon * exp(-ang*22.0);
                float disc = smoothstep(uMoonSize, uMoonSize*0.85, ang);
                float crater = 0.85 + 0.15*snoise(d*60.0);
                col = mix(col, vec3(1.0,0.98,0.94)*1.6*crater, disc*uMoon);
              }
              gl_FragColor = vec4(col*uBright, 1.0);
              #include <colorspace_fragment>
            }`,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), mat);
    mesh.renderOrder = -1000;
    mesh.frustumCulled = false;
    mesh.userData.followCamera = true;
    return mesh;
}

// ---------------------------------------------------------------------------
// Scrolling heightfield terrain. `height` is a GLSL body: float H(vec2 p) {...}
// where p is the world xz position in scroll space.
// ---------------------------------------------------------------------------
export function makeTerrain(U, {
    tex, texScale = 60, width = 1000, depth = 1200, segX = 160, segZ = 200, x = 0, zNear = 120, height,
    tint = 0xffffff, rim = 0x6688cc, rimStrength = 0.25, emissive = 0x000000, texScroll = 1, wet = 0, colorFn = ''
}) {
    const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    geo.translate(x, 0, zNear - depth / 2);
    const mat = new THREE.ShaderMaterial({
        uniforms: {
            ...U,
            ...THREE.UniformsLib.fog,
            uTex: { value: tex },
            uTexScale: { value: texScale },
            uTint: { value: new THREE.Color(tint) },
            uRim: { value: new THREE.Color(rim) },
            uRimStrength: { value: rimStrength },
            uEmissive: { value: new THREE.Color(emissive) },
            uTexScroll: { value: texScroll },
            uWet: { value: wet }
        },
        vertexShader: /* glsl */`
            ${NOISE}
            uniform float uScroll; uniform float uTime;
            ${height}
            varying vec2 vP; varying vec3 vN; varying float vH; varying vec3 vView;
            #include <fog_pars_vertex>
            void main(){
              vec3 pos = position;
              // Keep the samples attached to the terrain while scrolling.
              pos.z += mod(uScroll, ${(depth / segZ).toFixed(8)});
              vec2 p = vec2(pos.x, pos.z - uScroll);
              float h = H(p);
              float e = 1.5;
              vec3 n = normalize(vec3(H(p - vec2(e,0.0)) - H(p + vec2(e,0.0)), 2.0*e, H(p - vec2(0.0,e)) - H(p + vec2(0.0,e))));
              pos.y += h;
              vP = p; vN = n; vH = h;
              vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
              vView = -mvPosition.xyz;
              gl_Position = projectionMatrix * mvPosition;
              #include <fog_vertex>
            }`,
        fragmentShader: /* glsl */`
            ${NOISE}
            uniform sampler2D uTex; uniform float uTexScale; uniform vec3 uTint; uniform vec3 uRim; uniform float uRimStrength;
            uniform vec3 uMoonDir; uniform vec3 uMoonColor; uniform vec3 uAmbient; uniform vec3 uEmissive; uniform float uTexScroll;
            uniform float uWet; uniform float uTime; uniform float uPulse;
            varying vec2 vP; varying vec3 vN; varying float vH; varying vec3 vView;
            #include <fog_pars_fragment>
            void main(){
              vec2 uv = vP / uTexScale;
              vec3 tex = texture2D(uTex, uv).rgb;
              vec3 tex2 = texture2D(uTex, uv*0.37 + 0.13).rgb;
              vec3 base = mix(tex, tex2, 0.35) * uTint;
              ${colorFn}
              vec3 n = normalize(vN);
              vec3 L = normalize(uMoonDir);
              float diff = max(dot(n, L), 0.0);
              vec3 V = normalize((viewMatrix * vec4(0.0,0.0,0.0,1.0)).xyz + vView);
              vec3 col = base * (uAmbient + uMoonColor * diff * 0.9);
              float rim = pow(1.0 - max(dot(n, vec3(0.0,1.0,0.0)), 0.0), 2.0);
              col += uRim * rim * uRimStrength;
              col += uEmissive;
              gl_FragColor = vec4(col, 1.0);
              #include <colorspace_fragment>
              #include <fog_fragment>
            }`,
        fog: true
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return mesh;
}

// ---------------------------------------------------------------------------
// Instanced camera-facing upright billboards (trees, reeds, pillars, banners)
// items: [{ x, y, z, w, h, tint?, seed? }]
// ---------------------------------------------------------------------------
export function makeBillboards(U, {
    tex, items, period = 800, near = 120, scrollMul = 1, sway = 0, alphaTest = 0.4, bottomDark = 0.45,
    rimStrength = 0.35, tint = 0xffffff, additive = false, opacity = 1, faceCamera = 'upright', light = 1, depthWrite = true,
    defs = '', place = ''
}) {
    const base = new THREE.PlaneGeometry(1, 1);
    base.translate(0, 0.5, 0);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute('position', base.getAttribute('position'));
    geo.setAttribute('uv', base.getAttribute('uv'));
    const n = items.length;
    const off = new Float32Array(n * 3); const size = new Float32Array(n * 2); const col = new Float32Array(n * 3); const seed = new Float32Array(n);
    const c = new THREE.Color();
    items.forEach((it, i) => {
        off.set([it.x, it.y ?? 0, it.z], i * 3);
        size.set([it.w, it.h], i * 2);
        c.set(it.tint ?? 0xffffff);
        col.set([c.r, c.g, c.b], i * 3);
        seed[i] = it.seed ?? Math.random();
    });
    geo.setAttribute('iOffset', new THREE.InstancedBufferAttribute(off, 3));
    geo.setAttribute('iSize', new THREE.InstancedBufferAttribute(size, 2));
    geo.setAttribute('iTint', new THREE.InstancedBufferAttribute(col, 3));
    geo.setAttribute('iSeed', new THREE.InstancedBufferAttribute(seed, 1));
    geo.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
        uniforms: {
            ...U,
            ...THREE.UniformsLib.fog,
            uTex: { value: tex },
            uPeriod: { value: period }, uNear: { value: near }, uScrollMul: { value: scrollMul },
            uSway: { value: sway }, uAlphaTest: { value: alphaTest }, uBottomDark: { value: bottomDark },
            uRimStrength: { value: rimStrength }, uTint: { value: new THREE.Color(tint) }, uOpacity: { value: opacity },
            uSpherical: { value: faceCamera === 'sphere' ? 1 : 0 }, uLight: { value: light }
        },
        vertexShader: /* glsl */`
            ${WRAP}
            uniform float uTime; uniform float uSway; uniform float uSpherical;
            attribute vec3 iOffset; attribute vec2 iSize; attribute vec3 iTint; attribute float iSeed;
            varying vec2 vUv; varying vec3 vTint; varying float vSeed;
            ${NOISE}
            ${defs}
            #include <fog_pars_vertex>
            void main(){
              vec3 b = iOffset; b.z = wrapZ(b.z);
              vec2 sp = vec2(b.x, b.z - uScroll * uScrollMul);
              ${place}
              vec3 right = normalize(vec3(viewMatrix[0][0], uSpherical > 0.5 ? viewMatrix[1][0] : 0.0, viewMatrix[2][0]));
              vec3 up = uSpherical > 0.5 ? normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])) : vec3(0.0,1.0,0.0);
              float sw = uSway * position.y * position.y * (sin(uTime*1.3 + iSeed*6.28 + b.z*0.03) + 0.4*sin(uTime*2.7 + iSeed*17.0));
              vec3 wp = b + entry(b.z) * (right * (position.x * iSize.x + sw * iSize.y * 0.12) + up * (position.y * iSize.y));
              vUv = uv; vTint = iTint; vSeed = iSeed;
              vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
              gl_Position = projectionMatrix * mvPosition;
              #include <fog_vertex>
            }`,
        fragmentShader: /* glsl */`
            uniform sampler2D uTex; uniform float uAlphaTest; uniform float uBottomDark; uniform float uRimStrength;
            uniform vec3 uTint; uniform vec3 uMoonColor; uniform float uOpacity; uniform float uLight; uniform float uPulse;
            varying vec2 vUv; varying vec3 vTint; varying float vSeed;
            #include <fog_pars_fragment>
            void main(){
              vec4 t = texture2D(uTex, vUv);
              if (t.a < uAlphaTest) discard;
              vec3 col = t.rgb * vTint * uTint;
              col *= mix(1.0, mix(uBottomDark, 1.0, smoothstep(0.0, 0.7, vUv.y)), uLight);
              col += uMoonColor * smoothstep(0.55, 1.0, vUv.y) * uRimStrength * t.a * uLight;
              gl_FragColor = vec4(col, t.a * uOpacity);
              #include <colorspace_fragment>
              #include <fog_fragment>
            }`,
        fog: true,
        transparent: additive || opacity < 1,
        depthWrite: depthWrite && !additive,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return mesh;
}

// ---------------------------------------------------------------------------
// Drifting GPU particles (fireflies, motes, dust). All motion is in-shader.
// ---------------------------------------------------------------------------
export function makeMotes(U, {
    count = 200, area = [400, 120, 800], center = [0, 60, -300], period = 800, near = 120, scrollMul = 1,
    size = 4, colors = [0xffffff], tex = null, drift = [6, 4, 6], rise = 0, life = 12, twinkle = 1, opacity = 1,
    defs = '', place = ''
}) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3); const col = new Float32Array(count * 3); const ph = new Float32Array(count); const sz = new Float32Array(count);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
        pos.set([center[0] + (Math.random() - 0.5) * area[0], center[1] + (Math.random() - 0.5) * area[1], center[2] + (Math.random() - 0.5) * area[2]], i * 3);
        c.set(colors[i % colors.length]);
        col.set([c.r, c.g, c.b], i * 3);
        ph[i] = Math.random();
        sz[i] = size * (0.5 + Math.random());
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    const mat = new THREE.ShaderMaterial({
        uniforms: {
            ...U, uTex: { value: tex || glowTex() }, uPeriod: { value: period }, uNear: { value: near }, uScrollMul: { value: scrollMul },
            uDrift: { value: new THREE.Vector3(...drift) }, uRise: { value: rise }, uLife: { value: life }, uTwinkle: { value: twinkle },
            uOpacity: { value: opacity }, uScale: { value: 600 }, uAmount: { value: 1 }
        },
        vertexShader: /* glsl */`
            ${WRAP}
            uniform float uTime; uniform vec3 uDrift; uniform float uRise; uniform float uLife; uniform float uScale; uniform float uTwinkle; uniform float uAmount;
            attribute vec3 aColor; attribute float aPhase; attribute float aSize;
            varying vec3 vColor; varying float vAlpha;
            ${NOISE}
            ${defs}
            void main(){
              vec3 p = position;
              float t = uTime + aPhase * 100.0;
              p += vec3(sin(t*0.31+aPhase*9.0), sin(t*0.47+aPhase*5.0), cos(t*0.23+aPhase*7.0)) * uDrift;
              float lt = fract(uTime / uLife + aPhase);
              p.y += uRise * lt * uLife;
              p.z = wrapZ(p.z);
              float fade = entry(p.z) * (1.-smoothstep(uNear-.05*uPeriod,uNear,p.z));
              vec2 sp = vec2(p.x, p.z - uScroll * uScrollMul);
              ${place}
              vec4 mv = viewMatrix * vec4(p, 1.0);
              gl_Position = projectionMatrix * mv;
              float tw = mix(1.0, 0.5 + 0.5*sin(t*3.0 + aPhase*30.0), uTwinkle);
              if (uRise > 0.) fade *= smoothstep(0.,.1,lt)*(1.-smoothstep(.7,1.,lt));
              fade *= smoothstep(18.,76.,-mv.z);
              vAlpha = tw * fade * smoothstep(0.,.07,uAmount-.93*aPhase);
              vColor = aColor;
              gl_PointSize = clamp(aSize * uScale / max(1.,-mv.z) * (.7 + .3*tw),1.,48.);
            }`,
        fragmentShader: /* glsl */`
            uniform sampler2D uTex; uniform float uOpacity;
            varying vec3 vColor; varying float vAlpha;
            void main(){
              vec4 t = texture2D(uTex, gl_PointCoord);
              gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha * uOpacity);
              #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return pts;
}

// CPU-driven particle pool for event bursts (rising stars, debris, lanterns).
export class ParticlePool {
    constructor(max, { tex = null, additive = true, scale = 600 } = {}) {
        this.max = max;
        this.list = [];
        const geo = new THREE.BufferGeometry();
        this.pos = new Float32Array(max * 3);
        this.col = new Float32Array(max * 4);
        this.sz = new Float32Array(max);
        geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
        geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
        geo.setAttribute('aSize', new THREE.BufferAttribute(this.sz, 1).setUsage(THREE.DynamicDrawUsage));
        geo.setDrawRange(0, 0);
        this.geo = geo;
        const mat = new THREE.ShaderMaterial({
            uniforms: { uTex: { value: tex || sparkTex() }, uScale: { value: scale } },
            vertexShader: /* glsl */`
                uniform float uScale; attribute vec4 aColor; attribute float aSize; varying vec4 vColor;
                void main(){
                  vec4 mv = modelViewMatrix * vec4(position,1.);
                  gl_Position = projectionMatrix*mv;
                  gl_PointSize = clamp(aSize*uScale/max(1.,-mv.z),1.,58.);
                  vColor = aColor;
                  vColor.a *= smoothstep(20.,79.,-mv.z);
                }`,
            fragmentShader: /* glsl */`
                uniform sampler2D uTex; varying vec4 vColor;
                void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(vColor.rgb*t.rgb, t.a*vColor.a);
                #include <colorspace_fragment>
                }`,
            transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
        });
        this.points = new THREE.Points(geo, mat);
        this.points.frustumCulled = false;
    }

    add(p) { if (this.list.length < this.max) this.list.push(p); }

    // fn(p) mutates p (x,y,z,size,r,g,b,a) and returns false to kill it
    update(fn) {
        let w = 0;
        for (const p of this.list) {
            if (fn(p) === false) continue;
            this.list[w] = p;
            this.pos[w * 3] = p.x; this.pos[w * 3 + 1] = p.y; this.pos[w * 3 + 2] = p.z;
            this.col[w * 4] = p.r ?? 1; this.col[w * 4 + 1] = p.g ?? 1; this.col[w * 4 + 2] = p.b ?? 1; this.col[w * 4 + 3] = p.a ?? 1;
            this.sz[w] = p.size ?? 4;
            w++;
        }
        this.list.length = w;
        this.geo.setDrawRange(0, w);
        for (const k of ['position', 'aColor', 'aSize']) this.geo.getAttribute(k).needsUpdate = true;
    }
}

// ---------------------------------------------------------------------------
// Volumetric-looking mist layer (fbm alpha) on a horizontal plane
// ---------------------------------------------------------------------------
export function makeMist(U, { y = 10, width = 2400, depth = 2400, zNear = 150, color = 0xc8d8ff, opacity = 0.45, scale = 0.006, speed = 0.02, scrollMul = 1.1, soft = 30, far = [700, 1150] } = {}) {
    const geo = new THREE.PlaneGeometry(width, depth, 1, 1);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, y, zNear - depth / 2);
    const mat = new THREE.ShaderMaterial({
        uniforms: { ...U, ...THREE.UniformsLib.fog, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uScale: { value: scale }, uSpeed: { value: speed }, uScrollMul: { value: scrollMul }, uFar: { value: new THREE.Vector2(far[0], far[1]) } },
        vertexShader: /* glsl */`
            varying vec3 vW; varying float vDist;
            #include <fog_pars_vertex>
            void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vec4 mvPosition = viewMatrix*w; vDist = -mvPosition.z; gl_Position = projectionMatrix*mvPosition;
            #include <fog_vertex>
            }`,
        fragmentShader: /* glsl */`
            ${NOISE}
            uniform vec3 uColor; uniform float uOpacity; uniform float uScale; uniform float uSpeed; uniform float uTime; uniform float uScroll; uniform float uScrollMul; uniform vec3 uMoonColor; uniform vec2 uFar;
            varying vec3 vW; varying float vDist;
            #include <fog_pars_fragment>
            void main(){
              vec2 p = vec2(vW.x, vW.z - uScroll*uScrollMul) * uScale;
              float n = fbm(vec3(p, uTime*uSpeed));
              n = smoothstep(-0.25, 0.65, n + 0.15*fbm3(vec3(p*3.1, uTime*uSpeed*2.0)));
              float a = n * uOpacity * smoothstep(5.0, 60.0, vDist) * (1.-smoothstep(uFar.x, uFar.y, vDist));
              a *= smoothstep(0.,6.,abs(cameraPosition.y-vW.y));
              gl_FragColor = vec4(uColor * (0.75 + 0.35*n), a);
              #include <colorspace_fragment>
              #include <fog_fragment>
            }`,
        transparent: true, depthWrite: false, fog: true
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return mesh;
}

// ---------------------------------------------------------------------------
// Material patches for standard (lit) materials
// ---------------------------------------------------------------------------
// Fresnel rim glow.
export function addRim(material, color = 0x88aaff, power = 3, strength = 0.6) {
    const prev = material.onBeforeCompile;
    material.onBeforeCompile = (sh, r) => {
        prev?.(sh, r);
        sh.uniforms.uRimColor = { value: new THREE.Color(color) };
        sh.uniforms.uRimPow = { value: power };
        sh.uniforms.uRimStr = { value: strength };
        material.userData.rim = sh.uniforms;
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor; uniform float uRimPow; uniform float uRimStr;')
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                { float rimF = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), uRimPow); totalEmissiveRadiance += uRimColor * rimF * uRimStr; }`);
    };
    material.needsUpdate = true;
    return material;
}

// Endless z-wrapping for InstancedMesh with any built-in material.
export function wrapInstances(material, U, { period = 800, near = 120, scrollMul = 1, bob = 0 } = {}) {
    const prev = material.onBeforeCompile;
    material.onBeforeCompile = (sh, r) => {
        prev?.(sh, r);
        sh.uniforms.uScroll = U.uScroll;
        sh.uniforms.uTime = U.uTime;
        sh.uniforms.uPeriod = { value: period };
        sh.uniforms.uNear = { value: near };
        sh.uniforms.uScrollMul = { value: scrollMul };
        sh.uniforms.uBob = { value: bob };
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>\n${WRAP}\nuniform float uTime; uniform float uBob;`)
            .replace('#include <project_vertex>', `
                vec4 mvPosition = vec4( transformed, 1.0 );
                #ifdef USE_INSTANCING
                  mvPosition = instanceMatrix * mvPosition;
                  float baseZ = instanceMatrix[3].z;
                  mvPosition.z += wrapZ(baseZ) - baseZ;
                  mvPosition.y += uBob * sin(uTime*1.1 + instanceMatrix[3].x*0.05 + baseZ*0.03);
                #endif
                mvPosition = modelViewMatrix * mvPosition;
                gl_Position = projectionMatrix * mvPosition;`);
    };
    material.needsUpdate = true;
    return material;
}

// Small procedural environment map for metals (gold rings, gears, brass).
let envCache = null;
export function makeEnv(renderer, { top = 0x223355, bottom = 0x05060c, lights = [[0xfff2d0, 3, [0.5, 0.8, -0.4]], [0x88aaff, 1.5, [-0.7, 0.3, 0.5]]] } = {}) {
    if (envCache) return envCache;
    const scene = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
        uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(bottom) } },
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 a; uniform vec3 b; varying vec3 vP; void main(){ gl_FragColor = vec4(mix(b, a, smoothstep(-4.0, 6.0, vP.y)), 1.0); }',
        side: THREE.BackSide
    }));
    scene.add(sky);
    for (const [c, s, d] of lights) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(s), side: THREE.DoubleSide }));
        m.position.set(d[0] * 8, d[1] * 8, d[2] * 8);
        m.lookAt(0, 0, 0);
        scene.add(m);
    }
    const pm = new THREE.PMREMGenerator(renderer);
    envCache = pm.fromScene(scene, 0.02).texture;
    pm.dispose();
    return envCache;
}

// Glow sprite (additive) helper.
export function glowSprite(color = 0xffffff, size = 40, opacity = 1, tex = null) {
    const m = new THREE.SpriteMaterial({ map: tex || glowTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
    const s = new THREE.Sprite(m);
    s.scale.set(size, size, 1);
    return s;
}

export function rand(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ---------------------------------------------------------------------------
// Flat instanced decals lying on a horizontal plane (lily pads, petals, tiles)
// items: [{ x, z, s, rot, seed }]
// ---------------------------------------------------------------------------
export function makeDecals(U, { tex, items, y = 0.4, period = 800, near = 120, scrollMul = 1, alphaTest = 0.35, tint = 0xffffff, bob = 0.3, defs = '', place = '', lit = 1 }) {
    const base = new THREE.PlaneGeometry(1, 1);
    base.rotateX(-Math.PI / 2);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute('position', base.getAttribute('position'));
    geo.setAttribute('uv', base.getAttribute('uv'));
    const n = items.length;
    const a = new Float32Array(n * 4);
    items.forEach((it, i) => a.set([it.x, it.z, it.s, it.rot ?? 0], i * 4));
    geo.setAttribute('iData', new THREE.InstancedBufferAttribute(a, 4));
    geo.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
        uniforms: { ...U, ...THREE.UniformsLib.fog, uTex: { value: tex }, uPeriod: { value: period }, uNear: { value: near }, uScrollMul: { value: scrollMul },
            uY: { value: y }, uAlphaTest: { value: alphaTest }, uTint: { value: new THREE.Color(tint) }, uBob: { value: bob }, uLit: { value: lit } },
        vertexShader: /* glsl */`
            ${WRAP}
            uniform float uTime; uniform float uY; uniform float uBob;
            attribute vec4 iData;
            varying vec2 vUv; varying float vSeed;
            ${NOISE}
            ${defs}
            #include <fog_pars_vertex>
            void main(){
              vec3 b = vec3(iData.x, uY, wrapZ(iData.y));
              vec2 sp = vec2(b.x, b.z - uScroll * uScrollMul);
              ${place}
              float c = cos(iData.w + uTime*0.05), s = sin(iData.w + uTime*0.05);
              vec3 lp = position * (iData.z * entry(b.z));
              vec3 wp = b + vec3(lp.x*c - lp.z*s, 0.0, lp.x*s + lp.z*c);
              wp.y += uBob * sin(uTime*1.2 + iData.x*0.1 + iData.y*0.07);
              vUv = uv; vSeed = fract(iData.x*0.123 + iData.y*0.0371);
              vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
              gl_Position = projectionMatrix * mvPosition;
              #include <fog_vertex>
            }`,
        fragmentShader: /* glsl */`
            uniform sampler2D uTex; uniform float uAlphaTest; uniform vec3 uTint; uniform vec3 uMoonColor; uniform vec3 uAmbient; uniform float uLit;
            varying vec2 vUv; varying float vSeed;
            #include <fog_pars_fragment>
            void main(){
              vec4 t = texture2D(uTex, vUv);
              if (t.a < uAlphaTest) discard;
              vec3 col = t.rgb * uTint * mix(vec3(1.0), uAmbient*2.2 + uMoonColor*0.5, uLit);
              gl_FragColor = vec4(col, 1.0);
              #include <colorspace_fragment>
              #include <fog_fragment>
            }`,
        fog: true
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return mesh;
}

// ---------------------------------------------------------------------------
// Distant panorama band (hills, forest line) — infinitely far, follows camera
// ---------------------------------------------------------------------------
export function makeFarBand(U, { tex, radius = 1200, height = 200, y = -50, repeats = 3, tint = 0xffffff, fogMix = 0.35, fogColor = 0x2a3a5c, renderOrder = -900 }) {
    // At grazing angles a repeating vertical mip samples opaque pixels from
    // the bottom along the transparent top and draws a hairline across the sky.
    tex.wrapT = THREE.ClampToEdgeWrapping;
    const geo = new THREE.CylinderGeometry(radius, radius, height, 96, 1, true);
    geo.translate(0, y + height / 2, 0);
    const mat = new THREE.ShaderMaterial({
        uniforms: { ...U, uTex: { value: tex }, uRepeats: { value: repeats }, uTint: { value: new THREE.Color(tint) }, uFogMix: { value: fogMix }, uFogColor: { value: new THREE.Color(fogColor) } },
        vertexShader: `varying vec2 vUv;
            void main(){
              vUv = uv;
              // Follow horizontal travel, but keep the foothills below the waterline.
              vec3 world = position + vec3(cameraPosition.x, 0.0, cameraPosition.z);
              gl_Position = projectionMatrix * viewMatrix * vec4(world,1.0);
              gl_Position.z = gl_Position.w * 0.9998;
            }`,
        fragmentShader: /* glsl */`
            uniform sampler2D uTex; uniform float uRepeats; uniform vec3 uTint; uniform float uFogMix; uniform vec3 uFogColor;
            varying vec2 vUv;
            void main(){
              vec4 t = texture2D(uTex, vec2(vUv.x * uRepeats, vUv.y));
              float haze = mix(1.0, uFogMix, smoothstep(0.18, 0.87, vUv.y));
              vec3 col = mix(t.rgb * uTint, uFogColor, haze);
              gl_FragColor = vec4(col, t.a);
              #include <colorspace_fragment>
            }`,
        // Transparent passes run after the opaque lake and cutout plants.
        // Test the panorama at the far plane even when renderOrder is negative.
        side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: true
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = renderOrder;
    if (fogColor.isColor) mat.uniforms.uFogColor.value = fogColor;
    mesh.frustumCulled = false;
    return mesh;
}
