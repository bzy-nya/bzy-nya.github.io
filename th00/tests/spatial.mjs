// node --experimental-default-type=module th00/tests/spatial.mjs
import assert from 'node:assert/strict';
import { BulletField, S, TYPES } from '../js/campaign/bullets.js';
import { createBoss, stepBossMotion } from '../js/campaign/boss.js';
import { createEnemy, inPlane, stepEnemy } from '../js/campaign/enemies.js';
import { crossing, emerge } from '../js/campaign/early-flights.js';
import { phrase } from '../js/campaign/formations.js';
import { processional } from '../js/campaign/choir.js';
import { ribbon, pearls, temple } from '../js/campaign/spatial.js';
import { BOSSES, STAGE_SCRIPTS } from '../js/campaign/stages.js';

const makeApi = () => ({
    F: new BulletField(), framesPerBeat: 22, bp: 0, anchor: 0, d: 1,
    sfx() {}, fx() {}, after() {}, nearestPlayer: () => ({ x: 300, y: 710 })
});

// The lake's opening line has one real pad, a bank crossing, a lunar
// silhouette and two overhead escorts. Panning away suppresses the wake.
for (const visible of [true, false]) {
    const a = makeApi(), actors = [], contacts = [];
    const pad = { x: 206, y: 446, wx: -21, wz: -571 };
    const disc = { x: 144, y: 222 };
    a.aim = () => Math.PI / 2;
    a.origin = key => visible ? (key === 'moon' ? disc : pad) : undefined;
    a.fx = (name, data) => { if (name === 'surface') contacts.push(data); };
    a.after = (dt, fn) => { if (dt <= 2) { a.anchor = dt; fn(); } };
    a.spawn = spec => actors.push(createEnemy(spec));
    phrase(a, 'lake');
    const [lead, escort, gold, ...overhead] = actors;
    assert.deepEqual(contacts, visible ? [{ ...pad, side: -1 }] : []);
    assert.equal(gold.color, 'yellow');
    assert.ok(escort.x < 0 && escort.depthScale === 1);
    assert.ok(overhead.length === 2 && overhead.every(e => e.y < 0));
    if (visible) {
        assert.deepEqual([lead.x, lead.y], [pad.x, pad.y]);
        assert.deepEqual([gold.x, gold.y], [disc.x, disc.y]);
    } else assert.ok(lead.x < 0 && gold.y < 0);
    for (let frame = 0; frame < 5 * 25; frame++) {
        a.bp = frame / 25;
        for (const [i, e] of actors.entries()) {
            if (e.gone || a.bp < i * .5) continue;
            stepEnemy(e, a);
            assert.ok(Math.hypot(e.vx, e.vy) < 12);
            if (a.bp >= i * .5 + 1.5 && a.bp < i * .5 + 2.5) assert.equal(e.depthScale, 1);
            if (e.y < 65 || e.depthScale < .6) continue;
            for (const other of actors.slice(0, i)) {
                if (other.gone || other.y < 65 || other.depthScale < .6) continue;
                assert.ok(Math.hypot(e.x - other.x, e.y - other.y) > 26);
            }
        }
    }
}

// The lake's middle note and the prism's lead inherit real landmarks.
// Neither a missing landmark nor a branch tip can trigger a false echo.
for (const stage of [1, 2]) {
    const [, , , play] = STAGE_SCRIPTS[stage].find(([section, bar]) => section === 'a1' && bar === 4);
    const lead = stage === 1 ? 2 : 0;
    const point = stage === 1 ? { x: 292, y: 479 } : { x: 88, y: 319, mirror: true, socket: { anchor: 11 } };
    function run(origin) {
        const a = makeApi(), actors = [], pickups = [];
        a.after = (dt, fn) => { a.anchor = dt; fn(); };
        a.origin = () => origin;
        a.fx = (name, data) => { if (name === 'surface' || name === 'castOff') pickups.push(data); };
        a.spawn = spec => actors.push({ at: a.anchor, e: createEnemy(spec) });
        play(a);
        const visible = origin === point;
        assert.equal(actors.length, 4);
        assert.equal(pickups.length, Number(visible));
        return actors.map(({ at, e }, i) => {
            assert.equal(inPlane(e), !visible || i !== lead);
            if (!inPlane(e)) assert.deepEqual([e.x, e.y], [point.x, point.y]);
            else assert.ok(e.x < 0 || e.x > 600 || e.y < 0);
            a.bp = at + 1.5;
            e.motion(e, a);
            assert.ok(inPlane(e));
            return [at, e.x, e.y];
        });
    }
    assert.deepEqual(run(point), run(undefined));
    if (stage === 2) assert.deepEqual(run({ ...point, mirror: false }), run(undefined));
}

