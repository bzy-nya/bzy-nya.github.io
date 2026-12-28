// The flooded grove. Each tree, including its ornaments and vines, has one
// scrolling anchor. The geometry is built once, then deformed in the shaders.
import { THREE, WRAP, canvasTex, loadTex, rand } from '../lib.js';

const TAU = Math.PI * 2;
const V = THREE.Vector3;
export const channel = (z) => 18 * Math.sin(z * 0.006) + 10 * Math.cos(z * 0.011);
export const light = /* glsl */ `
    uniform vec3 uMist;
    uniform vec2 uRange;
    uniform float uOpen, uSplit, uLight;
    float channel(float z) { return 18.*sin(.006*z) + 10.*cos(.011*z); }
    vec3 spectrum(float q) {
        return .035+.965*pow(.5+.5*cos(vec3(.0,4.18879,2.0944)+q*5.2),vec3(2.));
    }
    // At the recycle seam even the tallest silhouette must be exactly
    // the same colour as the sky in that direction, including in the pool.
    uniform sampler2D uSky,uTrees;
    vec3 clearing(vec3 ray) {
        float y=max(.0,ray.y);
        float x=atan(ray.x,-ray.z);
        vec3 night=texture2D(uSky,vec2(.5+.39*x,min(.99,.035+y*1.22))).rgb;
        vec3 c=mix(uMist,night, smoothstep(.04,.54,y));
        vec4 trees=texture2D(uTrees,vec2(.65*x+.5,clamp(.05+y*3.,.01,.99)));
        c=mix(c,mix(trees.rgb,uMist,.57),trees.a*smoothstep(-.02,.08,y)*(1.-smoothstep(.24,.31,y)));
        float beam=length(vec2(x-.095,y-.37));
        c+=vec3(.29,.57,.45)*exp(-6.3*beam)*(.61+uLight*.49);
        c+=vec3(.92,.77,.39)*exp(-29.*beam)*uLight*(1.-.69*uOpen);
        float arc=length(vec2(x*.85,y+.13));
        c+=spectrum(clamp((arc-.52)/.13,0.,1.))*exp(-19.*abs(arc-.59))*(.037+.39*uOpen+.17*uSplit);
        return c+vec3(.08,.14,.21)*exp(-3.*abs(arc-.59))*uOpen;
    }
    vec3 veil(vec3 c,vec3 p) {
        float d=length(cameraPosition-p);
        float fog=smoothstep(uRange.x,uRange.y,d);
        fog+=.34*(1.-fog)*exp(-.027*max(0.,p.y))*smoothstep(42.,480.,d);
        vec3 air=uMist;
        if(d>uRange.y*.57) air=mix(air,clearing(normalize(p-cameraPosition)),smoothstep(.57,1.,d/uRange.y));
        return mix(c,air,fog);
    }
`;

