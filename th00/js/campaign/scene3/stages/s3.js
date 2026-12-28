// Stage 3 — 观星之塔. Ride the spiral stair past the suspended clock and
// its winding train, then emerge beneath the equatorial rings of the dome.
import { mix, shots } from '../engine.js';
import { THREE as T, loadTex, canvasTex, makeSky, makeMotes, glowSprite, sparkTex } from '../lib.js';
import { placeRig } from '../../early-flights.js';
import { pendulum } from '../../tower-flight.js';

const TAU = Math.PI * 2;
const MIST = [0.024, 0.033, 0.077];
const PITCH = 280,
    SIDES = 14,
    WALL = 266;

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
}

// The same key and rim lights illuminate stone, brass, painted glass and the
// clock. A cold reflection replaces the amber skylight during a stopped beat.
function surface(U, body, map = null, transparent = false) {
    return new T.ShaderMaterial({
        uniforms: { ...U, ...T.UniformsLib.fog, uMap: { value: map } },
        fog: true,
        transparent,
        depthWrite: !transparent,
        side: transparent ? T.DoubleSide : T.FrontSide,
        blending: transparent ? T.AdditiveBlending : T.NormalBlending,
        vertexShader: /* glsl */ `
            varying vec2 vUv, vClip;
            varying vec3 vWorld, vN;
            varying float vTint;
            #include <fog_pars_vertex>
            void main() {
                mat4 M = modelMatrix;
                vTint = 0.0;
                #ifdef USE_INSTANCING
                    M = M * instanceMatrix;
                    vTint = fract(float(gl_InstanceID) * 0.382);
                #endif
                vUv = uv;
                vec3 n = normal;
                #ifdef USE_INSTANCING
                    mat3 im = mat3(instanceMatrix);
                    n /= vec3(dot(im[0],im[0]), dot(im[1],im[1]), dot(im[2],im[2]));
                #endif
                vN = normalize(mat3(M) * n);
                vWorld = (M * vec4(position,1.0)).xyz;
                vec4 mvPosition = viewMatrix * vec4(vWorld,1.0);
                gl_Position = projectionMatrix * mvPosition;
                vClip = gl_Position.yw;
                #include <fog_vertex>
            }`,
        fragmentShader: /* glsl */ `
            uniform float uTime, uPulse, uStop, uRelease, uGlass, uLight, uHand;
            uniform vec3 uChase;
            uniform sampler2D uMap, uHours;
            varying vec2 vUv, vClip;
            varying vec3 vWorld, vN;
            varying float vTint;
            #include <fog_pars_fragment>
            float stroke(float distanceToLine, float halfWidth, float pixelWidth) {
                float w = max(.0001,.55*pixelWidth);
                float shape = 1.-smoothstep(max(0.,halfWidth-w),halfWidth+w,abs(distanceToLine));
                return shape * min(1.,2.*halfWidth/(halfWidth+w));
            }
            void main() {
                vec3 N = normalize(vN);
                vec3 V = normalize(cameraPosition - vWorld);
                vec3 R = reflect(-V,N);
                float edge = 1.0 - clamp(dot(N,V),0.0,1.0);
                vec3 gold = mix(vec3(1.,.51,.16), vec3(.24,.74,1.), uStop);
                vec3 ice = vec3(.18,.48,1.);
                vec3 highlight = mix(gold,ice,smoothstep(.43,.58,vTint)) * uGlass;
                // One travelling reflection per turn of the stair, from
                // brass handrail to pinion. Its phase follows the pendulum.
                float crest = .5 + .5*cos(vWorld.y*${TAU / PITCH} - uChase.z + vWorld.x*.009);
                float chase = mix(uChase.x,uChase.y,smoothstep(-47.,47.,vWorld.x)) * crest*crest*crest;
                vec3 col;
                float alpha = 1.;
                { ${body} }
                col *= uLight;
                // Keep bright glass and glints off the main dodging lane.
                float lower = 1.-smoothstep(-.47,.38,vClip.x/vClip.y);
                col /= 1.+lower*max(col.r,max(col.g,col.b))*2.2;
                gl_FragColor = vec4(col,alpha);
                #include <fog_fragment>
                // A flight is recycled only beyond |y|=530. Match the cap
                // before then, including when a steep bank shortens view z.
                float veil = smoothstep(250.,495.,abs(vWorld.y));
                gl_FragColor.rgb = mix(gl_FragColor.rgb,fogColor,veil);
                gl_FragColor.a *= 1.-veil;
            }`
    });
}

function materials(U) {
    const brass = surface(
        U,
        /* glsl */ `
        float sun = max(0., dot(R,normalize(vec3(.68,.47,.54))));
        float band = abs(dot(R,normalize(vec3(-.25,.84,.42))) - .27);
        float glint = exp(-12.*band) + 1.7*pow(sun,40.);
        float key = dot(N,normalize(vec3(.6,.7,.25)))*.5+.5;
        float patina = texture2D(uMap,vUv*2.).r;
        // Panels of gold and blue glass reflected in the polished facets.
        float stripe = R.x*8. + R.y*2.7 + vWorld.y*.042 - vWorld.x*.023;
        // Broad reflections replace unresolved pin highlights on the small
        // moving bevels, rather than strobing as they pass between pixels.
        float detail = 1.-smoothstep(.07,.6,length(fwidth(R)));
        float reflection = mix(.24,pow(.5+.5*cos(stripe),5.),detail);
        float second = mix(.16,pow(.5+.5*cos(stripe*2.5),12.),detail);
        col = gold*(.018 + key*.14 + mix(.12,glint,detail)*.55 + reflection*.18 + second*.08) * (.62 + patina*2.);
        col += vec3(.32,.23,.17)*reflection*reflection*(.3+key);
        col += ice*(.055 + .26*edge*edge + .28*pow(max(0., -R.x),10.));
        col += gold * (.24*uRelease + .035*uPulse + .61*chase) * key;
    `,
        loadTex('s3_step')
    );
    const stone = (name, repeat) =>
        surface(
            U,
            /* glsl */ `
        vec3 tex = texture2D(uMap,vUv*vec2(${repeat})).rgb;
        float streak = .5+.5*sin(vWorld.y*.042 - dot(vWorld.xz,vec2(.042,.014)));
        float key = max(0.,dot(N,normalize(vec3(-.35,.8,.42))));
        col = tex*(vec3(.22,.26,.4)+key*.41);
        col += tex.r*gold*.39*streak*streak;
        col += gold*.34*chase*key*key;
        col += ice*.067*edge*edge;
    `,
            loadTex(name)
        );
    const glass = surface(
        U,
        /* glsl */ `
        vec4 pane = texture2D(uMap,vUv);
        if(pane.a<.45) discard;
        float hot = max(0.,pane.r-pane.b);
        float slope = vUv.y - .26*vUv.x;
        float ray = .85+.15*sin(slope*23.+uTime*.61);
        vec2 p = (vUv-vec2(.5,.46))*vec2(1.,2.);
        float r = length(p);
        float d = dot(sqrt(abs(p)),vec2(1.));
        float seal = abs(r-.183);
        float inset = abs(abs(p.x)*1.87 + abs(p.y)-.363);
        float lead = stroke(min(inset,seal),.008,fwidth(r));
        float star = 1.-smoothstep(.39,.42,d);
        col = pane.rgb*.33 + highlight*hot*ray*(1.82 + uPulse*.24 + uRelease + 1.22*chase);
        col *= 1.-lead*.55;
        col += highlight*star*hot*(.8 + uPulse*.58);
    `,
        loadTex('s3_window', { repeat: false })
    );
    const shafts = surface(
        U,
        /* glsl */ `
        float w = vUv.y;
        float x = (vUv.x-.5) / (.47+.75*w);
        float light = .76+.13*sin(21.*x)+.09*sin(49.*x+uTime*.23);
        alpha = (1.-smoothstep(.15,.55,abs(x))) * smoothstep(0.,.21,w) * pow(1.-w,2.) * light * .24;
        alpha *= smoothstep(24.,104.,vClip.y);
        col = highlight;
    `,
        null,
        true
    );
    return { brass, glass, shafts, wall: stone('s3_brick', '1.2,2.8'), step: stone('s3_step', '0.37,0.82') };
}