// The inner canopy opens above the player. Outer guards enter from the
// banks. Every flight settles before its first shot, then takes another exit.
for (const x of [108, 214, 300, 386, 492]) {
    const a = makeApi();
    const e = createEnemy(emerge(a, 'prism', x, 146, 8));
    const side = Math.abs(x - 300) >= 136;
    assert.ok(side ? (x < 300 ? e.x < 0 : e.x > 600) : e.y < 0);
    for (const bp of [1.5, 2, 8]) {
        e.motion(e, { bp });
        assert.deepEqual([e.x, e.y], [x, 146]);
    }
    e.motion(e, { bp: 11 });
    assert.ok(e.gone && (side ? e.y < 0 : Math.abs(e.x - 300) > 300));
}

// The camera can change the pickup but must never shift the shot.
for (const theme of ['lake', 'prism', 'stair', 'bridge', 'eclipse']) {
    function entry(origin) {
        const a = makeApi();
        a.origin = () => origin;
        a.after = (dt, fn) => { if (!e) fn(); };
        let e;
        a.spawn = spec => { e = createEnemy(spec); };
        phrase(a, theme);
        assert.deepEqual([e.x, e.y], [origin.x, origin.y]);
        assert.ok(!inPlane(e));
        a.bp = 1.49;
        stepEnemy(e, a);
        assert.ok(inPlane(e));
        a.bp = 1.5;
        e.motion(e, a);
        const point = [e.x, e.y];
        a.bp = 2;
        e.motion(e, a);
        assert.deepEqual([e.x, e.y], point);
        a.bp = 5;
        e.motion(e, a);
        assert.ok(e.gone && !inPlane(e));
        return point;
    }
    assert.deepEqual(entry({ x: 74, y: 216 }), entry({ x: 209, y: 334 }));
}

{
    const a = makeApi();
    const e = createEnemy({ ...crossing(0, 1), think(e) {
        a.F.add({ x: e.x, y: e.y, spd: 0 });
        e.think = null;
    } });
    for (let frame = 33; frame <= 45; frame++) {
        a.bp = frame / a.framesPerBeat;
        a.F.sync(a.bp, a.framesPerBeat);
        stepEnemy(e, a);
        a.F.step(a);
        assert.ok(inPlane(e));
        const shot = a.F.list[0];
        if (frame <= 44) assert.equal(shot.x, e.x);
        else assert.notEqual(shot.x, e.x);
    }
}

// The same singer stays in the nave for several bars. Entry and exit
// cross the frame boundary at full size, even if the camera turns over.
for (const side of [-1, 0, 1]) {
    const a = makeApi();
    const e = createEnemy(processional(a, side, 15, 187));
    const outside = () => e.x < -32 || e.x > 632 || e.y < -32;
    assert.ok(outside());
    for (let frame = 0; frame < 20 * a.framesPerBeat && !e.gone; frame++) {
        a.bp = frame / a.framesPerBeat;
        stepEnemy(e, a);
        assert.equal(e.depthScale, 1);
        assert.ok(Math.hypot(e.vx, e.vy) < 6);
        if (a.bp >= 3 && a.bp <= 15) assert.ok(!outside());
    }
    assert.ok(e.gone && outside());
}

// Both types of wind-up follow the shooter through the release tick.
// Destroying it interrupts only the shots that have not left its hands.
for (const fixed of [false, true]) for (const interrupt of ['dead', 'gone', null]) {
    const a = makeApi(), F = a.F;
    let responses = 0;
    const e = createEnemy({
        x: 120, y: 170,
        motion(e) { e.x += 3; e.y--; },
        think(e) {
            const delay = fixed ? 11 : undefined;
            F.cue(e.x, e.y, 0, 'blue', 11);
            F.add({ x: e.x, y: e.y, delay, spd: 0 }).onLaunch = () => responses++;
            F.add({ x: 310, y: 190, delay, spd: 0 });
            F.add({ x: e.x, y: e.y, noSpawn: true, ang: 0, spd: 1 });
            e.think = null;
        }
    });
    for (let frame = 0; frame <= 11; frame++) {
        a.bp = frame / a.framesPerBeat;
        F.sync(a.bp, a.framesPerBeat);
        if (frame === 11 && interrupt) e[interrupt] = true;
        else stepEnemy(e, a);
        F.step(a);
        if (frame === 11) break;
        for (const obj of [F.cues[0], F.list[0]]) {
            assert.deepEqual([obj.x, obj.y], [e.x, e.y]);
        }
    }
    assert.equal(F.cues.length, 0);
    assert.equal(responses, interrupt ? 0 : 1);
    assert.equal(F.list.length, interrupt ? 2 : 3);
    assert.deepEqual(F.list.map(b => [b.x, b.y, b.age]).slice(-2), [[310, 190, 1], [135, 169, 12]]);
    if (!interrupt) {
        const shot = F.list[0];
        assert.deepEqual([shot.x, shot.y, e.firing], [e.x, e.y, 9]);
        e.dead = true;
        F.step(a);
        assert.equal(shot.age, 2);
    }
}

