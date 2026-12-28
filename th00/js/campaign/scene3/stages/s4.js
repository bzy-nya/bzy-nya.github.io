// Stage 4 — 云海之上的鹊桥. Two stars, two colours of silk. The bridge,
// its pools of lantern light and the threads all follow the same space curve.
import { shots } from '../engine.js';
import { THREE, loadTex, makeMotes, rand, sparkTex } from '../lib.js';
import { placeRig } from '../../early-flights.js';
import { pendant } from '../../bridge-loom.js';

const route = /* glsl */ `
    vec2 path(float s) {
        return vec2(44.*sin(.007*s) + 13.*cos(.016*s),
                    44. + 10.*sin(.014*s) + 5.*cos(.005*s));
    }
`;
const center = (s) => 44 * Math.sin(0.007 * s) + 13 * Math.cos(0.016 * s);
const deckHeight = (s) => 44 + 10 * Math.sin(0.014 * s) + 5 * Math.cos(0.005 * s);
const mist = /* glsl */ `
    uniform vec3 uMist;
    uniform vec2 uRange;
    float veil(float d){return smoothstep(uRange.x, uRange.y, d);}
`;

// Both stars are points on the same sky dome. At the end of the crossing
// their trails meet over the high arch and become a single gold thread.
function heaven(U) {
    const sky = new THREE.Mesh(
        new THREE.SphereGeometry(1600, 40, 16),
        new THREE.ShaderMaterial({
            uniforms: { ...U, uSky: { value: loadTex('s4_sky') } },
            side: THREE.BackSide,
            depthWrite: false,
            vertexShader: `
            varying vec3 vRay;
            void main(){
                vRay = position;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
            }`,
            fragmentShader: /* glsl */ `
            uniform sampler2D uSky;
            uniform float uTime, uPulse, uThreads, uMeet;
            varying vec3 vRay;
            ${mist}
            float hash(vec2 p){
                vec3 a = fract(p.xyx * vec3(.1031,.103,.0973));
                a += dot(a,a.yzx+33.33);
                return fract((a.x+a.y)*a.z);
            }
            float dust(vec2 uv, float k) {
                vec2 p = uv * k;
                float h = hash(floor(p));
                vec2 q = fract(p) - (.23 + .54 * fract(h * vec2(17.,29.)));
                float b = .65 + .35 * sin(uTime*2.+572.*h);
                // Preserve star energy as it drifts between pixel centres.
                float r = .04+k*.00085;
                vec2 px = fwidth(p);
                float blur = sqrt(r*r+.42*dot(px,px));
                return (1.-smoothstep(.0,min(.225,blur),length(q))) * b * step(.84,h) * r*r/(blur*blur);
            }
            float flare(vec2 p){
                float d = length(p);
                vec2 q = abs(p);
                return .09*exp(-16.*d) + .55*exp(-116.*d) +
                    exp(-56.*d-860.*min(q.x,q.y))*3. + 2.*exp(-550.*d);
            }
            void main() {
                vec3 d = normalize(vRay);
                vec2 p = vec2(atan(d.x,-d.z),d.y);
                vec2 uv = vec2(.5+p.x*.47, clamp(.08 + p.y*1.65,.002,.995));
                vec3 night = texture2D(uSky,uv).rgb * vec3(.92,.9,1.34);
                float y = .19 + p.x*.21 + .03*sin(p.x*7.+uTime*.08);
                float way = exp(-14.*abs(p.y-y));
                vec3 silk = mix(vec3(1.,.28,.34),vec3(.16,.65,1.),smoothstep(-.25,.25,p.x));
                float a = dust(p,58.) + .42*dust(p,131.);
                night += a*(.5 + 2.8*way)*mix(silk,vec3(1.),.6);
                night += .032*silk*way*uThreads;
                for(int i=0;i<2;i++){
                    float side = float(i)*2.-1.;
                    vec3 c = i==0 ? vec3(1.,.39,.17) : vec3(.2,.8,1.);
                    float x = side*(.213-.196*uMeet);
                    float h = .231+.074*side*(1.-uMeet)+.013*sin(uTime*.4+side);
                    vec2 q = p-vec2(x,h);
                    float thread = q.y + q.x*(x*1.7+side*.21) + .014*sin(q.x*19.);
                    float width = .00095+.4*fwidth(thread);
                    float fil = exp(-abs(thread)/width)*(.00095/width)+.19*exp(-abs(thread)*175.);
                    night += c*(flare(q)*(1.+uPulse*.56)+uThreads*fil*.32*exp(-abs(q.x)*5.));
                }
                // Keep the horizon the same colour as fully fogged geometry.
                gl_FragColor = vec4(mix(uMist,night, smoothstep(.052,.185,p.y)),1.);
            }`
        })
    );
    sky.renderOrder = -1000;
    sky.userData.followCamera = true;
    return sky;
}

// Billows are displaced in world space. Flatten the centre into a channel so
// the star river can shine through without brightening the whole cloud layer.
function sea(U) {
    const geo = new THREE.PlaneGeometry(2000, 1700, 160, 176);
    geo.rotateX(-Math.PI / 2).translate(0, 0, -650);
    const mesh = new THREE.Mesh(
        geo,
        new THREE.ShaderMaterial({
            uniforms: { ...U, uCloud: { value: loadTex('s4_cloud') }, uRiver: { value: loadTex('s4_river') } },
            vertexShader: /* glsl */ `
            uniform float uScroll, uTime, uTide;
            uniform sampler2D uCloud;
            varying vec3 vPos;
            varying vec2 vUV;
            varying float vBank;
            ${route}
            void main(){
                vec3 p = position;
                float z = p.z - uScroll;
                float x = p.x - path(z).x;
                vUV = vec2(p.x+uTime*2.9,z) / vec2(288.,214.);
                // Filter the height signal at the vertex spacing. A smoother
                // under-layer supports the much finer painted wisps.
                float n = textureLod(uCloud,vUV,5.).g;
                float m = textureLod(uCloud,.42*vUV.yx+.007*uTime,4.).g;
                vBank = smoothstep(44.,185.,abs(x));
                p.y = -48. + 48.*n + (55.*m+24.+uTide)*vBank + uTide*.19;
                vPos = p;
                gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
            }`,
            fragmentShader: /* glsl */ `
            uniform sampler2D uCloud, uRiver;
            uniform float uScroll, uTime, uThreads, uPulse;
            varying vec3 vPos;
            varying vec2 vUV;
            varying float vBank;
            ${mist}
            ${route}
            void main(){
                vec3 eye = cameraPosition-vPos;
                float distanceToEye = length(eye);
                vec2 flow = vUV + .045*texture2D(uCloud, 1.7*vUV.yx + .008*uTime).rg;
                vec3 tex = texture2D(uCloud,flow).rgb;
                float detail = texture2D(uCloud,2.1*flow + .013*uTime).g;
                float scatter = texture2D(uCloud,flow.yx*.68-.005*uTime).g;
                float sun = texture2D(uCloud,flow-vec2(.031,.029)).g;
                float lit = smoothstep(.21,.72,tex.g*.76+.22*detail+.13*scatter);
                float crest = smoothstep(.01,.26,tex.g-sun)*lit;
                vec3 c = mix(vec3(.042,.051,.125),vec3(.14,.205,.415),lit);
                c *= (.65+.29*scatter+.28*vBank);
                c += vec3(.128,.058,.094)*crest;
                c += uMist*.17*smoothstep(.22,.6,detail);
                float z = vPos.z-uScroll;
                float channel = vPos.x-path(z).x;
                vec2 q = vec2((channel + 51.*sin(z*.019+uTime*.13))/364.+.5,z/225.+uTime*.012);
                vec4 r = texture2D(uRiver,vec2(clamp(q.x,.001,.999),q.y));
                float river = r.a * (1.-smoothstep(.05,.25,abs(q.x-.5)));
                c += river*r.rgb*vec3(.18,.34,.65)*(.13+.48*uThreads+uPulse*.073);
                c *= .72+.28*smoothstep(0.,75.,abs(channel));
                gl_FragColor = vec4(mix(c,uMist,veil(distanceToEye)),1.);
            }`,
            side: THREE.DoubleSide
        })
    );
    mesh.frustumCulled = false;
    return mesh;
}

