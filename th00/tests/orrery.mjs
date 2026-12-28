// node --experimental-default-type=module th00/tests/orrery.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BulletField, S, TYPES } from '../js/campaign/bullets.js';
import { DIFF } from '../js/campaign/danmaku.js';
import { CHARS, HITBOX } from '../js/campaign/player.js';
import { response } from '../js/campaign/choir.js';
import { compass, coronaBlades, meteors, portico } from '../js/campaign/sanctuary.js';
import { alignment, socket } from '../js/campaign/resonance.js';

const tracks = JSON.parse(readFileSync(new URL('../assets/music/astral/cues.json', import.meta.url)));
const cue = tracks.find(t => t.id === 'stage6');
const start = (cue.sections.find(s => s.name === 'b').startBar - 1) * cue.beatsPerBar;
const framesPerBeat = 3600 / cue.bpm;
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-5, `${x} differs from ${y}`);

// A moving caster must not drag a hanging sword back to its hands at
// release. Check both the tilted emitters and the fixed crossing lanes.
for (const d of Object.values(DIFF)) {
    for (const [pattern, v, ...args] of [
        [portico, 1, false], [portico, 2, true],
        [compass, 0], [compass, 1], [compass, 2], [compass, 3],
        [meteors, 2, -1, false], [meteors, 0, 1, true],
        [coronaBlades, 0], [coronaBlades, 1], [coronaBlades, 2]
    ]) {
        const F = new BulletField(), history = new Map(), releases = new Set();
        const a = { F, d, framesPerBeat, anchor: 0, bp: 0, fx() {}, sfx() {} };
        const e = { x: 300, y: pattern === meteors && args[1] ? 282 : 158 };
        F.sync(0, framesPerBeat);
        pattern(e, a, v, ...args);
        for (const b of F.list) b.source = e;
        const tips = F.list.filter(b => b.type === 'starL');
        let crossed = 0;
        if (pattern === compass) {
            assert.equal(tips.length, 4);
            for (const tip of tips) {
                assert.equal(F.list.filter(b => b.endLink === tip).length, 2, 'missing facet edge');
            }
        }
        if (pattern === meteors) {
            assert.equal(tips.length, F.cues.length);
            tips.forEach((b, i) => close(b.ang, F.cues[i].ang));
        }
        for (let frame = 0; frame < 16 * framesPerBeat; frame++) {
            a.bp = frame / framesPerBeat;
            e.x = 300 + 29 * Math.sin(a.bp);
            F.step(a);
            for (const b of F.list) {
                const prev = history.get(b);
                if (b.age === 1 && pattern === coronaBlades) {
                    assert.ok(prev && a.bp >= b.launchBeat && a.bp - b.launchBeat < 1 / framesPerBeat);
                    close(b.x, prev.x);
                    close(b.y, prev.y + b.spd);
                    releases.add(b.launchBeat);
                }
                if (b.age > 1) {
                    assert.ok(b.y >= prev.y, pattern.name + ' rose after launch');
                    close(b.r, TYPES[b.type].r * b.scale * .92);
                    if (pattern === meteors) {
                        close(b.x - prev.x, Math.cos(prev.ang) * prev.speed);
                        close(b.y - prev.y, Math.sin(prev.ang) * prev.speed);
                        close(b.ang, prev.ang);
                        close(b.spd, prev.speed);
                    }
                    if (pattern === compass && b.type === 'starL') {
                        assert.ok(b.x > 16 && b.x < 584, 'compass point was clipped');
                    }
                    if (prev.y >= 600) {
                        if (pattern !== meteors) close(b.x, prev.x);
                        close(b.r, prev.r);
                    } else if (b.y >= 600) {
                        crossed++;
                        if (pattern === compass) {
                            const gap = 300 + (v % 2 ? -1 : 1) * (v < 2 ? 61 : 89);
                            assert.ok(Math.abs(b.x - gap) - b.r - HITBOX > 20, 'facets did not separate');
                        }
                        if (pattern === portico || pattern === coronaBlades) {
                            const gap = pattern === portico ? (tips[0].x + tips.at(-1).x) / 2 : 210 + 90 * v;
                            assert.ok(Math.abs(b.x - gap) - b.r - HITBOX > 14, pattern.name + ' closed the gap');
                        }
                    }
                }
                history.set(b, { x: b.x, y: b.y, r: b.r, ang: b.ang, speed: b.spd });
            }
        }
        assert.ok(crossed > 0 && !F.list.length);
        if (pattern === coronaBlades) assert.deepEqual([...releases], [1.5, 2, 2.5, 3]);
        if (pattern === portico) assert.equal(tips.length, 4);
    }
}