// One indexed batch per material. The wood follows a varying cross-section
// along the parallel transported frame of each branch.
function batch() {
    const xyz = [],
        normal = [],
        uv = [],
        anchor = [],
        kind = [],
        indices = [],
        socket = [];
    let pivot;
    function vertex(p, n, s, t, type, z) {
        xyz.push(p.x, p.y, p.z);
        normal.push(n.x, n.y, n.z);
        uv.push(s, t);
        anchor.push(z);
        kind.push(type);
        socket.push(pivot?.x ?? p.x, pivot?.y ?? p.y);
    }
    function join(i, w) {
        indices.push(i, i + 1, i + w, i + 1, i + w + 1, i + w);
    }
    function tube(z, type, points, steps, sides) {
        const path = new THREE.CatmullRomCurve3(points.map(([x, y, d]) => new V(x, y, d)));
        const frame = path.computeFrenetFrames(steps, false);
        const length = path.getLength();
        const p = new V(),
            n = new V(),
            q = new V();
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            path.getPointAt(t, p);
            const d = t * (points.length - 1);
            const k = Math.min(points.length - 2, Math.floor(d));
            const radius = THREE.MathUtils.lerp(points[k][3], points[k + 1][3], d - k);
            for (let j = 0; j <= sides; j++) {
                const angle = (TAU * j) / sides;
                n.copy(frame.normals[i]).multiplyScalar(Math.cos(angle)).addScaledVector(frame.binormals[i], Math.sin(angle));
                const flute = type === 0 ? 1 + 0.115 * Math.sin(5 * angle + t * 5) + 0.095 * Math.cos(3 * angle - t * 8) : 1;
                q.copy(p).addScaledVector(n, radius * flute);
                if (i < steps && j < sides) join(kind.length, sides + 1);
                vertex(q, n, j / sides, t * length, type, z);
            }
        }
    }
    function card(z, type, x, y, d, w, h, angle = 0, tilt = 0) {
        const grid = type === 1 ? 4 : 1;
        const n = new V(Math.sin(angle), 0, Math.cos(angle));
        for (let i = 0; i <= grid; i++)
            for (let j = 0; j < 2; j++) {
                const t = i / grid;
                const a = (j - 0.5) * w + tilt * (1 - t) * h;
                const p = new V(x + a * Math.cos(angle), y + t * h, d - a * Math.sin(angle));
                if (i < grid && !j) join(kind.length, 2);
                vertex(p, n, j, t, type, z);
            }
    }
    // Stone lanterns at the water's edge. Each profile is revolved along
    // the vertical axis, with individual corners lifting the tiled eaves.
    function lantern(z, x, scale) {
        const n = new V();
        function lathe(type, profile, sides) {
            for (let i = 0; i < profile.length; i++) {
                const [r, h, flare = 0] = profile[i];
                const [r0, h0] = profile[Math.max(0, i - 1)],
                    [r1, h1] = profile[Math.min(profile.length - 1, i + 1)];
                for (let j = 0; j <= sides; j++) {
                    const a = TAU * (j / sides + 0.0625);
                    n.set(Math.cos(a) * (h1 - h0), r0 - r1, Math.sin(a) * (h1 - h0)).normalize();
                    const p = new V(x + Math.cos(a) * r * scale, (h + flare * (j % 2)) * scale, z + Math.sin(a) * r * scale);
                    if (i + 1 < profile.length && j < sides) join(kind.length, sides + 1);
                    vertex(p, n, j / sides, h, type, z);
                }
            }
        }
        lathe(
            3,
            [
                [11, -5],
                [11, 2],
                [8, 4],
                [8, 6],
                [4, 7],
                [3, 15],
                [9, 17],
                [9, 19],
                [6, 20]
            ],
            8
        );
        lathe(
            4,
            [
                [6, 20],
                [6, 29]
            ],
            8
        );
        lathe(
            3,
            [
                [6, 29],
                [13, 30, 1],
                [13, 31, 2],
                [7, 32],
                [3, 35],
                [1, 36]
            ],
            8
        );
        lathe(
            1,
            [
                [1, 35],
                [3, 36],
                [1.5, 37],
                [2.5, 39],
                [0, 42]
            ],
            8
        );
    }
    function geometry() {
        const g = new THREE.BufferGeometry();
        for (const [name, v, k] of [
            ['position', xyz, 3],
            ['normal', normal, 3],
            ['uv', uv, 2],
            ['kind', kind, 1],
            ['anchor', anchor, 1],
            ['socket', socket, 2]
        ]) {
            g.setAttribute(name, new THREE.Float32BufferAttribute(v, k));
        }
        g.setIndex(indices);
        return g;
    }
    return {
        tube,
        card,
        lantern,
        geometry,
        attach(point) {
            pivot = point;
        }
    };
}

