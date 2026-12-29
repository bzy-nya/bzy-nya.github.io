// Stage 2 — 七色天窗. A path through the water beneath ancient cedar roots.
// Light passes from the small hanging mirrors to a single broken bronze mirror.
import { Reflector } from '../../../vendor/three/addons/objects/Reflector.js';
import { shots } from '../engine.js';
import { THREE, loadTex, makeMotes, sparkTex } from '../lib.js';
import { channel, grove, light } from './s2-grove.js';

function clearing(U) {
    const sky = new THREE.Mesh(
        new THREE.SphereGeometry(1950, 44, 28),
        new THREE.ShaderMaterial({
            uniforms: U,
            side: THREE.BackSide,
            depthWrite: false,
            vertexShader: `
            varying vec3 vRay;
            void main(){
                vRay=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
            fragmentShader: /* glsl */ `
            ${light}
            varying vec3 vRay;
            void main(){
                gl_FragColor=vec4(clearing(normalize(vRay)),1.);
            }`
        })
    );
    sky.renderOrder = -999;
    sky.userData.followCamera = true;
    sky.frustumCulled = false;
    return sky;
}

function pool(scene, U) {
    const water = new Reflector(new THREE.PlaneGeometry(3300, 2700), {
        textureWidth: 324,
        textureHeight: 432,
        clipBias: 0.001,
        multisample: 0,
        shader: {
            name: 'PrismMarsh',
            uniforms: { color: { value: null }, textureMatrix: { value: null }, tDiffuse: { value: null } },
            vertexShader: `
                uniform mat4 textureMatrix;
                varying vec4 vReflect;
                varying vec3 vWorld;
                void main() {
                    vWorld=(modelMatrix*vec4(position,1.)).xyz;
                    vReflect=textureMatrix*vec4(position,1.);
                    gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
                }`,
            fragmentShader: /* glsl */ `
                ${light}
                varying vec4 vReflect;
                varying vec3 vWorld;
                uniform sampler2D tDiffuse, uFlow;
                uniform float uTime,uScroll,uPulse,uRush;
                uniform vec2 uEcho;
                uniform vec4 uDrops[5];
                void main(){
                    vec2 q=vec2(vWorld.x,vWorld.z-uScroll);
                    vec2 st=q*vec2(.007,.019);
                    float k=texture2D(uFlow,st+.026*uTime).g;
                    float m=texture2D(uFlow,st.yx*.37-.019*uTime).g;
                    vec2 ripple=vec2(k-.049,m-.049);
                    // Long highlights in the current. Keep the texture pinned
                    // to the stream bed as the viewpoint drops to water level.
                    vec2 flowUV=vec2(q.x*.032+.014*sin(.024*q.y),q.y*.0013+.004*uTime);
                    float flow=texture2D(uFlow,flowUV).g;
                    ripple=mix(ripple,vec2(flow-.049,(m-.049)*.35),.76*uRush);
                    float rings=0.;
                    for(int i=0;i<5;i++){
                        vec4 p=uDrops[i];
                        float t=uTime-p.z;
                        if(t>3.6 || t<.0)continue;
                        vec2 v=q-p.xy;
                        float r=length(v),a=r-15.*t;
                        float annulus=exp(-.012*a*a)*smoothstep(.0,.42,t)*exp(-1.32*t)*p.w;
                        ripple+=v/(.001+r)*sin(a*.87)*annulus*.18;
                        rings+=annulus*pow(.5+.5*cos(a*.82),4.)*(.39+.34*sin(v.x*.42+t));
                    }
                    vec2 coord=vReflect.xy/vReflect.w+ripple*vec2(.077,.132);
                    vec2 offset=vec2(.005,0.)*(.09+.63*uSplit+.21*uOpen);
                    vec3 reflection=vec3(texture2D(tDiffuse,coord-offset).r,texture2D(tDiffuse,coord).g,texture2D(tDiffuse,coord+offset).b);
                    vec3 view=normalize(cameraPosition-vWorld);
                    float fresnel=pow(1.-clamp(view.y,0.,1.),2.);
                    float bank=q.x-channel(q.y);
                    float shoal=abs(bank);
                    float patina=1.-smoothstep(41.,105.,shoal);
                    vec3 bed=mix(vec3(.015,.092,.071),vec3(.006,.026,.057),patina);
                    vec3 c=bed*(.47+3.1*m+1.6*k);
                    c+=reflection*vec3(.41,.67,.72)*(.46+fresnel*.63);
                    float glint=smoothstep(.058,.136,flow)*smoothstep(6.,31.,shoal);
                    c+=vec3(.055,.175,.164)*glint*uRush*(1.-smoothstep(75.,255.,length(cameraPosition-vWorld)));
                    float caustic=.5+.5*sin(q.x*.159+q.y*.069+29.*(m+k));
                    c+=vec3(.033,.098,.083)*pow(caustic,4.)*m*8.*(1.-.91*patina);
                    c+=vec3(.12,.28,.28)*rings;
                    // A broken ribbon of spectral light on each bank. Both
                    // reflections follow the channel as it curves away.
                    float echo=mix(uEcho.x,uEcho.y,smoothstep(-18.,18.,bank));
                    float ray=(shoal-19.)*.036+1.6*(k-m);
                    float beam=1.-smoothstep(.15,.64,abs(ray-.5));
                    c+=spectrum(clamp(ray,0.,1.))*beam*echo*(.05+.31*caustic)*smoothstep(42.,135.,-vWorld.z);
                    gl_FragColor=vec4(veil(c,vWorld),1.);
                }`
        }
    });
    const drops = Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, -10, 0));
    Object.assign(water.material.uniforms, U, { uFlow: { value: loadTex('s2_canopy') }, uDrops: { value: drops } });
    water.rotation.x = -Math.PI / 2;
    water.position.z = -960;
    scene.add(water);
    return drops;
}

// The seven panes share the same set of irregular cut lines. Each piece
// separates by a different distance when the white shot breaks into colours.
function mirror(scene, U) {
    const root = new THREE.Group();
    scene.add(root);
    const gold = new THREE.ShaderMaterial({
        uniforms: U,
        vertexShader: `
            varying vec3 n;
            varying vec2 q;
            void main(){
                n=normal; q=uv;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
        fragmentShader: `
            varying vec3 n; varying vec2 q;
            uniform float uTime,uPulse,uSplit;
            void main(){
                float leaf=.5+.5*cos(q.x*150.7964+sin(q.y*12.566));
                float g=max(.0,dot(normalize(n),normalize(vec3(.64,.83,1.))));
                vec3 col=mix(vec3(.091,.091,.042),vec3(.78,.38,.081),.23+.72*leaf)*(.54+.68*g+uSplit*.24);
                gl_FragColor=vec4(col+vec3(1.,.89,.41)*pow(g,8.)*(.66+uPulse*.14),1.);
            }`
    });
    for (const [r, t] of [
        [1.008, 0.065],
        [1.105, 0.014],
        [0.917, 0.017]
    ]) {
        root.add(new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 112), gold));
    }
    // Pierced metal arc and linked wave pattern around the sacred mirror.
    const relief = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        vertexShader: `
            varying vec2 q;
            void main(){
                q=position.xy;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
        fragmentShader: `
            varying vec2 q;
            void main(){
                float r=length(q), a=atan(q.y,q.x);
                float lobe=.5+.5*cos(a*16.);
                float border=1.135+.094*lobe;
                if(r>border)discard;
                float curl=length(vec2(mod(a+.19635,.3927)-.19635,r-1.024));
                float wave=cos(106.*curl);
                vec3 c=mix(vec3(.011,.078,.073),vec3(.62,.27,.046),smoothstep(.14,.86,wave));
                c+=vec3(.89,.59,.22)*(exp(-99.*abs(r-border))+.46*exp(-76.*abs(r-1.15)));
                gl_FragColor=vec4(c,1.);
            }`
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.038, 1.235, 128), relief);
    ring.position.z = -0.014;
    root.add(ring);
    const panes = new THREE.PlaneGeometry(2, 2);
    const mesh = new THREE.InstancedMesh(
        panes,
        new THREE.ShaderMaterial({
            uniforms: U,
            alphaToCoverage: true,
            side: THREE.DoubleSide,
            vertexShader: /* glsl */ `
            varying vec2 vP; varying float vPane;
            uniform float uTime,uSplit,uBreak;
            void main(){
                vPane=float(gl_InstanceID);
                vec3 p=position;
                vP=p.xy;
                float a=vPane*2.399963;
                vec2 axis=vec2(cos(a),sin(a));
                float weight=.5+.5*sin(uTime*1.5+vPane*6.);
                float s=uBreak+.078*uSplit;
                p.xy+=axis*s*(.42+.41*weight);
                p.z+=s*(dot(axis,p.xy)*.5+sin(a));
                gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
            }`,
            fragmentShader: /* glsl */ `
            ${light}
            varying vec2 vP; varying float vPane;
            uniform float uTime, uPulse;
            uniform vec2 uEcho;
            void main(){
                float first=9.,second=9.,k=0.;
                for(int i=0;i<7;i++){
                    float a=float(i)*2.399963;
                    vec2 point=vec2(cos(a),sin(a))*sqrt(float(i))*.323+vec2(.09,.1);
                    float d=distance(vP,point);
                    if(d<first){second=first; first=d; k=float(i);}
                    else second=min(second,d);
                }
                float rim=.941-length(vP);
                float line=min(rim,.51*(second-first));
                float coverage=smoothstep(.0,max(.001,fwidth(line)),line);
                if(abs(k-vPane)>.5 || rim<0.)discard;
                float a=atan(vP.y,vP.x);
                float gloss=.5+.5*sin(3.*vP.x-2.*vP.y+uTime*.52+1.8*k);
                vec2 uv=vP*.43+.5+vec2(.12*gloss,.07*cos(k));
                vec3 sky=texture2D(uSky,uv).rgb;
                vec4 trees=texture2D(uTrees,vec2(uv.x*1.72,uv.y*1.2));
                vec3 c=mix(sky+vec3(.004,.064,.108),trees.rgb,trees.a*.69);
                float arc=vP.x*.7+vP.y*.36+.052*sin(6.*vP.y+uTime*.54+k);
                float iridescence=sin(arc*6.+.47*uTime+k);
                float echo=mix(uEcho.x,uEcho.y,smoothstep(-.4,.4,vP.x));
                c+=spectrum(k/6.)*(.061+.22*gloss+.18*uSplit+.46*echo);
                c+=spectrum(.47+.42*iridescence)*pow(gloss,3.)*.28;
                c+=vec3(.61,.91,.97)*pow(gloss,16.)*.31;
                float r=length(vP);
                float pattern=abs(r-.814-.043*cos(a*16.));
                float lines=.38*exp(-116.*pattern)+.25*exp(-91.*abs(r-.88));
                c+=vec3(1.,.68,.22)*(lines+.67*exp(-78.*line));
                gl_FragColor=vec4(c,coverage);
            }`
        }),
        7
    );
    mesh.frustumCulled = false;
    root.add(mesh);
    // Diffraction fan emanating from the aperture.
    const fan = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(1, 1, 1, 48),
        new THREE.ShaderMaterial({
            uniforms: U,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
            blending: THREE.AdditiveBlending,
            vertexShader: `
            varying vec2 q; varying float band;
            uniform float uTime, uSplit;
            void main(){
                band=float(gl_InstanceID)/6.;
                q=uv;
                float x=(band-.5)*(1.36+3.1*uv.y+uSplit*.47);
                x+=position.x*(.46+.64*uv.y)+.4*sin(uv.y*3.+uTime*.5);
                vec3 p=vec3(x,.3+uv.y*3.,-.3+uv.y*3.1);
                gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
            }`,
            fragmentShader: `
            ${light}
            varying vec2 q; varying float band;
            uniform float uPulse;
            uniform vec2 uEcho;
            void main(){
                float a=exp(-16.*(q.x-.5)*(q.x-.5))*smoothstep(.0,.18,q.y)*(1.-smoothstep(.44,1.,q.y));
                gl_FragColor=vec4(spectrum(band),a*(.32+.076*uPulse+.21*uSplit+.31*mix(uEcho.x,uEcho.y,band)));
            }`
        }),
        7
    );
    fan.frustumCulled = false;
    root.add(fan);
    return root;
}

function drop(s, D, x, z, power) {
    s.drops[s.slot++ % s.drops.length].set(x, z - D.z, D.f / 60, power);
}

function echoLevel(t) {
    return THREE.MathUtils.smoothstep(t, 0, .2) * (1 - THREE.MathUtils.smoothstep(t, .2, 1));
}

export default {
    id: 2,
    origin({ state, U, D }, side, project) {
        // Follow each pendant's branch socket through the opening canopy.
        // Only sample at pickup. The mirror keeps moving during the attack.
        const { smoothstep, euclideanModulo } = THREE.MathUtils;
        const disc = U.uDisc.value;
        let best, cost = Infinity;
        for (const { anchor, offset, x, y, center, mirror } of state.sockets) {
            const z = 360 - euclideanModulo(360 - anchor - D.z, 1600);
            const open = U.uOpen.value * smoothstep(y, 54, 196);
            const gap = disc.y * (1 - smoothstep(Math.abs(z - disc.x), 69, 307)) * smoothstep(y, 45, 160);
            const px = x * (1 + open * .84 + gap * .65) + channel(z + offset - D.z)
                + (mirror ? 1.05 * Math.sin(D.f / 60 * 1.26 + anchor) : 0);
            const py = center + open * (94 + 76 * smoothstep(y, 127, 182)) + 111 * gap;
            const p = project(px, py, z + offset);
            if (!p || p.y < 72 || (side && side * (p.x - 300) < 32)) continue;
            const d = Math.hypot(p.y - 225, p.x - 300 - side * 170) + (mirror ? 0 : 210);
            if (d < cost) {
                cost = d;
                best = { ...p, mirror, socket: { x, y, anchor } };
            }
        }
        if (best || !state.disc.visible) return best;
        const mirror = state.disc;
        const rim = new THREE.Vector3(side * .75, 0, 0).multiplyScalar(mirror.scale.x)
            .applyQuaternion(mirror.quaternion).add(mirror.position);
        return project(rim.x, rim.y, rim.z);
    },
    shots: shots(
        {
            eye: [0, 54, 78],
            target: [0, 56, -196],
            speed: 1.04,
            sway: 0.86,
            dur: 240,
            fov: 1.08,
            fog: { near: 85, far: 710, color: [0.044, 0.162, 0.166] },
            post: { bloom: 0.56, bloomPulse: 0.038, threshold: 0.62, exposure: 0.84, sat: 1.17, ca: 0.13, vignette: 0.48, grain: 0.013, flightBlur: 0 },
            p: { open: 0, light: 1, mirror: 0, rush: 0 }
        },
        {
            title: { eye: [0, 33, 87], target: [0, 86, -210], speed: 0.33, p: { open: 0.43, mirror: 0.59 } },
            intro: {
                eye: [-14, 13, 72],
                target: [16, 59, -247],
                roll: -0.045,
                speed: 1.39,
                fov: 1.15,
                fog: { far: 534, color: [0.044, 0.127, 0.183] },
                p: { light: 0.94 }
            },
            a1: { eye: [12, 51, 92], target: [-12, 54, -185], roll: 0.049 },
            a2: { eye: [-28, 88, 89], target: [22, 57, -185], speed: 1.24, roll: -0.113, p: { light: 1.27 }, fog: { color: [0.071, 0.114, 0.219] } },
            // Two bars to skim down to the stream as the chorus opens.
            b: { eye: [12, 23, 76], target: [-7, 65, -197], speed: 2.67, roll: 0.078, fov: 1.2, dur: 189, sway: .86, p: { open: 0.17, light: 1.53 } },
            midboss: {
                eye: [-8, 83, 92],
                target: [3, 17, -169],
                speed: 0.32,
                sway: 0.45,
                fog: { near: 62, far: 527, color: [0.043, 0.093, 0.132] },
                p: { light: 0.66 },
                post: { exposure: 0.72 }
            },
            // Drop between the stone lanterns on the first piano run. The
            // final speed carries into the two-bar pull-up at the clearing.
            c: {
                eye: [0, 27, 86], target: [0, -30, -174],
                speed: 6.05, fov: 1.39, sway: .42, dur: 102,
                post: { flightBlur: .052, vignette: .57 },
                p: { light: 1.21, rush: 1 },
                fog: { near: 106, far: 790, color: [0.036, 0.172, 0.143] }
            },
            climax: {
                eye: [0, 34, 72],
                target: [0, 80, -235],
                speed: 2.94,
                dur: 189,
                sway: 0.97,
                fov: 1.17,
                p: { open: 0.54, light: 1.41, mirror: 0.87 },
                fog: { color: [0.096, 0.172, 0.253] }
            },
            outro_loop: { eye: [-14, 54, 79], target: [21, 63, -218], speed: 0.51, roll: -0.042, p: { open: 0.86, light: 1.39, mirror: 0.89 } },
            boss: {
                eye: [0, 47, 83],
                target: [0, 52, -203],
                speed: 0.2,
                sway: 0.41,
                post: { exposure: 0.71 },
                p: { open: 0.25, light: 0.79, mirror: 0.46 },
                fog: { color: [0.047, 0.082, 0.149] }
            },
            clear: { eye: [0, 65, 58], target: [0, 128, -221], speed: 0.64, p: { open: 1, light: 1.57, mirror: 0.93 }, fog: { color: [0.22, 0.19, 0.226] } }
        }
    ),
    build({ scene, U }) {
        Object.assign(U, {
            uSky: { value: loadTex('s2_sky') },
            uTrees: { value: loadTex('s2_far') },
            uMist: { value: new THREE.Vector3() },
            uRange: { value: new THREE.Vector2() },
            uSplit: { value: 0 },
            uEcho: { value: new THREE.Vector2() },
            uSockets: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) },
            uLight: { value: 1 },
            uRush: { value: 0 },
            uOpen: { value: 0 },
            uDisc: { value: new THREE.Vector2() },
            uBreak: { value: 0 }
        });
        scene.add(clearing(U));
        const sockets = grove(scene, U);
        const drops = pool(scene, U);
        const disc = mirror(scene, U);
        scene.add(
            makeMotes(U, {
                count: 326,
                area: [324, 158, 915],
                center: [0, 63, -296],
                period: 915,
                near: 3,
                opacity: 0.63,
                size: 3.3,
                tex: sparkTex(),
                colors: [0xf8d277, 0xffd697, 0x88f9cd],
                rise: 2.6,
                life: 8
            })
        );
        return { drops, disc, sockets, echoes: [], slot: 0 };
    },
    onSection(s, D) {
        if (D.f === 1) {
            s.slot = 0;
            s.echoes.length = 0;
            for (const p of s.drops) p.z = -10;
        }
    },
    onBeat(s, D, beat, down) {
        if (down) drop(s, D, Math.sin(beat * 3.87) * 47, -105 + 27 * Math.sin(beat * 1.44), 0.97);
    },
    // Let the stream start moving as soon as the last midboss card breaks.
    // The full push belongs to bar 69 even if the player clears it early.
    scrollSpeed(D) {
        if (D.sec !== 'midboss' && D.sec !== 'c') return D.cur.speed;
        const { lerp, smoothstep } = THREE.MathUtils;
        const lift = D.v.exitBeat == null ? 0 : smoothstep(D.bp - D.v.exitBeat, 0, 4);
        if (D.sec === 'midboss') return lerp(D.cur.speed, 1.34, lift);
        const bar = D.sectionBar;
        const opening = lerp(D.from.speed, 1.34, lift);
        // Each four-bar phrase surges and releases. At bar 16 the surge
        // reaches zero, so the next shot can take over without a speed cut.
        const run = D.to.speed - 1.08 * (1 - smoothstep(bar, 1, 11));
        const swell = .62 * Math.sin(Math.PI * bar / 4) ** 2;
        return lerp(opening, run + swell, smoothstep(bar, 0, 1));
    },
    onEvent(s, D, e) {
        if (e.name === 'midbossExit') D.v.exitBeat = D.bp;
        if (e.name === 'castOff') {
            D.v.pendants ??= [];
            D.v.pendants.push({ ...e.socket, start: D.bp });
        }

        if (e.name === 'motif') {
            s.echoes.push({ beat: D.bp, side: e.side, power: e.strength, delay: e.part === 'entry' ? 1 : .5 });
            const z = -126 + 13 * (e.index % 4);
            drop(s, D, channel(z - D.z) + e.side * 34, z, 1.65 * e.strength);
        }
        if (e.name !== 'prism') return;
        D.v.split = 1;
        D.v.side = (e.x ?? 300) / 300 - 1;
        if (D.f - (D.v.lastDrop ?? -60) > 26) {
            drop(s, D, D.v.side * 66, -95, 1.56);
            D.v.lastDrop = D.f;
        }
    },
    update(s, D, { U }) {
        const { p, fog } = D.cur;
        const cam = D.cam,
            t = D.f / 60;
        const bar = D.sectionBar;
        const arc = (a, b) => (bar > a && bar < b ? Math.sin(((bar - a) / (b - a)) * Math.PI) ** 2 : 0);
        const open = D.sec === 'climax' ? arc(1, 21) : 0;
        if (D.sec === 'a1') cam.eye[1] += 29 * arc(4, 13);
        if (D.sec === 'a2') {
            cam.eye[0] += 37 * arc(4, 15);
            cam.roll += 0.198 * arc(3, 14);
        }
        if (D.sec === 'b') {
            cam.target[1] += 33 * arc(3, 13);
            cam.eye[0] -= 29 * arc(2, 15);
        }
        if (D.sec === 'c') {
            // Dive, skim the banks, lift over the answering phrase, then
            // pass beneath the last arch. Leave the playing field level.
            const dive = arc(0, 1.25), lift = arc(4, 9), skim = arc(8, 15);
            const bank = arc(0, 4) - arc(4, 8) + arc(8, 12) - arc(12, 16);
            cam.eye[0] += 11 * bank;
            cam.eye[1] += 18 * lift - 8 * skim;
            cam.target[1] += 24 * lift - 36 * dive;
            cam.roll += .112 * bank;
            cam.fov += .065 * dive + .042 * skim;
        }
        if (D.sec === 'climax') {
            cam.target[1] += 39 * open;
            cam.roll += 0.083 * arc(1, 14) - 0.061 * arc(11, 23);
        }
        // At speed, follow the broad course rather than whipping the lens
        // back and forth at every small bend in the channel.
        cam.eye[0] += channel(cam.eye[2] - D.z) * (1 - .55 * p.rush);
        cam.target[0] += channel(cam.target[2] - D.z) * (.62 - .34 * p.rush);
        const lights = U.uSockets.value;
        const pendants = D.v.pendants;
        if (pendants) while (pendants.length && D.bp - pendants[0].start >= 1) pendants.shift();
        for (let i = 0; i < lights.length; i++) {
            const p = pendants?.[i];
            if (p) lights[i].set(p.x, p.y, p.anchor, echoLevel(D.bp - p.start));
            else lights[i].w = 0;
        }
        // The opposite mirror answers a beat later, then half a beat later
        // during the volleys. Overlaps share a peak instead of adding glare.
        const echo = U.uEcho.value.set(0, 0);
        for (let i = s.echoes.length - 1; i >= 0; i--) {
            const { beat, side, power, delay } = s.echoes[i];
            const t = D.bp - beat;
            if (t < 0 || t >= delay + 1) { s.echoes.splice(i, 1); continue; }
            const direct = power * echoLevel(t);
            const reflected = .68 * power * echoLevel(t - delay);
            echo.x = Math.max(echo.x, side > 0 ? reflected : direct);
            echo.y = Math.max(echo.y, side < 0 ? reflected : direct);
        }
        D.v.glow = THREE.MathUtils.lerp(D.v.glow ?? 0, D.v.split ?? 0, 0.24);
        D.v.split = (D.v.split ?? 0) * 0.91;
        U.uSplit.value = Math.max(D.v.glow, .52 * Math.max(echo.x, echo.y));
        U.uRange.value.set(fog.near, fog.far);
        U.uMist.value.set(...fog.color);
        U.uLight.value = p.light;
        U.uRush.value = p.rush;
        U.uOpen.value = p.open + 0.46 * open;
        U.uBreak.value = 0.38 * open + 0.27 * D.v.glow;
        s.disc.visible = p.mirror > 0.002;
        s.disc.position.set(17 * Math.sin(0.28 * t), 163 + 54 * open, -471 + 169 * open);
        U.uDisc.value.set(s.disc.position.z, p.mirror);
        s.disc.rotation.set(-0.054, 0.29 * Math.sin(t * 0.32) + .09 * (echo.y - echo.x), 0.041 * Math.sin(t * 0.13));
        s.disc.scale.setScalar((82 + 13 * open) * Math.max(0.001, p.mirror));
    }
};