// Loose cumulus banks, with a much faster stratum of wind-blown cirrus.
// The attenuation at each quad's border matters when the camera banks.
function vapour(U) {
    const r = rand(4411);
    const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1, 8, 4));
    geo.instanceCount = 104;
    const data = new THREE.InstancedBufferAttribute(new Float32Array(geo.instanceCount * 4), 4);
    for (let i = 0; i < geo.instanceCount; i++) {
        const x = (i % 2 ? 1 : -1) * (78 + r() * 236);
        data.setXYZW(i, x, r(), r() * 1100, r());
    }
    geo.setAttribute('layer', data);
    const mesh = new THREE.Mesh(
        geo,
        new THREE.ShaderMaterial({
            uniforms: { ...U, uCumulus: { value: loadTex('s4_cloud') }, uCirrus: { value: loadTex('s4_cloud_b') } },
            depthWrite: false,
            transparent: true,
            vertexShader: /* glsl */ `
            attribute vec4 layer;
            uniform float uTime,uScroll,uTide;
            varying vec2 vUV;
            varying vec2 vDeck;
            varying float vSeed,vDepth,vWind,vWrap;
            ${route}
            void main(){
                float high = step(83.,float(gl_InstanceID));
                float scroll = uScroll*mix(.89,1.22,high);
                float z = 140.-mod(layer.z-scroll,1100.);
                // View space depth alone cannot hide a resetting cloud when
                // looking down across the bridge at an oblique angle.
                vWrap=smoothstep(-946.,-737.,z)*(1.-smoothstep(47.,136.,z));
                float x = layer.x+path(z-scroll).x + sin(layer.x+uTime*.22)*19.;
                float y = layer.y*43.-3. + uTide*.47 + 48.*high;
                vec4 pos=viewMatrix*vec4(x,y,z,1.);
                pos.xy+=position.xy*mix(vec2(185.,105.),vec2(270.,99.),high)*(.8+layer.w*.64);
                vec3 world=pos.xyz*mat3(viewMatrix)+cameraPosition;
                vDeck=world.xy-path(world.z-uScroll);
                vDepth=-pos.z; vUV=uv; vSeed=layer.w; vWind=high;
                gl_Position=projectionMatrix*pos;
            }`,
            fragmentShader: /* glsl */ `
            uniform sampler2D uCirrus,uCumulus;
            uniform float uTime,uTide;
            varying vec2 vUV;
            varying vec2 vDeck;
            varying float vSeed,vDepth,vWind,vWrap;
            ${mist}
            void main(){
                vec2 uv=vUV-.5;
                float w = 1.-smoothstep(.06,.25,dot(uv,uv));
                vec2 q=vUV*.78+vSeed+vec2(.006*uTime,0.);
                vec4 vapour=texture2D(uCirrus,q);
                float cloud=texture2D(uCumulus,q).g;
                float density=smoothstep(.22,.62,cloud-dot(uv,uv)*.58+.18);
                float alpha=mix(density*.74,vapour.a*(.22+.004*uTide),vWind);
                vec3 tint=mix(vec3(.036,.054,.17),vec3(.23,.36,.68),cloud);
                tint+=vec3(.24,.12,.16)*smoothstep(.28,.65,cloud+uv.y*.6);
                vec3 col=mix(tint,vapour.rgb*.74,vWind);
                float depth=smoothstep(23.,99.,vDepth)*(1.-smoothstep(600.,920.,vDepth));
                // Feather any intersections with the wooden deck and rail.
                float clearance=max(abs(vDeck.x)-32.,abs(vDeck.y-5.)-12.);
                alpha*=smoothstep(-2.,21.,clearance);
                gl_FragColor=vec4(mix(col,uMist,veil(vDepth)),w*depth*alpha*vWrap);
            }`
        })
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = -2;
    return mesh;
}

// All parts of a span share one instance and one material. Local positions
// remain available to the shader for curved rails, swinging tassels and light.
function assembly() {
    const position = [],
        normal = [],
        finish = [];
    function part(geometry, surface, x, y, z, angle = 0, tilt = 0) {
        geometry.rotateX(tilt).rotateZ(angle).translate(x, y, z);
        const { index, attributes: a } = geometry;
        for (let i = 0; i < (index?.count ?? a.position.count); i++) {
            const t = index ? index.getX(i) : i;
            position.push(a.position.getX(t), a.position.getY(t), a.position.getZ(t));
            normal.push(a.normal.getX(t), a.normal.getY(t), a.normal.getZ(t));
            finish.push(surface);
        }
    }
    function box(s, x, y, z, w, h, d, segments = 1, angle = 0, tilt = 0) {
        part(new THREE.BoxGeometry(w, h, d, 1, 1, segments), s, x, y, z, angle, tilt);
    }
    function lathe(s, x, y, z, profile, n = 10) {
        part(
            new THREE.LatheGeometry(
                profile.map(([r, h]) => new THREE.Vector2(r, h)),
                n
            ),
            s,
            x,
            y,
            z
        );
    }
    function bake(n) {
        const g = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
        g.setAttribute('finish', new THREE.Float32BufferAttribute(finish, 1));
        g.instanceCount = n;
        return g;
    }
    return { part, box, lathe, bake };
}