// Batch repeated components distributed around a common axis.
function around(group) {
    return (geo, mat, n, pose) => {
        const batch = new T.InstancedMesh(geo, mat, n);
        for (let i = 0; i < n; i++) {
            const o = new T.Object3D();
            const [angle, r, h] = pose(i, o);
            o.position.set(-Math.sin(angle) * r, h, -Math.cos(angle) * r);
            o.rotateOnWorldAxis(T.Object3D.DEFAULT_UP, angle);
            o.updateMatrix();
            batch.setMatrixAt(i, o.matrix);
        }
        group.add(batch);
    };
}

function landing(m) {
    const group = new T.Group();
    const N = SIDES,
        R = WALL,
        width = 2 * R * Math.tan(Math.PI / N);
    const count = 84,
        inner = 189;
    const repeat = around(group);
    // Keystone, archivolt and two ribs around each stained-glass lancet.
    const profile = new T.CurvePath();
    const pts = [
        [-46, 57],
        [-46, 195],
        [-43, 212],
        [-36, 225],
        [-21, 239],
        [0, 247],
        [21, 239],
        [36, 225],
        [43, 212],
        [46, 195],
        [46, 57]
    ];
    for (let i = 1; i < pts.length; i++) {
        profile.add(new T.LineCurve3(new T.Vector3(...pts[i - 1], 0), new T.Vector3(...pts[i], 0)));
    }
    const a = (i) => (TAU * i) / N;
    repeat(new T.PlaneGeometry(width + 0.5, PITCH), m.wall, N, (i) => [a(i), R, PITCH / 2]);
    repeat(new T.PlaneGeometry(99, 198), m.glass, N, (i) => [a(i), R - 1, 151]);
    repeat(new T.TubeGeometry(profile, 36, 1.3, 5), m.brass, N, (i) => [a(i), R - 2, 0]);
    repeat(new T.OctahedronGeometry(6.5), m.brass, N, (i, o) => {
        o.scale.y = 1.5;
        return [a(i), R - 6, 247];
    });
    repeat(new T.BoxGeometry(97, 5, 14), m.step, N, (i) => [a(i), R - 6, 64]);
    repeat(new T.CylinderGeometry(8, 10, PITCH, 8), m.step, N, (i) => [a(i + 0.5), R - 5, PITCH / 2]);
    repeat(new T.CylinderGeometry(12, 13, 6, 8), m.brass, N * 2, (i) => [a(i + 0.5), R - 5, i < N ? 35 : 233]);
    repeat(new T.BoxGeometry(width, 12, 16), m.step, N, (i) => [a(i), R - 7, 13]);
    repeat(new T.BoxGeometry(width, 2, 17), m.brass, N, (i) => [a(i), R - 7, 21]);
    // Translucent ribbons follow the mullions and project down onto the stair.
    const beams = new T.PlaneGeometry(171, 272).translate(0, 136, 0).rotateX(2.07);
    repeat(beams, m.shafts, N, (i) => [a(i), R - 4, 164]);
    // Taper each tread at the inside of the helix so its edges remain radial.
    const tread = new T.BoxGeometry(1, 5, R - inner - 5);
    const pos = tread.attributes.position;
    const middle = (R + inner - 5) / 2;
    for (let i = 0; i < pos.count; i++) {
        pos.setX(i, ((pos.getX(i) * (middle - pos.getZ(i)) * TAU) / count) * 1.008);
    }
    tread.computeVertexNormals();
    const stair = (i, r, h) => [(TAU * i) / count, r, (i * PITCH) / count + h];
    repeat(tread, m.step, count, (i) => stair(i, middle, 0));
    repeat(new T.BoxGeometry(14.2, 1.3, 1.4), m.brass, count, (i) => stair(i, inner, 1.7));
    repeat(new T.CylinderGeometry(1.05, 1.4, 26, 6), m.brass, count / 2, (i) => stair(2 * i, inner + 2, 15));
    repeat(new T.OctahedronGeometry(3), m.brass, count / 6, (i) => stair(6 * i, inner + 2, 29));
    const curve = new T.CatmullRomCurve3(
        Array.from({ length: count + 1 }, (_, i) => {
            const [t, r, h] = stair(i, inner + 2, 28);
            return new T.Vector3(-Math.sin(t) * r, h, -Math.cos(t) * r);
        })
    );
    mesh(group, new T.TubeGeometry(curve, 128, 1.55, 7), m.brass);
    return group;
}

// At the summit, the roof ribs open like a flower on the last ascent.
function rooftop(m, tower) {
    const group = new T.Group();
    tower.add(group);
    const R = WALL,
        N = SIDES,
        a = (i) => (TAU * (i + 0.5)) / N;
    const repeat = around(group);
    const ledge = new T.BoxGeometry(2 * R * Math.tan(Math.PI / N), 12, 21);
    repeat(ledge, m.step, N, (i) => [a(i - 0.5), R - 6, 2]);
    repeat(new T.CylinderGeometry(7, 11, 90, 8), m.step, N, (i) => [a(i), R - 6, 45]);
    repeat(new T.CylinderGeometry(12, 9, 13, 8), m.brass, N, (i) => [a(i), R - 6, 88]);
    repeat(new T.ConeGeometry(15, 76, 8), m.step, N, (i) => [a(i), R - 6, 128]);
    repeat(new T.ConeGeometry(4, 23, 8), m.brass, N, (i) => [a(i), R - 6, 165]);
    for (const [radius, height, tube] of [
        [R - 14, 6, 2.4],
        [R - 13, 72, 1.8],
        [R - 13, 77, 1.2]
    ]) {
        mesh(group, new T.TorusGeometry(radius, tube, 5, 120), m.brass, 0, height, 0).rotation.x = Math.PI / 2;
    }
    const ribs = [];
    const crystal = new T.MeshBasicMaterial({ color: 0xffe6a3 });
    const halo = glowSprite(0xffcb71, 57, 0, sparkTex());
    const arch = new T.CatmullRomCurve3(
        [
            [0, 0],
            [3, 65],
            [21, 137],
            [59, 202],
            [120, 252],
            [210, 287]
        ].map(([z, y]) => new T.Vector3(0, y, z))
    );
    const rib = new T.TubeGeometry(arch, 48, 2.1, 6);
    for (let i = 0; i < N; i++) {
        const swivel = new T.Group();
        swivel.rotation.y = a(i);
        group.add(swivel);
        const beam = mesh(swivel, rib, m.brass, 0, 84, 11 - R);
        const tip = mesh(beam, new T.OctahedronGeometry(7), crystal, 0, 287, 210);
        tip.scale.y = 1.65;
        const star = halo.clone();
        star.position.copy(tip.position);
        beam.add(star);
        ribs.push(beam);
    }
    return { group, ribs, crystal, halo: halo.material };
}

