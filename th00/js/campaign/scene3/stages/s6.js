// Stage 6 — 天球星殿. A white sanctuary unfolds in several gravity planes.
// The entrance has a finite location; the sanctuary beyond has no horizon.
import { THREE as T, makeMotes, sparkTex } from '../lib.js';
import { shots } from '../engine.js';
import { sanctuary, sunMap } from './s6-temple.js';
import { heavens } from './s6-sky.js';
import { alignment } from '../../resonance.js';

const hues = [
    0xff664d, 0xff983b, 0xffc767, 0xc3ee67, 0x6ce1ac, 0x70e2ff, 0x7dbaff, 0x7686f6, 0xb184ff, 0xfb87ce, 0xffefdd, 0xffc15c
].map((c) => new T.Color(c));

// Trigger the selected house on the firing frame. Its neighbours retain
// their own afterglow, and the nave follows with a slower change of hue.
function playLights(U, v, bp) {
    const houses = U.uHouses.value;
    // Let each voice continue after the next attack. A bank answers across
    // the nave half a beat later, then both sides resolve at the far arch.
    const dt = Math.max(0, bp - (v.lastBeat ?? bp));
    v.lastBeat = bp;
    v.echo.fill(0);
    let swell = 0;
    while (v.voices.length && v.voices[0].age >= 2) v.voices.shift();
    for (const voice of v.voices) {
        const { age, left, right, side, strength } = voice;
        voice.age += dt;
        if (voice.entry) swell = Math.max(swell, strength * Math.sin(Math.PI * age / 2) ** 2);
        const ring = (i, delay, level) => {
            if (age < delay) return;
            const decay = 1 - T.MathUtils.smoothstep(age - delay, 0, 1);
            v.echo[i] = Math.max(v.echo[i], strength * level * decay);
        };
        ring(left, side > 0 ? .5 : 0, side > 0 ? .72 : 1);
        ring(right, side < 0 ? .5 : 0, side < 0 ? .72 : 1);
        ring((left + 3) % 12, 1, .49);
    }
    // Each opposed pair warms in the colour of the orbit it will draw.
    while (v.replies.length && bp - v.replies[0].release > 1.8) v.replies.shift();
    if (v.replies.length) v.echo.fill(0);
    v.bank.fill(0);
    for (const { index, release, side } of v.replies) {
        const t = bp - release;
        const glow = T.MathUtils.smoothstep(t, -1.5, 0) * (1 - T.MathUtils.smoothstep(t, 0, 1.8));
        v.echo[index] = Math.max(v.echo[index], 1.9 * glow);
        v.bank[index] = side;
    }
    for (let i = 0; i < houses.length; i++) {
        const target = Math.max(v.echo[i], !v.replies.length && i === v.note ? v.accent : 0);
        houses[i] += (target - houses[i]) * 0.31;
    }
    U.uChord.value.lerp(hues[v.note], 0.15);
    U.uChime.value += (Math.max(v.chime, .5 * swell) - U.uChime.value) * 0.22;
    v.chime *= 0.955;
    v.accent *= 0.931;
}

function strike(v, index, strength = 1) {
    v.note = T.MathUtils.euclideanModulo(Math.floor(index), hues.length);
    v.accent = strength;
}