function bridge(U) {
    const { box, lathe, bake } = assembly();
    const wood = 0,
        red = 1,
        gold = 2,
        ebony = 3,
        silk = 4,
        cord = 5,
        arch = 6,
        trim = 7,
        twine = 8,
        wish = 9;
    box(wood, 0, -1.7, 0, 57, 3.4, 112, 22);
    for (const z of [-28, 28]) box(ebony, 0, -17, z, 54, 4, 4);
    for (const s of [-1, 1]) {
        const x = s * 26;
        box(red, x, -4, 0, 4, 5, 112, 22);
        box(gold, x, -3, 0, 4.2, 0.6, 112, 22);
        box(red, x, 4, 0, 1.2, 1.6, 112, 22);
        box(red, x, 10, 0, 2.1, 2.3, 112, 22);
        box(gold, x, 10.6, 0, 2.33, 0.46, 112, 22);
        box(ebony, x, 11.44, 0, 2.55, 0.65, 112, 22);
        box(arch, x, -6, 0, 3.2, 3.2, 112, 32);
        box(trim, x, -7, 0, 3.6, 0.59, 112, 32);
        // Tanzaku are tied to the outer cord. Their unbent coordinates
        // anchor both the knot at the top and the coloured paper below.
        box(twine, x, 13, 0, 0.3, 0.3, 56, 16);
        for (const z of [-18, -11, 2, 9, 16]) {
            box(wish, x, 9, z, 0.14, 8, 2.4);
        }
        // Recessed diamond lattice between thick vermilion uprights.
        for (let j = 0; j < 12; j++) {
            const z = -56 + ((j + 0.5) * 112) / 12;
            box(red, x, 5, z, 0.9, 10, 1.05);
            box(red, x, 6.8, z, 0.8, 5.9, 0.85, 1, 0, (j % 2 ? 1 : -1) * 0.92);
        }
        for (const z of [-28, 28]) {
            box(ebony, x * 0.76, -9, z, 3, 19, 3, 1, -s * 0.72);
            box(red, x, -3, z, 3.2, 37, 3.2);
            lathe(gold, x, -22, z, [
                [0, -5],
                [2.5, -2],
                [2.5, 0],
                [3.3, 1],
                [2.1, 2]
            ]);
            box(gold, x, 13.4, z, 3.72, 1.2, 3.72);
            box(ebony, x, 15.2, z, 4.2, 2.4, 4.2);
            lathe(gold, x, 16.3, z, [
                [1.7, 0],
                [1, 0.85],
                [1.55, 1.9],
                [1.5, 2.7],
                [0.37, 4.5],
                [0, 5]
            ]);
            if (s * z < 0) continue;
            // Each paper lantern is suspended from a projecting gilded arm.
            const lx = x + s * 7;
            box(red, x, 22, z, 1.65, 15, 1.65);
            box(ebony, x + s * 3.5, 29, z, 13, 1.35, 1.9, 1, s * 0.099);
            box(gold, x + s * 4, 26, z, 8, 0.64, 1.1, 1, s * 0.64);
            box(gold, lx, 27, z, 0.4, 5, 0.4);
            lathe(ebony, lx, 19, z, [
                [0, 5],
                [2.5, 5],
                [2.5, 6.2],
                [1, 6.7],
                [0, 6.7]
            ]);
            lathe(
                silk,
                lx,
                19,
                z,
                [
                    [1.7, -5],
                    [3.3, -4.2],
                    [4, -2.25],
                    [4, 2.25],
                    [3.3, 4.2],
                    [1.7, 5]
                ],
                14
            );
            lathe(ebony, lx, 14, z, [
                [0, -1],
                [2.3, -1],
                [2.3, 0.3],
                [0, 0.3]
            ]);
            lathe(
                cord,
                lx,
                13,
                z,
                [
                    [0.8, -6],
                    [0.26, -3],
                    [0.58, -2],
                    [0.16, -1],
                    [0.12, 0]
                ],
                6
            );
        }
    }
    const mesh = new THREE.Mesh(
        bake(12),
        new THREE.ShaderMaterial({
            uniforms: { ...U, uWood: { value: loadTex('s4_plank') } },
            vertexShader: /* glsl */ `
            attribute float finish;
            uniform float uScroll,uTime;
            uniform vec4 uSilk;
            varying float vType;
            varying vec3 vLocal,vPos,vN;
            ${route}
            void main(){
                vec3 p=position;
                vLocal=position; vType=finish;
                // Recycle a full span (half-length 56) well outside the
                // overhead camera at z=336, beyond the fog at z=-1008.
                float z=336.-mod(336.+112.*float(gl_InstanceID)-uScroll,1344.);
                p.z+=z;
                float s = p.z-uScroll;
                vec2 o = path(s);
                vec2 slope = path(s+.5)-path(s-.5);
                p.xy+=o;
                if(finish==5.) p.x+=(sin(uTime*3.4+.12*s)*.45+uSilk.w*.48)*(13.-position.y);
                if(finish==6. || finish==7.) {
                    float rim=sin(position.z*3.14159265/56.);
                    p.y-=13.*rim*rim*rim*rim;
                    vType=finish==7.?2.:1.;
                }
                if(finish>=8.) {
                    float drape=1.-pow(abs(position.z/28.),2.);
                    p.xy+=vec2(sign(position.x)*3.8,-7.)*drape;
                    if(finish==8.) vType=2.;
                    else {
                        float a=13.-position.y;
                        float breeze=.5+.5*sin(uTime*3.7+.26*s+position.x);
                        p.x+=a*(sign(position.x)*(.17+.54*breeze)+uSilk.w*.64);
                        p.z+=a*(.26+.26*cos(s*.32+uTime*2.7)+.42*uSilk.z);
                        p.y+=a*breeze*.26;
                    }
                }
                vPos=p;
                vN=vec3(normal.xy,normal.z-dot(normal.xy,slope));
                gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
            }`,
            fragmentShader: /* glsl */ `
            uniform float uTime,uScroll,uPulse,uLamps,uWeft;
            uniform vec4 uSilk;
            uniform sampler2D uWood;
            varying float vType;
            varying vec3 vLocal,vPos,vN;
            ${mist}
            void main(){
                vec3 n=normalize(vN), v=normalize(cameraPosition-vPos);
                vec3 key=normalize(vec3(-.35,.72,-.66));
                float sun=max(dot(n,key),0.);
                float spec=pow(max(0.,dot(n,normalize(v+key))),24.);
                float edge=pow(1.-clamp(dot(n,v),0.,1.),3.);
                float x=abs(vLocal.x);
                float z=vPos.z-uScroll;
                float side=sign(vLocal.x);
                float reply=side<0. ? uSilk.x : uSilk.y;
                vec3 thread=side<0. ? vec3(1.,.11,.16) : vec3(.08,.54,1.);
                vec2 off=vec2(x-33.,vLocal.z-28.*side);
                float warmth = (.73+uPulse*.18+.09*sin(uTime*4.+z*.78))*uLamps;
                warmth*=.24+.76*smoothstep(32.,96.,length(cameraPosition-vPos));
                // Add both staggered rows and wrap over the complete span
                // to keep pools of light on the oiled planks seamless.
                vec2 right = vec2(vLocal.x-33.,mod(vLocal.z+28.,112.)-56.);
                vec2 left = vec2(vLocal.x+33.,mod(vLocal.z+84.,112.)-56.);
                float pool=(exp(-length(left)*.077)+exp(-length(right)*.077))*warmth;
                vec3 hot=vec3(1.,.28,.054);
                vec3 c;
                if(vType<.5){
                    vec2 uv=vec2(vLocal.x/57.+.5, z/56.);
                    vec3 oak=texture2D(uWood,uv).rgb;
                    float aa=max(.065,.55*fwidth(x));
                    float border = 1.-smoothstep(.295-aa,.295+aa,abs(x-22.));
                    float lozenge = abs(x-19.)+abs(mod(z,8.)-4.);
                    float pixel=max(.085,.55*(fwidth(x)+fwidth(z)));
                    float inset = (1.-smoothstep(.235-pixel,.235+pixel,abs(lozenge-1.6))) *
                        (1.-smoothstep(.47,1.85,pixel));
                    c=oak*vec3(.72,.79,1.17) + vec3(.17,.089,.03)*(border+.68*inset);
                    c+=hot*pool*.29+spec*vec3(.08,.095,.18)*(.38+oak.g*16.);
                    c+=thread*reply*(border+.58*inset)*.84;
                    c *= .86+.14*smoothstep(.0,7.,26.-x);
                } else if(vType>3.5 && vType<4.5){
                    float h = vLocal.y - 19.;
                    float rib = smoothstep(.36,.5,abs(fract(h*1.45)-.5));
                    float angle = atan(off.y,off.x)*7.;
                    float seam = pow(abs(cos(angle)),18.);
                    rib=mix(rib,.14,smoothstep(.2,.62,fwidth(h*1.45)));
                    seam=mix(seam,.19,smoothstep(.5,1.7,fwidth(angle)));
                    c = mix(vec3(.96,.105,.02),vec3(2.42,1.14,.28),1.-smoothstep(0.,5.,abs(h)));
                    c *= warmth*(1.-.33*rib-.48*seam)*(.88+.36*reply);
                } else if(vType>8.5) {
                    float palette=mod(floor((vLocal.z+21.)/7.)+side,3.);
                    c=palette<.5 ? vec3(.54,.083,.073) :
                       (palette<1.5 ? vec3(.043,.31,.34) : vec3(.61,.32,.115));
                    c*=.81+pool*.6+.22*sin(vLocal.y*1.1);
                    c+=vec3(.32,.23,.09)*smoothstep(.72,.97,cos(vLocal.y*4.))*step(vLocal.y,6.7);
                } else {
                    bool metal = vType>1.5 && vType<2.5;
                    vec3 base = metal ? vec3(.59,.29,.08) :
                        (vType<1.5 || vType>4.5 ? vec3(.37,.028,.026) : vec3(.022,.016,.029));
                    c=base*(vec3(.29,.26,.45)+sun*vec3(.68,.56,.64));
                    c+=vec3(.24,.41,.69)*(edge*.12+spec*(metal?1.:.28));
                    c+=hot*pool*(metal?.72:.29);
                    if(metal) c+=hot*uWeft*.18+thread*reply*.64;
                }
                float lowMist=1.-smoothstep(-32.,-3.,vLocal.y);
                c=mix(c,uMist,lowMist*.48);
                gl_FragColor=vec4(mix(c,uMist,veil(length(cameraPosition-vPos))),1.);
            }`
        })
    );
    mesh.frustumCulled = false;
    return mesh;
}