// A bevelled, pierced wheel with tapered teeth and curved spoke roots.
function wheel(teeth, spokes) {
    const shape = new T.Shape();
    const xy = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
    for (let i = 0; i < teeth; i++) {
        for (const [t, r] of [
            [0, 0.925],
            [0.15, 1],
            [0.48, 1],
            [0.63, 0.925]
        ]) {
            const p = xy(r, ((i + t) * TAU) / teeth);
            if (i + t === 0) shape.moveTo(...p);
            else shape.lineTo(...p);
        }
    }
    shape.closePath();
    for (let i = 0; i < spokes; i++) {
        const h = new T.Path();
        const a = (TAU * i) / spokes,
            b = a + TAU / spokes;
        h.moveTo(...xy(0.31, a + 0.18));
        h.quadraticCurveTo(...xy(0.7, a + 0.015), ...xy(0.79, a + 0.094));
        h.absarc(0, 0, 0.79, a + 0.094, b - 0.094, false);
        h.quadraticCurveTo(...xy(0.7, b - 0.015), ...xy(0.31, b - 0.18));
        h.absarc(0, 0, 0.31, b - 0.18, a + 0.18, true);
        shape.holes.push(h);
    }
    const hub = new T.Path();
    hub.absarc(0, 0, 0.15, 0, TAU, true);
    shape.holes.push(hub);
    const geo = new T.ExtrudeGeometry(shape, {
        depth: 0.059,
        bevelThickness: 0.011,
        bevelSize: 0.009,
        bevelSegments: 1,
        curveSegments: 5
    });
    return geo.translate(0, 0, -0.0295);
}

function dial(U) {
    // Print the hour chapter ring once. Only the hands and the specular
    // accents move, so the numerals remain readable as the gears turn.
    const hours = canvasTex(512, 512, (g) => {
        g.translate(256, 256);
        g.fillStyle = '#fff';
        g.font = 'bold 34px Georgia, serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        for (const hour of ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']) {
            g.fillText(hour, 0, -160);
            g.rotate(TAU / 12);
        }
    });
    // Astronomical enamel, graduated scale, chasing hour lights and an
    // etched solar rose. Area-filter fine lines while the face is edge-on.
    return surface(
        { ...U, uHours: { value: hours } },
        /* glsl */ `
        vec2 p = (vUv-.5)*2.;
        float r = length(p);
        float a = atan(p.x,p.y);
        float px = max(.001,fwidth(r));
        float hourPx = min(.5,1.909859*px/max(r,.3));
        float angle = a * 1.909859;
        float minute = abs(fract(angle*5.+.5)-.5);
        float hour = abs(fract(angle+.5)-.5);
        float rim = smoothstep(.83,.88,r);
        float lines = stroke(minute,.073,5.*hourPx)*rim*(1.-smoothstep(.04,.105,hourPx));
        lines += stroke(hour,.047,hourPx)*smoothstep(.76,.79,r);
        lines += stroke(r-.725,.006,px) + stroke(r-.849,.009,px) + stroke(r-.535,.005,px);
        lines += texture2D(uHours,vUv).a;
        float ornament = r-.386-.113*cos(6.*a);
        lines += stroke(ornament,.005,fwidth(ornament));
        float ray = pow(max(0.,cos(12.*a)),5.) * (1.-smoothstep(.16,.555,r));
        vec3 field = texture2D(uMap,vUv).rgb * vec3(1.05,1.4,2.);
        col = field*(.89+.31*sin(r*16.)) + gold*(lines*.51+.33*ray);
        float bead = length(vec2(hour*.4,r-.781));
        float lit = pow(max(0.,cos(a-uHand)),21.)*(1.+uPulse);
        col += mix(ice,gold,lit*.5)*(1.-smoothstep(.009,.03,bead))*(.8+lit);
        col += (gold*.44+ice*.33)*exp(-r*4.)*(.7+uPulse+uRelease);
    `,
        loadTex('s3_sky')
    );
}

// All mechanisms share the same world frame as the landings. The camera
// rides the lift past them. Only shafts, escapements and bearings turn.
function mount(works, h, z, azimuth = 0) {
    const group = new T.Group();
    group.position.set(Math.sin(azimuth) * z, h, Math.cos(azimuth) * z);
    group.rotation.y = azimuth;
    works.add(group);
    return group;
}

// A lattice girder spans the entire shaft and bears on the masonry at both
// ends. Batch its ironwork and brass flanges, including the diagonal braces.
function girder(group, m, y, z, span = 250) {
    const iron = [], gold = [];
    for (const sign of [-1, 1]) {
        iron.push([0, y + sign * 11, span * 2, 6, 14]);
        gold.push([0, y + sign * 14, span * 2, 2, 16]);
        iron.push([sign * (span - 6), y, 34, 41, 28]);
        for (let i = 0; i < 8; i++) {
            const pitch = span / 8;
            gold.push([sign * (i + 0.5) * pitch, y, Math.hypot(pitch, 21), 3.2, 6, Math.atan2(21, pitch) * (i % 2 ? sign : -sign)]);
            iron.push([sign * i * pitch, y, 4, 21, 8]);
        }
    }
    const box = new T.BoxGeometry();
    for (const [parts, mat] of [[iron, m.step], [gold, m.brass]]) {
        const batch = new T.InstancedMesh(box, mat, parts.length);
        const o = new T.Object3D();
        parts.forEach(([x, h, w, d, b, angle = 0], i) => {
            o.position.set(x, h, z);
            o.scale.set(w, d, b);
            o.rotation.z = angle;
            o.updateMatrix();
            batch.setMatrixAt(i, o.matrix);
        });
        group.add(batch);
    }
}

