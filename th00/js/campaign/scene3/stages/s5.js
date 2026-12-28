// 星界・日蚀回廊 — a ruined viaduct being reeled into an eclipse.
// The sun, lensed star field and light on the broken masonry share a direction.
import { shots, poseCamera } from '../engine.js';
import { THREE, loadTex, NOISE, rand, makeMotes, makeMist } from '../lib.js';
import { stream } from '../stream.js';
import { eclipseView } from '../../slingshot.js';

const TAU = Math.PI * 2;

// All sky math is in angular coordinates, so the photosphere stays round
// when the camera rolls. The two halves of the disk pass behind/in front.
function blackSun(scene, U, uniforms) {
    const sky = new THREE.Mesh(
        new THREE.SphereGeometry(1950, 44, 28),
        new THREE.ShaderMaterial({
            uniforms: { ...U, ...uniforms, nebula: { value: loadTex('s5_nebula') } },
            side: THREE.BackSide,
            depthWrite: false,
            depthTest: false,
            vertexShader: `
            varying vec3 vRay;
            void main(){
                vRay=position;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
            fragmentShader: `
            ${NOISE}
            uniform sampler2D nebula;
            uniform vec3 uMoonDir;
            uniform vec2 uShadow, uEscape;
            uniform float uTime,uPulse,uRadius,uContact,uFlare,uWake,uBar,uLift;
            varying vec3 vRay;
            float stars(vec2 p,float scale){
                p*=scale;
                vec2 ip=floor(p);
                float h=hash12(ip);
                vec2 q=fract(p)-.5+.48*(vec2(h,fract(h*37.1))-.5);
                float area=.01+.09*dot(fwidth(p),fwidth(p));
                return smoothstep(.91,1.,h)*exp(-dot(q,q)/area)*(.01/area)*(.68+.29*sin(uTime*1.6+h*90.));
            }
            void main(){
                vec3 ray=normalize(vRay);
                vec3 right=normalize(cross(uMoonDir,vec3(0.,1.,0.)));
                vec3 up=cross(right,uMoonDir);
                vec2 p=vec2(dot(ray,right),dot(ray,up))/uRadius;
                float r=max(length(p),.0001);
                vec2 n=p/r;
                float a=atan(p.y,p.x);
                float t=uTime;
                // Chromatic deflection of the nebula outside the limb.
                vec2 q=vec2(atan(ray.x,-ray.z),asin(ray.y));
                float bend=(.095+.035*uWake)/max(.6,r*r);
                // A ripple on the escaping limb, travelling out through
                // the lensed sky. The hot edge dims behind the live beads.
                float wake=mix(uEscape.x,uEscape.y,smoothstep(-.18,.18,n.x));
                bend+=.065*wake*exp(-7.*abs(r-1.-1.3*(1.-wake)));
                q-=bend*n;
                vec2 v=q*vec2(.52,.63)+vec2(.42,.54)+vec2(t*.0016,0.);
                vec3 sky=texture2D(nebula,v).rgb;
                sky.r=texture2D(nebula,v+.042*bend*n).r;
                sky+=texture2D(nebula,v*2.7+.13).bgr*vec3(.11,.12,.23);
                sky*=vec3(.86,.61,1.04)*(1.36-uContact*.5);
                sky+=vec3(.53,.58,1.)*(stars(q,92.)+stars(q,223.)*.55);
                // Folded, moving plasma tongues at the edge, with a much
                // softer envelope of long coronal streamers.
                vec3 gas=vec3(n*4.8,t*.106+r*.17);
                float f=fbm3(gas);
                float jets=fbm3(gas*4.2+vec3(r*.19,t*.014,0.));
                float limb=r-1.-.025*f-.011*jets;
                float outer=max(limb,0.);
                float halo=exp(-outer*2.9)*(1.+f*.7);
                float corona=exp(-outer*(6.6+f*3.1+jets*3.2));
                float beads=pow(max(0.,dot(n,normalize(vec2(cos(t*.22),sin(t*.22))))),70.);
                vec3 amber=vec3(1.,.34,.067);
                vec3 violet=vec3(.41,.084,.54);
                vec3 heat=mix(amber,vec3(1.,.12,.03),clamp(.24+f*.42,0.,1.));
                float lum=.81+uPulse*.068+uFlare*.82;
                sky+=violet*halo*(.32+.34*uFlare)+heat*corona*lum*(.51+jets*.36+.17*uBar);
                sky+=heat*exp(-abs(limb)*24.)*lum*(1.9+f);
                sky+=vec3(1.,.84,.5)*exp(-abs(limb)*104.)*(2.+uFlare*2.);
                // The receding crescent vanishes on the totality cue.
                float occult=length(p+vec2(.37,-.1)*(1.-uContact));
                vec3 core=vec3(.003,.001,.012)+vec3(.018,.004,.018)*pow(min(1.,r),6.);
                vec3 sun=vec3(2.4,1.22,.39)*(.89+f*.24);
                sky=mix(sky,mix(core,sun,smoothstep(.991,1.,occult)),1.-smoothstep(-.02,.0,limb));
                sky+=vec3(1.,.76,.39)*beads*exp(-abs(limb)*21.)*(1.7+4.*uFlare);
                // Inclined orbit. Its back edge bends up over the black disc.
                vec2 disk=mat2(.982,.189,-.189,.982)*p;
                disk.y-=.14*sin(disk.x*.41+t*.09);
                float front=step(disk.y,0.);
                float y=disk.y-(1.-front)*.89*exp(-disk.x*disk.x*.49);
                float orbit=length(vec2(disk.x,y*5.6));
                float strand=abs(orbit-2.18);
                float band=exp(-strand*4.6)*(1.-smoothstep(3.,4.7,orbit));
                float phase=orbit*57.+sin(a*4.-t)*1.3+jets*3.-t*1.6;
                float threads=.49+.47*sin(phase)*(1.-smoothstep(1.7,3.8,fwidth(phase)));
                float mask=mix(smoothstep(.96,1.13,r),.72,front);
                sky+=mix(vec3(1.,.36,.1),vec3(.51,.11,.41),smoothstep(1.7,2.7,orbit))*
                    band*mask*(.3+.64*threads)*(.72+uWake*.7+uFlare);
                sky+=vec3(.39,.075,.16)*exp(-abs(disk.y)*21.)*smoothstep(.97,1.6,r)*(.41+uWake);
                // The entering bank swallows one limb and its streamers.
                // Keep the edge hot at totality, even under the shadow.
                float shade=mix(uShadow.x,uShadow.y,smoothstep(-.55,.55,n.x));
                sky*=1.-.78*shade*(1.-smoothstep(1.05,2.7,r))*(1.-.85*uFlare);
                sky*=1.-.54*uLift*exp(-.38*outer);
                sky+=mix(vec3(.33,.06,.55),vec3(.69,.24,.05),step(0.,n.x))*wake
                    *exp(-5.*abs(limb))*smoothstep(.42,.91,abs(n.x));
                gl_FragColor=vec4(sky,1.);
            }`
        })
    );
    sky.renderOrder = -1000;
    sky.userData.followCamera = true;
    sky.frustumCulled = false;
    scene.add(sky);
}

// The bridge is assembled from separate voussoirs, paving, gold inlays and
// split shafts. The same deformation is applied to every vertex at a joint.
const buckle = `
    // Both halves of the arch hinge at their bases. Parts on the same
    // voussoir share a pivot, including its metal inlay.
    if (instanceMatrix[3].y > 6.) {
        float bank=sign(instanceMatrix[3].x);
        float angle=-bank*uLift*1.17;
        mat2 hinge=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
        vec2 pivot=vec2(67.*bank,7.)*arrival;
        p.xy=pivot+hinge*(p.xy-pivot);
    }
    float z=p.z-uScroll;
    float phase=sin(z*.0064)+.44*sin(z*.014+.5);
    float drop=smoothstep(0.,860.,-p.z);
    float twist=.16*phase+drop*(.52+1.6*uRift);
    float h=p.y;
    p.y=p.x*sin(twist)+h*cos(twist)+8.*cos(z*.014)-drop*78.;
    p.x=p.x*cos(twist)+phase*19.-h*sin(twist);
    float pull=uRift*smoothstep(65.,430.,-wrapZ(anchor));
    p.xy += (instanceMatrix[3].xy + vec2(0.,90.))*pull*(.38+seed)*arrival;
`;
// Each bass accent travels out of the vanishing point down one arcade.
// The same front darkens the stone and picks out its bronze fillets.
const bass = `
    uniform vec3 uBass[3];
    float passing(vec3 p){
        float side = smoothstep(-59.,59.,p.x)*2.-1.;
        float level = 0.;
        for(int i=0;i<3;i++){
            vec3 wave=uBass[i];
            float span=1.-smoothstep(0.,118.,abs(p.z-wave.x));
            level=max(level,wave.y*span*(1.-max(0.,-side*wave.z)));
        }
        return level;
    }
`;
const basalt = `
    ${bass}
    uniform sampler2D uStone;
    uniform vec3 uMoonDir;
    uniform float uFlare,uWake,uBar;
    void main(){
        vec3 n=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
        vec3 v=normalize(cameraPosition-vWorld);
        vec3 space=vec3(vWorld.xy,vWorld.z-uScroll);
        vec2 st=vec2(space.x+.31*space.y,space.z+space.y*.58)*.026;
        vec3 grain=texture2D(uStone,st).rgb;
        float light=max(0.,dot(n,uMoonDir));
        float hot=pow(max(0.,dot(n,normalize(v+uMoonDir))),11.);
        float rim=pow(1.-abs(dot(v,n)),3.);
        vec3 c=vTint*(vec3(.138,.13,.255)+vec3(1.,.47,.26)*light)*(.55+grain*8.);
        c+=vec3(.23,.074,.054)*(hot+.42*rim)*(.55+uFlare+.46*uBar);
        c+=vec3(.08,.035,.15)*max(.0,n.y)*(.18+grain.r*2.1);
        vec2 uv=abs(vP.xy);
        float bevel=1.-smoothstep(.457,.498,max(uv.x,uv.y));
        if (vP.z>.49) c*=.64+.36*bevel;
        if(vP.y>.499 && vTint.b<.2) {
            vec2 tile=vP.xz*vec2(1.38,1.);
            float r=length(tile);
            float a=atan(tile.y,tile.x);
            float rosette=min(abs(r-.28),abs(r-.33));
            float needle=abs(r-(.07+.15*pow(abs(cos(a*4.)),6.)));
            float frame=abs(max(abs(vP.x),abs(vP.z))-.456);
            float line=min(min(rosette,needle),frame);
            float aa=max(.005,fwidth(r)*.74);
            c+=vec3(.34,.14,.039)*(.35+uBar*.39+uWake)*(.006/aa)*(1.-smoothstep(.0,aa,line));
        }
        c*=1.-.49*passing(vWorld);
        gl_FragColor=vec4(c,1.);
        #include <fog_fragment>
    }`;
const inlay = `
    ${bass}
    uniform float uFlare,uWake,uBar;
    void main(){
        float line=pow(.5+.5*cos(.052*(vWorld.z-uScroll)+uTime*4.),6.);
        vec3 col=vTint*(.21+line*.35+.24*uBar+.82*uFlare+uWake*.48+1.24*passing(vWorld));
        gl_FragColor=vec4(col,1.);
        #include <fog_fragment>
    }`;

function arcade(scene, U, uniforms) {
    const r = rand(5007);
    const slabs = [],
        gilding = [],
        shafts = [],
        debris = [],
        blocks = [],
        arch = [];
    const opts = { uniforms, near: 240, period: 1456, declarations: 'uniform float uRift,uLift;', vertex: buckle, fragment: basalt };
    const gold = 0xff9949;
    for (let i = 0; i < 56; i++) {
        const z = 210 - i * 26;
        for (let j = -1; j <= 1; j++) {
            const crack = j !== 0 && r() < 0.23;
            const size = j === 0 ? 36 : 24;
            const x = j * 31;
            const h = crack ? -4 - r() * 18 : 0;
            const rot = crack ? [r() - 0.5, r() * 0.2, r() - 0.5] : [0, 0, 0];
            slabs.push({ pos: [x, h - 5, z], size: [size, 10, 25.25], rot, tint: 0x564578 });
            if (crack) continue;
            if (j !== 0) {
                gilding.push({ pos: [j * 39, 0.12, z], size: [0.8, 0.26, 25], tint: gold });
                slabs.push({ pos: [j * 44, -3, z], size: [4, 14, 25], tint: 0x543d56 });
            }
        }
        if (i % 4) continue;
        for (const side of [-1, 1]) {
            const x = side * 67;
            const h = i % 12 === 0 ? 120 : 27 + 76 * r();
            const broken = h < 110;
            // Rectangular plinth, chamfered column and stepped bronze bands.
            for (const [y, w, dy] of [
                [-19, 31, 34],
                [1, 28, 8],
                [7, 23, 4],
                [h + 7, 22, 6]
            ]) {
                slabs.push({ pos: [x, y, z], size: [w, dy, w], tint: 0x665072 });
            }
            shafts.push({ pos: [x, h * 0.5 + 8, z], size: [9, h, 9], rot: [0, 0.39, 0], tint: 0x83628b });
            for (const y of [5, 13, h - 2, h + 6]) {
                gilding.push({ pos: [x, y, z], size: [20, 1.14, 20], tint: gold });
            }
            for (const d of [-3.6, 3.6]) {
                gilding.push({ pos: [x + d, h * 0.5 + 6, z + 8.45], size: [0.54, h - 18, 0.72], anchor: z, tint: 0xff7c3e });
            }
            for (let k = 0; k < (broken ? 0 : 12); k++) {
                const a = ((k + 0.5) * Math.PI) / 24;
                arch.push({
                    pos: [side * 67 * Math.cos(a), 128 + 67 * Math.sin(a), z],
                    anchor: z,
                    size: [13, 8.35, 15],
                    rot: [0, 0, side * a],
                    tint: 0x7d5972
                });
                for (const rad of [62, 72])
                    gilding.push({
                        pos: [side * rad * Math.cos(a), 128 + rad * Math.sin(a), z + 7.61],
                        size: [0.72, (rad * Math.PI) / 24, 0.44],
                        rot: [0, 0, side * a],
                        anchor: z,
                        tint: 0xffb05e
                    });
                if (k % 3 === 0)
                    gilding.push({
                        pos: [side * 67 * Math.cos(a), 128 + 67 * Math.sin(a), z + 7.84],
                        size: [3, 3, 0.8],
                        rot: [0, 0, side * a + 0.785],
                        anchor: z,
                        tint: 0xffbf79
                    });
            }
        }
    }
    const box = () => new THREE.BoxGeometry(1, 1, 1);
    // Let the arch, the floor and their inlays converge together at the
    // vanishing point. The distant row cannot occlude the corona at reset.
    const bridge = { ...opts, emerge: 'p.xy *= arrival;' };
    stream(scene, U, box(), slabs.concat(arch), bridge);
    stream(scene, U, new THREE.CylinderGeometry(0.9, 1, 1, 8, 2), shafts, bridge);
    stream(scene, U, box(), gilding, { ...bridge, fragment: inlay });

    // Floating organ-pipe basalt islands, with one dominant spire per cluster.
    for (let i = 0; i < 29; i++) {
        const side = i % 2 ? 1 : -1;
        const x = side * (130 + r() * 340),
            z = 190 - r() * 1390,
            y = r() * 226 - 125;
        const size = 20 + r() * 41;
        for (let k = 0; k < 11; k++) {
            const a = k * 2.4;
            const w = size * (0.24 + r() * 0.29);
            const d = size * Math.sqrt(k) * 0.35;
            const h = size * (0.7 + 1.4 * r() + (k === 0 ? 1.26 : 0));
            blocks.push({
                pos: [x + d * Math.cos(a), y + k * 0.8 - h * 0.13, z + d * Math.sin(a)],
                anchor: z,
                size: [w, h, w],
                tint: 0x695a8a,
                rot: [0.11 * side, r() * 0.95, 0.18 * side]
            });
        }
    }
    stream(scene, U, new THREE.CylinderGeometry(1, 0.35, 1, 6), blocks, {
        ...opts,
        scroll: 0.56,
        vertex: 'p.y+=sin(seed*17.+uTime*.37)*9.;'
    });
    for (let i = 0; i < 365; i++) {
        const s = 1 + r() ** 3 * 16;
        debris.push({
            pos: [(i % 2 ? 1 : -1) * (72 + r() * 370), r() * 400 - 130, 200 - r() * 1290],
            size: [s, s * (1 + r()), s * 0.72],
            rot: [r() * 4, r() * 6, r() * 6],
            tint: 0x8c659a
        });
    }
    stream(scene, U, new THREE.DodecahedronGeometry(1, 0), debris, {
        ...opts,
        vertex: `
            float t=1.-smoothstep(-1030.,110.,zAnchor);
            float a=t*t*7.+.11*uTime+seed*.8;
            mat2 turn=mat2(cos(a),sin(a),-sin(a),cos(a))*(1.-t*.84);
            vec3 c=vec3(turn*(instanceMatrix[3].xy-vec2(0.,92.))+vec2(0.,92.+t*t*107.),zAnchor);
            vec3 offset=vec3(turn*(p.xy-instanceMatrix[3].xy),p.z-zAnchor);
            p=c+offset*smoothstep(29.,99.,distance(cameraPosition,c));
        `
    });
}

// A spray of solid shards on shrinking orbits, kicked outward by the release
// of the yellow satellite shots. Orbit radius and precession are per instance.
function procession(scene, U, uniforms) {
    const r = rand(5258);
    const fragments = Array.from({ length: 190 }, (_, k) => {
        const h = 1.1 + 3.4 * r() ** 2;
        return {
            pos: [0, 0, -k * 1.217],
            size: [h, h * 1.5, h],
            rot: [r() * 6, r() * 6, r() * 6],
            tint: k % 5 === 0 ? 0xffab61 : 0x85618c
        };
    });
    stream(scene, U, new THREE.OctahedronGeometry(1), fragments, {
        uniforms,
        scroll: 0,
        declarations: 'uniform float uWake;',
        vertex: `
            float t=fract(seed*11.7+uTime*.063);
            float a=seed*631.+t*t*10.;
            float d=126.+270.*(1.-t)+41.*uWake;
            vec3 c=vec3(cos(a)*d,sin(a)*d*.57,0.);
            float envelope=smoothstep(.0,.09,t)*(1.-smoothstep(.88,1.,t));
            p=(p-instanceMatrix[3].xyz)*envelope*(.2+sin(t*3.14159))+c+vec3(0.,77.+t*103.,-120.-t*540.);
        `,
        fragment: `
            uniform float uWake,uFlare;
            void main(){
                float edge=pow(1.-abs(dot(normalize(vN),normalize(cameraPosition-vWorld))),2.);
                vec3 c=vTint*(.21+edge*(.5+.7*uWake)+.43*uFlare);
                gl_FragColor=vec4(c,1.);
                #include <fog_fragment>
            }`
    });
}

// A pair of plasma streams peel off the rendered limb. Their root follows
// the moving sun or the bright edge of a slab. The apex settles on the
// firing position half a beat before the rays break free.
function prominences(scene) {
    const plane = new THREE.PlaneGeometry(1, 1, 40, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = plane.index;
    geo.setAttribute('position', plane.attributes.position);
    geo.setAttribute('uv', plane.attributes.uv);
    const ports = new THREE.InstancedBufferAttribute(new Float32Array(32 * 4), 4);
    const phases = new THREE.InstancedBufferAttribute(new Float32Array(32 * 4), 4);
    geo.setAttribute('ports', ports);
    geo.setAttribute('phases', phases);
    const material = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, forceSinglePass: true,
        vertexShader: `
            attribute vec4 ports, phases;
            varying vec4 vState;
            varying vec2 vUV;
            void main(){
                float distanceToTip = length(ports.zw - ports.xy);
                vec2 axis = (ports.zw - ports.xy) / max(distanceToTip, 1.);
                vec2 normal = vec2(-axis.y, axis.x);
                float t = uv.x * phases.x;
                float strand = phases.y;
                float k = sin(t * 3.141593);
                float curl = k * (strand * .14 - sign(axis.x) * .32);
                curl += sin(6.28318 * t) * .05 * strand;
                vec2 p = mix(ports.xy, ports.zw, t) + normal * curl * min(distanceToTip, 208.);
                p += normal * (uv.y - .5) * (18. + k * 11.);
                vec4 projected = projectionMatrix * vec4(0.,0.,-48.,1.);
                projected.xy = vec2(p.x / 300. - 1., 1. - p.y / 400.) * projected.w;
                gl_Position = projected;
                vUV = uv;
                vState = phases;
            }`,
        fragmentShader: `
            varying vec4 vState;
            varying vec2 vUV;
            void main(){
                float age = vState.w;
                float crest = exp(-9. * abs(vUV.x - fract(age * 1.5)));
                float thread = .5 + .13 * sin(vUV.x * 17. - age * 6.) * sin(3.14159 * vUV.x);
                float d = abs(thread - vUV.y);
                vec3 tint = vState.z == 0. ? vec3(.09,.65,.92)
                    : vState.z < 0. ? vec3(.64,.19,1.) : vec3(1.,.46,.08);
                float heat = .16 + .34 * crest + .36 * pow(vUV.x, 6.);
                float core = exp(-34. * d);
                vec3 color = tint * (core + .32 * exp(-6.*d)) + vec3(.46,.29,.12)*core;
                float glow = (heat + .17) * min(1., 5. * vState.x);
                if (vState.z == 0.) glow *= .79;
                gl_FragColor = vec4(color, glow * (1.-smoothstep(.0,.8,age)));
            }`
    });
    const plasma = new THREE.Mesh(geo, material);
    plasma.frustumCulled = false;
    plasma.renderOrder = 20;
    scene.add(plasma);
    return D => {
        let n = 0;
        const active = D.v.prominences ?? [];
        let w = 0;
        for (const e of active) {
            const t = D.bp - e.start, age = t - e.duration;
            if (t < 0 || age > .8 || e.caster?.dead || e.caster?.gone) continue;
            active[w++] = e;
            if (n + 2 > ports.count) continue;
            const source = e.follow();
            if (source && Math.hypot(source.x - e.source.x, source.y - e.source.y) < 95) e.source = source;
            const rise = THREE.MathUtils.smoothstep(t, 0, e.duration - .5);
            for (const strand of [-1, 1]) {
                ports.setXYZW(n, e.source.x, e.source.y, e.x, e.y);
                phases.setXYZW(n, rise, strand, e.caster ? 0 : e.side, age);
                n++;
            }
        }
        active.length = w;
        plasma.visible = !!n;
        geo.instanceCount = n;
        if (n) ports.needsUpdate = phases.needsUpdate = true;
    };
}

export default {
    id: 5,
    origin({ state, U, D }, side, project) {
        // The shader measures the sine of the angular radius in the plane
        // perpendicular to uMoonDir. Invert that projection on the near limb.
        const dir = U.uMoonDir.value;
        const right = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
        const up = new THREE.Vector3().crossVectors(right, dir);
        const r = state.uni.uRadius.value, angle = side * Math.PI / 3;
        const ray = dir.clone().multiplyScalar(Math.sqrt(1 - r * r))
            .addScaledVector(right, r * Math.sin(angle)).addScaledVector(up, r * Math.cos(angle));
        const [x, y, z] = D.cam.eye;
        const rim = project(x + 600 * ray.x, y + 600 * ray.y, z + 600 * ray.z);
        if (rim) return rim;
        // In the overhead shot the sun leaves the frame. Follow the inlaid
        // edges of the arcade under the camera instead (same twist as buckle).
        const slab = 210 + 26 * Math.round((-470 - D.z) / 26);
        for (const dz of [0, 104, -104, -208]) {
            const s = slab + dz, depth = s + D.z;
            const phase = Math.sin(s * .0064) + .44 * Math.sin(s * .014 + .5);
            const drop = THREE.MathUtils.smoothstep(-depth, 0, 860);
            const turn = .16 * phase + drop * .52;
            const p = project(39 * side * Math.cos(turn) + phase * 19,
                39 * side * Math.sin(turn) + 8 * Math.cos(s * .014) - drop * 78, depth);
            if (p) return p;
        }
    },
    shots: shots(
        {
            eye: [0, 60, 109],
            target: [0, 31, -212],
            speed: 1.28,
            sway: 0.86,
            dur: 222,
            fog: { near: 110, far: 1060, color: [0.061, 0.026, 0.097] },
            post: { bloom: 0.68, threshold: 0.65, exposure: 0.84, sat: 1.09, ca: 0.22, vignette: 0.47 },
            p: { radius: 0.126, contact: 0.56, altitude: 0.137, azimuth: -0.041, veil: 0.15 }
        },
        {
            title: { eye: [0, 51, 110], target: [0, 100, -215], speed: 0.35, p: { radius: 0.24, contact: 1 } },
            intro: {
                eye: [-8, 20, 116],
                target: [3, 42, -250],
                speed: 0.97,
                roll: 0.027,
                p: { radius: 0.123, contact: 0.18, altitude: 0.184, azimuth: 0.049 }
            },
            a1: { p: { radius: 0.139, contact: 0.41 } },
            a2: {
                eye: [-24, 105, 107],
                target: [18, 47, -224],
                speed: 1.45,
                roll: -0.118,
                p: { azimuth: 0.142, contact: 0.67, radius: 0.122, altitude: 0.06 }
            },
            b: {
                eye: [16, 35, 102],
                target: [-11, 60, -213],
                roll: 0.073,
                fov: 1.15,
                sway: 1.1,
                speed: 1.93,
                p: { radius: 0.195, altitude: 0.221, contact: 0.85, veil: 0.26 }
            },
            midboss: {
                eye: [-5, 83, 115],
                target: [-6, 75, -202],
                speed: 0.4,
                sway: 0.52,
                p: { contact: 1, radius: 0.208, altitude: 0.225 },
                post: { exposure: 0.6 },
                fog: { far: 730, color: [0.032, 0.012, 0.07] }
            },
            c: {
                eye: [33, 242, 75],
                target: [-14, 0, -110],
                roll: 0.19,
                speed: 1.72,
                dur: 292,
                p: { veil: 0.34 },
                fog: { color: [0.115, 0.042, 0.118] }
            },
            climax: {
                eye: [0, 49, 60],
                target: [0, 91, -222],
                speed: 2.26,
                fov: 1.19,
                sway: 1.19,
                p: { contact: 1, radius: 0.228, altitude: 0.393, azimuth: 0.02, veil: 0.12 },
                post: { bloom: 0.84 }
            },
            outro_loop: {
                eye: [-11, 96, 98],
                target: [0, 128, -250],
                speed: 0.43,
                sway: 0.58,
                p: { contact: 1, radius: 0.225, altitude: 0.332 }
            },
            boss: {
                eye: [0, 89, 116],
                target: [0, 94, -210],
                speed: 0.26,
                sway: 0.43,
                p: { contact: 1, radius: 0.21, altitude: 0.271, azimuth: 0 },
                post: { exposure: 0.54, bloom: 0.5 }
            },
            clear: {
                eye: [0, 216, 82],
                target: [0, 269, -218],
                speed: 0.71,
                dur: 330,
                p: { contact: 0, radius: 0.152, altitude: 0.35 },
                fog: { color: [0.28, 0.102, 0.127] },
                post: { gain: [1.18, 1, 0.88] }
            }
        }
    ),
    build({ scene, U }) {
        const uni = {
            uRadius: { value: 0.16 },
            uContact: { value: 0 },
            uFlare: { value: 0 },
            uWake: { value: 0 },
            uBar: { value: 0 },
            uShadow: { value: new THREE.Vector2() },
            uEscape: { value: new THREE.Vector2() },
            uLift: { value: 0 },
            uBass: { value: Array.from({ length: 3 }, () => new THREE.Vector3()) },
            uRift: { value: 0 },
            uStone: { value: loadTex('s5_rock') }
        };
        blackSun(scene, U, uni);
        arcade(scene, U, uni);
        procession(scene, U, uni);
        const veil = makeMist(U, { y: -28, color: 0xbb5888, scale: 0.006, speed: 0.07 });
        scene.add(
            veil,
            makeMotes(U, {
                area: [350, 170, 920],
                center: [0, 45, -296],
                size: 3.1,
                count: 280,
                colors: [0xff9543, 0xffdfb5, 0xb780ff],
                rise: 6,
                life: 8,
                drift: [13, 5, 8]
            })
        );
        return { uni, veil, plasma: prominences(scene), sight: new THREE.PerspectiveCamera(60, .75), axis: new THREE.Vector3() };
    },
    onEvent(s, D, e) {
        if (e.name === 'prominence') (D.v.prominences ??= []).push(e);
        if (e.name === 'totality') {
            D.v.flare = 1;
            D.shake = Math.max(D.shake, 3.8);
        }
        if (e.name === 'slingshot') D.v.kick = 1;
        if (e.name === 'slingshot' && e.hand) {
            if (e.hand < 0) D.v.west = D.bp;
            else D.v.east = D.bp;
        }
        if (e.name === 'motif') {
            if (e.part === 'entry') {
                if (e.side <= 0) D.v.left = e.strength;
                if (e.side >= 0) D.v.right = e.strength;
            } else {
                const beats = (D.v.bass ??= []);
                beats.unshift({ at: D.bp, side: e.side, strength: e.strength });
                if (beats.length > 3) beats.pop();
            }
        }
    },
    update(s, D, { U }) {
        const p = D.cur.p,
            t = D.f / 60;
        const bar = D.sectionBar;
        const arc = (a, b) => (bar > a && bar < b ? Math.sin((Math.PI * (bar - a)) / (b - a)) ** 2 : 0);
        const view = eclipseView(D.sec, D.bp - D.sectionStart);
        const lift = s.uni.uLift.value = view?.weight ?? 0;
        const tear = D.sec === 'climax' ? arc(6, 21) * (1 - lift) : 0;
        s.uni.uRift.value = tear;
        if (D.sec === 'a1') D.cam.target[1] += 32 * arc(4, 14);
        if (D.sec === 'a2') D.cam.roll += 0.18 * arc(4, 15);
        if (D.sec === 'b') D.cam.eye[1] += 49 * arc(5, 14);
        if (D.sec === 'c') {
            D.cam.eye[0] -= 122 * arc(6, 23);
            D.cam.target[1] += 122 * arc(10, 24);
            D.cam.roll -= 0.43 * arc(8, 23);
        }
        D.cam.roll -= 0.16 * tear;
        D.cam.target[1] += 24 * tear;
        const flare = (D.v.corona = THREE.MathUtils.lerp(D.v.corona ?? 0, D.v.flare ?? 0, 0.16));
        const kick = (D.v.wake = THREE.MathUtils.lerp(D.v.wake ?? 0, D.v.kick ?? 0, 0.12));
        D.v.flare = (D.v.flare ?? 0) * 0.975;
        D.v.kick = (D.v.kick ?? 0) * 0.923;
        U.uMoonDir.value.set(p.azimuth + 0.024 * Math.sin(t * 0.23), p.altitude, -1).normalize();
        s.uni.uRadius.value = p.radius * (1 + 0.043 * flare + 0.009 * D.barPulse);
        s.uni.uContact.value = p.contact - (D.sec === 'climax' ? 0.38 * arc(0, 12) : 0);
        s.uni.uBar.value = D.barPulse;
        s.uni.uFlare.value = flare;
        s.uni.uWake.value = kick;
        const shadow = s.uni.uShadow.value;
        if (D.f === 1) shadow.set(0, 0);
        shadow.x += ((D.v.left || 0) - shadow.x) * .17;
        shadow.y += ((D.v.right || 0) - shadow.y) * .17;
        D.v.left = (D.v.left || 0) * .973;
        D.v.right = (D.v.right || 0) * .973;
        const waves = s.uni.uBass.value;
        for (let i = 0; i < waves.length; i++) {
            const hit = D.v.bass?.[i];
            const u = hit ? (D.bp - hit.at) / 1.5 : -1;
            if (u < 0 || u >= 1) {
                if (hit) D.v.bass.length = i;
                waves[i].set(0, 0, 0);
            } else {
                const envelope = THREE.MathUtils.smoothstep(u, 0, .17) * (1 - THREE.MathUtils.smoothstep(u, .7, 1));
                waves[i].set(-535 + 625 * u, hit.strength * envelope, hit.side);
            }
        }
        s.veil.material.uniforms.uOpacity.value = p.veil;
        // Track the local cross-section of the twisted arcade. A fixed
        // lateral offset cuts through the left-hand shafts on the high turn.
        const eye = D.cam.eye,
            z = eye[2] - D.z;
        const wave = Math.sin(z * 0.0064) + 0.44 * Math.sin(z * 0.014 + 0.5);
        const turn = 0.16 * wave,
            bend = 19 * wave;
        const follow = 1 - THREE.MathUtils.smoothstep(D.cur.eye[1], 122, 224);
        const x = eye[0],
            y = eye[1];
        eye[0] = THREE.MathUtils.lerp(x, x * Math.cos(turn) - y * Math.sin(turn) + bend, follow);
        eye[1] = THREE.MathUtils.lerp(y, y * Math.cos(turn) + x * Math.sin(turn) + 8 * Math.cos(z * 0.014), follow);
        D.cam.target[0] += 17 * Math.sin((-D.z - 188) * 0.0064);
        D.cam.roll += bend * 0.0024 + 0.022 * kick;
        D.cam.fov += 0.021 * kick - 0.056 * flare;
        const wavefront = beat => beat == null ? 0 : Math.max(0, 1 - (D.bp - beat) / 1.65) * lift;
        s.uni.uEscape.value.set(wavefront(D.v.west), wavefront(D.v.east));
        if (lift > 0) {
            // Pull up over the two banks. Unproject the well into sky
            // space after applying all camera motion, including shake.
            D.cam.eye[1] += 90 * lift;
            D.cam.target[1] += 43 * lift;
            poseCamera(s.sight, D.cam);
            s.axis.set(view.x / 300 - 1, 1 - view.y / 400, .5)
                .unproject(s.sight).sub(s.sight.position).normalize();
            U.uMoonDir.value.lerp(s.axis, lift).normalize();
            const focal = 400 / Math.tan(D.cam.fov / 2);
            const sine = view.radius / Math.hypot(focal, 400 - view.y, view.radius);
            s.uni.uRadius.value = THREE.MathUtils.lerp(s.uni.uRadius.value, sine, lift);
        }
        s.plasma(D);
    }
};