// Undo the projection a moment before the leading end comes loose.
// The whole figure must be legible before any of its notes can hit.
function checkFigure(shots, phrase) {
    const dial = alignment('b', 30 + phrase * 8);
    for (const type of ['star', 'rice', 'scale']) {
        const band = shots.filter(b => b.type === type);
        assert.equal(band.length, shots.length / 3);
        assert.equal(band.filter(b => !b.link).length, 4);
        const depths = new Set();
        for (const b of band) {
            assert.ok(b.prepare && b.delay && !b.age, 'live bullet in a forming constellation');
            const k = b.scale / (S * (type === 'star' ? .92 : .87));
            const x = (b.x - dial.x) / k, y = (b.y - dial.y) / k, z = 445 * (1 / k - 1);
            const r = Math.hypot(x, y);
            depths.add(Math.sign(z));
            if (!phrase || (phrase === 1 && type === 'star')) {
                close(Math.hypot(r, z), type === 'star' ? 179 : 156);
            } else if (phrase === 1) {
                // Both loops pass through the centre at different depths.
                const c = z / 122;
                close(r * r, (1 - c * c) * (161 ** 2 + (156 * c) ** 2));
            } else if (phrase === 2) {
                close(Math.hypot((r - 130) / 42, z / 82), 1);
            } else if (type === 'star') {
                assert.ok(r >= 92 && r <= 102);
                close(z, 0);
            } else {
                close(Math.hypot((r - 143) / 34, z / 51), 1);
            }
        }
        if (phrase !== 3 || type !== 'star') assert.equal(depths.size, 2);
    }
}

for (const d of Object.values(DIFF)) {
    const F = new BulletField(), events = [], lit = new Map(), fired = new Set(), figure = [];
    const positions = new Map();
    const a = {
        d, F, framesPerBeat, anchor: start, sfx() {},
        after(t, fn) { events.push({ t, fn }); },
        fx(name, { index, release }) {
            if (name !== 'resonate') return;
            close(release - a.anchor, 1.5);
            lit.set(index, release);
        }
    };
    response(a);
    events.sort((p, q) => p.t - q.t);
    let x = 300, phrase = 0, centreHit = false;
    for (let frame = 0; frame < 64 * framesPerBeat; frame++) {
        const t = frame / framesPerBeat;
        a.bp = start + t;
        F.sync(a.bp, framesPerBeat);
        while (events.length && events[0].t <= t) {
            const { t: beat, fn } = events.shift();
            a.anchor = start + beat;
            const first = F.list.length;
            fn(a);
            if (F.list.length === first) continue;
            const dial = alignment('b', t);
            assert.equal(dial.weight, 1);
            const ports = Array.from({ length: 12 }, (_, i) => socket(dial, i));
            const pair = new Set();
            for (const b of F.list.slice(first)) {
                figure.push(b);
                const p = ports.find(p => Math.hypot(p.x - b.x, p.y - b.y) < .001);
                assert.ok(p, 'shot missed the moving crystal');
                assert.equal(lit.get(p.index), a.anchor);
                pair.add(p.index);
                fired.add(p.index);
            }
            const [west, east] = pair;
            assert.ok(pair.size === 2 && Math.abs(east - west) === 6, 'expected opposite stones');
        }
        F.step(a);
        if (phrase < 4 && t >= 29.2 + 8 * phrase) {
            assert.equal(fired.size, 12);
            assert.ok(figure.every(b => F.list.includes(b) && b.update));
            checkFigure(figure, phrase);
            figure.length = 0;
            phrase++;
            fired.clear();
        }
        // One horizontal route using the slower pilot's actual focus speed.
        const target = t < 39 ? 300 : t < 46.5 ? 211 : t < 55 ? 384 : 300;
        const speed = CHARS.daiyousei.focusSpeed;
        if (Math.abs(x - target) >= speed / 2) x += Math.sign(target - x) * speed;
        for (const b of F.list) {
            if (b.delay || b.grace || b.frozen || !b.age) continue;
            assert.ok(!b.prepare && !b.link);
            const prev = positions.get(b);
            if (prev) {
                assert.ok(b.y >= prev.y, 'a launched note doubled back');
                if (prev.y > 630) close(b.x, prev.x);
            }
            positions.set(b, { x: b.x, y: b.y });
            assert.ok(Math.hypot(b.driftX, b.driftY) < (b.y > 500 ? 9 : 13), 'abrupt change in the orbit');
            const r = HITBOX + b.r;
            if (Math.abs(b.y - 710) > r) continue;
            if (Math.hypot(b.x - 300, b.y - 710) < r) centreHit = true;
            assert.ok(Math.hypot(b.x - x, b.y - 710) >= r, `rank ${d}, blocked on beat ${t}`);
        }
    }
    assert.ok(centreHit, 'stationary centre remained safe');
    assert.equal(phrase, 4);
    assert.equal(events.length, 0);
}
