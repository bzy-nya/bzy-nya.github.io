// Stage 6 — The motion of the stars has stopped. A slow, fractured vortex
// is still alive behind them. Everything here is addressed by world ray.
import { THREE, canvasTex, rand } from '../lib.js';

// Grow a deterministic field of branching paths once. The fragment shader
// samples its density at two different depths in the storm. Mipmaps resolve
// the finest forks when the field of view changes.
function filaments() {
    const random = rand(62038);
    return canvasTex(
        1536,
        1536,
        (g, w) => {
            g.fillStyle = '#000';
            g.fillRect(0, 0, w, w);
            g.translate(w / 2, w / 2);
            g.scale(w / 7, w / 7);
            g.strokeStyle = '#fff';
            g.lineJoin = g.lineCap = 'round';
            function grow(x, y, angle, length, width, order) {
                const steps = 5 + order * 2;
                const bend = (random() - 0.5) * 0.11;
                let turn = angle;
                for (let j = 0; j < steps; j++) {
                    turn += (angle - turn) * 0.18 + (random() - 0.5) * 0.69 + bend;
                    const d = (length * (0.55 + 0.9 * random())) / steps;
                    const nx = x + d * Math.cos(turn);
                    const ny = y + d * Math.sin(turn);
                    const size = width * (1 - (0.74 * j) / steps);
                    g.globalAlpha = 0.52 + order * 0.105;
                    g.lineWidth = size;
                    g.beginPath();
                    g.moveTo(x, y);
                    g.lineTo(nx, ny);
                    g.stroke();
                    if (order && j % 3 === 1 && j < steps - 1) {
                        const fork = (random() > 0.5 ? 1 : -1) * (0.41 + 0.76 * random());
                        grow(nx, ny, turn + fork, length * (0.26 + 0.32 * random()), size * 0.57, order - 1);
                    }
                    x = nx;
                    y = ny;
                }
            }
            for (let i = 0; i < 26; i++) {
                const a = (i + random() * 0.91) * ((Math.PI * 2) / 26);
                const reach = random() ** 1.5;
                grow(
                    0.76 * Math.cos(a),
                    0.76 * Math.sin(a),
                    a - 0.24 + random() * 0.43,
                    0.51 + reach * 1.78,
                    0.008 + reach * 0.016,
                    reach > 0.55 ? 4 : 3
                );
            }
        },
        { srgb: false }
    );
}

// Two periodic turbulence channels. The same lattice is used across the
// whole celestial sphere, including the back and the poles.
function turbulence() {
    const n = 384;
    const random = rand(62183);
    const field = new Float32Array(n * n * 2);
    const smooth = (t) => t * t * (3 - 2 * t);
    let sum = 0;
    for (let cells = 6, strength = 1; cells <= n; cells *= 2, strength *= 0.57) {
        const grid = Float32Array.from({ length: cells * cells * 2 }, random);
        sum += strength;
        for (let y = 0; y < n; y++) {
            const j = (y * cells) / n,
                iy = Math.floor(j),
                v = smooth(j - iy);
            const row = iy * cells,
                next = ((iy + 1) % cells) * cells;
            for (let x = 0; x < n; x++) {
                const i = (x * cells) / n,
                    ix = Math.floor(i),
                    u = smooth(i - ix),
                    right = (ix + 1) % cells;
                for (let k = 0; k < 2; k++) {
                    const a = grid[(row + ix) * 2 + k] * (1 - u) + grid[(row + right) * 2 + k] * u;
                    const b = grid[(next + ix) * 2 + k] * (1 - u) + grid[(next + right) * 2 + k] * u;
                    field[(y * n + x) * 2 + k] += ((1 - v) * a + v * b) * strength;
                }
            }
        }
    }
    const data = Uint8Array.from(field, (x) => Math.round((x * 255) / sum));
    const tex = new THREE.DataTexture(data, n, n, THREE.RGFormat);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
}

