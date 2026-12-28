// The SVG and three bevelled rings share a transparent viewport behind
// the boss. Keep their depth buffer separate from sprites and bullets.
import * as THREE from '../vendor/three/three.module.js';

const SIZE = 256;
const RESOLUTION = 320;
const CELL = 512;
const DISTANCE = 640;
// The main strokes occupy only a fraction of the material's alpha range.
// Leave some headroom for pinpoints of light while keeping the same overall
// transparency as the unlit SVG.
const LIT_OPACITY = .71;
// Atlas column, row, ring colour and initial tilt.
const designs = {
    ruri:   [0, 0, '#81ddff', .27],
    ruriko: [1, 0, '#df99ff', 1.03],
    souma:  [2, 0, '#ffb352', 2.44],
    akane:  [0, 1, '#ff6878', 3.28],
    yura:   [1, 1, '#bb80ff', 4.65],
    sorane: [2, 1, '#ffd072', 5.41]
};
let atlas;
let instrument;

// All three rings share the seal's depth buffer. Use hard creases between
// the face, chamfer and side of each band so only one lip catches the light.
function band(radius, halfWidth, halfDepth, bevel) {
    const l = radius - halfWidth, r = radius + halfWidth, z = halfDepth, b = bevel;
    const profile = [
        [l, z-b], [l,-z+b], [l+b,-z], [r-b,-z], [r,-z+b],
        [r,z-b], [r-b,z], [l+b,z], [l,z-b]
    ];
    const pts = [];
    for (let i = 1; i < profile.length; i++) {
        pts.push(new THREE.Vector2(...profile[i-1]), new THREE.Vector2(...profile[i]));
    }
    const geometry = new THREE.LatheGeometry(pts, 144).rotateX(Math.PI / 2);
    geometry.computeVertexNormals();
    return geometry;
}

const vertexShader = `
    varying vec3 p, n;
    varying float z;
    varying vec2 xy;
    void main() {
        n = normalMatrix * normal;
        p = (modelViewMatrix * vec4(position,1.)).xyz;
        xy = position.xy;
        z = position.z;
        gl_Position = projectionMatrix * vec4(p,1.);
    }`;

// Light stays in view space as the seal turns. The dull side is oxblood,
// the narrow moving highlight takes on the colour of the boss.
const light = `
    varying vec3 p, n;
    varying vec2 xy;
    uniform vec3 tint;
    uniform float travel, release;
    const vec3 red = vec3(.99,.12,.25);
    const vec3 pale = vec3(1.,.94,.83);
    float sweep() {
        vec2 d = p.xy / max(length(p.xy),1.);
        float key = dot(d,vec2(cos(travel),sin(travel)));
        float fill = dot(d,vec2(.76,-.65));
        return pow(abs(key),21.) + .3*pow(max(0.,fill),18.);
    }`;

const faceShader = light + `
    uniform sampler2D atlas;
    uniform vec2 tile;
    void main() {
        vec2 uv = (tile + xy / ${SIZE.toFixed(1)} + .5) / vec2(3.,2.);
        vec2 offset = (dFdy(uv) - dFdx(uv)) * 2.5;
        vec4 ink = texture2D(atlas,uv);
        float shade = texture2D(atlas,uv + offset).g;
        float mark = smoothstep(.16,.68,ink.g);
        float r = length(xy);
        float lit = sweep();
        float front = smoothstep(-42.,45.,p.z+cameraPosition.z);
        float rim = smoothstep(84.,97.,r);
        float pool = lit * (1.-smoothstep(2.,16.,abs(r-94.)));
        float hot = mark * (.13+.2*front+.55*lit+.24*release);
        vec3 col = mix(ink.rgb, pale, min(.84,hot*.64));
        col += pool * (red*.6 + tint*.25);
        float shadow = shade * (1.-mark);
        col = mix(col, vec3(.15,.015,.15), shadow*.8);
        float a = ink.a*(.38+.14*front+.31*hot+.26*rim*lit);
        a = max(a, .22*shadow) + .18*pool;
        gl_FragColor = vec4(col, min(1.,a));
    }`;

const bandShader = light + `
    varying float z;
    uniform vec3 section; // radius, half-width, half-depth
    void main() {
        vec3 normal = normalize(n);
        vec3 sun = normalize(vec3(-.54,.72,.68));
        float diffuse = max(0.,dot(normal,sun));
        float spec = pow(max(0.,dot(normal,normalize(sun-normalize(p)))),16.);
        float front = smoothstep(-85.,75.,p.z+cameraPosition.z);
        float lit = sweep();
        float orbit = step(100.,section.x);
        float shoulder = abs(length(xy)-section.x)/section.y;
        float bevel = smoothstep(.28,.92,shoulder);
        float wall = 1.-smoothstep(.37,1.,abs(z)/section.z);
        float ridge = bevel * (1.-.66*wall);
        float polish = .48*spec + lit*(.36+.32*release);
        vec3 base = mix(red,tint,.24+.34*orbit);
        vec3 body = mix(vec3(.25,.02,.14),base,.26+.5*diffuse+.22*front);
        vec3 lip = mix(base,pale,.28+.56*diffuse+.39*lit);
        vec3 metal = mix(body,lip,ridge) * (1.-.36*wall);
        metal += (tint*.34+pale*.66) * polish * (.26+.65*ridge);
        float a = mix(.46,.13+.34*front,orbit) + .18*ridge + .29*polish;
        a *= smoothstep(25.,69.,length(p.xy));
        gl_FragColor = vec4(metal, min(1.,a));
    }`;