function bearing(group, m, x, y, z, r) {
    const hub = mesh(group, new T.CylinderGeometry(r, r, 12, 24), m.step, x, y, z);
    hub.rotation.x = Math.PI / 2;
    mesh(group, new T.TorusGeometry(r, r * 0.18, 6, 32), m.brass, x, y, z + 6);
    mesh(group, new T.OctahedronGeometry(r * 0.6), m.brass, x, y, z + 7);
}

function counterweight(group, m, x, top, z, length) {
    const links = Math.round(length / 8);
    const chain = new T.InstancedMesh(new T.TorusGeometry(2.7, 0.89, 5, 10), m.brass, links);
    const o = new T.Object3D();
    for (let i = 0; i < links; i++) {
        o.position.set(x, top - (i + 0.5) * length / links, z);
        o.scale.y = 1.9;
        o.rotation.y = i % 2 ? 1.16 : -0.37;
        o.updateMatrix();
        chain.setMatrixAt(i, o.matrix);
    }
    group.add(chain);
    const y = top - length - 26;
    mesh(group, new T.CylinderGeometry(11, 11, 47, 10), m.step, x, y, z);
    for (const sign of [-1, 1]) {
        mesh(group, new T.CylinderGeometry(12, 12, 5, 10), m.brass, x, y + sign * 19, z);
    }
    mesh(group, new T.OctahedronGeometry(11), m.brass, x, y - 25, z).scale.y = 1.7;
}

function astrolabe(works, U, m) {
    const group = mount(works, PITCH * 2 + 134, -85);
    girder(group, m, 123, -21);
    for (const side of [-1, 1]) {
        const x = side * 115;
        mesh(group, new T.BoxGeometry(12, 216, 11), m.step, x, 20, -17);
        mesh(group, new T.BoxGeometry(3, 210, 4), m.brass, x, 20, -10);
        bearing(group, m, x, 123, -10, 12);
        counterweight(group, m, side * 141, 123, -20, side < 0 ? 451 : 407);
        const strut = mesh(group, new T.BoxGeometry(153, 10, 9), m.step, x / 2, -40, -15);
        strut.rotation.z = side * 0.72;
    }
    mesh(group, new T.BoxGeometry(17, 211, 13), m.step, 0, 15, -12);
    mesh(group, new T.BoxGeometry(235, 16, 11), m.step, 0, 0, -11);
    bearing(group, m, 0, 123, -8, 15);
    const cog = wheel(36, 7), pinion = wheel(20, 5), crown = wheel(60, 10);
    const rim = (parent, r, depth, z) => mesh(parent, new T.TorusGeometry(r, depth, 7, 96), m.brass, 0, 0, z);
    const outer = mesh(group, crown, m.brass);
    outer.scale.setScalar(83);
    mesh(group, new T.CircleGeometry(69, 96), dial(U), 0, 0, 3.8);
    rim(group, 69, 1.9, 4);
    rim(group, 63, 0.87, 4.6);
    rim(group, 11, 1.5, 5);
    const long = new T.Group(), short = new T.Group();
    group.add(long, short);
    for (const [hand, h, z] of [[long, 56, 7], [short, 35, 10]]) {
        mesh(hand, new T.BoxGeometry(1.7, h + 14, 1.1), m.brass, 0, h * 0.5 - 7, z);
        const point = mesh(hand, new T.OctahedronGeometry(3.2), m.brass, 0, h - 4, z);
        point.scale.y = 3;
        rim(hand, 3.1, 1.1, z).position.y = -13;
    }
    const spark = glowSprite(0xffbf55, 34, 0, sparkTex());
    spark.position.z = 19;
    group.add(spark);
    // Each pinion stays in mesh through every tick, including after a freeze.
    const train = [[-2.67, 36], [-0.47, 36], [2.67, 20], [0.47, 20]].map(([angle, teeth]) => {
        const r = (83 * teeth) / 60;
        const d = (r + 83) * 0.965;
        const gear = mesh(group, teeth === 36 ? cog : pinion, m.brass, Math.cos(angle) * d, Math.sin(angle) * d);
        gear.scale.setScalar(r);
        rim(gear, 0.85, 0.025, 0.04);
        const axle = mesh(gear, new T.CylinderGeometry(0.135, 0.135, 0.38, 10), m.brass, 0, 0, -0.08);
        axle.rotation.x = Math.PI / 2;
        mesh(gear, new T.OctahedronGeometry(0.096), m.step, 0, 0, 0.104);
        const spoke = mesh(group, new T.BoxGeometry(d, 5.3, 4), m.brass, gear.position.x / 2, gear.position.y / 2, -7);
        spoke.rotation.z = angle;
        const phase = angle + Math.PI + (angle * 60 - 1.13 * TAU) / teeth;
        return { gear, phase, ratio: 60 / teeth };
    });
    // The escapement swings about a pin below the dial. Keep both rods
    // vertical at rest. The bob is a heavy, convex brass and lapis sun.
    const pendulum = mount(group, -94, 12);
    mesh(group, new T.BoxGeometry(21, 30, 20), m.step, 0, -88, -3);
    bearing(group, m, 0, -94, 14, 13);
    for (const x of [-4, 4]) mesh(pendulum, new T.CylinderGeometry(2.1, 1.8, 174, 8), m.brass, x, -87);
    for (const y of [-26, -128]) mesh(pendulum, new T.BoxGeometry(16, 6, 6), m.brass, 0, y);
    const bob = mount(pendulum, -174, 0);
    mesh(bob, new T.SphereGeometry(31, 40, 16), m.brass).scale.z = 0.36;
    mesh(bob, new T.CircleGeometry(23, 64), m.wall, 0, 0, 11.4);
    rim(bob, 30, 2.4, 0);
    rim(bob, 24, 1.6, 11);
    rim(bob, 15, 0.96, 12);
    for (let i = 0; i < 4; i++) {
        const needle = mesh(bob, new T.OctahedronGeometry(4.6), m.brass, 0, 0, 12);
        needle.scale.y = i % 2 ? 3.3 : 4.9;
        needle.rotation.z = Math.PI * i / 4;
    }
    mesh(bob, new T.OctahedronGeometry(5.5), m.brass, 0, -35).scale.y = 1.86;
    const sun = mesh(bob, new T.IcosahedronGeometry(5, 1), new T.MeshBasicMaterial({ color: 0xffe399 }), 0, 0, 17);
    const gleam = glowSprite(0xffbf55, 36, 0, sparkTex());
    gleam.position.z = 23;
    bob.add(gleam);
    return { group, outer, long, short, sun, spark, gleam, train, pendulum };
}