// Long strips of silk. The far ends corkscrew upwards into a canopy during
// the two climactic phrases; light races down alternating edges every bar.
function loom(U) {
    const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1, 1, 240));
    geo.instanceCount = 8;
    const mesh = new THREE.Mesh(
        geo,
        new THREE.ShaderMaterial({
            uniforms: U,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            forceSinglePass: true,
            vertexShader: /* glsl */ `
            uniform float uTime, uScroll, uThreads, uWeft, uMeet;
            uniform vec4 uSilk;
            varying float vSide,vZ,vBand,vFade;
            ${route}
            void main(){
                float z=100.-uv.y*1170., t=z-uScroll;
                float side=mod(float(gl_InstanceID),2.)*2.-1.;
                float lane=floor(float(gl_InstanceID)/2.);
                float theta = t*.015-uTime*.38+lane*.32 + .45*side;
                vec2 pivot = path(t);
                float rise = uThreads*(.7+.3*sin(t*.004));
                float curl = rise*(.5+.5*cos(theta*.64 + side*.3));
                vec3 p=vec3(pivot,z);
                p.x += side*(36.+lane*5.+10.*cos(theta)+39.*curl);
                p.y += -15.+10.*sin(theta)+63.*curl+lane*3.;
                float bridge = smoothstep(65.,370.,-z)*uMeet;
                p.x += bridge*side*(97.*cos(.009*t+.7*side)-45.);
                p.y += bridge*(80.+38.*sin(.009*t+.7*side));
                p.xy += vec2(16.*uSilk.w, 21.*uSilk.z)*(.67+.33*sin(theta));
                p.xy += vec2(sin(theta),cos(theta))*(uv.x-.5)*(lane==0.?5.:1.65);
                vZ=t; vSide=side; vBand=uv.x;
                vFade = smoothstep(4.,76.,cameraPosition.z-z)*(1.-smoothstep(396.,910.,-z));
                gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
            }`,
            fragmentShader: /* glsl */ `
            uniform float uThreads, uWeft, uBeat;
            uniform vec4 uSilk;
            varying float vSide,vZ,vBand,vFade;
            void main(){
                vec3 tint=vSide<0. ? vec3(1.,.091,.12) : vec3(.08,.57,1.);
                float front = .5+.5*cos(6.283185*(vZ*.0026-uBeat*.25+step(0.,vSide)*.5));
                float reply = vSide<0. ? uSilk.x : uSilk.y;
                float glow = .21+pow(front,5.)*(.44+.68*reply)+.38*uWeft+.31*reply;
                float fabric = .28*sin(vBand*3.141593)+.62*smoothstep(.35,.5,abs(vBand-.5));
                // A distant silk edge narrower than one pixel contributes
                // the average fabric brightness, then fades into the haze.
                float span=fwidth(vBand);
                fabric=mix(fabric,.27,smoothstep(.17,.73,span))*(1.-smoothstep(.85,2.4,span));
                gl_FragColor=vec4(tint, fabric*vFade*glow*uThreads);
            }`
        })
    );
    mesh.frustumCulled = false;
    return mesh;
}