// Narrow, tapered willow leaves and isolated blossoms on hanging racemes.
// The same texture's mip chain keeps the smallest leaf silhouettes stable.
function willow() {
    const r = rand(2171);
    return canvasTex(384, 640, (g) => {
        for (let j = 0; j < 13; j++) {
            const x = 34 + j * 26 + 9 * r(),
                h = 162 + r() * 412;
            const strand = (t) => x + 8 * Math.sin(t * 0.028 + j) + 9 * Math.sin(t * 0.013 + 4 * j);
            g.strokeStyle = '#527b59';
            g.lineWidth = 2.7;
            g.beginPath();
            for (let i = 0; i <= h; i += 4) g.lineTo(strand(i), i);
            g.stroke();
            for (let t = 0; t < h; t += 6 + r() * 7) {
                const s = r() > 0.5 ? 1 : -1;
                const len = 18 + r() * 31,
                    w = 6 + r() * 8;
                g.save();
                g.translate(strand(t), t);
                g.rotate(s * (0.19 + 0.57 * r()));
                g.fillStyle = ['#347462', '#51a382', '#699c66', '#7cba7a', '#96bc76'][Math.floor(r() * 5)];
                if (t > h - 65 && j % 3 === 0) g.fillStyle = r() < 0.5 ? '#eda056' : '#ffe6a4';
                g.beginPath();
                g.moveTo(0, 0);
                g.bezierCurveTo(w, 8, w * 0.3, len * 0.67, -2, len);
                g.bezierCurveTo(0, len * 0.73, -w * 0.61, 6, 0, 0);
                g.fill();
                g.restore();
            }
        }
    });
}

const treeVertex = /* glsl */ `
    ${WRAP}
    ${light}
    uniform float uTime;
    attribute float anchor, kind;
    attribute vec2 socket;
    uniform vec2 uDisc;
    uniform vec4 uSockets[4];
    varying float vSocket;
    varying float vKind, vArrival;
    varying vec2 vUV;
    varying vec3 vWorld,vN;
    void main(){
        float z=wrapZ(anchor);
        float t=position.z-anchor+z-uScroll;
        vec3 p=vec3(position.xy,t+uScroll);
        // Pendants are translated with their branch, not stretched like
        // live wood as the trees part to let the spectrum through.
        float opening=uOpen*smoothstep(54.,196.,socket.y);
        p.x+=channel(t)+opening*socket.x*.84;
        p.y+=opening*(94.+76.*smoothstep(127.,182.,socket.y));
        // Clear a space around the distant mirror before an arch reaches
        // it, so the moving branches do not intersect the seven panes.
        float gap=uDisc.y*(1.-smoothstep(69.,307.,abs(z-uDisc.x)))*smoothstep(45.,160.,socket.y);
        p.xy+=vec2(.65*socket.x,111.)*gap;
        vN=normal; vKind=kind; vUV=uv;
        vSocket=0.;
        /* local wind */
        vArrival=entry(z);
        vWorld=p;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`;

const surface = /* glsl */ `
    ${light}
    varying float vKind, vArrival;
    varying vec2 vUV;
    varying vec3 vWorld,vN;
    uniform float uTime, uPulse, uScroll;
`;

function add(scene, U, b, fragment, opts = {}) {
    const material = new THREE.ShaderMaterial({
        uniforms: { ...U, ...opts.uniforms, uPeriod: { value: 1600 }, uNear: { value: 360 }, uScrollMul: { value: 1 } },
        vertexShader: treeVertex.replace('/* local wind */', opts.wind || ''),
        fragmentShader: surface + fragment,
        side: THREE.DoubleSide,
        transparent: !!opts.glow,
        depthWrite: !opts.glow,
        alphaToCoverage: !!opts.cut,
        blending: opts.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
        forceSinglePass: true
    });
    const m = new THREE.Mesh(b.geometry(), material);
    m.frustumCulled = false;
    scene.add(m);
    return m;
}

