// Static transforms for scenery moving past the camera. Related pieces share
// an anchor so the whole model wraps at once, even across a sloping span.
import { THREE, WRAP } from './lib.js';

export function stream(
    scene,
    U,
    geometry,
    items,
    {
        period = 1150,
        near = 200,
        scroll = 1,
        uniforms = {},
        declarations = '',
        // The default contracts a floating object around its own centre.
        // Connected structures can supply a shared pivot for the whole row.
        emerge = 'p = instanceMatrix[3].xyz + (p - instanceMatrix[3].xyz) * arrival;',
        vertex = '',
        fragment,
        transparent = false,
        side = THREE.FrontSide
    }
) {
    const anchors = new Float32Array(items.length);
    const material = new THREE.ShaderMaterial({
        uniforms: {
            ...U,
            ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
            ...uniforms,
            uPeriod: { value: period },
            uNear: { value: near },
            uScrollMul: { value: scroll }
        },
        vertexShader: `
            ${WRAP}
            uniform float uTime, uPulse;
            ${declarations}
            attribute float anchor;
            varying vec3 vN, vP, vWorld, vTint;
            varying float vSeed, vDepth;
            #include <fog_pars_vertex>
            void main() {
                vec3 p = (instanceMatrix * vec4(position,1.)).xyz;
                mat3 m = mat3(instanceMatrix);
                vec3 n = normalize(m * (normal / vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
                float seed = fract(abs(anchor)*.0219);
                float zAnchor = wrapZ(anchor);
                float arrival = entry(zAnchor);
                ${emerge}
                p.z += zAnchor - anchor;
                ${vertex}
                vP = position;
                vWorld = p;
                vN = n;
                vSeed = seed;
                vTint = instanceColor;
                vec4 mvPosition = viewMatrix * vec4(p,1.);
                vDepth = -mvPosition.z;
                gl_Position = projectionMatrix * mvPosition;
                #include <fog_vertex>
            }`,
        fragmentShader: `
            uniform float uTime, uPulse, uScroll;
            varying vec3 vN, vP, vWorld, vTint;
            varying float vSeed, vDepth;
            #include <fog_pars_fragment>
            ${fragment}
        `,
        fog: true,
        transparent,
        depthWrite: !transparent,
        side,
        blending: transparent ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    const dummy = new THREE.Object3D();
    for (const [i, it] of items.entries()) {
        dummy.position.set(...it.pos);
        dummy.scale.set(...it.size);
        dummy.rotation.set(...(it.rot || [0, 0, 0]));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, new THREE.Color(it.tint ?? 0xffffff));
        anchors[i] = it.anchor ?? it.pos[2];
    }
    geometry.setAttribute('anchor', new THREE.InstancedBufferAttribute(anchors, 1));
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
}
