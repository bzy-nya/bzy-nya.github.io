// Short, scored flights. Times are the beats the shots leave the fairies,
// measured from the section cue. The entrance and wind-up precede the attack.
import { W } from './bullets.js';
import { fan, dv } from './danmaku.js';
import { ribbon, pearls } from './spatial.js';
import { departure, lift } from './takeoff.js';
import { lakeVoice } from './lake.js';
import { canopy } from './canopy.js';

const down = Math.PI / 2;
const midpoint = W / 2;
const spectrum = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'magenta'];

// Each line has a pickup and a rest. The second version follows the change
// of emphasis in the later section, rather than replaying a faster first line.
const attacks = {
    lake:     [[2, 2.5, 3, 3.5, 4, 6.5, 7.5, 8, 10, 11], [2, 4, 6, 8, 8.5, 10, 10.5, 12]],
    prism:    [[2.5, 3, 4, 5, 5.5, 6.5, 7, 8, 9, 9.5, 11], [2, 4, 5.5, 6, 8, 9.5, 10, 12]],
    stair:    [[2, 3, 4, 5, 6, 7, 8, 9], [2, 3, 4, 5.5, 6, 7, 8, 9.5, 10]],
    bridge:   [[2, 3, 4, 5.5, 6, 9, 10.5, 11], [2, 3, 4, 7, 8, 9, 10, 11, 12]],
    eclipse:  [[2, 3.5, 4, 4.5, 5.5, 6, 8, 9.5, 10, 11.5], [2, 3.5, 4, 5.5, 7.5, 8, 9.5, 11.5, 12]],
};

// The scenery supplies the takeoff point. Outriders clear the nearest
// bank while the inner file climbs, leaving the next approach unobstructed.
function flight(a, theme, i, side, born) {
    if (theme === 'lake') return lakeVoice(a, i, side);
    // The branch mirrors introduce the theme. Each answering file comes
    // from a different opening, following the two colours into the trees.
    if (theme === 'prism' && i >= 2) {
        const tier = (i >> 1) % 3;
        return canopy(born, midpoint + side * (171 - tier * 43), 136 + tier * 36, 2.5, tier !== 2);
    }
    const k = i % 3, pair = (i >> 1) % 3;
    const source = departure(a, theme, side);
    let r, y;
    switch (theme) {
    case 'prism': r = 171 - pair * 43; y = 136 + pair * 36; break;
    case 'stair': r = 110 + 74 * Math.cos(i * Math.PI / 4); y = 238 - i % 4 * 33; break;
    case 'bridge': r = 195 - k * 59; y = 142 + k * 38; break;
    case 'eclipse': r = 189 - i % 2 * 90; y = 177 + (i % 2 ? -38 : 38); break;
    }
    const x = midpoint + side * r;
    const across = theme === 'bridge' || (r >= 150 && theme !== 'stair');
    const dx = side * (across ? midpoint + 38 - r : theme === 'stair' ? 87 : 51);
    const dy = across ? (theme === 'bridge' ? -32 : -76) : -40 - y;
    return {
        x: source.x, y: source.y, depthScale: .44,
        motion(e, api) {
            const t = api.bp - born;
            if (t <= 2) return lift(e, api, source, t, x, y);
            e.leaving = true;
            // Hold through the downbeat, then accelerate all the way out
            // of frame. No shrinking or homing back to a passing landmark.
            const u = Math.min(1, Math.max(0, (t - 2.5) / 2.5));
            const out = u * u * (1.5 - .5 * u);
            const arc = 4 * out * (1 - out);
            e.x = x + dx * out + (across ? 0 : side * 16 * arc);
            e.y = y + dy * out + (across ? (theme === 'bridge' ? 14 : -18) * arc : 0);
            e.depthScale = out === 1 ? 0 : 1;
            if (out === 1) e.gone = true;
        }
    };
}

function voice(theme, i, lead) {
    if (theme === 'bridge') return lead * (i < 3 || i >= 5 && i < 7 ? 1 : -1);
    if (theme === 'lake') return lead * (i < 5 ? 1 : -1);
    if (theme === 'eclipse') return lead * (i % 4 < 2 ? 1 : -1);
    return i % 2 ? -lead : lead;
}

// The first surviving star of each pair raises the reflection as it turns.
// If the player clears both during the descent there is no phantom splash.
function lake(a, e, side, i, release) {
    const angle = down + side * (.5 - .17 * (i % 5));
    fan(a.F, e.x, e.y, 1 + a.d, angle, .48, 2.75, 'drop', 'cyan');
    a.F.add({ x: e.x, y: e.y, ang: a.aim(e.x, e.y), type: 'rice', color: 'white', spd: 3.48 });
    const x = e.x, y = e.y;
    let reflected = false;
    for (const sign of [-1, 1]) {
        // The channel is narrower than the sky. Aim both stars at the
        // water, then reflect each along its own incident direction.
        const dx = (midpoint - x) * .61 + sign * 47;
        const dy = 486 + 27 * Math.sin(i * 1.07) - y;
        const angleIn = Math.atan2(dy, dx);
        a.F.add({ x, y, type: 'star', color: sign < 0 ? 'white' : 'yellow',
            ang: angleIn, spd: 0, trail: true,
            update(b, c) {
                const u = Math.min(1, Math.max(0, (c.bp - release) / 3));
                b.x = x + dx * u;
                b.y = y + dy * u;
                if (u > .74) b.hint = -angleIn;
                if (u < 1) return;
                c.fx(reflected ? 'surface' : 'rise', { x: b.x, y: b.y, side: sign, landing: true });
                reflected = true;
                b.ang = -angleIn;
                b.spd = .35;
                b.accel = .075;
                b.maxSpd = 3.4;
                b.hint = null;
                b.update = null;
            } });
    }
}