// Different parts of the train occupy different floors. The winding wheels
// pass on the bank, then the regulator is visible through the stairwell.
function transmission(works, m, h, az, regulator) {
    const group = mount(works, h, -89, az);
    girder(group, m, 0, -16);
    const wheels = [];
    const radius = regulator ? 79 : 69;
    const r = 0.965 * radius;
    const gear = wheel(40, 8);
    for (const sign of [-1, 1]) {
        const cog = mesh(group, gear, m.brass, sign * r);
        cog.scale.setScalar(radius);
        wheels.push(cog);
        bearing(group, m, sign * r, 0, 5, 14);
        counterweight(group, m, sign * (r + radius - 5), -4, 0, sign < 0 ? 313 : 423);
    }
    if (regulator) {
        mesh(group, new T.BoxGeometry(10, 219, 10), m.brass, 0, 0, 11);
        for (const h of [-109, 109]) {
            girder(group, m, h, -8);
            bearing(group, m, 0, h, 13, 13);
        }
        const ring = mesh(group, new T.TorusGeometry(85, 3.2, 8, 80), m.brass, 0, 0, 19);
        ring.scale.x = 0.76;
        bearing(group, m, 0, 0, 15, 18);
    }
    return { group, wheels };
}

// The dome holds a separate equatorial instrument, bolted to a pair of
// piers. Its polar axis stays fixed when the shutters open above it.
function observatory(works, m, U) {
    const group = mount(works, SUMMIT + 133, -97);
    for (const sign of [-1, 1]) {
        const x = sign * 118;
        mesh(group, new T.CylinderGeometry(8, 16, 145, 8), m.step, x, -67);
        mesh(group, new T.CylinderGeometry(14, 14, 8, 8), m.brass, x, -19);
        mesh(group, new T.BoxGeometry(32, 8, 10), m.brass, sign * 105);
        bearing(group, m, x, 0, 5, 14);
        mesh(group, new T.OctahedronGeometry(9), m.brass, x, 24).scale.y = 2.2;
    }
    girder(group, m, -135, 0);
    mesh(group, new T.TorusGeometry(93, 4, 9, 112), m.brass);
    const axis = new T.Group();
    group.add(axis);
    axis.rotation.z = -0.43;
    mesh(axis, new T.CylinderGeometry(2.4, 2.4, 196, 8), m.brass);
    for (const sign of [-1, 1]) bearing(axis, m, 0, sign * 93, 0, 8);
    const solar = surface(U, /* glsl */ `
        float latitude = abs(fract(asin(clamp(N.y,-1.,1.))*3.2+.5)-.5);
        float longitude = abs(fract((atan(N.x,N.z)+uTime*.38)*2.546+.5)-.5);
        float lines = stroke(min(latitude,longitude),.024,.08);
        float corona = pow(edge,2.) + 1.2*pow(1.-edge,4.);
        col = gold*(.76 + .42*lines + corona + .4*uPulse + .8*uRelease);
        col += vec3(1.,.88,.5)*pow(1.-edge,8.);
    `);
    mesh(axis, new T.SphereGeometry(23, 40, 24), solar);
    const rings = [80, 68, 51].map((r, i) => {
        const ring = mesh(axis, new T.TorusGeometry(r, 1.8, 7, 88), m.brass);
        mesh(ring, new T.IcosahedronGeometry(i ? 6 : 8, 2), m.brass, r);
        return ring;
    });
    return { group, rings };
}

const SUMMIT = 18 * PITCH;
// Absolute height and azimuth along the score, in measures. Starting a
// section in practice mode therefore visits the same physical station.
const START = { intro: 0, a1: 8, a2: 24, b: 40, midboss: 56, c: 68, climax: 84, outro_loop: 108 };
const TRACK = [
    [0, 0, -0.64], [4, 234, -0.28], [8, 449, -0.11], [12, 644, 0.15], [16, 836, 0.38],
    [24, 1260, 1.51], [32, 1760, 2.54], [40, 2240, 3.71], [48, 2720, 5.57],
    [56, 3090, 6.05], [68, 3210, 6.52], [76, 3650, 6.18], [84, 4200, 4.86],
    [94, SUMMIT, 6.13], [108, SUMMIT, 6.34]
];

function travel(bar, axis) {
    let i = 0;
    while (i < TRACK.length - 2 && TRACK[i + 1][0] <= bar) i++;
    const a = TRACK[Math.max(0, i - 1)], b = TRACK[i], c = TRACK[i + 1], d = TRACK[Math.min(TRACK.length - 1, i + 2)];
    const width = c[0] - b[0];
    const t = T.MathUtils.clamp((bar - b[0]) / width, 0, 1);
    const tangent = (left, point, right) => point[axis] === SUMMIT ? 0 : (right[axis] - left[axis]) * width / (right[0] - left[0]);
    return T.MathUtils.lerp(b[axis], c[axis], t * t * (3 - 2 * t))
        + t * (1 - t) * ((1 - t) * tangent(a, b, c) - t * tangent(b, c, d));
}

// Four hollow chimes on one toothed rail. The carriage and striker use
// the same game coordinates as the orb and the fairies in clockLanes.
function carillon(scene) {
    const rig = new T.Group();
    scene.add(rig);
    const metal = (color) => new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false, fog: false });
    const bronze = metal(0xb38252);
    const rail = new T.BoxGeometry(620, 2, 1);
    for (const y of [81, 87]) mesh(rig, rail, bronze, 0, 400 - y);
    const wheel = new T.Shape();
    for (let i = 0; i <= 56; i++) {
        const r = i % 4 < 2 ? 31 : 26;
        const theta = i * TAU / 56;
        wheel[i ? 'lineTo' : 'moveTo'](r * Math.cos(theta), r * Math.sin(theta));
    }
    const hollow = new T.Path();
    hollow.absarc(0, 0, 23, 0, TAU, true);
    wheel.holes.push(hollow);
    const brass = new T.ExtrudeGeometry(wheel, { depth: .9, bevelEnabled: false });
    const rim = new T.TorusGeometry(21, 1.15, 5, 40);
    const rod = new T.BoxGeometry(1.7, 1, 1);
    const stations = Array.from({ length: 5 }, (_, i) => {
        const gear = mesh(rig, brass, metal(0xe4b165));
        const ring = mesh(gear, rim, metal(i % 2 ? 0x7ceeff : 0xffdc87));
        ring.material.blending = T.AdditiveBlending;
        const rope = mesh(rig, rod, gear.material);
        return { gear, ring, rope, start: -Infinity };
    });
    return { rig, stations, bronze, start: -Infinity };
}