const fragmentShader = /* glsl */ `
    varying vec3 vRay;
    uniform sampler2D uMist, uForks;
    uniform vec3 uEyeDir;
    uniform vec2 uTransit;
    uniform float uTime, uPulse, uOpen, uDawn, uChime, uEyeSize;

    mat2 spin(float a){
        return mat2(cos(a),sin(a),-sin(a),cos(a));
    }
    vec2 wisps(vec2 q){
        return texture2D(uMist,q).rg-.5;
    }
    // A star occupies a fraction of a world-space cell. Broaden the kernel
    // and conserve the flux when a star would be smaller than one pixel.
    float field(vec3 p, float gate) {
        vec3 a = fract(floor(p)*vec3(.1031,.103,.0973));
        a += dot(a,a.yxz+33.33);
        vec3 h = fract((a.xxy+a.yxx)*a.zyx);
        vec3 d = fract(p)-.5+(h-.5)*.41;
        vec3 fw = fwidth(p);
        float area = .013+.058*dot(fw,fw);
        float luma = fract(dot(h,vec3(9.7,15.8,27.5)));
        return smoothstep(gate,1.,luma)*exp(-dot(d,d)/area)*(.013/area)
            *(.84+.16*sin(h.y*31.+uTime*(.44+h.z)));
    }

    void main(){
        vec3 ray = normalize(vRay);
        float t = uTime;

        // A tilted Milky Way crosses the back of the vortex. Cartesian
        // projections avoid a longitude seam during steep camera banks.
        vec2 dust = wisps(ray.xy*.69+ray.z*vec2(.65,.39)+vec2(.0016*t,0.));
        vec2 veil = wisps(ray.zy*1.81+ray.x*vec2(-.42,.84)+dust*.29);
        float height = dot(ray,vec3(-.59,.78,.21))+.23*dust.x+.076*veil.y;
        float belt = exp(-8.*abs(height));
        float cloud = smoothstep(-.28,.39,dust.y+.65*veil.x);
        vec3 sky = vec3(.005,.003,.018)
            + mix(vec3(.021,.009,.042),vec3(.011,.026,.067),cloud)*(.59+cloud);
        sky += mix(vec3(.094,.018,.172),vec3(.069,.11,.21),cloud)
            *belt*(.26+cloud)*(.65+.83*veil.y);
        float stars = field(ray*94.,.89)*.74 + field(ray*185.+13.,.84)*(.37+belt*.32);
        sky += stars*vec3(.73,.82,1.);

        // Stereographic coordinates about the eye, in units of its angular
        // radius. The mask excludes the antipode without any polar cut.
        vec3 axis = normalize(uEyeDir);
        vec3 base = abs(axis.y)<.99 ? vec3(0,1,0) : vec3(0,0,1);
        vec3 right = normalize(cross(axis,base));
        vec3 up = cross(right,axis);
        float facing = dot(ray,axis);
        vec2 p = vec2(dot(ray,right),dot(ray,up))/(max(1.+facing,.2)*tan(uEyeSize*.5));
        float r = length(p);
        vec2 n = p/max(r,.001);

        // Differential rotation pulls the dusty edge into long streamers.
        // The two fork systems twist in opposite directions and at different
        // rates. The dark core itself has no emissive outline.
        float twist = .23*sin(r*1.86-t*.096) + .43/(.47+r);
        vec2 curl = spin(t*.023+twist)*p;
        vec2 wind = wisps(curl*.29+vec2(.006*t,.21));
        vec2 knots = wisps(curl*.84+wind*.46);
        vec2 flow = wind*.29+knots*.068;
        vec2 plume = wisps(spin(t*.018+twist*.42)*n*1.06+p*.051+flow);
        vec2 thread = wisps(n*2.85+p*.14+wind*.32+knots*.076);
        float limb = r - .98 + wind.x*.47 + knots.y*.18 + plume.y*.22;
        float open = smoothstep(-.17,.094,limb);
        float spread = max(0.,limb);
        float corona = exp(-spread*1.98)*open;
        float density = max(.0,.43+plume.x*1.55+knots.x*.9+thread.x*.75);
        float tone = smoothstep(-.17,.22,wind.y+plume.x*.61);
        vec3 violet = vec3(.203,.039,.41);
        vec3 frost = vec3(.081,.26,.56);
        vec3 colour = mix(violet,frost,tone);
        float energy = .76+.19*uOpen+.054*uChime+.027*uPulse+.11*uDawn;
        vec3 core = mix(vec3(.0009,.0004,.005),vec3(.011,.003,.029),smoothstep(.15,.95,r));
        vec3 storm = mix(core,sky,smoothstep(-.13,.53,limb));
        storm += colour*corona*density*energy;
        storm += violet*exp(-abs(limb+.013)*14.)*density*density*.44;

        vec2 root = (curl+flow)/7.+.5;
        vec2 branch = (spin(.72-t*.015-.31*twist)*p-flow*.74)/7.+.5;
        float bolts = texture2D(uForks,root).r;
        float lace = texture2D(uForks,branch).r;
        float glow = texture2D(uForks,root,2.4).r;
        float mask = open*(1.-smoothstep(2.17,3.37,r)) * exp(-.68*spread);
        vec3 charge = mix(vec3(.52,.21,.97),vec3(.39,.77,1.),tone);
        storm += mask*(charge*(bolts*.92+glow*.52)+violet*lace*.72)*energy;
        storm += sky*min(.07,r*.06)*(1.-open);
        if (uTransit.x > 0.) {
            // Warm photosphere behind a dark limb. The thin outer light
            // survives full coverage, with the old storm as its corona.
            float moon = length(p - vec2(.14*uTransit.y,uTransit.y));
            float lit = smoothstep(.94,.97,moon);
            float disc = 1.-smoothstep(.995,1.02,r);
            vec3 gold = vec3(1.,.61,.26);
            float fire = .19+.48*pow(r,4.)+.24*thread.x+.15*knots.x;
            vec3 sun = gold*max(.1,fire)+vec3(.09,.033,.08);
            vec3 transit = mix(storm,mix(core,sun,lit),disc);
            transit += gold*exp(-abs(r-1.)*29.)*(.58+.47*density);
            transit += gold*(.64*bolts+.45*lace+.18)*corona;
            storm = mix(storm,transit,uTransit.x);
        }
        gl_FragColor = vec4(mix(sky,storm,smoothstep(.22,.6,facing)),1.);
    }`;

export function heavens(U) {
    const sky = new THREE.Mesh(
        new THREE.SphereGeometry(1800, 40, 28),
        new THREE.ShaderMaterial({
            uniforms: { ...U, uMist: { value: turbulence() }, uForks: { value: filaments() } },
            side: THREE.BackSide,
            depthTest: false,
            depthWrite: false,
            vertexShader: `
            varying vec3 vRay;
            void main(){
                vRay=position;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
                gl_Position.z=gl_Position.w;
            }`,
            fragmentShader
        })
    );
    sky.userData.followCamera = true;
    sky.frustumCulled = false;
    sky.renderOrder = -2000;
    return sky;
}
