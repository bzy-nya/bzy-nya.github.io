import { GAME_CONSTANTS } from './config.js';

function createShaderProgram(gl, vertexSource, fragmentSource) {
    function compileShader(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.error('th00 background shader compile failed:', gl.getShaderInfoLog(shader));
            gl.deleteShader(shader);
            return null;
        }
        return shader;
    }

    const vertexShader = compileShader(gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = compileShader(gl.FRAGMENT_SHADER, fragmentSource);
    if (!vertexShader || !fragmentShader) return null;

    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error('th00 background shader link failed:', gl.getProgramInfoLog(program));
        gl.deleteProgram(program);
        return null;
    }
    return program;
}

function createBackgroundShader() {
    const canvas = document.createElement('canvas');
    canvas.width = GAME_CONSTANTS.SCREEN.WIDTH;
    canvas.height = GAME_CONSTANTS.SCREEN.HEIGHT;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false });
    if (!gl) return null;

    const vertexSource = `
        attribute vec2 a_position;
        varying vec2 v_uv;
        void main() {
            v_uv = a_position * 0.5 + 0.5;
            gl_Position = vec4(a_position, 0.0, 1.0);
        }
    `;

    const fragmentSource = `
        precision highp float;
        varying vec2 v_uv;
        uniform float u_frame;
        uniform vec2 u_resolution;
        uniform float u_dark;

        #define RED vec3(0.937, 0.278, 0.435)
        #define YELLOW vec3(1.000, 0.820, 0.400)
        #define GREEN vec3(0.024, 0.839, 0.627)
        #define BLUE vec3(0.067, 0.541, 0.698)
        #define NAVY vec3(0.027, 0.231, 0.298)
        #define PINK vec3(1.000, 0.220, 0.880)
        #define CYAN vec3(0.100, 0.900, 1.000)
        #define VIOLET vec3(0.560, 0.180, 1.000)
        #define SUN_GOLD vec3(1.000, 0.840, 0.340)
        #define SUN_CORAL vec3(1.000, 0.320, 0.440)
        #define SUN_MAGENTA vec3(0.860, 0.100, 0.620)
        #define DAY_FOG vec3(0.925, 0.935, 0.945)
        #define NIGHT_FOG vec3(0.055, 0.014, 0.110)

        float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float hash3(vec3 p) {
            return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123);
        }

        float valueNoise3D(vec3 p) {
            vec3 i = floor(p);
            vec3 f = fract(p);
            vec3 u = f * f * (3.0 - 2.0 * f);
            float n000 = hash3(i + vec3(0.0, 0.0, 0.0));
            float n100 = hash3(i + vec3(1.0, 0.0, 0.0));
            float n010 = hash3(i + vec3(0.0, 1.0, 0.0));
            float n110 = hash3(i + vec3(1.0, 1.0, 0.0));
            float n001 = hash3(i + vec3(0.0, 0.0, 1.0));
            float n101 = hash3(i + vec3(1.0, 0.0, 1.0));
            float n011 = hash3(i + vec3(0.0, 1.0, 1.0));
            float n111 = hash3(i + vec3(1.0, 1.0, 1.0));
            float nx00 = mix(n000, n100, u.x);
            float nx10 = mix(n010, n110, u.x);
            float nx01 = mix(n001, n101, u.x);
            float nx11 = mix(n011, n111, u.x);
            float nxy0 = mix(nx00, nx10, u.y);
            float nxy1 = mix(nx01, nx11, u.y);
            return mix(nxy0, nxy1, u.z);
        }

        float line(float v, float width) {
            return 1.0 - smoothstep(0.0, width, abs(v));
        }

        float boxMask2D(vec2 p, vec2 center, vec2 halfSize, vec2 blur) {
            vec2 d = abs(p - center) - halfSize;
            vec2 mask = 1.0 - smoothstep(vec2(0.0), blur, d);
            return mask.x * mask.y;
        }

        vec3 paletteAccent(float value) {
            float band = floor(fract(value) * 5.0);
            if (band < 1.0) return RED;
            if (band < 2.0) return YELLOW;
            if (band < 3.0) return GREEN;
            if (band < 4.0) return BLUE;
            return NAVY;
        }

        vec3 boostedAccent(vec3 accent) {
            return clamp(accent * 1.18 + vec3(0.035), 0.0, 1.0);
        }

        vec3 dayCircuitColor(float lane) {
            if (lane < 0.5) return vec3(0.98, 0.19, 0.41);
            if (lane < 1.5) return vec3(0.99, 0.68, 0.06);
            if (lane < 2.5) return vec3(0.00, 0.80, 0.56);
            return vec3(0.04, 0.58, 0.90);
        }

        vec3 dayLaneOffset(float lane) {
            if (lane < 0.5) return vec3(0.17, 0.19, 0.13);
            if (lane < 1.5) return vec3(0.41, 0.41, 0.39);
            if (lane < 2.5) return vec3(0.67, 0.63, 0.61);
            return vec3(0.89, 0.85, 0.87);
        }

        vec3 dayLaneSeed(float lane) {
            return vec3(lane * 19.37 + 3.1, lane * 31.73 + 7.4, lane * 47.19 + 11.8);
        }

        vec3 faceToGrid3D(vec2 uv, float w, vec3 normal) {
            if (abs(normal.y) > 0.5) return vec3(uv.x, w, uv.y);
            if (abs(normal.z) > 0.5) return vec3(uv.x, uv.y, w);
            return vec3(w, uv.y, uv.x);
        }

        vec3 gridToFaceUV(vec3 q, vec3 normal) {
            if (abs(normal.y) > 0.5) return vec3(q.x, q.z, q.y);
            if (abs(normal.z) > 0.5) return vec3(q.x, q.y, q.z);
            return vec3(q.z, q.y, q.x);
        }

        bool isCircuitVoxelInside(vec3 cell, vec3 seed) {
            // Smooth 3D occupancy field evaluated at integer 3D voxel centers:
            // its boundary surface slices every ground, wall, and roof plane into
            // continuous orthogonal polylines that meet identically across all edges.
            float n = valueNoise3D(cell * 0.41 + seed);
            return n > 0.565;
        }

        bool isCircuitPlaquetteActive(vec3 mid, vec3 seed) {
            // Lower-frequency 3D gate evaluated at the 3D plaquette midpoint creates
            // long continuous open polylines with clean head/tail endpoints while
            // remaining strictly identical on both sides of any box edge.
            float g = valueNoise3D(mid * 0.20 + seed + vec3(53.7, 29.3, 81.1));
            return g > 0.395;
        }

        struct LaneSliceInfo {
            vec3 accent;
            float hasH;
            float hasV;
            float hY;
            float vX;
            vec2 hRange;
            vec2 vRange;
        };

        LaneSliceInfo sampleDayCircuitLane(
            vec3 p,
            vec3 normal,
            float lane,
            float gridScale,
            vec2 lineHalfUV,
            vec2 nodeOuterUV,
            vec2 nodeInnerUV,
            vec2 blurUV,
            inout float routeMask,
            inout float nodeOuterMask,
            inout float nodeInnerMask,
            inout vec3 routeAccent,
            inout vec3 nodeAccent
        ) {
            LaneSliceInfo info;
            info.accent = dayCircuitColor(lane);
            info.hasH = 0.0;
            info.hasV = 0.0;
            info.hY = 0.0;
            info.vX = 0.0;
            info.hRange = vec2(0.0);
            info.vRange = vec2(0.0);

            vec3 offset = dayLaneOffset(lane);
            vec3 seed = dayLaneSeed(lane);
            vec3 q = p * gridScale + offset;
            vec3 faceCoord = gridToFaceUV(q, normal);
            vec2 uv = faceCoord.xy;
            float kSlice = floor(faceCoord.z);

            float nu = floor(uv.x + 0.5);
            float nv = floor(uv.y + 0.5);
            vec2 d = uv - vec2(nu, nv);

            bool v00 = isCircuitVoxelInside(faceToGrid3D(vec2(nu - 1.0, nv - 1.0), kSlice, normal), seed);
            bool v10 = isCircuitVoxelInside(faceToGrid3D(vec2(nu,       nv - 1.0), kSlice, normal), seed);
            bool v01 = isCircuitVoxelInside(faceToGrid3D(vec2(nu - 1.0, nv),       kSlice, normal), seed);
            bool v11 = isCircuitVoxelInside(faceToGrid3D(vec2(nu,       nv),       kSlice, normal), seed);

            if (v00 == v10 && v00 == v01 && v00 == v11) {
                return info;
            }

            bool segL = (v00 != v01) && isCircuitPlaquetteActive(faceToGrid3D(vec2(nu - 0.5, nv), kSlice + 0.5, normal), seed);
            bool segR = (v10 != v11) && isCircuitPlaquetteActive(faceToGrid3D(vec2(nu + 0.5, nv), kSlice + 0.5, normal), seed);
            bool segD = (v00 != v10) && isCircuitPlaquetteActive(faceToGrid3D(vec2(nu, nv - 0.5), kSlice + 0.5, normal), seed);
            bool segU = (v01 != v11) && isCircuitPlaquetteActive(faceToGrid3D(vec2(nu, nv + 0.5), kSlice + 0.5, normal), seed);

            float deg = (segL ? 1.0 : 0.0) + (segR ? 1.0 : 0.0) + (segD ? 1.0 : 0.0) + (segU ? 1.0 : 0.0);
            if (deg < 0.5) {
                return info;
            }

            vec2 faceOff = gridToFaceUV(offset, normal).xy;
            float invScale = 1.0 / gridScale;
            if (segL || segR) {
                info.hasH = 1.0;
                info.hY = (nv - faceOff.y) * invScale;
                info.hRange = vec2(
                    (nu - (segL ? 1.0 : 0.0) - faceOff.x) * invScale,
                    (nu + (segR ? 1.0 : 0.0) - faceOff.x) * invScale
                );
            }
            if (segD || segU) {
                info.hasV = 1.0;
                info.vX = (nu - faceOff.x) * invScale;
                info.vRange = vec2(
                    (nv - (segD ? 1.0 : 0.0) - faceOff.y) * invScale,
                    (nv + (segU ? 1.0 : 0.0) - faceOff.y) * invScale
                );
            }

            float localRoute = 0.0;
            if (segL) {
                float minX = -0.52;
                float maxX = lineHalfUV.x;
                localRoute = max(localRoute, boxMask2D(d, vec2(0.5 * (minX + maxX), 0.0), vec2(0.5 * (maxX - minX), lineHalfUV.y), blurUV));
            }
            if (segR) {
                float minX = -lineHalfUV.x;
                float maxX = 0.52;
                localRoute = max(localRoute, boxMask2D(d, vec2(0.5 * (minX + maxX), 0.0), vec2(0.5 * (maxX - minX), lineHalfUV.y), blurUV));
            }
            if (segD) {
                float minY = -0.52;
                float maxY = lineHalfUV.y;
                localRoute = max(localRoute, boxMask2D(d, vec2(0.0, 0.5 * (minY + maxY)), vec2(lineHalfUV.x, 0.5 * (maxY - minY)), blurUV));
            }
            if (segU) {
                float minY = -lineHalfUV.y;
                float maxY = 0.52;
                localRoute = max(localRoute, boxMask2D(d, vec2(0.0, 0.5 * (minY + maxY)), vec2(lineHalfUV.x, 0.5 * (maxY - minY)), blurUV));
            }

            if (localRoute > routeMask) {
                routeMask = localRoute;
                routeAccent = info.accent;
            }

            // Nodes at endpoints (deg == 1) and same-lane branch/cross junctions (deg >= 3).
            if (deg < 1.5 || deg > 2.5) {
                float localOuter = boxMask2D(d, vec2(0.0), nodeOuterUV, blurUV);
                float localInner = boxMask2D(d, vec2(0.0), nodeInnerUV, blurUV);
                if (localOuter > nodeOuterMask) {
                    nodeOuterMask = localOuter;
                    nodeAccent = info.accent;
                }
                nodeInnerMask = max(nodeInnerMask, localInner);
            }

            return info;
        }

        void applyCrossLaneNode(
            vec2 pFace,
            LaneSliceInfo vertLane,
            LaneSliceInfo horizLane,
            vec2 nodeOuterWorld,
            vec2 nodeInnerWorld,
            vec2 blurWorld,
            inout float nodeOuterMask,
            inout float nodeInnerMask,
            inout vec3 nodeAccent
        ) {
            if (vertLane.hasV < 0.5 || horizLane.hasH < 0.5) {
                return;
            }
            float x = vertLane.vX;
            float y = horizLane.hY;
            if (x < horizLane.hRange.x - 0.002 || x > horizLane.hRange.y + 0.002) {
                return;
            }
            if (y < vertLane.vRange.x - 0.002 || y > vertLane.vRange.y + 0.002) {
                return;
            }
            vec2 crossPos = vec2(x, y);
            float localOuter = boxMask2D(pFace, crossPos, nodeOuterWorld, blurWorld);
            float localInner = boxMask2D(pFace, crossPos, nodeInnerWorld, blurWorld);
            if (localOuter > nodeOuterMask) {
                nodeOuterMask = localOuter;
                nodeAccent = mix(vertLane.accent, horizLane.accent, 0.5);
            }
            nodeInnerMask = max(nodeInnerMask, localInner);
        }

        vec3 applyDaySurfaceCircuits(vec3 base, vec3 p, vec3 normal, vec3 rd, float viewT) {
            float gridScale = 0.73;
            float pixelWorld = viewT / max(u_resolution.y * 0.84, 1.0);
            float ndot = max(abs(dot(rd, normal)), 0.18);

            vec3 tangentU = abs(normal.x) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
            vec3 tangentV = abs(normal.y) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
            float stretchU = sqrt(1.0 + pow(dot(rd, tangentU) / ndot, 2.0));
            float stretchV = sqrt(1.0 + pow(dot(rd, tangentV) / ndot, 2.0));
            vec2 pxFootprint = vec2(
                clamp(pixelWorld * stretchU, 0.0020, 0.045),
                clamp(pixelWorld * stretchV, 0.0020, 0.045)
            );

            // Keep lines razor-crisp close up while preventing sub-pixel shimmering in the distance.
            vec2 lineHalfWorld = max(vec2(0.0135), pxFootprint * 0.62);
            vec2 blurWorld = max(vec2(0.0032), pxFootprint * 1.10);
            vec2 nodeOuterWorld = vec2(0.058);
            vec2 nodeInnerWorld = vec2(0.030);

            vec2 lineHalfUV = lineHalfWorld * gridScale;
            vec2 blurUV = blurWorld * gridScale;
            vec2 nodeOuterUV = nodeOuterWorld * gridScale;
            vec2 nodeInnerUV = nodeInnerWorld * gridScale;

            float routeMask = 0.0;
            float nodeOuterMask = 0.0;
            float nodeInnerMask = 0.0;
            vec3 routeAccent = vec3(0.0);
            vec3 nodeAccent = vec3(0.0);

            LaneSliceInfo lane0 = sampleDayCircuitLane(p, normal, 0.0, gridScale, lineHalfUV, nodeOuterUV, nodeInnerUV, blurUV, routeMask, nodeOuterMask, nodeInnerMask, routeAccent, nodeAccent);
            LaneSliceInfo lane1 = sampleDayCircuitLane(p, normal, 1.0, gridScale, lineHalfUV, nodeOuterUV, nodeInnerUV, blurUV, routeMask, nodeOuterMask, nodeInnerMask, routeAccent, nodeAccent);
            LaneSliceInfo lane2 = sampleDayCircuitLane(p, normal, 2.0, gridScale, lineHalfUV, nodeOuterUV, nodeInnerUV, blurUV, routeMask, nodeOuterMask, nodeInnerMask, routeAccent, nodeAccent);
            LaneSliceInfo lane3 = sampleDayCircuitLane(p, normal, 3.0, gridScale, lineHalfUV, nodeOuterUV, nodeInnerUV, blurUV, routeMask, nodeOuterMask, nodeInnerMask, routeAccent, nodeAccent);

            // Nodes at every exact intersection between two different lanes.
            vec2 pFace = gridToFaceUV(p, normal).xy;
            applyCrossLaneNode(pFace, lane0, lane1, nodeOuterWorld, nodeInnerWorld, blurWorld, nodeOuterMask, nodeInnerMask, nodeAccent);
            applyCrossLaneNode(pFace, lane1, lane0, nodeOuterWorld, nodeInnerWorld, blurWorld, nodeOuterMask, nodeInnerMask, nodeAccent);
            applyCrossLaneNode(pFace, lane0, lane2, nodeOuterWorld, nodeInnerWorld, blurWorld, nodeOuterMask, nodeInnerMask, nodeAccent);
            applyCrossLaneNode(pFace, lane2, lane0, nodeOuterWorld, nodeInnerWorld, blurWorld, nodeOuterMask, nodeInnerMask, nodeAccent);
            applyCrossLaneNode(pFace, lane0, lane3, nodeOuterWorld, nodeInnerWorld, blurWorld, nodeOuterMask, nodeInnerMask, nodeAccent);
            applyCrossLaneNode(pFace, lane3, lane0, nodeOuterWorld, nodeInnerWorld, blurWorld, nodeOuterMask, nodeInnerMask, nodeAccent);
            applyCrossLaneNode(pFace, lane1, lane2, nodeOuterWorld, nodeInnerWorld, blurWorld, nodeOuterMask, nodeInnerMask, nodeAccent);
            applyCrossLaneNode(pFace, lane2, lane1, nodeOuterWorld, nodeInnerWorld, blurWorld, nodeOuterMask, nodeInnerMask, nodeAccent);
            applyCrossLaneNode(pFace, lane1, lane3, nodeOuterWorld, nodeInnerWorld, blurWorld, nodeOuterMask, nodeInnerMask, nodeAccent);
            applyCrossLaneNode(pFace, lane3, lane1, nodeOuterWorld, nodeInnerWorld, blurWorld, nodeOuterMask, nodeInnerMask, nodeAccent);
            applyCrossLaneNode(pFace, lane2, lane3, nodeOuterWorld, nodeInnerWorld, blurWorld, nodeOuterMask, nodeInnerMask, nodeAccent);
            applyCrossLaneNode(pFace, lane3, lane2, nodeOuterWorld, nodeInnerWorld, blurWorld, nodeOuterMask, nodeInnerMask, nodeAccent);

            float distanceFade = 1.0 - smoothstep(15.0, 29.5, viewT);
            float coverageFade = clamp(0.016 / max(pixelWorld, 0.001), 0.58, 1.0);
            vec3 originalBase = base;
            float surfaceStrength = (abs(normal.y) > 0.5 ? 0.78 : 0.68) * distanceFade * coverageFade;
            base = mix(base, routeAccent, routeMask * surfaceStrength);
            base = mix(base, originalBase, nodeInnerMask * nodeOuterMask * 0.96 * distanceFade);
            float nodeBorder = max(nodeOuterMask - nodeInnerMask, 0.0);
            base = mix(base, mix(nodeAccent, vec3(1.0), 0.08), nodeBorder * surfaceStrength * 0.96);
            return base;
        }

        float boxHit(vec3 ro, vec3 rd, vec3 bmin, vec3 bmax, out vec3 normal) {
            vec3 inv = 1.0 / rd;
            vec3 t0 = (bmin - ro) * inv;
            vec3 t1 = (bmax - ro) * inv;
            vec3 tn = min(t0, t1);
            vec3 tf = max(t0, t1);
            float tNear = max(max(tn.x, tn.y), tn.z);
            float tFar = min(min(tf.x, tf.y), tf.z);
            if (tFar < max(tNear, 0.001)) return 1.0e6;

            vec3 hit = ro + rd * tNear;
            float ex = min(abs(hit.x - bmin.x), abs(hit.x - bmax.x));
            float ey = min(abs(hit.y - bmin.y), abs(hit.y - bmax.y));
            float ez = min(abs(hit.z - bmin.z), abs(hit.z - bmax.z));
            normal = vec3(0.0);
            if (ex < ey && ex < ez) {
                normal.x = hit.x < (bmin.x + bmax.x) * 0.5 ? -1.0 : 1.0;
            } else if (ey < ez) {
                normal.y = hit.y < (bmin.y + bmax.y) * 0.5 ? -1.0 : 1.0;
            } else {
                normal.z = hit.z < (bmin.z + bmax.z) * 0.5 ? -1.0 : 1.0;
            }
            return tNear;
        }

        float boxHitWithEdge(vec3 ro, vec3 rd, vec3 bmin, vec3 bmax, out vec3 normal, out float edgeDist) {
            vec3 inv = 1.0 / rd;
            vec3 t0 = (bmin - ro) * inv;
            vec3 t1 = (bmax - ro) * inv;
            vec3 tn = min(t0, t1);
            vec3 tf = max(t0, t1);
            float tNear = max(max(tn.x, tn.y), tn.z);
            float tFar = min(min(tf.x, tf.y), tf.z);
            if (tFar < max(tNear, 0.001)) return 1.0e6;

            vec3 hit = ro + rd * tNear;
            float ex = min(abs(hit.x - bmin.x), abs(hit.x - bmax.x));
            float ey = min(abs(hit.y - bmin.y), abs(hit.y - bmax.y));
            float ez = min(abs(hit.z - bmin.z), abs(hit.z - bmax.z));
            normal = vec3(0.0);
            if (ex < ey && ex < ez) {
                normal.x = hit.x < (bmin.x + bmax.x) * 0.5 ? -1.0 : 1.0;
                edgeDist = min(ey, ez);
            } else if (ey < ez) {
                normal.y = hit.y < (bmin.y + bmax.y) * 0.5 ? -1.0 : 1.0;
                edgeDist = min(ex, ez);
            } else {
                normal.z = hit.z < (bmin.z + bmax.z) * 0.5 ? -1.0 : 1.0;
                edgeDist = min(ex, ey);
            }
            return tNear;
        }

        vec3 getRay(vec2 uv, float frame, float dark) {
            vec2 p = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
            p.x *= u_resolution.x / u_resolution.y;
            vec3 rd = normalize(vec3(p.x * 0.88, p.y * 0.84 - (dark < 0.5 ? 0.10 : 0.03), 1.44));
            float yaw = sin(frame * 0.010) * (dark < 0.5 ? 0.016 : 0.024);
            float cy = cos(yaw);
            float sy = sin(yaw);
            rd.xz = mat2(cy, -sy, sy, cy) * rd.xz;
            return rd;
        }

        float synthMountainRidge(float x, float valleyWidth, float ampScale, float seed) {
            // Low-poly piecewise-triangular Outrun mountain profile framing the central sun valley.
            float valley = smoothstep(valleyWidth * 0.45, valleyWidth, abs(x - 0.5));
            float p1 = 1.0 - abs(fract(x * 3.2 + seed) * 2.0 - 1.0);
            float p2 = 1.0 - abs(fract(x * 6.8 + seed * 1.7 + 0.21) * 2.0 - 1.0);
            float p3 = 1.0 - abs(fract(x * 13.5 + seed * 2.3 + 0.47) * 2.0 - 1.0);
            float height = (p1 * 0.58 + p2 * 0.30 + p3 * 0.12) * ampScale * valley;
            return height;
        }

        vec3 synthwaveSky(vec2 uv, float frame) {
            float horizonY = 0.482;
            float yawOffset = sin(frame * 0.010) * 0.045;

            // Deep midnight-indigo zenith -> royal synth-violet -> electric twilight magenta horizon.
            float skyT = clamp(uv.y / horizonY, 0.0, 1.0);
            vec3 color = mix(vec3(0.016, 0.008, 0.052), vec3(0.095, 0.022, 0.215), smoothstep(0.0, 0.62, skyT));
            color = mix(color, vec3(0.320, 0.048, 0.290), smoothstep(0.54, 1.0, skyT));

            // Soft vaporwave aurora clouds high in the dusk sky.
            float vaporA = exp(-abs(uv.y - 0.23 - sin(uv.x * 5.0 + frame * 0.006) * 0.025) * 18.0);
            float vaporB = exp(-abs(uv.y - 0.32 + cos(uv.x * 4.2 - frame * 0.005) * 0.022) * 22.0);
            color += CYAN * vaporA * 0.065;
            color += PINK * vaporB * 0.085;

            // Crisp retro starfield in the upper sky (cleanly clear of the bright horizon glow).
            vec2 starUv = (uv + vec2(yawOffset * 0.25, 0.0)) * vec2(78.0, 118.0);
            vec2 starCell = floor(starUv);
            vec2 starLocal = fract(starUv) - 0.5;
            float starRand = hash(starCell);
            float star = step(0.982, starRand) * (1.0 - smoothstep(0.04, 0.15, length(starLocal)));
            float twinkle = 0.55 + 0.45 * sin(frame * 0.05 + starRand * 41.0);
            vec3 starTint = mix(vec3(0.76, 0.92, 1.0), vec3(1.0, 0.72, 0.94), step(0.992, starRand));
            color += starTint * star * twinkle * smoothstep(0.40, 0.08, uv.y) * 0.75;

            // Iconic pixel-exact circular Outrun Retro Sun resting cleanly on the horizon.
            vec2 sunCenter = vec2(0.50 - yawOffset * 0.35, 0.348);
            float sunRadiusPx = 0.132 * u_resolution.y;
            vec2 sunDeltaPx = (uv - sunCenter) * u_resolution;
            float sunDistPx = length(sunDeltaPx);
            float sunDistNorm = sunDistPx / u_resolution.y;
            float sunRadiusNorm = sunRadiusPx / u_resolution.y;

            // Sunset atmospheric bloom behind the disc.
            color += mix(SUN_CORAL, PINK, 0.55) * exp(-max(sunDistNorm - sunRadiusNorm * 0.65, 0.0) * 6.8) * 0.24 * smoothstep(0.06, 0.32, uv.y);
            color += SUN_GOLD * exp(-max(sunDistNorm - sunRadiusNorm * 0.85, 0.0) * 14.0) * 0.14;

            float sunDisc = 1.0 - smoothstep(sunRadiusPx - 1.25, sunRadiusPx + 1.25, sunDistPx);
            if (sunDisc > 0.001 && uv.y < horizonY + 0.004) {
                float sunT = clamp((sunDeltaPx.y + sunRadiusPx) / (2.0 * sunRadiusPx), 0.0, 1.0);
                vec3 sunCol = mix(SUN_GOLD, SUN_CORAL, smoothstep(0.0, 0.55, sunT));
                sunCol = mix(sunCol, SUN_MAGENTA, smoothstep(0.50, 1.0, sunT));

                // Classic horizontal synthwave scanline cutouts thickening toward the horizon.
                float bandMask = 1.0;
                if (sunT > 0.44) {
                    float sliceFreq = 38.0;
                    float slicePhase = fract((uv.y - sunCenter.y) * sliceFreq - frame * 0.0045);
                    float gapWidth = smoothstep(0.44, 0.96, sunT) * 0.60;
                    bandMask = smoothstep(gapWidth - 0.04, gapWidth + 0.04, slicePhase);
                }

                // Keep peak brightness controlled so white-core bullets remain readable over the sun.
                color = mix(color, sunCol * 0.86, sunDisc * bandMask);
            }

            // Back low-poly synthwave mountain range (magenta neon rim).
            if (uv.y <= horizonY + 0.005) {
                float mxBack = uv.x + yawOffset * 0.55;
                float ridgeBackH = synthMountainRidge(mxBack, 0.26, 0.145, 0.17);
                float ridgeBackY = horizonY - ridgeBackH;
                if (uv.y >= ridgeBackY) {
                    vec3 mtnBack = mix(vec3(0.065, 0.014, 0.145), vec3(0.025, 0.006, 0.068), smoothstep(ridgeBackY, horizonY, uv.y));
                    float rim = exp(-abs(uv.y - ridgeBackY) * 260.0);
                    mtnBack += PINK * rim * 0.65;
                    color = mix(color, mtnBack, smoothstep(ridgeBackY - 0.002, ridgeBackY + 0.002, uv.y));
                }

                // Front flanking low-poly mountain range (electric cyan wireframe facets).
                float mxFront = uv.x + yawOffset * 0.95;
                float ridgeFrontH = synthMountainRidge(mxFront, 0.34, 0.120, 0.63);
                float ridgeFrontY = horizonY - ridgeFrontH;
                if (uv.y >= ridgeFrontY) {
                    float depthInMtn = clamp((uv.y - ridgeFrontY) / max(ridgeFrontH, 0.001), 0.0, 1.0);
                    vec3 mtnFront = mix(vec3(0.032, 0.010, 0.088), vec3(0.012, 0.004, 0.038), depthInMtn);

                    // Crisp faceted wireframe ribs sloping along the mountain silhouettes.
                    float gridSlopeA = line(fract(mxFront * 14.0 + uv.y * 9.0) - 0.5, 0.045);
                    float gridSlopeB = line(fract(mxFront * 14.0 - uv.y * 9.0) - 0.5, 0.045);
                    float gridHoriz = line(fract(uv.y * 56.0) - 0.5, 0.055);
                    float wire = max(max(gridSlopeA, gridSlopeB) * 0.72, gridHoriz * 0.55);
                    float rimFront = exp(-abs(uv.y - ridgeFrontY) * 320.0);
                    mtnFront += CYAN * wire * (0.20 + (1.0 - depthInMtn) * 0.16);
                    mtnFront += mix(CYAN, PINK, 0.35) * rimFront * 0.85;
                    color = mix(color, mtnFront, smoothstep(ridgeFrontY - 0.0018, ridgeFrontY + 0.0018, uv.y));
                }
            }

            return color;
        }

        vec3 skyColor(vec2 uv, float frame, float dark) {
            if (dark < 0.5) {
                vec3 color = mix(vec3(0.940, 0.948, 0.958), vec3(0.790, 0.815, 0.845), smoothstep(0.0, 1.0, uv.y));
                vec2 sun = vec2(0.51, 0.225);
                vec2 deltaPx = (uv - sun) * u_resolution;
                float distPx = length(deltaPx);
                float radiusPx = 0.054 * u_resolution.y;
                float distNorm = distPx / u_resolution.y;
                float disc = 1.0 - smoothstep(radiusPx - 1.25, radiusPx + 1.25, distPx);
                color += vec3(0.96, 0.76, 0.30) * exp(-distNorm * 6.4) * 0.11;
                color = mix(color, vec3(0.99, 0.90, 0.62), disc * 0.84);
                return color;
            }
            return synthwaveSky(uv, frame);
        }

        vec3 dayGroundColor(vec3 p) {
            float lane = 1.0 - smoothstep(0.25, 1.80, abs(p.x));
            vec3 base = mix(vec3(0.800, 0.815, 0.832), vec3(0.955, 0.960, 0.965), lane);
            float tile = max(line(fract(p.x * 0.32) - 0.5, 0.010), line(fract(p.z * 0.30) - 0.5, 0.010));
            float edge = line(abs(p.x) - 1.62, 0.022);
            base = mix(base, vec3(0.700, 0.735, 0.770), tile * 0.10);
            base += mix(RED, BLUE, step(0.5, fract(p.z * 0.22))) * edge * 0.10;
            return base;
        }

        vec3 nightGroundColor(vec3 p, vec3 rd, float tGround, float frame) {
            float lane = 1.0 - smoothstep(0.30, 1.78, abs(p.x));
            vec3 base = mix(vec3(0.012, 0.005, 0.032), vec3(0.024, 0.009, 0.058), lane);

            // Subtle vaporwave checker tint inside the flanking grid bays.
            float checker = mod(floor(p.x * 0.65) + floor(p.z * 0.65), 2.0);
            base += vec3(0.016, 0.004, 0.034) * checker * (1.0 - lane * 0.65);

            // Anisotropic perspective anti-aliasing so the Outrun laser grid stays crisp at every distance.
            float pixelWorld = tGround / max(u_resolution.y * 0.84, 1.0);
            float ndot = max(abs(rd.y), 0.10);
            float aaX = clamp(pixelWorld * 1.15, 0.004, 0.060);
            float aaZ = clamp(pixelWorld * sqrt(1.0 + pow(rd.z / ndot, 2.0)) * 1.15, 0.004, 0.095);

            float gridScale = 0.65;
            float distX = abs(fract(p.x * gridScale + 0.5) - 0.5) / gridScale;
            float distZ = abs(fract(p.z * gridScale + 0.5) - 0.5) / gridScale;

            float lineX = 1.0 - smoothstep(0.012, 0.012 + aaX, distX);
            float lineZ = 1.0 - smoothstep(0.012, 0.012 + aaZ, distZ);
            float glowX = exp(-distX * 14.0) * 0.24;
            float glowZ = exp(-distZ * 12.0) * 0.24;

            // Gentle synthwave energy wave pulsing along Z.
            float pulse = 0.78 + 0.22 * sin(p.z * 0.42 - frame * 0.085);
            float distAtten = 1.0 - smoothstep(14.0, 44.0, tGround);
            float zAtten = clamp(0.032 / max(aaZ, 0.001), 0.28, 1.0);

            vec3 gridColorX = mix(PINK, VIOLET, 0.35);
            vec3 gridColorZ = mix(PINK, CYAN, 0.28);
            base += gridColorX * (lineX * 0.48 + glowX * 0.40) * distAtten;
            base += gridColorZ * (lineZ * 0.52 * zAtten + glowZ * 0.38) * pulse * distAtten;

            // Twin laser-cyan Outrun highway rails framing the center lane.
            float railOuter = 1.0 - smoothstep(0.016, 0.016 + aaX, abs(abs(p.x) - 1.62));
            float railInner = 1.0 - smoothstep(0.010, 0.010 + aaX, abs(abs(p.x) - 1.44));
            float railGlow = exp(-abs(abs(p.x) - 1.54) * 5.2) * 0.16;
            base += CYAN * (railOuter * 0.66 + railInner * 0.34 + railGlow) * distAtten;

            // Shimmering sunset-magenta reflection down the center asphalt toward the Retro Sun.
            float sunTrack = exp(-abs(p.x) * 0.78) * smoothstep(2.0, 26.0, tGround);
            float ripple = 0.72 + 0.28 * sin(p.z * 2.2 - frame * 0.06);
            base += mix(SUN_CORAL, PINK, 0.55) * sunTrack * ripple * 0.14;

            return base;
        }

        vec3 dayBuildingColor(vec3 p, vec3 normal, vec2 cell, float seed, float viewT) {
            vec3 sunDir = normalize(vec3(-0.45, 0.82, -0.35));
            float diffuse = clamp(dot(normal, sunDir), 0.0, 1.0);
            float side = normal.x * 0.22 + normal.z * 0.16;
            vec3 concrete = mix(vec3(0.700, 0.725, 0.750), vec3(0.972, 0.976, 0.980), seed * 0.72);
            concrete *= 0.78 + diffuse * 0.34 + side;
            concrete += vec3(1.0, 0.86, 0.56) * diffuse * 0.045;

            if (abs(normal.y) < 0.5) {
                float coord = abs(normal.x) > 0.5 ? p.z : p.x;
                float window = line(fract(coord * 2.6) - 0.5, 0.045) * line(fract(p.y * 1.9) - 0.5, 0.050);
                concrete += vec3(0.42, 0.54, 0.66) * window * step(0.78, hash(floor(vec2(coord * 2.6, p.y * 1.9)) + cell)) * 0.12;
            }

            return mix(concrete, DAY_FOG, smoothstep(14.0, 30.0, viewT) * 0.72);
        }

        vec3 spaceObjectColor(vec3 p, vec3 normal, vec3 rd, float edgeDist, float viewT, vec2 id, float seed, float frame) {
            // Classic 80s synthwave chrome reflection + glowing neon wireframe prism edges.
            vec3 neon = mix(CYAN, PINK, step(0.48, hash(id + 4.0)));
            neon = mix(neon, VIOLET, step(0.76, hash(id + 11.0)) * 0.55);

            vec3 refl = reflect(rd, normal);
            float reflHorizon = exp(-abs(refl.y) * 9.5);
            vec3 chromeSky = mix(vec3(0.04, 0.012, 0.12), mix(SUN_CORAL, PINK, 0.5), smoothstep(0.55, 0.0, max(refl.y, 0.0)));
            vec3 chromeGround = mix(vec3(0.015, 0.008, 0.045), CYAN * 0.35, smoothstep(-0.6, 0.0, min(refl.y, 0.0)));
            vec3 chrome = refl.y >= 0.0 ? chromeSky : chromeGround;

            float fresnel = pow(1.0 - max(dot(normal, -rd), 0.0), 2.1);
            float pixelWorld = viewT / max(u_resolution.y * 0.84, 1.0);
            float edgeWidth = max(0.016, pixelWorld * 1.45);
            float wireEdge = 1.0 - smoothstep(edgeWidth * 0.45, edgeWidth * 1.45, edgeDist);
            float edgeHalo = exp(-edgeDist * 14.0) * 0.24;

            // Subtle horizontal synth scan bands on the monolith faces.
            float scanBand = line(fract(p.y * 2.4 + frame * 0.008 + seed) - 0.5, 0.035) * 0.14;

            vec3 base = mix(vec3(0.022, 0.010, 0.060), chrome, 0.42);
            base += mix(SUN_GOLD, PINK, 0.5) * reflHorizon * 0.22;
            base += neon * (wireEdge * 0.85 + edgeHalo + fresnel * 0.36 + scanBand);
            return base;
        }

        vec3 renderDayWorld(vec2 uv, float frame) {
            vec3 ro = vec3(0.0, 1.64, frame * 0.052 - 6.2);
            ro.x += sin(frame * 0.014) * 0.10;
            vec3 rd = getRay(uv, frame, 0.0);
            vec3 sky = skyColor(uv, frame, 0.0);
            vec3 color = sky;

            float bestT = 1.0e6;
            vec3 bestNormal = vec3(0.0, 1.0, 0.0);
            vec3 bestPoint = vec3(0.0);
            vec2 bestCell = vec2(0.0);
            float bestSeed = 0.0;
            float hitKind = 0.0;

            if (rd.y < -0.015) {
                float tGround = -ro.y / rd.y;
                if (tGround > 0.0) {
                    bestT = tGround;
                    bestPoint = ro + rd * tGround;
                    bestNormal = vec3(0.0, 1.0, 0.0);
                    hitKind = 1.0;
                }
            }

            // Start right behind the camera so the farthest row spawns past z > 31.3,
            // strictly beyond the 30.0 visibility fade-out (zero horizon pop-in).
            float baseRow = floor((ro.z - 3.0) / 1.95);
            for (int r = 0; r < 19; r++) {
                float rowId = baseRow + float(r);
                float z = 2.1 + rowId * 1.95;
                for (int c = 0; c < 13; c++) {
                    float col = float(c) - 6.0;
                    if (abs(col) < 1.35) continue;

                    float seed = hash(vec2(col * 3.1, rowId));
                    float x = col * 0.98 + (seed - 0.5) * 0.36;
                    float sx = mix(0.30, 0.62, hash(vec2(col, rowId + 3.0)));
                    float sz = mix(0.44, 0.88, hash(vec2(col + 5.0, rowId)));
                    float h = mix(1.0, 6.2, seed) + step(0.80, seed) * 1.4;

                    vec3 n;
                    float t = boxHit(ro, rd, vec3(x - sx, 0.0, z - sz), vec3(x + sx, h, z + sz), n);
                    if (t < bestT) {
                        bestT = t;
                        bestNormal = n;
                        bestPoint = ro + rd * t;
                        bestCell = vec2(col, rowId);
                        bestSeed = seed;
                        hitKind = 2.0;
                    }

                    // Keep tiers and pods active across the full visible range so they never pop in mid-corridor.
                    if (seed > 0.34) {
                        vec3 nt;
                        vec3 tierMin = vec3(x - sx * 0.62, h, z - sz * 0.62);
                        vec3 tierMax = vec3(x + sx * 0.62, h + mix(0.20, 0.72, hash(vec2(rowId, col + 12.0))), z + sz * 0.62);
                        float tt = boxHit(ro, rd, tierMin, tierMax, nt);
                        if (tt < bestT) {
                            bestT = tt;
                            bestNormal = nt;
                            bestPoint = ro + rd * tt;
                            bestCell = vec2(col, rowId);
                            bestSeed = seed;
                            hitKind = 2.0;
                        }
                    }

                    if (seed > 0.44) {
                        vec3 np;
                        float sideDir = sign(col);
                        vec3 podMin = vec3(x + sideDir * sx * 0.62 - sx * 0.28, h * 0.28, z - sz * 0.18);
                        vec3 podMax = vec3(x + sideDir * sx * 0.62 + sx * 0.28, h * 0.58, z + sz * 0.18);
                        float tp = boxHit(ro, rd, podMin, podMax, np);
                        if (tp < bestT) {
                            bestT = tp;
                            bestNormal = np;
                            bestPoint = ro + rd * tp;
                            bestCell = vec2(col + sideDir * 0.25, rowId);
                            bestSeed = seed + 0.17;
                            hitKind = 2.0;
                        }
                    }
                }
            }

            if (hitKind > 0.5) {
                vec3 surfaceColor = hitKind > 1.5
                    ? dayBuildingColor(bestPoint, bestNormal, bestCell, bestSeed, bestT)
                    : dayGroundColor(bestPoint);
                if (bestT < 30.0) {
                    surfaceColor = applyDaySurfaceCircuits(surfaceColor, bestPoint, bestNormal, rd, bestT);
                }
                // Dissolve smoothly into the true background sky mist before the farthest row spawns.
                float surfaceVis = 1.0 - smoothstep(16.0, 30.0, bestT);
                color = mix(sky, surfaceColor, surfaceVis);
            }

            float horizonGlow = exp(-abs(uv.y - 0.49) * 12.0);
            color += vec3(1.0, 0.82, 0.45) * 0.035 * horizonGlow;
            return color;
        }

        vec3 renderNightWorld(vec2 uv, float frame) {
            vec3 ro = vec3(0.0, 1.48 + sin(frame * 0.018) * 0.04, frame * 0.082 - 6.8);
            ro.x += sin(frame * 0.012) * 0.20;
            vec3 rd = getRay(uv, frame, 1.0);
            vec3 sky = skyColor(uv, frame, 1.0);
            vec3 color = sky;

            float bestT = 1.0e6;
            vec3 bestNormal = vec3(0.0, 1.0, 0.0);
            vec3 bestPoint = vec3(0.0);
            vec2 bestId = vec2(0.0);
            float bestSeed = 0.0;
            float bestEdgeDist = 1.0;

            float tGround = 1.0e6;
            vec3 groundPoint = vec3(0.0);
            if (rd.y < -0.008) {
                tGround = -ro.y / rd.y;
                if (tGround > 0.0) {
                    groundPoint = ro + rd * tGround;
                } else {
                    tGround = 1.0e6;
                }
            }

            // Start right behind the camera so the farthest row spawns past z > 40.2,
            // strictly beyond the 37.0 object fade-out (zero pop-in over the sun/horizon).
            float baseRow = floor((ro.z - 5.2) / 4.6);
            for (int r = 0; r < 11; r++) {
                float rowId = baseRow + float(r);
                float z = 4.6 + rowId * 4.6;
                for (int c = 0; c < 6; c++) {
                    float col = float(c) - 2.5;
                    float seed = hash(vec2(col * 5.3, rowId));
                    if (seed < 0.34) continue;

                    float side = sign(col);
                    float band = abs(col);
                    float x = side * (2.05 + band * 1.15) + sin(rowId * 1.7 + frame * 0.010) * 0.18;

                    // Mix grounded synthwave neon obelisks with levitating geometric slabs.
                    bool isPillar = hash(vec2(rowId + 2.0, col * 3.7)) > 0.52;
                    vec3 bmin;
                    vec3 bmax;
                    if (isPillar) {
                        float sx = mix(0.18, 0.38, seed);
                        float sz = mix(0.22, 0.48, hash(vec2(col + 2.0, rowId + 6.0)));
                        float h = mix(1.3, 4.4, hash(vec2(rowId + 4.0, col)));
                        bmin = vec3(x - sx, 0.0, z - sz);
                        bmax = vec3(x + sx, h, z + sz);
                    } else {
                        float y = mix(1.2, 4.2, hash(vec2(rowId, col + 8.0))) + sin(frame * 0.022 + seed * 12.0) * 0.14;
                        vec3 size = vec3(
                            mix(0.18, 0.44, seed),
                            mix(0.16, 0.48, hash(vec2(rowId + 4.0, col))),
                            mix(0.18, 0.56, hash(vec2(col + 2.0, rowId + 6.0)))
                        );
                        bmin = vec3(x - size.x, y - size.y, z - size.z);
                        bmax = vec3(x + size.x, y + size.y, z + size.z);
                    }

                    vec3 n;
                    float eDist;
                    float t = boxHitWithEdge(ro, rd, bmin, bmax, n, eDist);
                    if (t < bestT) {
                        bestT = t;
                        bestNormal = n;
                        bestPoint = ro + rd * t;
                        bestId = vec2(col, rowId);
                        bestSeed = seed;
                        bestEdgeDist = eDist;
                    }
                }
            }

            if (tGround < 1.0e5) {
                vec3 grid = nightGroundColor(groundPoint, rd, tGround, frame);
                float groundVis = 1.0 - smoothstep(20.0, 44.0, tGround);
                color = mix(sky, grid, groundVis);
            }

            if (bestT < tGround && bestT < 1.0e5) {
                vec3 objCol = spaceObjectColor(bestPoint, bestNormal, rd, bestEdgeDist, bestT, bestId, bestSeed, frame);
                // Fade distant monoliths smoothly out of the true background (sky/sun/mountains/grid)
                // instead of darkening into opaque fog silhouettes.
                objCol = mix(objCol, NIGHT_FOG, smoothstep(14.0, 34.0, bestT) * 0.35);
                float objVis = 1.0 - smoothstep(17.0, 37.0, bestT);
                color = mix(color, objCol, objVis);
            }

            // Soft synthwave twilight glow hugging the horizon line.
            float horizonGlow = exp(-abs(uv.y - 0.482) * 16.0);
            color += mix(PINK, CYAN, 0.32) * 0.16 * horizonGlow;

            // Subtle retro VHS / CRT scanline texture.
            float scanline = 0.965 + 0.035 * sin(gl_FragCoord.y * 1.5708);
            color *= scanline;
            return color;
        }

        void main() {
            vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y);
            uv += vec2(sin(u_frame * 0.034) * 0.0012, cos(u_frame * 0.027) * 0.0010);
            vec3 color = u_dark < 0.5 ? renderDayWorld(uv, u_frame) : renderNightWorld(uv, u_frame);
            float vignette = 1.0 - smoothstep(0.22, 0.98, distance(v_uv, vec2(0.5)));
            color *= u_dark < 0.5 ? (0.985 + vignette * 0.030) : (0.68 + vignette * 0.46);
            color = pow(max(color, 0.0), vec3(u_dark < 0.5 ? 1.02 : 0.92));
            gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
    `;

    const program = createShaderProgram(gl, vertexSource, fragmentSource);
    if (!program) return null;

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1,
         1, -1,
        -1,  1,
        -1,  1,
         1, -1,
         1,  1
    ]), gl.STATIC_DRAW);

    return {
        canvas,
        gl,
        program,
        buffer,
        positionLocation: gl.getAttribLocation(program, 'a_position'),
        frameLocation: gl.getUniformLocation(program, 'u_frame'),
        resolutionLocation: gl.getUniformLocation(program, 'u_resolution'),
        darkLocation: gl.getUniformLocation(program, 'u_dark')
    };
}