function stepCarillon(state, D) {
    const { rig, bronze, stations, start, train } = state;
    const elapsed = D.bp - start;
    const duration = train ? 17.5 : 14.5;
    rig.visible = elapsed >= 0 && elapsed < duration;
    if (!rig.visible) {
        if (Number.isFinite(start) && (elapsed >= duration || elapsed < -1)) {
            state.start = -Infinity;
            for (const s of stations) s.passenger = null;
        }
        return;
    }
    placeRig(rig, D.cam);
    bronze.opacity = .54 * T.MathUtils.smoothstep(Math.min(elapsed, duration - elapsed), 0, .88);
    for (const s of stations) {
        const { gear, ring, rope, passenger, slot } = s;
        const t = D.bp - s.start;
        if (passenger?.dead && !s.cut) s.cut = D.bp;
        const left = Math.min((s.cut ?? Infinity) + .55 - D.bp, (slot === 4 ? 14 : 12.75) - t);
        gear.visible = !!passenger && t >= 0 && left > 0;
        rope.visible = slot !== 4 && gear.visible;
        if (!gear.visible) {
            if (left <= 0) s.passenger = null;
            continue;
        }
        const { x, y } = passenger;
        const pulse = Math.max(0, 1 - (D.bp - s.strike) * 2);
        const fade = T.MathUtils.smoothstep(Math.min(t, left), 0, .5);
        const drop = y - 84;
        gear.position.set(x - 300, 316 - drop, 0);
        gear.rotation.z = slot === 4 ? -x / 26 : (slot % 2 ? -1 : 1) * (D.v.hand + pulse * .21);
        gear.scale.setScalar(1 + pulse * .16);
        gear.material.color.set(D.v.locked ? 0x7ad0f3 : 0xe4b165);
        gear.material.opacity = fade * (.56 + .23 * pulse);
        ring.material.opacity = fade * (.27 + .65 * pulse);
        const cord = Math.max(.01, drop - 29);
        rope.position.set(x - 300, 316 - cord / 2, 0);
        rope.scale.y = cord;
    }
}

// A pair of smaller regulators in the foreground echoes the tower's
// central clock. The ring is hollow so the passenger stays readable.
function suspension(scene) {
    const rig = new T.Group();
    scene.add(rig);
    const shaft = new T.BoxGeometry(3, 1, 2);
    const bezel = new T.TorusGeometry(42, 2.3, 6, 48);
    const inner = new T.TorusGeometry(35, 1.1, 4, 48);
    const arms = [-1, 1].map(side => {
        const arm = new T.Group();
        rig.add(arm);
        const style = { transparent: true, depthWrite: false, fog: false };
        const brass = new T.MeshBasicMaterial({ ...style, color: 0xc89252 });
        const enamel = new T.MeshBasicMaterial({ ...style, color: side < 0 ? 0x7deaff : 0xffc475,
            blending: T.AdditiveBlending });
        const rods = [-4, 4].map(x => mesh(arm, shaft, brass, x));
        const bob = mesh(arm, bezel, brass);
        mesh(bob, inner, enamel);
        for (let n = 0; n < 12; n++) {
            const angle = n * TAU / 12;
            const tooth = mesh(bob, shaft, enamel, 42 * Math.sin(angle), -42 * Math.cos(angle));
            tooth.rotation.z = angle;
            tooth.scale.y = n % 3 ? 5 : 12;
        }
        return { side, arm, rods, bob, brass, enamel, start: -100 };
    });
    return { rig, arms };
}

function stepSuspension({ rig, arms }, D) {
    rig.visible = false;
    for (const piece of arms) {
        const { arm, rods, bob, brass, enamel, start, side } = piece;
        const t = D.bp - start;
        arm.visible = t >= 0 && t < 17;
        if (!arm.visible) { piece.start = -Infinity; continue; }
        rig.visible = true;
        const p = pendulum(side, t, piece.strikes);
        arm.position.set(p.pivot - 300, 440, 0);
        arm.rotation.z = p.angle;
        const length = Math.max(.01, p.reach - 42);
        for (const rod of rods) {
            rod.scale.y = length;
            rod.position.y = -length / 2;
        }
        bob.position.y = -p.reach;
        bob.rotation.z = side * p.phase * TAU / 6;
        const fade = T.MathUtils.smoothstep(p.reach, 0, 166);
        brass.opacity = .78 * fade;
        enamel.opacity = fade * (.41 + .49 * Math.cos(p.phase * Math.PI) ** 8);
        brass.color.set(D.v.locked ? 0x7ad0f3 : 0xc89252);
    }
    if (rig.visible) placeRig(rig, D.cam);
}