// The two banks read the same spectrum in opposite directions. The three
// middle colours travel faster and bow the beam into a curved wavefront.
function prism(a, e, side, i) {
    const n = dv(a.d, 3, 5, 7, 9);
    for (let j = 0; j < n; j++) {
        const k = j / (n - 1);
        a.F.add({ x: e.x, y: e.y, type: 'scale', color: spectrum[Math.round((side < 0 ? k : 1 - k) * 6)],
            ang: down + side * (.54 + (i >> 1) % 3 * .15 + (k - .5) * 1.42),
            spd: 2.66 + .85 * Math.sin(k * Math.PI), trail: !j || j === n - 1 });
    }
}

// The teeth climb one step per tick. The wide missing tooth moves with
// the corresponding landing on the spiral stair.
function stair(a, e, side, i) {
    const n = 6 + a.d * 2;
    const gap = 1 + Math.round((i % 4) * (n - 4) / 3);
    for (let j = 0; j < n; j++) {
        if (j === gap || j === gap + 1) continue;
        const ang = down + side * (.35 + (j / (n - 1) - .5) * 2.25);
        a.F.add({ x: e.x, y: e.y, ang, spd: 2.72 + j * .12, type: j % 2 ? 'rice' : 'knife',
            color: j % 2 ? 'white' : 'yellow' });
    }
}

// Feathers curl back across the preceding ribbon. Stop the bend after
// two beats, while they are still far above the player.
function bridge(a, e, side, i, release) {
    if (i === 2 || i === 6) return ribbon(a, e, side, release);
    const n = 5 + a.d * 2;
    // A single spine of the opposite colour ties off each group of feathers.
    if (i % 3 === 2 || !i) {
        fan(a.F, e.x, e.y, 3 + a.d * 2, a.aim(e.x, e.y), 1.02, 3.87, 'rice', side < 0 ? 'cyan' : 'red');
    }
    for (let j = 0; j < n; j++) {
        const t = j / (n - 1);
        const start = down + side * (1.25 - 1.4 * t);
        a.F.add({ x: e.x, y: e.y, ang: start, spd: 3.1 + .6 * Math.sin(t * Math.PI),
            type: j % 2 ? 'rice' : 'kunai', color: side < 0 ? 'red' : 'cyan',
            update(b, c) {
                const u = Math.min(1, (c.bp - release) / 2);
                b.ang = start - side * .91 * u * u * (3 - 2 * u);
                if (u >= 1) b.update = null;
            } });
    }
}

// A dark crescent opens first. On the bass pickup the faster gold rim
// passes through it. The next pair approaches from the opposite arcade.
function eclipse(a, e, side, i, release) {
    if (i === 0 || i === 6) return pearls(a, e, side, release);
    const rim = i % 2;
    const n = 7 + a.d * 2;
    if (rim) {
        const center = a.aim(e.x, e.y);
        fan(a.F, e.x, e.y, 3 + a.d, center, .91, 3.3, 'scale', 'magenta');
        a.F.add({ x: e.x, y: e.y, ang: center, spd: 4.86, type: 'star', color: 'white', trail: true });
    }
    for (let j = 0; j < n; j++) {
        const u = 2 * j / (n - 1) - 1;
        a.F.add({ x: e.x, y: e.y, ang: down + side * ((rim ? .22 : .39) + u),
            spd: (rim ? 4.38 : 3.21) - .91 * u * u, type: rim ? 'rice' : 'ball',
            color: rim ? 'yellow' : 'purple', trail: !!rim && Math.abs(u) === 1 });
    }
}

const fire = { lake, prism, stair, bridge, eclipse };
export function phrase(a, theme, lead = -1, variation = 0) {
    const beats = attacks[theme][variation];
    beats.forEach((at, i) => {
        const side = voice(theme, i, lead);
        const strength = i === 0 || at % 4 === 0 ? 1 : at % 1 ? .64 : .82;
        a.after(at - 2, () => {
            const born = a.anchor, release = born + 2;
            if (!i || beats[i - 1] < at - 1.5 || i === Math.floor(beats.length / 2)) {
                a.fx('motif', { part: 'entry', side, index: i, strength });
            }
            const color = theme === 'bridge' ? (side < 0 ? 'red' : 'blue') :
                side < 0 ? 'blue' : side > 0 ? 'red' : 'yellow';
            a.spawn({
                color, ...flight(a, theme, i, side, born), hp: 12 + 2 * a.d,
                think(e, api) {
                    if (api.bp < release - .5) return;
                    e.think = null;
                    if (e.leaving || e.dead) return;
                    const first = api.F.list.length;
                    fire[theme](api, e, side, i, release);
                    const head = api.F.list[first];
                    if (!head) return;
                    head.onLaunch = () => {
                        api.fx('motif', { part: 'answer', side, index: i, strength });
                        api.sfx(strength === 1 ? 'tan2' : 'tan');
                    };
                }
            });
        });
    });
}