function renderBackgroundShader(shader, frame) {
    if (!shader) return false;

    const { gl, program, buffer } = shader;
    gl.viewport(0, 0, shader.canvas.width, shader.canvas.height);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(shader.positionLocation);
    gl.vertexAttribPointer(shader.positionLocation, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(shader.frameLocation, frame);
    gl.uniform2f(shader.resolutionLocation, shader.canvas.width, shader.canvas.height);
    gl.uniform1f(shader.darkLocation, document.body.classList.contains('dark-theme') ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    return true;
}

export function createStageBackground() {
    const staticLayer = document.createElement('canvas');
    staticLayer.width = GAME_CONSTANTS.SCREEN.WIDTH;
    staticLayer.height = GAME_CONSTANTS.SCREEN.HEIGHT;
    const sctx = staticLayer.getContext('2d');

    const stars = Array.from({ length: GAME_CONSTANTS.BACKGROUND.STAR_COUNT }, () => ({
        x: Math.random() * GAME_CONSTANTS.SCREEN.WIDTH,
        y: Math.random() * GAME_CONSTANTS.SCREEN.HEIGHT,
        radius: Math.random() * 1.8 + 0.4,
        speed: Math.random() * 16 + 10,
        alpha: Math.random() * 0.5 + 0.15,
        drift: Math.random() * 18 + 6,
        phase: Math.random() * Math.PI * 2
    }));

    const petals = Array.from({ length: GAME_CONSTANTS.BACKGROUND.PETAL_COUNT }, () => ({
        x: Math.random() * GAME_CONSTANTS.SCREEN.WIDTH,
        y: Math.random() * GAME_CONSTANTS.SCREEN.HEIGHT,
        radius: Math.random() * 8 + 5,
        speed: Math.random() * 24 + 14,
        sway: Math.random() * 24 + 18,
        alpha: Math.random() * 0.15 + 0.06,
        rotation: Math.random() * Math.PI * 2
    }));

    const ribbons = Array.from({ length: 4 }, (_, index) => ({
        baseY: 90 + index * 108,
        amplitude: 12 + index * 5,
        speed: 0.18 + index * 0.05,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.07 + index * 0.02,
        hue: 198 + index * 16
    }));

    const patternCanvas = document.createElement('canvas');
    patternCanvas.width = 160;
    patternCanvas.height = 160;
    const pctx = patternCanvas.getContext('2d');

    pctx.clearRect(0, 0, patternCanvas.width, patternCanvas.height);
    pctx.strokeStyle = 'rgba(130, 170, 210, 0.10)';
    pctx.lineWidth = 1;
    for (let i = -40; i < 200; i += 20) {
        pctx.beginPath();
        pctx.moveTo(i, 0);
        pctx.lineTo(i + 80, 160);
        pctx.stroke();
    }

    pctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    for (let y = 20; y < 160; y += 40) {
        for (let x = 20; x < 160; x += 40) {
            pctx.beginPath();
            pctx.arc(x, y, 2.4, 0, Math.PI * 2);
            pctx.fill();
        }
    }

    const baseGradient = sctx.createLinearGradient(0, 0, 0, GAME_CONSTANTS.SCREEN.HEIGHT);
    baseGradient.addColorStop(0, '#f9fbff');
    baseGradient.addColorStop(0.28, '#eef3f8');
    baseGradient.addColorStop(0.62, '#dce3ea');
    baseGradient.addColorStop(1, '#cbd3dc');
    sctx.fillStyle = baseGradient;
    sctx.fillRect(0, 0, GAME_CONSTANTS.SCREEN.WIDTH, GAME_CONSTANTS.SCREEN.HEIGHT);

    const horizonGlow = sctx.createRadialGradient(
        GAME_CONSTANTS.SCREEN.WIDTH * 0.52,
        GAME_CONSTANTS.SCREEN.HEIGHT * 0.58,
        30,
        GAME_CONSTANTS.SCREEN.WIDTH * 0.52,
        GAME_CONSTANTS.SCREEN.HEIGHT * 0.58,
        360
    );
    horizonGlow.addColorStop(0, 'rgba(255, 210, 120, 0.22)');
    horizonGlow.addColorStop(0.42, 'rgba(90, 145, 220, 0.10)');
    horizonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sctx.fillStyle = horizonGlow;
    sctx.fillRect(0, 0, GAME_CONSTANTS.SCREEN.WIDTH, GAME_CONSTANTS.SCREEN.HEIGHT);

    const pattern = sctx.createPattern(patternCanvas, 'repeat');
    sctx.save();
    sctx.globalAlpha = 0.16;
    sctx.fillStyle = pattern;
    sctx.fillRect(0, 0, GAME_CONSTANTS.SCREEN.WIDTH, GAME_CONSTANTS.SCREEN.HEIGHT);
    sctx.restore();

    sctx.save();
    const sun = sctx.createRadialGradient(
        GAME_CONSTANTS.SCREEN.WIDTH * 0.72,
        GAME_CONSTANTS.SCREEN.HEIGHT * 0.18,
        8,
        GAME_CONSTANTS.SCREEN.WIDTH * 0.72,
        GAME_CONSTANTS.SCREEN.HEIGHT * 0.18,
        140
    );
    sun.addColorStop(0, 'rgba(255, 248, 204, 0.95)');
    sun.addColorStop(0.22, 'rgba(255, 216, 120, 0.24)');
    sun.addColorStop(1, 'rgba(255, 216, 120, 0)');
    sctx.fillStyle = sun;
    sctx.fillRect(0, 0, GAME_CONSTANTS.SCREEN.WIDTH, GAME_CONSTANTS.SCREEN.HEIGHT);
    sctx.restore();

    sctx.save();
    sctx.strokeStyle = 'rgba(95, 115, 135, 0.10)';
    sctx.lineWidth = 1;
    for (let y = 80; y < GAME_CONSTANTS.SCREEN.HEIGHT; y += 64) {
        sctx.beginPath();
        sctx.moveTo(0, y);
        sctx.bezierCurveTo(
            GAME_CONSTANTS.SCREEN.WIDTH * 0.25, y - 16,
            GAME_CONSTANTS.SCREEN.WIDTH * 0.75, y + 18,
            GAME_CONSTANTS.SCREEN.WIDTH, y - 6
        );
        sctx.stroke();
    }
    sctx.restore();

    sctx.save();
    sctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    sctx.lineWidth = 2;
    sctx.strokeRect(14, 14, GAME_CONSTANTS.SCREEN.WIDTH - 28, GAME_CONSTANTS.SCREEN.HEIGHT - 28);
    sctx.strokeStyle = 'rgba(100, 130, 160, 0.12)';
    sctx.strokeRect(28, 28, GAME_CONSTANTS.SCREEN.WIDTH - 56, GAME_CONSTANTS.SCREEN.HEIGHT - 56);
    sctx.strokeStyle = 'rgba(236, 72, 94, 0.10)';
    sctx.lineWidth = 1;
    sctx.strokeRect(42, 42, GAME_CONSTANTS.SCREEN.WIDTH - 84, GAME_CONSTANTS.SCREEN.HEIGHT - 84);
    sctx.restore();

    sctx.save();
    const floorGradient = sctx.createLinearGradient(0, GAME_CONSTANTS.SCREEN.HEIGHT * 0.66, 0, GAME_CONSTANTS.SCREEN.HEIGHT);
    floorGradient.addColorStop(0, 'rgba(126, 163, 255, 0)');
    floorGradient.addColorStop(0.28, 'rgba(145, 156, 168, 0.12)');
    floorGradient.addColorStop(1, 'rgba(105, 118, 132, 0.18)');
    sctx.fillStyle = floorGradient;
    sctx.fillRect(0, GAME_CONSTANTS.SCREEN.HEIGHT * 0.66, GAME_CONSTANTS.SCREEN.WIDTH, GAME_CONSTANTS.SCREEN.HEIGHT * 0.34);
    sctx.restore();

    return {
        stars,
        petals,
        ribbons,
        moon: {
            x: GAME_CONSTANTS.SCREEN.WIDTH * 0.74,
            y: 116,
            radius: 42
        },
        horizonY: GAME_CONSTANTS.SCREEN.HEIGHT * 0.56,
        shader: createBackgroundShader(),
        staticLayer
    };
}

export function drawBloom(ctx, x, y, radius, color, alpha = 1) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawMoonbow(ctx, moon, frame) {
    const pulse = 0.72 + Math.sin(frame * 0.015) * 0.08;
    const rings = [
        ['rgba(239, 71, 111, 0.14)', moon.radius + 28],
        ['rgba(255, 209, 102, 0.11)', moon.radius + 39],
        ['rgba(6, 214, 160, 0.10)', moon.radius + 52],
        ['rgba(17, 138, 178, 0.13)', moon.radius + 67]
    ];

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    rings.forEach(([color, radius], index) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 6 - index * 0.8;
        ctx.beginPath();
        ctx.arc(
            moon.x + Math.sin(frame * 0.0075 + index) * 1.4,
            moon.y + Math.cos(frame * 0.006 + index) * 1.2,
            radius * pulse,
            0,
            Math.PI * 2
        );
        ctx.stroke();
    });
    ctx.restore();
}

function drawMoon(ctx, moon, frame) {
    drawMoonbow(ctx, moon, frame);

    const glow = ctx.createRadialGradient(moon.x, moon.y, moon.radius * 0.35, moon.x, moon.y, moon.radius * 3.5);
    glow.addColorStop(0, 'rgba(241, 251, 255, 0.36)');
    glow.addColorStop(0.32, 'rgba(184, 228, 255, 0.18)');
    glow.addColorStop(0.62, 'rgba(255, 209, 102, 0.07)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(moon.x, moon.y, moon.radius * 3.5, 0, Math.PI * 2);
    ctx.fill();

    const moonGradient = ctx.createRadialGradient(
        moon.x - moon.radius * 0.32,
        moon.y - moon.radius * 0.38,
        moon.radius * 0.2,
        moon.x,
        moon.y,
        moon.radius
    );
    moonGradient.addColorStop(0, '#ffffff');
    moonGradient.addColorStop(0.46, '#edf7fb');
    moonGradient.addColorStop(0.78, '#cfdde6');
    moonGradient.addColorStop(1, '#93aab9');

    ctx.save();
    ctx.fillStyle = moonGradient;
    ctx.beginPath();
    ctx.arc(moon.x, moon.y, moon.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.clip();

    const craters = [
        [-15, -11, 8, 0.16],
        [10, -18, 5, 0.13],
        [15, 6, 9, 0.15],
        [-4, 15, 6, 0.12],
        [-22, 13, 4, 0.12]
    ];
    craters.forEach(([dx, dy, radius, alpha]) => {
        const crater = ctx.createRadialGradient(moon.x + dx - radius * 0.35, moon.y + dy - radius * 0.35, 1, moon.x + dx, moon.y + dy, radius);
        crater.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
        crater.addColorStop(1, `rgba(57, 83, 102, ${alpha + 0.08})`);
        ctx.fillStyle = crater;
        ctx.beginPath();
        ctx.arc(moon.x + dx, moon.y + dy, radius, 0, Math.PI * 2);
        ctx.fill();
    });

    ctx.restore();
}

function drawVaporwaveGrid(ctx, width, height, horizonY, frame) {
    const vanishingX = width * 0.5 + Math.sin(frame * 0.0075) * 18;
    const floorTop = horizonY;
    const speed = (frame * 1.53) % 42;

    const floorGradient = ctx.createLinearGradient(0, floorTop, 0, height);
    floorGradient.addColorStop(0, 'rgba(7, 59, 76, 0)');
    floorGradient.addColorStop(0.36, 'rgba(17, 138, 178, 0.12)');
    floorGradient.addColorStop(1, 'rgba(239, 71, 111, 0.18)');
    ctx.fillStyle = floorGradient;
    ctx.fillRect(0, floorTop, width, height - floorTop);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineWidth = 1.2;

    for (let i = 0; i < 18; i++) {
        const t = i / 17;
        const y = floorTop + Math.pow(t, 2.25) * (height - floorTop + 80) + speed * (0.22 + t);
        if (y > height + 20) continue;

        const alpha = 0.14 + t * 0.42;
        ctx.strokeStyle = `rgba(6, 214, 160, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
    }

    for (let lane = -9; lane <= 9; lane++) {
        const bottomX = width * 0.5 + lane * 62 + Math.sin(frame * 0.012 + lane) * 4;
        const alpha = 0.16 + (1 - Math.abs(lane) / 10) * 0.26;
        ctx.strokeStyle = `rgba(17, 138, 178, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(vanishingX, floorTop);
        ctx.lineTo(bottomX, height + 34);
        ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(255, 209, 102, 0.26)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, floorTop);
    ctx.lineTo(width, floorTop);
    ctx.stroke();

    ctx.restore();
}

function drawSpeedHaze(ctx, width, height, frame) {
    const isDarkTheme = document.body.classList.contains('dark-theme');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < (isDarkTheme ? 12 : 7); i++) {
        const x = (i * 73 + frame * 0.63) % (width + 120) - 60;
        const y = 120 + ((i * 41 + frame * 0.9) % 430);
        const length = isDarkTheme ? 40 + (i % 4) * 18 : 24 + (i % 3) * 14;
        const color = isDarkTheme
            ? (i % 2 ? '255, 46, 132' : '6, 214, 160')
            : (i % 3 === 0 ? '236, 72, 94' : i % 3 === 1 ? '20, 112, 225' : '242, 179, 42');
        ctx.strokeStyle = `rgba(${color}, ${isDarkTheme ? 0.08 : 0.045})`;
        ctx.lineWidth = isDarkTheme ? 1 + (i % 3) : 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + length, y + length * (isDarkTheme ? 0.35 : 0.16));
        ctx.stroke();
    }
    ctx.restore();
}

export function renderBackground(ctx, background, frame, bulletCount, isDarkTheme) {
    const width = GAME_CONSTANTS.SCREEN.WIDTH;
    const height = GAME_CONSTANTS.SCREEN.HEIGHT;
    const heavyEffectsEnabled = bulletCount < GAME_CONSTANTS.PERFORMANCE.BACKGROUND_EFFECT_BULLET_THRESHOLD;
    const shakeX = Math.sin(frame * 0.035) * 1.4 + Math.sin(frame * 0.088) * 0.35;
    const shakeY = Math.cos(frame * 0.028) * 1.1;

    ctx.save();
    ctx.translate(shakeX, shakeY);
    if (renderBackgroundShader(background.shader, frame)) {
        ctx.drawImage(background.shader.canvas, -6, -8, width + 12, height + 16);
        ctx.restore();
        return;
    } else {
        ctx.drawImage(background.staticLayer, -6, -8, width + 12, height + 16);
        if (isDarkTheme) {
            drawMoon(ctx, background.moon, frame);
            drawVaporwaveGrid(ctx, width, height, background.horizonY, frame);
        }
    }

    if (heavyEffectsEnabled) {
        drawSpeedHaze(ctx, width, height, frame);
        if (isDarkTheme) {
            drawBloom(ctx, width * 0.5, height * 0.22, 260, 'rgba(18, 96, 255, 0.14)', 1);
            drawBloom(ctx, width * 0.5, height * 0.86, 220, 'rgba(255, 46, 132, 0.14)', 1);
            drawBloom(ctx, width * 0.74, 118, 120, 'rgba(6, 214, 160, 0.10)', 1);
        } else {
            drawBloom(ctx, width * 0.73, height * 0.18, 180, 'rgba(255, 214, 102, 0.16)', 1);
            drawBloom(ctx, width * 0.30, height * 0.74, 170, 'rgba(24, 124, 255, 0.06)', 1);
        }
    }

    if (isDarkTheme) {
        background.ribbons.forEach((ribbon, index) => {
            ctx.save();
            ctx.strokeStyle = `hsla(${ribbon.hue}, 100%, 72%, ${ribbon.alpha})`;
            ctx.lineWidth = 14 - index * 1.8;
            ctx.lineCap = 'round';
            ctx.beginPath();
            for (let x = -40; x <= width + 40; x += 40) {
                const waveY = ribbon.baseY +
                    Math.sin(x * 0.014 + frame * (0.018 + ribbon.speed * 0.01) + ribbon.phase) * ribbon.amplitude +
                    Math.sin(x * 0.028 - frame * 0.013 + ribbon.phase) * (ribbon.amplitude * 0.35);
                if (x === -40) {
                    ctx.moveTo(x, waveY);
                } else {
                    ctx.lineTo(x, waveY);
                }
            }
            ctx.stroke();
            ctx.restore();
        });
    }

    if (isDarkTheme) {
        background.stars.forEach((star) => {
            const x = (star.x + Math.sin(frame * 0.017 + star.phase) * star.drift + width) % width;
            const y = (star.y + frame * star.speed * 0.016) % height;
            const twinkle = 0.55 + 0.45 * Math.sin(frame * 0.04 + star.phase);
            ctx.fillStyle = `rgba(214, 236, 255, ${star.alpha * twinkle})`;
            ctx.beginPath();
            ctx.arc(x, y, star.radius, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    if (!heavyEffectsEnabled) {
        ctx.restore();
        return;
    }

    background.petals.forEach((petal, index) => {
        const y = (petal.y + frame * petal.speed * 0.016) % (height + 30) - 15;
        const x = petal.x + Math.sin(frame * 0.015 + index) * petal.sway;
        const rotation = petal.rotation + frame * 0.012;
        const accentColors = isDarkTheme
            ? ['rgba(255, 46, 132, 0.82)', 'rgba(42, 130, 255, 0.78)', 'rgba(6, 214, 160, 0.74)']
            : ['rgba(236, 72, 94, 0.18)', 'rgba(20, 112, 225, 0.16)', 'rgba(242, 179, 42, 0.14)'];
        ctx.save();
        ctx.globalAlpha = isDarkTheme ? petal.alpha * 0.90 : petal.alpha * 0.45;
        ctx.translate(x, y);
        ctx.rotate(rotation);
        ctx.fillStyle = accentColors[index % accentColors.length];
        ctx.beginPath();
        if (isDarkTheme) {
            ctx.moveTo(0, -petal.radius);
            ctx.lineTo(petal.radius * 0.55, 0);
            ctx.lineTo(0, petal.radius);
            ctx.lineTo(-petal.radius * 0.55, 0);
        } else {
            ctx.arc(0, 0, Math.max(1.2, petal.radius * 0.20), 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.restore();
    });

    ctx.restore();
}