export default {
    id: 6,
    // The choir flies in through the aisles. No camera-dependent spawn points.
    shots: shots(
        {
            eye: [0, 48, 80],
            target: [0, 29, -208],
            fov: 1.13,
            speed: 1.27,
            sway: 0.7,
            dur: 239,
            post: {
                bloom: 0.28,
                bloomPulse: 0.008,
                threshold: 1.06,
                exposure: 0.84,
                sat: 1.07,
                contrast: 1.025,
                ca: 0.05,
                vignette: 0.42,
                grain: 0.008
            },
            p: { open: 0, dawn: 0, spin: 1, slide: 8, elevation: 0.17, iris: 0.125, scale: 0.82, shade: 0.1, tune: 1 }
        },
        {
            title: { speed: 0.4, p: { scale: 0.97 } },
            intro: {
                eye: [0, 27, 84],
                target: [0, 56, -186],
                fov: 1.16,
                speed: 0.97,
                sway: 0.34,
                p: { slide: 3, elevation: 0.112, iris: 0.088, scale: 0.57, tune: 0, spin: 0.4, shade: 0 }
            },
            a1: {
                eye: [-14, 97, 96],
                target: [18, 15, -174],
                speed: 1.36,
                roll: -0.045,
                dur: 318,
                p: { slide: 10, elevation: 0.138, iris: 0.109, scale: 0.68, tune: 0.04 }
            },
            a2: {
                eye: [18, 61, 72],
                target: [-19, 32, -236],
                speed: 1.68,
                roll: 0.056,
                dur: 269,
                p: { open: 0.34, scale: 0.89, tune: 0.36, spin: 1.37, slide: 11 }
            },
            b: {
                eye: [-8, 32, 89],
                target: [13, 47, -224],
                speed: 2.08,
                roll: -0.078,
                fov: 1.21,
                dur: 208,
                p: { open: 0.18, dawn: 0.36, spin: 1.14, slide: 12, scale: 0.99, iris: 0.149 }
            },
            midboss: {
                eye: [0, 72, 78],
                target: [0, 48, -193],
                speed: 0.33,
                sway: 0.31,
                dur: 150,
                p: { open: 0.42, spin: 0.51, scale: 0.66, iris: 0.12, slide: 5, shade: 0.68 },
                post: { exposure: 0.68 }
            },

            outro_loop: {
                eye: [0, 41, 85],
                target: [0, 38, -180],
                speed: 0.5,
                dur: 239,
                p: { open: 0.42, spin: 0.54, scale: 1.12, slide: 7, iris: 0.173 }
            },
            boss: {
                eye: [0, 44, 84],
                target: [0, 31, -194],
                speed: 0.31,
                sway: 0.46,
                dur: 161,
                p: { open: 0.23, spin: 0.73, scale: 1.04, iris: 0.174, slide: 7, shade: 0.76 },
                post: { bloom: 0.21, exposure: 0.62, vignette: 0.56 }
            },
            clear: {
                eye: [0, 80, 87],
                target: [0, 142, -162],
                speed: 0.79,
                dur: 204,
                p: { open: 1, spin: 1.16, scale: 1.17, dawn: 1, iris: 0.19, slide: 4, elevation: 0.34 }
            }
        }
    ),
    build({ scene, U }) {
        Object.assign(U, {
            uChord: { value: new T.Color() },
            uHouses: { value: new Float32Array(12) },
            uOpen: { value: 0 },
            uDawn: { value: 0 },
            uChime: { value: 0 },
            uShade: { value: 0 },
            uTransit: { value: new T.Vector2() },
            uEyeDir: { value: new T.Vector3(0, 0.15, -1).normalize() },
            uEyeSize: { value: 0.16 }
        });
        scene.add(heavens(U));
        const shadows = sunMap(U);
        const place = sanctuary(scene, U);
        scene.add(
            makeMotes(U, {
                count: 148,
                area: [496, 348, 933],
                center: [0, 86, -286],
                period: 933,
                near: 164,
                colors: [0xdaebff, 0xa7fbff, 0xffddb4],
                tex: sparkTex(),
                size: 2.72,
                drift: [11, 7, 5],
                rise: 2.4,
                opacity: 0.61,
                place: 'p.x+=sign(position.x)*54.;'
            })
        );
        return { U, place, shadows };
    },
    beforeRender({ shadows }, ctx) {
        shadows(ctx);
    },
    onSection({ U }, D, sec) {
        if (D.f === 1) {
            Object.assign(D.v, { instrument: new T.Vector3(), phase: 0, gateZ: sec === 'intro' ? -490 : 500 });
            U.uChime.value = 0;
            U.uChord.value.copy(hues[2]);
            U.uHouses.value.fill(0);
            D.v.voices = [];
            D.v.replies = [];
            D.v.portico = D.v.transit = null;
            D.v.echo = new Float32Array(12);
            D.v.bank = new Int8Array(12);
            strike(D.v, 2);
        }
        if (sec === 'clear') D.hold = D.v.until = 0;
        D.v.chime = 1;
    },
    onBeat(state, D, beat, down) {
        if (D.hold > 0) return;
        if (!(D.v.solo > 0)) strike(D.v, beat);
        if (down) D.v.chime = 1;
    },

    onEvent(state, D, e) {
        if (e.name === 'portico' || e.name === 'transit') D.v[e.name] = e;
        if (e.name === 'resonate') D.v.replies.push(e);
        if (e.name === 'fermata') {
            D.hold = e.frames;
            D.v.until = D.f + e.frames;
        }
        if (e.name === 'resume') {
            D.hold = D.v.until = 0;
            D.v.chime = 1;
            strike(D.v, D.beat);
        }
        if (e.name === 'zodiac' && Number.isInteger(e.index)) {
            D.v.solo = 30;
            strike(D.v, e.index);
        }
        if (e.name === 'spell') D.v.chime = 1;
        if (e.name === 'motif' && !D.hold) {
            const v = D.v;
            // Select a visible pair even when the nave rolls on its side.
            const spin = v.phase * .13 + (v.pose?.roll || 0);
            const top = T.MathUtils.euclideanModulo(e.index % 3 - 1 - Math.round(6 * spin / Math.PI), 12);
            const left = (top + 9) % 12, right = (top + 3) % 12;
            if (!(v.solo > 0)) strike(v, e.side < 0 ? left : e.side > 0 ? right : top, e.strength);
            v.voices.push({ left, right, side: e.side, strength: e.strength, entry: e.part === 'entry', age: 0 });
            if (v.voices.length > 5) v.voices.shift();
        }
    },

    update({ U, place }, D) {
        const {
            v,
            cam,
            cur: { p },
            sectionBar: bar
        } = D;
        // Hold both the actual instance matrices and their time-dependent
        // shading for the two beats of the final spell.
        if (D.f < v.until && v.pose) {
            D.cam = v.pose;
            v.lastBeat = D.bp;
            U.uTime.value = v.time;
            U.uScroll.value = v.travel;
            U.uPulse.value = v.pulse;
            v.rejoin = 12;
            return;
        }
        v.pulse = U.uPulse.value = T.MathUtils.lerp(v.pulse || 0, U.uPulse.value, 0.27);
        v.solo = Math.max(0, (v.solo || 0) - 1);
        playLights(U, v, D.bp);
        const t = (U.uTime.value = v.time = (v.time || 0) + 1 / 60);
        v.travel = D.z;
        if (v.gateZ < 330) v.gateZ += D.cur.speed;
        v.phase += 0.0048 * p.spin * (1 + 0.4 * v.pulse);
        const swell = (a, b) => (bar > a && bar < b ? Math.sin((Math.PI * (bar - a)) / (b - a)) ** 2 : 0);
        // Let the call travel down the inlaid floor. Only the long
        // phrases open the architecture or move the eye.
        let open = p.open;
        if (v.portico) {
            const dt = D.bp - v.portico.start;
            if (dt >= 3.5) v.portico = null;
            else if (dt > 0) open += .24 * Math.sin(Math.PI * dt / 3.5) ** 2;
        }
        // The moon crosses the eye in the sky's own plane, even when
        // gravity has turned sideways. The three attacks at 1.5, 5.5 and
        // 9.5 beats mark ingress, totality and egress of a single eclipse.
        U.uTransit.value.set(0, 0);
        if (v.transit) {
            const dt = D.bp - v.transit.start;
            if (dt >= 12) v.transit = null;
            else {
                const weight = T.MathUtils.smoothstep(dt, 0, 1.5) * (1 - T.MathUtils.smoothstep(dt, 9.5, 12));
                U.uTransit.value.set(weight, (dt - 5.5) * .2);
            }
        }
        let push = 0;
        cam.eye[0] += p.slide * Math.sin(t * 0.51);
        cam.target[0] -= p.slide * 0.17 * Math.sin(t * 0.51);
        cam.roll += p.slide * 0.003 * Math.sin(t * 0.51 + 1.6);
        if (D.sec === 'intro') {
            // Look up at the pediment before passing under the lintel.
            cam.target[1] += 27 * swell(0.15, 4.7);
        } else if (D.sec === 'a1') {
            cam.eye[1] += 55 * swell(4, 14);
            cam.roll -= 0.17 * swell(3, 14);
        } else if (D.sec === 'a2') {
            cam.roll += 1.46 * swell(2, 15);
            cam.target[0] -= 67 * swell(5, 14);
        } else if (D.sec === 'b') {
            cam.eye[1] += 46 * swell(2, 15);
            cam.roll -= .15 * swell(4, 14);
            open += .5 * swell(3, 16);
            push += .21 * swell(6, 16);
        }
        if (v.rejoin > 0) {
            const u = 1 / v.rejoin--;
            for (const k of ['eye', 'target'])
                for (let i = 0; i < 3; i++) cam[k][i] = T.MathUtils.lerp(v.pose[k][i], cam[k][i], u);
            cam.roll = T.MathUtils.lerp(v.pose.roll, cam.roll, u);
        }
        v.pose = cam;
        U.uOpen.value = open;
        U.uDawn.value = p.dawn;
        U.uShade.value = p.shade;
        v.tune = p.tune;
        U.uEyeSize.value = p.iris;
        v.instrument.set(12 * Math.sin(t * 0.21), p.elevation * 615 + 48, -535);
        v.aperture = p.scale + push;
        v.alignment = alignment(D.sec, bar * 4);
        place(v, cam);
        U.uEyeDir.value.fromArray(cam.eye).sub(v.instrument).negate().normalize();
    }
};