// Lanterns released on downbeats lift off and drift with the crosswind.
// Start times are stored in scroll/time space, independent of render rate.
function floatingLanterns(U) {
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    // At 160 BPM the final phrase can still have eleven six-lantern
    // downbeats and the section release in flight during a 16 s fade.
    const max = 96;
    const launch = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    launch.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('launch', launch);
    g.instanceCount = 0;
    const mesh = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
            uniforms: { ...U, uPaper: { value: loadTex('s4_lantern', { repeat: false }) } },
            transparent: true,
            depthWrite: false,
            vertexShader: /* glsl */ `
            attribute vec4 launch;
            uniform float uScroll,uTime;
            varying float vFade;
            varying vec2 vUV;
            void main(){
                float phase = launch.x*.85;
                float age = max(0.,uTime-launch.w);
                vec3 p = launch.xyz;
                p.z += uScroll*.45;
                p.y += age*(13.+3.6*cos(phase));
                p.x += 8.*sin(age*.94+phase)+age*3.;
                vec4 pos = viewMatrix*vec4(p,1.);
                vec2 q=position.xy;
                q.x+=q.y*sin(phase+uTime*1.6)*.18;
                pos.xy+=q*(17.+4.*sin(phase));
                vFade=smoothstep(.0,1.3,age)*(1.-smoothstep(11.,16.,age))*
                    smoothstep(55.,142.,-pos.z)*(1.-smoothstep(410.,670.,-pos.z));
                vUV=uv;
                gl_Position=projectionMatrix*pos;
            }`,
            fragmentShader: /* glsl */ `
            uniform sampler2D uPaper;
            uniform float uPulse, uLamps;
            varying float vFade;
            varying vec2 vUV;
            void main(){
                vec4 t=texture2D(uPaper,vUV);
                float aureole = .38*exp(-dot(vUV-.5,vUV-.5)*18.);
                vec3 light=mix(vec3(.72,.12,.022),t.rgb*vec3(1.92,1.12,.62),t.a);
                gl_FragColor = vec4(light*(1.+uPulse*.4),vFade*min(1.,uLamps)*(t.a+(1.-t.a)*aureole));
            }`
        })
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    let slot = 0;
    return {
        mesh,
        clear() {
            slot = g.instanceCount = 0;
        },
        release(x, y, z, t) {
            launch.setXYZW(slot, x, y, z, t);
            slot = (slot + 1) % max;
            g.instanceCount = Math.min(max, g.instanceCount + 1);
            launch.needsUpdate = true;
        }
    };
}