// Practice starts on a bar line. Campaign phases can begin anywhere in it.
for (const [id, title, offset] of [
    ['ruri', '拾星提灯', 1], ['ruriko', '无尽回廊的倒影', 2], ['souma', '十二宫的岁差', 1],
    ['akane', '银河的经线', 3.5], ['yura', '贝利珠', 3], ['sorane', '万象星殿的谐律', 3.5]
]) {
    for (const start of [0, 1.64, 3.98]) {
        const a = makeApi(), b = createBoss(BOSSES[id], 300, 150);
        const ph = b.def.phases.find(p => p.name?.includes(title));
        ph.init(b, a);
        for (let frame = 0; frame < 6 * a.framesPerBeat && !b.pose; frame++) {
            a.bp = start + frame / a.framesPerBeat;
            const half = Math.floor(a.bp * 2);
            a.onHalf = half !== a.half;
            a.half = half;
            a.anchor = half / 2;
            stepBossMotion(b);
            b.phaseT++;
            ph.think(b, a);
        }
        assert.ok(b.pose && b.pose.duration > 0, title);
        assert.equal(Math.floor(b.pose.start * 2) / 2 % 4, offset, title);
    }
}

// Check the physical hole after projection for the ribbon and solar limb.
// Each point has independent collision and separation from its neighbours.
for (const d of [0, 1, 2, 3]) for (const side of [-1, 1]) {
    for (const shape of [ribbon, pearls]) {
        const a = makeApi(), e = { x: 300, y: 170 };
        a.d = d;
        const hole = shape === ribbon ? 300 : 300 + side * 100;
        a.F.sync(0, a.framesPerBeat);
        shape(a, e, side, .5, shape === ribbon ? 0 : hole);
        let spread = 0;
        for (let frame = 0; frame < 18 * a.framesPerBeat; frame++) {
            a.bp = frame / a.framesPerBeat;
            a.F.step(a);
            let min = Infinity, max = 0;
            for (const b of a.F.list) {
                min = Math.min(min, b.scale);
                max = Math.max(max, b.scale);
                assert.ok(Math.abs(b.r - TYPES[b.type].r * b.scale * .92) < 1e-6);
                if (!b.update) {
                    assert.ok(!b.link && !b.keepAlive);
                    assert.ok(Math.abs(b.x - hole) > b.r + 3, shape.name + ' sealed its opening');
                }
            }
            spread = Math.max(spread, max - min);
        }
        assert.ok(spread > .25);
        assert.equal(a.F.list.length, 0);
    }
}
// A cube has no cut-outs. Trace all 12 chains between the eight shared
// corners, checking even spacing in 3D and rotation well after expansion.
for (const d of [0, 1, 2, 3]) for (const side of [-1, 1]) {
    for (const mode of ['stage', 'boss', 'inner']) {
        const a = makeApi();
        a.d = d;
        const inner = mode === 'inner';
        const size = inner ? 57 : mode === 'boss' ? 109 : 86;
        a.F.sync(0, a.framesPerBeat);
        temple(a, { x: 300, y: 170 }, side, .5, mode !== 'stage', inner);
        const corners = a.F.list.filter(b => !b.link);
        const ends = a.F.list.filter(b => b.endLink);
        assert.equal(corners.length, 8);
        assert.equal(ends.length, 12);
        const incidence = new Map(corners.map(b => [b, new Set()]));
        let depth;
        for (const t of [3, 5, 6.5]) {
            a.bp = t;
            a.F.step(a);
            const inv = b => S * (inner ? .8 : incidence.has(b) ? .7 : .9) / b.scale;
            const sum = f => corners.reduce((s, b) => s + f(b) * inv(b), 0);
            const cx = sum(b => b.x) / 8, cy = sum(b => b.y) / 8;
            const local = b => [(b.x - cx) * inv(b), (b.y - cy) * inv(b), 445 * (inv(b) - 1)];
            const z = local(corners[0])[2];
            if (depth !== undefined) assert.ok(Math.abs(z - depth) > 1, 'cube stopped rotating');
            depth = z;
            for (const end of ends) {
                const edge = [end.endLink, end];
                while (edge.at(-1).link) edge.push(edge.at(-1).link);
                const first = edge[0], last = edge.at(-1);
                incidence.get(first).add(last);
                incidence.get(last).add(first);
                const p = local(first), q = local(last);
                assert.ok(Math.abs(Math.hypot(...q.map((v, j) => v - p[j])) - 2 * size) < 1e-5);
                edge.forEach((b, i) => {
                    assert.ok(b.rib && b.update && a.F.list.includes(b));
                    assert.ok(Math.abs(b.r - TYPES[b.type].r * b.scale * .92) < 1e-6);
                    local(b).forEach((v, j) =>
                        assert.ok(Math.abs(v - p[j] - i * (q[j] - p[j]) / (edge.length - 1)) < 1e-5));
                });
            }
        }
        for (const neighbours of incidence.values()) assert.equal(neighbours.size, 3);
        a.bp = 18;
        a.F.step(a);
        assert.equal(a.F.list.length, 0);
    }
}
console.log('Scenery, moving flashes, poses, projected radii, openings and rotating cube edges passed.');