// The carved bronze edging and refracting planes are on a single cut surface.
// Long pendants hang from the branches on vermilion cords. Two small broken
// fragments trail each pendant in the air above the reflected image.
const glass = /* glsl */ `
    varying float vSocket;
    void main(){
        vec2 p=(vUV-.5)*2.;
        float shard=step(1.5,vKind);
        float shape=mix(abs(p.x)*.71+abs(p.y),abs(p.x+.21*p.y)+abs(p.y)*.65,shard);
        float d=min(.91-shape,.92-abs(p.x));
        float coverage=smoothstep(.0,max(.001,fwidth(d)),d);
        if(coverage<=.0)discard;
        float a=atan(p.y,p.x);
        vec3 view=normalize(cameraPosition-vWorld);
        vec3 n=normalize(vN+vec3(p.x*.31,p.y*.17,.0));
        vec3 ray=reflect(-view,n);
        float glint=.5+.5*cos(ray.x*5.-uTime*.68+vWorld.x*.051);
        float facet=smoothstep(.15,.83,fract(p.y*.77+p.x*.41));
        vec2 q=ray.xy*.48+.5;
        float disp=.021+.046*uSplit;
        vec3 c=vec3(texture2D(uSky,q-vec2(disp,0.)).r,texture2D(uSky,q).g,texture2D(uSky,q+vec2(disp,0.)).b);
        vec3 arc=spectrum(.5+.43*sin(p.x*3.+1.47*p.y+.4*uTime+ray.x+vWorld.x*.041));
        vec4 forest=texture2D(uTrees,ray.xy*vec2(.47,.92)+.51);
        c=mix(c,forest.rgb,forest.a*.71)*.81+vec3(.002,.061,.084)+arc*(.027+.044*facet+.21*glint+.44*uSplit);
        c+=vec3(.49,.83,.94)*pow(glint,16.)*.41;
        float engraving=cos(a*16.+.3)*.021;
        float bronze=1.-smoothstep(.064,.087,d+engraving);
        float edge=exp(-47.*abs(d-.028))+exp(-47.*abs(d-.128+engraving));
        vec3 metal=vec3(.55,.275,.055)*(.56+.63*glint);
        c=mix(c,metal,bronze)+vec3(1.,.61,.21)*edge*(.66+.23*uPulse);
        // Light the carved rim, leaving a dark face behind the small
        // emerging fairy even when the mirror fills the foreground.
        c+=vSocket*(arc*(.10+.64*edge)+vec3(.08,.14,.18)*smoothstep(.26,.78,shape));
        gl_FragColor=vec4(veil(c,vWorld),coverage);
    }`;