// A bird's local +x always points to its beak. Flap about two joints with
// a delayed wrist, so the white wing flashes turn over during the upstroke.
function magpies(U) {
    const { part, bake } = assembly();
    const body = 0,
        ivory = 1,
        tail = 2,
        wing = 3,
        patch = 4,
        tip = 5,
        beak = 6;
    function oval(s, x, y, z, w, h, d, pitch = 0, angle = 0) {
        const ellipsoid = new THREE.SphereGeometry(1, 8, 5).scale(w, h, d).rotateY(angle);
        part(ellipsoid, s, x, y, z, pitch);
    }
    oval(body, 0.2, 0, 0, 5.4, 1.85, 1.85, 0.1);
    oval(ivory, -0.6, -0.83, 0, 3.54, 1.1, 1.94, 0.18);
    oval(body, 4.52, 0.83, 0, 2.25, 1.94, 1.88);
    part(new THREE.ConeGeometry(0.79, 3.15, 7), beak, 7.44, 0.72, 0, -1.62);
    for (const s of [-1, 1]) {
        oval(ivory, 5.21, 1.44, s * 1.63, 0.32, 0.3, 0.28);
        oval(tail, -8.05, -0.8, s * 0.72, 6.42, 0.51, 0.85, 0.13, s * 0.08);
        oval(wing, -0.72, 0.59, s * 3.58, 3.88, 0.75, 3.94, 0, s * 0.14);
        oval(patch, 0.49, 0.8, s * 4.4, 2.62, 0.76, 2.74, 0, s * 0.1);
        for (let i = 0; i < 6; i++) {
            oval(tip, -3.15 + i * 0.84, 0.55, s * (6.61 + i * 0.51), 0.83, 0.34, 4.08, 0, -s * (0.95 - 0.099 * i));
            if (i < 5) oval(patch, -2.61 + i * 0.86, 0.55, s * (5.63 + i * 0.35), 0.71, 0.42, 2.04, 0, -s * 0.44);
        }
    }
    // The carrier holds a loop of silk in its beak. The knot is exactly
    // thirteen pixels below the bird, the point sampled by weaveFlight.
    part(new THREE.BoxGeometry(.78, 10.4, .9), 7, 3.8, -2.86, 0, -.81);
    oval(7, 0, -6.5, 0, 1.65, 1.65, 1.65);
    const geo = bake(32);
    const flight = new THREE.InstancedBufferAttribute(new Float32Array(32 * 4), 4);
    const pose = new THREE.InstancedBufferAttribute(new Float32Array(32 * 4), 4);
    geo.setAttribute('flight', flight);
    geo.setAttribute('pose', pose);
    const silk = new THREE.InstancedBufferAttribute(new Float32Array(32 * 3), 3);
    geo.setAttribute('silk', silk);
    const mesh = new THREE.Mesh(
        geo,
        new THREE.ShaderMaterial({
            uniforms: U,
            vertexShader: /* glsl */ `
            attribute float finish;
            attribute vec4 flight, pose;
            attribute vec3 silk;
            varying vec3 vColor;
            mat2 rot(float a){float c=cos(a), s=sin(a);return mat2(c,s,-s,c);}
            void main(){
                vec3 p=position;
                vec3 n=normal;
                float wave=pose.x;
                float bank=pose.y;
                float span=abs(p.z);
                float side=sign(p.z);
                if(finish>=3. && finish<=5.){
                    float flap=sin(wave)*.85+.24;
                    float wrist=sin(wave-.96)*1.02+.14;
                    vec2 inner=rot(-side*flap)*vec2(p.y-.52,side*(min(span,6.4)-1.));
                    vec2 outer=rot(-side*wrist)*vec2(0.,side*max(0.,span-6.4));
                    p.yz=inner+outer+vec2(.52,side);
                    n.yz=rot(-side*mix(flap,wrist,smoothstep(5.,7.,span)))*n.yz;
                    p.x-=max(0.,span-5.)*(.1+.08*cos(wave));
                }
                if(finish==2.) p.y+=max(0.,-p.x-4.)*.133*sin(wave-.8);
                p.yz=rot(bank)*p.yz;
                n.yz=rot(bank)*n.yz;
                p.xy=rot(pose.z)*p.xy;
                if(finish==7.) p=silk.r==0. ? vec3(0.) : position;
                // Rotate a half turn for the return flight, preserving the
                // winding order so that the shoulder occludes the right wing.
                p.xz*=sign(flight.z);
                n.xz*=sign(flight.z);
                p*=abs(flight.z);
                vec2 pixels=(flight.xy+vec2(p.x,-p.y))/vec2(300.,400.)-1.;
                float d=flight.w;
                vec4 pos=projectionMatrix*vec4(0.,0.,-d,1.);
                pos.xy=pixels*vec2(1.,-1.)*pos.w;
                pos.z-=p.z*.002;
                gl_Position=pos;
                vec3 ink=vec3(.007,.012,.03);
                if(finish==1. || finish==4.) ink=vec3(.6,.65,.82);
                if(finish==2. || finish==5.) ink=vec3(.013,.066,.148);
                float shine=max(dot(n,normalize(vec3(.4,.8,.42))),0.);
                vColor=ink*(.65+.46*shine)+vec3(.03,.07,.10)*shine;
                vColor=mix(vColor,vec3(.1,.116,.22),pose.w);
                if(finish==7.) vColor=silk;
            }`,
            fragmentShader: `
            varying vec3 vColor;
            void main(){gl_FragColor=vec4(vColor,1.);}`
        })
    );
    mesh.frustumCulled = false;
    const flock = [];
    return {
        mesh,
        clear() {
            flock.length = 0;
        },
        launch(f, dir, y, scale, speed, seed, shuttle = false, route = null, spool = null) {
            if (spool && flock.length >= 32) flock.splice(flock.findIndex(b => !b.spool), 1);
            if (flock.length < 32) flock.push({ f, dir, y, scale, speed, seed, shuttle, route, spool });
        },
        fly(f, bp) {
            let j = 0,
                count = 0;
            for (const bird of flock) {
                const { dir, y, scale, speed, seed, shuttle } = bird;
                const age = f - bird.f;
                const target = bird.route?.(bp);
                const x = target ? (dir > 0 ? target.x : 600 - target.x) : age * speed - (shuttle ? 20 : 52);
                if (x > 664 || (target && x < -150)) continue;
                flock[j++] = bird;
                if (age < 0) continue;
                const a = age * 0.037 + seed,
                    phase = age * (0.19 + 0.016 * Math.sin(seed)) + seed;
                const bob = bird.spool ? 0 : (shuttle ? 4 : 21) * Math.sin(a) - 1.7 * Math.sin(phase - 0.9);
                silk.setXYZ(count, ...(bird.spool === 'red' ? [1.8, .13, .13] : bird.spool === 'cyan' ? [.23, 1.1, 1.7] :
                    bird.spool ? [1.1, .34, 1.2] : [0, 0, 0]));
                flight.setXYZW(count, dir > 0 ? x : 600 - x, (target?.y ?? y) + bob, scale * dir, shuttle ? 42 : 154 + seed * 9);
                pose.setXYZW(count, phase, 0.7 + 0.21 * Math.sin(a), 0.04 - (shuttle ? 0.06 : 0.22) * Math.cos(a), shuttle ? 0.07 : 0.36);
                count++;
            }
            flock.length = j;
            geo.instanceCount = count;
            if (count) {
                flight.needsUpdate = true;
                pose.needsUpdate = true;
                silk.needsUpdate = true;
            }
        }
    };
}

function flock(st, D, dir, n, h) {
    const r = st.random;
    for (let i = 0; i < n; i++) {
        const rank = Math.ceil(i / 2);
        st.birds.launch(D.f + rank * 15 + r() * 6, dir, h + (i % 2 ? 1 : -1) * rank * 19 + r() * 8, 1.28 + r() * 0.72, 2.7 + 0.14 * r(), r() * Math.PI * 2);
    }
}

function lights(st, D, n, airborne = false) {
    const r = st.random;
    for (let i = 0; i < n; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -130 - r() * 405;
        const x = center(z - D.z) + side * (47 + r() * 129);
        const age = airborne ? r() * 9 : 0;
        st.lanterns.release(x, 26 + r() * 44, z - D.z * 0.45, D.f / 60 - age);
    }
}