// Resolve the bevels at twice display resolution. Only the small bright
// cuts feed this soft halo, leaving the central opening transparent.
function resolvePass(target) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms: { source: {value: target.texture} },
        depthTest: false, depthWrite: false, blending: THREE.NoBlending,
        vertexShader: `
            varying vec2 tc;
            void main() {
                tc = uv;
                gl_Position = vec4(position.xy,0.,1.);
            }`,
        fragmentShader: `
            varying vec2 tc;
            uniform sampler2D source;
            vec3 glint(vec2 uv) {
                vec3 rgb = texture2D(source,uv).rgb;
                return rgb * smoothstep(.34,.81,max(rgb.r,rgb.b));
            }
            void main() {
                vec4 base = texture2D(source,tc);
                vec2 stepSize = 1. / vec2(textureSize(source,0));
                vec3 bloom = vec3(0.);
                for(int i=0; i<8; ++i) {
                    float angle = float(i) * .785398;
                    vec2 d = vec2(cos(angle),sin(angle)) * stepSize;
                    bloom += glint(tc + d * 2.8);
                    bloom += glint(tc + vec2(d.x-d.y,d.x+d.y) * 4.8) * .52;
                }
                bloom *= vec3(.065,.037,.045);
                float air = max(bloom.r,max(bloom.g,bloom.b));
                gl_FragColor = vec4(base.rgb + bloom, min(1.,base.a + air));
            }`
    }));
    mesh.frustumCulled = false;
    return mesh;
}

function build(image) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2', {alpha: true});
    if (!context) return null;
    const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true });
    renderer.setSize(RESOLUTION, RESOLUTION, false);
    const target = new THREE.WebGLRenderTarget(RESOLUTION * 2, RESOLUTION * 2, {samples: 4});
    const resolve = resolvePass(target);
    const camera = new THREE.PerspectiveCamera(360 / Math.PI * Math.atan(SIZE / (2 * DISTANCE)), 1, 200, 980);
    camera.position.z = DISTANCE;
    const scene = new THREE.Scene();
    const texture = new THREE.Texture(image);
    texture.needsUpdate = true;
    const uniforms = {
        tint: {value: new THREE.Color()}, travel: {value: 0}, release: {value: 0},
        atlas: {value: texture}, tile: {value: new THREE.Vector2()}
    };

    function part(section) {
        const geometry = section ? band(...section) : new THREE.PlaneGeometry(SIZE, SIZE);
        const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
            uniforms: section ? {...uniforms, section: {value: new THREE.Vector3().fromArray(section)}} : uniforms,
            vertexShader,
            fragmentShader: section ? bandShader : faceShader,
            transparent: true,
            depthWrite: !!section
        }));
        // The SVG veils the rear arcs. The front arcs already have depth
        // and mask the star where the metal crosses over the seal.
        mesh.renderOrder = section ? 0 : 1;
        scene.add(mesh);
        return mesh;
    }
    const face = part();
    const rim = part([96.8, 1.62, 2.45, .62]);
    const axisA = part([102, 1.23, 1.88, .45]);
    const axisB = part([109, .78, 1.38, .32]);
    return { canvas, renderer, camera, scene, target, resolve, face, rim, axisA, axisB, uniforms };
}

// Compile once at the loading screen, ahead of the first boss entrance.
export function prepareSeals(image) {
    if (atlas) return;
    atlas = image;
    instrument = build(image);
    if (instrument) project(designs.ruri, 0, 0, 0);
}

function project(design, frame, spell, release) {
    const {canvas, renderer, camera, scene, target, resolve, face, rim, axisA, axisB, uniforms} = instrument;
    const [col, row, tint, angle] = design;
    uniforms.tile.value.set(col, 1 - row);
    uniforms.tint.value.setStyle(tint, THREE.LinearSRGBColorSpace);
    uniforms.release.value = release;
    const t = frame / 60;
    uniforms.travel.value = t * .67 + angle + release * .085;

    face.rotation.set(.36 * Math.cos(.58 * t + angle), .48 * Math.sin(.71 * t + .4 + angle), angle - .26 * t, 'YXZ');
    rim.quaternion.copy(face.quaternion);
    axisA.rotation.set(.92 + .34 * Math.sin(.73 * t + angle), .32 * Math.sin(.47 * t), .41 * t + angle, 'ZXY');
    axisB.rotation.set(-.76 - .16 * spell + .28 * Math.cos(.56 * t), .36 * Math.cos(.65 * t + angle), 2.35 - angle - .30 * t, 'ZXY');
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(resolve, camera);
    return canvas;
}

const ease = t => t * t * (3 - 2 * t);

export function renderSeal(g, b, frame, beat, release) {
    const design = designs[b.id];
    if (!design || !atlas) return;
    const spell = b.phase?.kind === 'spell'
        ? ease(Math.min(1, b.phaseT / 42, b.gap ? b.gap / 42 : 1)) : 0;
    const size = SIZE * (.83 + .18 * spell + .006 * beat + .012 * release);
    g.save();
    g.imageSmoothingEnabled = true;
    g.globalAlpha *= b.circleAlpha * (.29 + .14 * spell + .016 * beat + .045 * release);
    g.translate(b.x, b.y);
    if (instrument && !instrument.renderer.getContext().isContextLost()) {
        g.globalAlpha /= LIT_OPACITY;
        g.drawImage(project(design, frame, spell, release), -size / 2, -size / 2, size, size);
    } else {
        // Keep the SVG and its spin when the browser has no spare WebGL context.
        g.rotate(.26 * frame / 60 - design[3]);
        g.drawImage(atlas, design[0] * CELL, design[1] * CELL, CELL, CELL, -size / 2, -size / 2, size, size);
    }
    g.restore();
}