export function grove(scene, U) {
    const sockets = [];
    const wood = batch(),
        leaves = batch(),
        mirrors = batch(),
        rays = batch();
    const r = rand(2107);
    function pendant(z, x, y, d, w, h) {
        wood.attach({ x, y });
        mirrors.attach({ x, y });
        const top = y - 8 - r() * 14;
        wood.tube(
            z,
            2,
            [
                [x, y, d, 0.61],
                [x, top, d, 0.58]
            ],
            1,
            6
        );
        wood.tube(
            z,
            1,
            [
                [x, top + 2, d, 1.3],
                [x, top - 1, d, 2.1],
                [x, top - 4, d, 0.4]
            ],
            3,
            7
        );
        wood.tube(
            z,
            1,
            [
                [x, top - h + 4, d, 0.6],
                [x, top - h + 1, d, 1.4],
                [x, top - h - 3, d, 0.48]
            ],
            3,
            6
        );
        wood.tube(
            z,
            2,
            [
                [x, top - h, d, 0.5],
                [x, top - h - 5, d, 1.35],
                [x, top - h - 13, d, 0.92]
            ],
            3,
            6
        );
        sockets.push({ anchor: z, offset: d - z, x, y, center: top - h / 2, mirror: true });
        mirrors.card(z, 1, x, top - h, d, w, h, 0.23 * (r() - 0.5));
        for (let i = 0; i < 2; i++) {
            const s = w * (0.16 + 0.17 * r());
            const dx = (i ? 1 : -1) * 0.32 * w;
            wood.tube(
                z,
                1,
                [
                    [x + dx, top - h * 0.62, d, 0.18],
                    [x + dx, top - h + 4, d, 0.18]
                ],
                1,
                4
            );
            mirrors.card(z, 2, x + dx, top - h + 4 - s * 1.15, d, s, s * 1.52, r() - 0.5, 0.017);
        }
        wood.attach();
        mirrors.attach();
    }
    // A mix of flooded cedars, exposed roots and old, almost horizontal
    // trunks across the water. Keep a clear flight corridor under the arch.
    for (let i = 0; i < 22; i++) {
        const side = i % 2 ? -1 : 1;
        const z = 105 - (i * 1600) / 22 + r() * 47;
        const x = side * (109 + r() * 41),
            size = 16 + r() * 12;
        const elbow = x + side * (r() * 25 - 21);
        const span = i % 5 === 1;
        const crown = span ? 187 + r() * 26 : 218 + r() * 64;
        wood.tube(
            z,
            0,
            [
                [x, -26, z, size * 1.62],
                [x, 22, z, size],
                [elbow, 70, z + 14, size * 0.88],
                [x + side * 22, 113, z - 5, size * 0.66],
                [x - side * 11, 181, z - 27, size * 0.51],
                [x + side * 34, 267, z + 15, size * 0.18]
            ],
            20,
            13
        );
        for (let j = 0; j < 6; j++) {
            const a = ((j + r() * 0.6) * TAU) / 6;
            const dx = Math.cos(a) * (48 + 14 * Math.sin(i + 3 * j)),
                dz = Math.sin(a) * 74;
            const bend = side * Math.sin(j * 4) * 12;
            wood.tube(
                z,
                0,
                [
                    [x, 38 + r() * 14, z, size * 0.5],
                    [x + dx * 0.33 + bend, 11 + r() * 17, z + dz * 0.31, size * 0.44],
                    [x + dx * 0.79, 3 + r() * 8 + 8 * Math.sin(i + j * 6.79), z + dz * 0.68, size * 0.29],
                    [x + dx, -13, z + dz, size * 0.19]
                ],
                13,
                9
            );
            leaves.card(z, 2, x + dx * 0.79, -3, z + dz * 0.77, 32 + r() * 26, 10 + r() * 11, r() - 0.5);
        }
        if (span) {
            wood.tube(
                z,
                0,
                [
                    [x, 76, z, 18],
                    [side * 84, 153, z + 7, 17],
                    [side * 26, 176, z + 21, 13],
                    [-side * 49, 183, z - 3, 10],
                    [-side * 95, 151, z - 28, 14],
                    [-side * 114, 34, z - 44, 22],
                    [-side * 121, -20, z - 53, 28]
                ],
                28,
                11
            );
            wood.tube(
                z,
                0,
                [
                    [x, 85, z, 9],
                    [side * 57, 146, z + 18, 7],
                    [0, 166, z + 37, 8],
                    [-side * 68, 177, z - 12, 7],
                    [-side * 119, 84, z - 32, 3]
                ],
                24,
                8
            );
            for (let j = -3; j <= 3; j++) {
                const l = r() * 19 + 22;
                // Offset neighbouring cards in depth. The wind moves them
                // sideways, so co-planar layers here would flicker.
                const depth = z + 24 + j * 2.7;
                leaves.card(z, 1, j * 26, 185 - l, depth, 26 + r() * 22, l, 0.3 * r());
                leaves.card(z, 0, j * 26, 164, depth + 10, 85, 54);
            }
        }
        const reach = side * (66 + r() * 18),
            h = 112 + r() * 33;
        const tip = reach - side * (14 + 7 * Math.sin(i * 3.71)),
            y = h + 11 + 10 * Math.cos(i * 1.7);
        wood.tube(
            z,
            0,
            [
                [x + side * 20, 111, z - 4, 9],
                [x, h + 12 * Math.sin(i), z + 18, 8],
                [reach, h, z + 35, 4],
                [tip, y, z + 49, 0.7]
            ],
            14,
            8
        );
        wood.tube(
            z,
            0,
            [
                [x, h + 12 * Math.sin(i), z + 18, 4],
                [x - side * 21, h + 9, z - 2, 3],
                [reach + side * 17, h + 27, z - 7, 0.5]
            ],
            8,
            6
        );
        leaves.attach({ x: tip, y });
        leaves.card(z, 0, tip, y - 25, z + 49, 84, 53);
        sockets.push({ anchor: z, offset: 49, x: tip, y, center: y });
        leaves.attach({ x: reach + side * 17, y: h + 27 });
        leaves.card(z, 0, reach + side * 17, h, z - 7, 107, 61);
        leaves.attach({ x: reach, y: h });
        if (i % 5 === 1 || i % 5 === 2) pendant(z, reach, h, z + 35, 20 + r() * 12, 41 + r() * 23);
        for (let j = 0; j < 4; j++) {
            const dz = 47 * r() - 25;
            const l = 41 + r() * 46;
            leaves.card(z, 1, reach + side * (13 + r() * 31), h - l + 11, z + dz, 32 + r() * 32, l, 0.5 * r() - 0.25);
        }
        leaves.attach();
        for (let j = 0; j < 5; j++) {
            const dz = 124 * r() - 62;
            const tip = side * (56 + 67 * r());
            wood.tube(
                z,
                0,
                [
                    [x, 154, z - 22, 7],
                    [x + side * 12, crown - 16, z + dz * 0.52, 5],
                    [tip, crown + r() * 18, z + dz, 1]
                ],
                8,
                6
            );
            leaves.card(z, 0, tip, crown - 35, z + dz, 139 + r() * 85, 97 + r() * 61, r() - 0.5);
        }
        if (i % 2 === 0) rays.card(z, 0, -r() * 42, 0, z - 21, 63 + r() * 84, 271, 0.0, -0.52);
    }
    for (let i = 0; i < 10; i++) {
        const side = i % 2 ? -1 : 1;
        const z = 147 - i * 160 + 24 * Math.sin(i * 3.9),
            x = side * (63 + 9 * Math.sin(i * 2.7)),
            size = 0.82 + 0.14 * Math.cos(i);
        wood.lantern(z, x, size);
        rays.card(z, 1, x, 1.5 * size, z + 7 * size, 46 * size, 46 * size);
    }
    // Thin trunks in the second layer show through the gaps between roots.
    for (let i = 0; i < 92; i++) {
        const z = 193 - r() * 1600,
            x = (i % 2 ? -1 : 1) * (193 + r() * 227);
        const h = 140 + r() * 190,
            w = 5 + r() * 14;
        wood.tube(
            z,
            0,
            [
                [x, -20, z, w * 1.7],
                [x + r() * 24, h * 0.51, z + 24, w],
                [x - 24, h, z - 16, w * 0.54]
            ],
            6,
            6
        );
        leaves.card(z, 0, x, h * 0.55, z, 155, 167, r() - 0.5);
    }
    add(
        scene,
        U,
        wood,
        /* glsl */ `
        uniform sampler2D uBark;
        void main(){
            vec3 n=normalize(vN), L=normalize(vec3(.48,.69,-.61));
            vec3 view=normalize(cameraPosition-vWorld);
            // Rounded dot products can exceed one at grazing detail. A
            // negative base in pow(rim,2.6) would poison the bloom pass.
            float rim=max(0.,1.-abs(dot(view,n)));
            float sun=max(dot(n,L),0.);
            vec2 p=vec2(vUV.x*2.,vUV.y*.005);
            vec3 pat=texture2D(uBark,p).rgb;
            float grain=texture2D(uBark,p*vec2(4.,2.)+pat.g*.22).g;
            float stria=sin(113.097*vUV.x+vUV.y*.07+pat.g*34.);
            float mottling=texture2D(uBark,vWorld.xy*.038+vec2(0.,.016*(vWorld.z-uScroll))).g;
            float moss=smoothstep(.03,.24,n.y*.32+pat.g+.84*mottling);
            vec3 base=mix(vec3(.034,.019,.027),vec3(.039,.133,.067),moss);
            float detail=1.-smoothstep(.009,.051,fwidth(vUV.x));
            float groove=cos(81.68*vUV.x+19.*grain+36.*pat.g+vUV.y*.051);
            vec3 col=base*(.43+pat.g*7.+grain*9.+detail*(.27*stria+.33*groove))*(.55+sun*1.31);
            col+=vec3(.085,.29,.26)*pow(rim,2.6)*(.32+sun)*uLight;
            col+=vec3(.39,.32,.115)*sun*pow(max(0.,mottling*9.),2.)*uLight;
            if(vKind>.5)col=(vKind>1.5?vec3(.33,.018,.009):vec3(.51,.28,.064))*(.45+sun+rim*.61);
            if(vKind>2.5){
                col=vec3(.041,.078,.073)*(.54+grain*6.+1.2*sun+.58*rim);
                if(vKind>3.5){
                    float lattice=abs(sin(vUV.x*25.13274));
                    float light=smoothstep(.22,.38,lattice)*(.78+.18*cos((vUV.y-24.5)*.51));
                    col+=vec3(1.73,.67,.12)*light*(.88+.11*sin(vWorld.x+uTime*2.4));
                }
            }
            gl_FragColor=vec4(veil(col,vWorld),1.);
        }`,
        { uniforms: { uBark: { value: loadTex('s2_canopy') } } }
    );
    add(
        scene,
        U,
        leaves,
        /* glsl */ `
        uniform sampler2D uCanopy,uWillow;
        void main(){
            vec4 tex=vKind>.5 && vKind<1.5 ? texture2D(uWillow,vUV) : texture2D(uCanopy,vUV);
            vec2 q=abs(vUV-.5);
            if(vKind<.5 || vKind>1.5){
                vec4 fill=texture2D(uCanopy,vec2(.267,.70)+.522*(vUV-.5));
                tex=mix(fill,tex,tex.a);
                tex.a*=1.-smoothstep(.34,.498,length(q)+.72*tex.g);
            }
            float soft=max(.11,fwidth(tex.a));
            float a=smoothstep(.34-soft*.44,.34+soft*.44,tex.a);
            if(a<.14)discard;
            float shift=.5+.5*sin(vWorld.x*.05+.015*(vWorld.z-uScroll));
            vec3 c=tex.rgb*mix(vec3(.67,1.22,1.37),vec3(.99,1.,.56),shift);
            if(vKind<.5)c*=.58+2.*uLight*vUV.y;
            else if(vKind<1.5)c*=.38+.43*uLight*(1.-vUV.y);
            else c*=2.6;
            c+=vec3(.024,.082,.046)*vUV.y*uLight;
            gl_FragColor=vec4(veil(c,vWorld),a);
        }`,
        {
            cut: true,
            wind: `
            float w=kind==1.?1.-uv.y:uv.y;
            p.x+=w*(1.9*sin(uTime*1.17+.043*t+uv.y*3.)+.66*sin(.081*t+uTime*2.7));
        `,
            uniforms: { uWillow: { value: willow() }, uCanopy: { value: loadTex('s2_canopy_b', { repeat: false }) } }
        }
    );
    add(scene, U, mirrors, glass, {
        cut: true,
        wind: `
        p.x+=sin(uTime*1.26+anchor)*(1.-uv.y)*2.1;
        vN.x+=.45*sin(uTime*.74+anchor*.417);
        for(int i=0;i<4;i++){
            if(distance(vec3(socket,anchor),uSockets[i].xyz)<.05) vSocket=max(vSocket,uSockets[i].w);
        }
    `
    });
    add(
        scene,
        U,
        rays,
        /* glsl */ `
        void main(){
            float d=length(cameraPosition-vWorld);
            if(vKind>.5){
                vec2 p=vUV-.5;
                float glow=exp(-19.*dot(p,p))*(1.-smoothstep(80.,490.,d));
                gl_FragColor=vec4(1.,.51,.077,glow*.21);
                return;
            }
            float f=smoothstep(42.,172.,d)*(1.-smoothstep(330.,707.,d));
            float x=vUV.x-.5;
            float lines=.6+.21*sin(x*31.+.5*uTime)+.12*sin(x*85.+.3*uTime);
            float a=exp(-19.*x*x)*lines*smoothstep(.0,.32,vUV.y)*(1.-smoothstep(.46,1.,vUV.y));
            vec3 c=mix(vec3(.48,1.,.82),spectrum(vUV.x),.16+.49*uSplit+.21*uOpen);
            gl_FragColor=vec4(c,a*f*uLight*(.12+.09*uSplit)*vArrival);
        }`,
        { glow: true }
    );
    return sockets;
}