// A near span of the bridge. Raise the red lantern cord from the two
// projected banks. The active lanterns turn pale inside before releasing
// a stitch from the tassel. Repeated notes share the same nine sockets.
function lanternCord(scene) {
    const root = new THREE.Group();
    scene.add(root);
    const shape = new THREE.LatheGeometry([
        [3.7, -9], [6.8, -6.5], [8, 0], [6.8, 6.5], [3.7, 9]
    ].map(p => new THREE.Vector2(...p)), 10);
    const finial = new THREE.CylinderGeometry(5, 5, 2.4, 8);
    const thread = new THREE.BoxGeometry(1, 1, 1);
    const style = { fog: false, depthWrite: false, transparent: true };
    const brass = new THREE.MeshBasicMaterial({ ...style, color: 0xffc478 });
    const cord = new THREE.MeshBasicMaterial({ ...style, color: 0xbb6841 });
    const profile = new THREE.EdgesGeometry(shape, 19);
    const ribs = new THREE.LineBasicMaterial({ ...style, color: 0x7d3245 });
    const lamps = Array.from({ length: 9 }, () => {
        const lamp = new THREE.Group();
        const paper = new THREE.MeshBasicMaterial(style);
        const body = new THREE.Mesh(shape, paper);
        body.add(new THREE.LineSegments(profile, ribs));
        lamp.add(body);
        for (const sign of [-1, 1]) {
            const cap = new THREE.Mesh(finial, brass);
            cap.position.y = sign * 9;
            lamp.add(cap);
        }
        const tassel = new THREE.Mesh(thread, brass);
        tassel.scale.set(1.7, 7, 1);
        tassel.position.y = -13;
        const tie = new THREE.Mesh(thread, cord);
        tie.scale.set(1.5, 16, 1);
        tie.position.y = 17;
        lamp.add(tassel, tie);
        root.add(lamp);
        return { lamp, paper };
    });
    const spans = Array.from({ length: 10 }, () => {
        const span = new THREE.Mesh(thread, cord);
        root.add(span);
        return span;
    });
    const low = new THREE.Color(0xe14d32);
    const high = new THREE.Color(0xffcb77);
    const white = new THREE.Color(0xbdeeff);
    return D => {
        const line = D.v.line;
        root.visible = !!line && D.bp >= line.start && D.bp < line.end + 1.5;
        if (!root.visible) { D.v.line = null; return; }
        placeRig(root, D.cam);
        const u = THREE.MathUtils.smoothstep(D.bp - line.start, 0, 1.62);
        const fade = u * (1 - THREE.MathUtils.smoothstep(D.bp - line.end, .4, 1.5));
        brass.opacity = fade;
        cord.opacity = .76 * fade;
        ribs.opacity = .6 * fade;
        line.notes = line.notes.filter(note => note.release > D.bp - .1);
        let x0 = -327, y0 = 362;
        for (const [i, span] of spans.entries()) {
            span.visible = i <= line.n;
            if (i < lamps.length) lamps[i].lamp.visible = i < line.n;
            if (!span.visible) continue;
            let x = 327, y = 362;
            if (i < line.n) {
                const { lamp, paper } = lamps[i];
                const port = pendant(i, line.n, D.bp);
                const from = (i < line.n / 2 ? line.left : line.right) || { x: port.x, y: -20 };
                x = THREE.MathUtils.lerp(from.x, port.x, u) - 300;
                y = 400 - THREE.MathUtils.lerp(from.y, port.y, u) + 16;
                lamp.position.set(x, y, 0);
                lamp.scale.setScalar(.32 + .68 * fade);
                lamp.rotation.y = D.bp * .37 + i;
                let heat = 0;
                for (const note of line.notes) {
                    if (note.hole === i) continue;
                    heat = Math.max(heat, THREE.MathUtils.smoothstep(D.bp - note.release, -.7, 0));
                }
                const fired = line.hole === i ? 0 : Math.exp(-7 * (D.bp - line.strike));
                paper.color.copy(low).lerp(high, heat).lerp(white, fired);
                paper.opacity = fade * (.74 + .26 * Math.max(heat, fired));
                y += 24 * lamp.scale.x;
            }
            span.position.set((x0 + x) / 2, (y0 + y) / 2, 0);
            span.scale.set(Math.hypot(x - x0, y - y0), 2, 1);
            span.rotation.z = Math.atan2(y - y0, x - x0);
            x0 = x;
            y0 = y;
        }
    };
}