export default {
    id: 3,
    origin({ state, D }, side, project) {
        if (D.sec === 'c' && D.cam.eye[1] - D.cam.target[1] > 232) {
            const p = project(42 * side, -412, 0, -.27);
            if (p) return { ...p, well: true };
        }
        // A brass finial marks every sixth tread. Between turns the
        // stained glass comes into view, then the polar axis at the summit.
        if (state.roof.group.visible) {
            const bearing = state.polar.group.localToWorld(new T.Vector3(side * 118, 0, 5));
            const p = project(bearing.x, bearing.y, bearing.z);
            if (p && p.y > 72) return p;
        }
        let best, cost = Infinity;
        const sample = (angle, radius, y, penalty) => {
            if (Math.abs(y) > 330) return;
            const p = project(-radius * Math.sin(angle), y, -radius * Math.cos(angle));
            if (!p || p.y < 72 || (side && side * (p.x - 300) < 25)) return;
            const d = Math.hypot(p.y - 158, p.x - 300 - side * 126) + penalty;
            if (d < cost) { cost = d; best = p; }
        };
        for (const level of state.levels) {
            if (!level.visible) continue;
            for (let i = 0; i < SIDES; i++) {
                const angle = TAU * i / SIDES + state.tower.rotation.y;
                sample(angle, 191, level.position.y + PITCH * i / SIDES + 29, 0);
                sample(angle, WALL - 1, level.position.y + 151, 110);
                sample(angle, WALL - 6, level.position.y + 247, 140);
            }
        }
        return best;
    },
    shots: shots(
        {
            eye: [0, 32, 151],
            target: [0, 0, -150],
            fov: 1.13,
            sway: 0.85,
            fog: { near: 205, far: 670, color: MIST },
            post: { bloom: 0.62, bloomPulse: 0.055, threshold: 0.58, exposure: 0.83, ca: 0.21, grain: 0.014, vignette: 0.58 },
            p: { glass: 0.75, light: 0.83, crown: 0 }
        },
        {
            title: { eye: [0, 20, 157], target: [0, 94, -135] },
            intro: { eye: [0, -21, 165], target: [0, 73, -122], roll: 0.038, fov: 1.35, p: { glass: 0.86 } },
            a1: { eye: [-28, 12, 157], target: [17, 7, -154], roll: -0.045, fov: 1.27, dur: 285 },
            a2: {
                eye: [-103, 23, 115], target: [-64, -60, -129], roll: -0.126, dur: 290,
                p: { glass: 0.67 }, post: { gain: [0.87, 0.96, 1.09] }
            },
            b: {
                eye: [69, -21, 139], target: [-12, 80, -107], roll: 0.103, sway: 1.04, dur: 205,
                p: { glass: 1.02 }, post: { bloom: 0.75, gain: [1.06, 1, 0.95] }
            },
            midboss: {
                eye: [0, 41, 169], target: [0, 16, -120], sway: 0.46, dur: 174,
                p: { glass: 0.38, light: 0.65 }, post: { exposure: 0.69 }
            },
            c: {
                eye: [67, 65, 136], target: [-24, -281, -44], roll: 0.17, dur: 320, fov: 1.24,
                p: { glass: 0.7 }, post: { gain: [0.95, 0.96, 1.12] }
            },
            climax: {
                eye: [0, 0, 147], target: [0, 123, -136], fov: 1.26, sway: 1.25, dur: 275,
                p: { glass: 1, crown: 1 }, post: { bloom: 0.88, threshold: 0.5 }
            },
            outro_loop: {
                eye: [-33, 49, 139], target: [10, 168, -152], dur: 268, p: { crown: 1 }
            },
            boss: {
                eye: [0, 59, 163], target: [0, 98, -127], sway: 0.56, dur: 232,
                p: { light: 0.65, crown: 1 }, post: { exposure: 0.75, bloom: 0.5 }
            },
            clear: {
                eye: [0, 72, 161], target: [0, 226, -130], dur: 260,
                p: { light: 1, crown: 1 }, post: { bloom: 0.8, exposure: 0.91 }
            }
        }
    ),

    build({ scene, U }) {
        for (const k of ['uStop', 'uRelease', 'uHand', 'uGlass', 'uLight']) U[k] = { value: 0 };
        U.uChase = { value: new T.Vector3() };
        const m = materials(U);
        const sky = makeSky(U, {
            tex: loadTex('s3_sky'),
            top: 0x151031,
            horizon: 0x674576,
            texV: [-0.05, 0.93],
            texStrength: 0.8,
            stars: 0.65,
            aurora: 0.16,
            auroraColors: [0xff9293, 0x5389e6],
            moon: 1,
            moonSize: 0.022
        });
        U.uMoonDir.value.set(0.31, 0.61, -1).normalize();
        const tower = new T.Group();
        scene.add(sky, tower);
        const base = landing(m);
        const levels = Array.from({ length: 6 }, (_, i) => (i ? base.clone() : base));
        tower.add(...levels);
        const roof = rooftop(m, tower);
        // Both caps lie inside the continuously covered part of the tower.
        // The upper one follows the last landing down and dissolves into sky.
        const haze = new T.CircleGeometry(615, 32);
        const hazeMat = new T.MeshBasicMaterial({ color: new T.Color(...MIST), fog: false });
        mesh(scene, haze, hazeMat, 0, -510, 0).rotation.x = -Math.PI / 2;
        const ceiling = mesh(scene, haze, hazeMat.clone(), 0, 510, 0);
        ceiling.rotation.x = Math.PI / 2;
        ceiling.material.transparent = true;
        ceiling.material.depthWrite = false;
        // Draw the sky veil before the motes and glass shafts regardless of
        // their object centres crossing the plane as the camera tilts.
        ceiling.renderOrder = -800;
        const works = new T.Group();
        tower.add(works);
        const clock = astrolabe(works, U, m);
        const winding = transmission(works, m, 1810, -2.69, false);
        const regulator = transmission(works, m, 3210, 0, true);
        const polar = observatory(works, m, U);
        const dust = makeMotes(U, {
            count: 420,
            area: [405, 680, 280],
            center: [0, 0, -111],
            near: 100,
            period: 400,
            scrollMul: 0,
            colors: [0xffe4a4, 0x8dbaff, 0xfffcf4],
            size: 2.9,
            twinkle: 0.64,
            drift: [13, 17, 14],
            opacity: 0.75,
            place: 'p.y = mod(p.y-uScroll*.78+340.,680.)-340.; fade *= 1.-smoothstep(258.,334.,abs(p.y));'
        });
        scene.add(dust);
        return { tower, levels, clock, works, winding, regulator, polar, sky, roof, ceiling,
            suspension: suspension(scene), carillon: carillon(scene) };
    },

    onSection(st, D) {
        const v = D.v;
        if (D.f === 1) {
            for (const arm of st.suspension.arms) arm.start = -100;
            st.carillon.start = -Infinity;
            for (const s of st.carillon.stations) { s.passenger = null; s.start = -Infinity; }
        }
        if (v.time === undefined) Object.assign(v, { delay: 0, time: 0, hand: 0, goal: 0, release: 0, stop: 0, swing: 0, pulse: 0, glint: 0, chimes: [] });
        v.locked = false;
    },

    onBeat(st, D, beat, down) {
        if (!D.v.locked) D.v.goal += TAU / 24;
        if (down && !D.v.locked) D.v.release = Math.max(D.v.release, 0.15);
    },

    onEvent(st, D, e) {
        if (e.name === 'carillon') {
            st.carillon.start = e.start;
            st.carillon.train = e.train;
        }
        if (e.name === 'carrier') Object.assign(st.carillon.stations[e.slot], e, { strike: -Infinity, cut: null });
        if (e.name === 'chime') st.carillon.stations[e.slot].strike = D.bp;
        if (e.name === 'swing') Object.assign(st.suspension.arms[e.side > 0 ? 1 : 0], {
            start: e.start, strikes: e.strikes
        });
        if (e.name === 'motif') {
            D.v.chimes.push({ start: D.v.swing, side: e.side, power: e.strength, entry: e.part === 'entry' });
        }
        if (e.name === 'freeze') D.v.locked = true;
        // Several enemies can release their stopped shots on the same beat.
        if (e.name === 'tick' && D.v.lastTick !== D.f) {
            D.v.lastTick = D.f;
            if (D.v.locked) D.shake = Math.max(D.shake, 1.5);
            D.v.locked = false;
            D.v.release = 1;
            D.v.goal += TAU / 12;
        }
    },

    update(st, D, { U }) {
        const { clock, levels, tower, sky, roof, ceiling } = st,
            v = D.v,
            p = D.cur.p;
        const delta = D.bp - (v.previousBeat ?? D.bp);
        v.previousBeat = D.bp;
        const bars = D.sectionBar;
        // Move with the phrases between shot changes, keeping the camera on
        // the inside of the banister even on the widest bank over the well.
        const arc = (start, end) => (bars > start && bars < end ? Math.sin((Math.PI * (bars - start)) / (end - start)) ** 2 : 0);
        // Follow the pendulum through the first rest, then look back down
        // the rods as the bridge passes under the lift.
        if (D.sec === 'intro') D.cam.target[1] += 31 * arc(0, 6) - 36 * arc(6, 12);
        if (D.sec === 'a1') {
            D.cam.target[0] -= 59 * arc(4, 14);
            D.cam.target[1] -= 36 * arc(-2, 4) + 92 * arc(4, 14);
        }
        if (D.sec === 'a2') {
            D.cam.target[1] -= 116 * arc(4, 16);
            D.cam.roll -= 0.13 * arc(4, 16);
        }
        if (D.sec === 'b') D.cam.eye[0] -= 86 * arc(4, 13);
        if (D.sec === 'c') {
            // Look along the lift's axis. Leave a small horizontal offset
            // even at the steepest angle so the camera never flips its up.
            const lean = arc(1, 16);
            D.cam.eye[0] -= 50 * lean;
            D.cam.eye[2] -= 77 * lean;
            D.cam.target[0] += 24 * lean;
            D.cam.target[2] += 36 * lean;
            D.cam.roll += .27 * lean;
        }
        if (D.sec === 'climax') {
            D.cam.target[1] += 62 * arc(5, 15);
            D.cam.eye[0] -= 49 * arc(12, 23);
        }
        // Accumulate just the musical time lost to a freeze, letting the lift
        // catch up progressively. The first unlocked frame cannot skip ahead.
        const dt = delta >= 0 && delta < 1 ? delta : 0;
        if (v.locked) v.delay += dt / 4;
        else {
            v.time++;
            v.swing += dt;
            v.delay *= 0.989;
            v.hand += (v.goal - v.hand) * 0.24;
            v.release *= 0.85;
        }
        const start = START[D.sec];
        const bar = start === undefined ? (D.sec === 'title' ? 0 : 116) : start + bars - v.delay;
        if (!v.locked || v.climb === undefined) {
            v.climb = travel(bar, 1);
            v.spin = travel(bar, 2);
        }
        v.stop += ((v.locked ? 1 : 0) - v.stop) * 0.26;
        v.pulse += ((v.locked ? 0 : D.pulse) - v.pulse) * 0.36;
        v.glint += (v.release - v.glint) * 0.33;
        U.uScroll.value = v.climb;
        U.uTime.value = v.time / 60;
        U.uHand.value = v.hand;
        U.uPulse.value = v.pulse;
        U.uStop.value = v.stop;
        U.uRelease.value = v.glint;
        U.uGlass.value = p.glass;
        U.uLight.value = p.light;
        // Use the time of the escapement, so the travelling light and
        // camera follow the same rest and release as the gear train.
        const swing = v.swing * TAU / 4;
        const chase = U.uChase.value.set(0, 0, swing);
        let pan = 0;
        for (let i = v.chimes.length - 1; i >= 0; i--) {
            const note = v.chimes[i];
            const age = v.swing - note.start;
            const length = note.entry ? 4 : 1.5;
            if (age >= length) { v.chimes.splice(i, 1); continue; }
            const amount = note.power * T.MathUtils.smoothstep(age, 0, .22) * (1 - T.MathUtils.smoothstep(age, .22, length));
            if (note.side <= 0) chase.x = Math.max(chase.x, amount);
            if (note.side >= 0) chase.y = Math.max(chase.y, amount);
            if (note.entry) pan += note.side * note.power * Math.sin(Math.PI * age / length) ** 2;
        }
        D.cam.target[0] += 13 * T.MathUtils.clamp(pan, -1, 1);
        tower.rotation.y = v.spin;
        for (let i = 0; i < levels.length; i++) {
            const h = (Math.floor(v.climb / PITCH) + i - 3) * PITCH;
            levels[i].visible = h < SUMMIT;
            levels[i].position.y = h - v.climb;
        }
        const height = SUMMIT - v.climb;
        roof.group.visible = height < 540;
        ceiling.position.y = Math.min(510, height - 8);
        ceiling.material.opacity = T.MathUtils.smoothstep(height, 200, 510);
        ceiling.visible = ceiling.material.opacity > 0;
        if (roof.group.visible) {
            roof.group.position.y = height;
            const open = T.MathUtils.smoothstep(313 - height, 0, 313);
            const bar = D.sec === 'climax' ? bars : 0;
            const tint = bar >= 18 ? 0xffc054 : bar >= 14 ? 0xff6875 : bar >= 10 || v.locked ? 0x7ddaff : 0xffe6a3;
            roof.crystal.color.set(tint).multiplyScalar(1 + 2 * U.uPulse.value);
            roof.halo.opacity = 0.8 * (1 - T.MathUtils.smoothstep(height, 65, 300));
            for (let i = 0; i < roof.ribs.length; i++) {
                roof.ribs[i].rotation.x = -open * (0.41 + 0.36 * (i % 2));
            }
        }
        sky.material.uniforms.uBright.value = 0.75 + p.crown * 0.68;
        const t = v.time / 60;
        D.cam.eye[0] += 18 * p.crown * Math.sin(t * 0.32);
        // Hold the framing as well as the lift. Ease out the difference
        // from the music director over the first beat after the pawl opens.
        if (v.locked) {
            v.heldCamera ??= D.cam;
            D.cam = v.heldCamera;
            v.resume = 0;
        } else if (v.heldCamera) {
            v.resume += dt;
            D.cam = mix(v.heldCamera, D.cam, T.MathUtils.smoothstep(v.resume, 0, 1));
            if (v.resume >= 1) v.heldCamera = null;
        }
        stepSuspension(st.suspension, D);
        stepCarillon(st.carillon, D);
        const { works, winding, regulator, polar } = st;
        works.position.y = -v.climb;
        // Cull whole stations only beyond both caps, including the lowest
        // counterweight. The painted metal has already dissolved into fog.
        for (const { group } of [clock, winding, regulator, polar]) {
            const h = group.position.y - v.climb;
            group.visible = h > -685 && h < 1010;
        }
        clock.long.rotation.z = -v.hand;
        clock.short.rotation.z = 1.8 - v.hand / 12;
        clock.outer.rotation.z = -v.hand * 0.13;
        for (const { gear, ratio, phase } of clock.train) gear.rotation.z = phase - clock.outer.rotation.z * ratio;
        // Catch the first two turns on the pickups to beats 36 and 40.
        // The first catch is on the right, the answer is on the left.
        const beat = D.bp;
        const turn = Math.max(0, Math.min(1, (beat - 36) / 3)) + Math.max(0, beat - 40) / 2;
        clock.pendulum.rotation.z = .34 * (beat < 35 ? -Math.sin(beat * TAU / 4) : Math.cos(turn * Math.PI));
        const h = clock.group.position.y - v.climb;
        const bob = h - 94 - 174 * Math.cos(clock.pendulum.rotation.z);
        const glimmer = 0.58 + v.pulse * 0.38 + v.glint * 0.65 + .35 * Math.max(chase.x, chase.y);
        const fade = (y) => 1 - T.MathUtils.smoothstep(Math.abs(y), 190, 389);
        // The bare bulb and its additive sprite bypass the brass shader's
        // falloff. Dim both before they reach the player's dodging lane.
        const bulb = fade(bob) * (0.12 + 0.88 * T.MathUtils.smoothstep(bob, -106, -22));
        clock.sun.material.color.setRGB(1 - 0.65 * v.stop, 0.74, 0.26 + 0.74 * v.stop).multiplyScalar(bulb);
        clock.gleam.material.opacity = glimmer * bulb;
        clock.spark.material.opacity = glimmer * fade(h);
        for (const drive of [winding, regulator]) {
            drive.wheels[0].rotation.z = v.hand * 0.19;
            drive.wheels[1].rotation.z = (TAU * 0.8) / 40 - v.hand * 0.19;
        }
        for (const [i, ring] of polar.rings.entries()) {
            ring.rotation.y = i * 1.14 + t * (i % 2 ? -0.34 : 0.23);
            ring.rotation.z = v.hand * (0.03 + i * 0.044);
        }
    }
};