export default {
    id: 4,
    origin({ D, U }, side, project) {
        // Lanterns alternate banks at ±28 in each 112-unit span.
        const span = 112 * Math.round((-378 - D.z) / 112) + 28 * side;
        for (const dz of [0, -112, 112, -224, 224]) {
            const z = span + dz;
            const lamp = project(center(z) + side * 33, deckHeight(z) + 19, z + D.z);
            if (lamp) return lamp;
        }
        // Above the cloud line the high shot follows the paired stars.
        const meet = U.uMeet.value;
        const az = side * (.213 - .196 * meet);
        const h = .231 + .074 * side * (1 - meet) + .013 * Math.sin(U.uTime.value * .4 + side);
        const r = 600 * Math.sqrt(1 - h * h);
        const [x, y, z] = D.cam.eye;
        return project(x + Math.sin(az) * r, y + 600 * h, z - Math.cos(az) * r);
    },
    shots: shots(
        {
            eye: [0, 115, 74],
            target: [0, 39, -194],
            sway: 0.85,
            speed: 1.04,
            fov: 1.04,
            fog: { near: 154, far: 880, color: [0.19, 0.22, 0.46] },
            post: { bloom: 0.59, bloomPulse: 0.055, threshold: 0.65, exposure: 0.84, sat: 1.08, contrast: 1.035, vignette: 0.49, ca: 0.21, grain: 0.019 },
            p: { lamps: 0.86, tide: 0, threads: 0.5, meet: 0, follow: 0.88 }
        },
        {
            title: { eye: [-44, 119, 74], target: [0, 62, -200], roll: -0.045, speed: 0.43, p: { threads: 0.8 } },
            intro: {
                eye: [-86, 77, 85],
                target: [12, 79, -195],
                fov: 1.14,
                roll: -0.09,
                speed: 1.36,
                fog: { near: 98, far: 785, color: [0.32, 0.27, 0.54] },
                p: { lamps: 1.1, tide: 23, threads: 0.27 }
            },
            a1: { dur: 316 },
            a2: {
                eye: [117, 106, 65],
                target: [-12, 44, -148],
                roll: 0.12,
                sway: 1.1,
                speed: 1.34,
                dur: 326,
                p: { lamps: 1.14, threads: 0.76, follow: 0.75 },
                fog: { color: [0.27, 0.18, 0.37] }
            },
            b: {
                eye: [-19, 87, 77],
                target: [15, 58, -209],
                roll: -0.047,
                speed: 1.74,
                sway: 1.22,
                dur: 260,
                p: { threads: 1.28, lamps: 1.1, tide: 9 },
                fog: { color: [0.12, 0.19, 0.39] }
            },
            midboss: {
                eye: [21, 139, 92],
                target: [-18, 24, -162],
                speed: 0.35,
                roll: 0.04,
                sway: 0.5,
                dur: 202,
                p: { lamps: 0.68, tide: 22, threads: 0.61 },
                fog: { near: 60, far: 650, color: [0.13, 0.1, 0.26] },
                post: { exposure: 0.68, sat: 0.95 }
            },
            c: {
                eye: [-69, 208, 55],
                target: [37, 27, -92],
                fov: 1.13,
                speed: 1.5,
                roll: -0.157,
                sway: 1.16,
                dur: 300,
                p: { threads: 1.32, lamps: 1.18, tide: -19, follow: 0.75 }
            },
            climax: {
                eye: [0, 87, 62],
                target: [0, 77, -224],
                speed: 2.08,
                fov: 1.18,
                sway: 1.23,
                dur: 293,
                p: { lamps: 1.29, threads: 1.37, meet: 1, follow: 0.95 },
                post: { bloom: 0.76 },
                fog: { color: [0.19, 0.13, 0.36] }
            },
            outro_loop: {
                eye: [-69, 132, 65],
                target: [0, 87, -215],
                speed: 0.46,
                roll: -0.044,
                dur: 180,
                p: { lamps: 1.21, threads: 1, meet: 1 },
                fog: { color: [0.31, 0.17, 0.28] }
            },
            boss: {
                eye: [0, 100, 81],
                target: [0, 65, -194],
                speed: 0.21,
                sway: 0.41,
                dur: 270,
                p: { lamps: 0.88, tide: 10, threads: 0.92, meet: 0.64 },
                fog: { color: [0.094, 0.088, 0.224] },
                post: { exposure: 0.67 }
            },
            clear: {
                eye: [96, 186, 60],
                target: [0, 139, -218],
                speed: 0.68,
                sway: 0.61,
                roll: 0.054,
                dur: 229,
                p: { lamps: 1.3, threads: 1, meet: 1, tide: 21 },
                fog: { color: [0.43, 0.23, 0.27] },
                post: { exposure: 0.99 }
            }
        }
    ),

    build({ scene, U }) {
        Object.assign(U, {
            uMist: { value: new THREE.Vector3() },
            uRange: { value: new THREE.Vector2() },
            uLamps: { value: 0 },
            uThreads: { value: 0 },
            uTide: { value: 0 },
            uWeft: { value: 0 },
            uSilk: { value: new THREE.Vector4() },
            uBeat: { value: 0 },
            uMeet: { value: 0 }
        });
        const birds = magpies(U),
            lanterns = floatingLanterns(U);
        scene.add(heaven(U), sea(U), vapour(U), bridge(U), loom(U), birds.mesh, lanterns.mesh);
        scene.add(
            makeMotes(U, {
                tex: sparkTex(),
                count: 260,
                period: 960,
                near: -6,
                area: [435, 147, 960],
                center: [0, 62, -358],
                size: 2.9,
                opacity: 0.52,
                twinkle: 0.85,
                drift: [11, 5, 7],
                life: 9,
                rise: 3.2,
                colors: [0xffd186, 0xace2ff, 0xff85ca]
            })
        );
        return { birds, lanterns, cord: lanternCord(scene), random: rand(4413) };
    },

    onSection(st, D, sec) {
        if (D.f <= 1) {
            st.birds.clear();
            st.lanterns.clear();
            st.random = rand(4413);
            lights(st, D, 24, true);
        }
        if (sec === 'intro' || sec === 'a2' || sec === 'clear') flock(st, D, 1, 7, 212);
        if (sec === 'b' || sec === 'climax' || sec === 'outro_loop') {
            flock(st, D, -1, 9, 180);
            flock(st, D, 1, 7, 237);
            lights(st, D, 10);
        }
    },
    onBeat(st, D, beat, down) {
        if (down) lights(st, D, D.sec === 'climax' ? 6 : 2);
        if (down && beat % 32 === 16) flock(st, D, beat % 64 < 32 ? 1 : -1, 5, 152 + st.random() * 87);
    },
    onEvent(st, D, e) {
        if (e.name === 'magpie') {
            const y = e.screenY ?? 160 + ((130 - (e.y ?? 105)) * 460) / 70;
            st.birds.launch(D.f, e.dir, y - 22, 1.98, e.speed || 2.4, st.random() * 6.28, true, e.route, e.spool);
            D.v.weft = D.f;
        } else if (e.name === 'liftSilk') {
            if (!D.v.line || e.start < D.v.line.start || e.start > D.v.line.end + 1.5) {
                D.v.line = { ...e, notes: [], strike: -100 };
            }
            D.v.line.notes.push(e);
            D.v.line.end = e.release;
        } else if (e.name === 'unwind' && D.v.line) {
            D.v.line.strike = D.bp;
            D.v.line.hole = e.hole;
            D.v.weft = D.f;
        } else if (e.name === 'spell') {
            D.v.weft = D.f;
            lights(st, D, 10);
        } else if (e.name === 'motif') {
            if (e.part === 'entry') {
                D.v.breath = { at: D.bp, wind: -e.side, strength: e.strength };
            } else {
                if (e.side <= 0) D.v.red = e.strength;
                if (e.side >= 0) D.v.blue = e.strength;
            }
        }
    },
    update(st, D, { U }) {
        const { p, fog } = D.cur;
        const t = D.f,
            f = D.secFrames;
        const cam = D.cam;
        cam.eye[0] += center(cam.eye[2] - D.z - 70) * p.follow;
        cam.target[0] += center(cam.target[2] - D.z + 24) * p.follow * 0.63;
        if (D.sec === 'intro') {
            const emerge = 1 - Math.min(1, f / 398);
            cam.eye[1] -= 34 * emerge * emerge;
            cam.roll -= 0.093 * emerge * emerge;
        }
        // Lift smoothly over the tops of the lantern arms on a crest.
        // Off the side of the bridge the camera can still dip beneath it.
        const z = cam.eye[2] - D.z;
        const across = Math.abs(cam.eye[0] - center(z));
        const room = cam.eye[1] - deckHeight(z) - 52 + Math.max(0, across - 37) * 0.87;
        const lift = 0.5 * (Math.hypot(room, 6) - room);
        cam.eye[1] += lift;
        cam.target[1] += lift * 0.52;
        U.uMist.value.set(...fog.color);
        U.uRange.value.set(fog.near, fog.far);
        U.uLamps.value = p.lamps;
        U.uThreads.value = p.threads;
        U.uMeet.value = p.meet;
        U.uTide.value = p.tide;
        const weft = Math.exp(((D.v.weft ?? -500) - t) * 0.084);
        U.uWeft.value += (weft - U.uWeft.value) * (t <= 1 ? 1 : 0.24);
        // A gust crosses the bridge for one bar. The shorter replies pluck
        // the two silk edges independently, sharing the colour of the inlay.
        const { breath } = D.v;
        const age = breath ? D.bp - breath.at : -1;
        const swell = age >= 0 && age < 4 ? breath.strength * Math.sin(Math.PI * age / 4) ** 2 : 0;
        if (age >= 4 || age < 0) D.v.breath = null;
        const silk = U.uSilk.value;
        if (t === 1) silk.set(0, 0, 0, 0);
        silk.x += ((D.v.red || 0) - silk.x) * .32;
        silk.y += ((D.v.blue || 0) - silk.y) * .32;
        silk.z += (swell - silk.z) * .16;
        silk.w += (swell * (breath?.wind || 0) - silk.w) * .16;
        D.v.red = (D.v.red || 0) * .87;
        D.v.blue = (D.v.blue || 0) * .87;
        U.uBeat.value = D.bp;
        st.birds.fly(t, D.bp);
        st.cord(D);
    }
};
