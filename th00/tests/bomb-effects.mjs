// node --experimental-default-type=module th00/tests/bomb-effects.mjs
import assert from 'node:assert/strict';
import { BulletField } from '../js/campaign/bullets.js';
import { ItemField } from '../js/campaign/items.js';
import { bombBurst, stepBursts } from '../js/campaign/bomb-effects.js';
import { castBomb, clearBomb, strikeBomb } from '../js/campaign/bomb.js';
import { createPlayer, updatePlayer } from '../js/campaign/player.js';

const F = new BulletField(), dust = [];
const rewards = new ItemField();
const reward = (b, kind) => {
    bombBurst(dust, b, kind);
    rewards.spawn('star', b.x, b.y, { auto: true, spell: kind });
};

// A frost volley remains still until the real shatter tick. Two projectiles
// at a common emitter yield one visible burst but two individual rewards.
for (const x of [100, 100, 200]) F.add({ x, y: 380 }).frozen = 2;
const step = () => F.step({ onShatter: b => reward(b, 'icicle') });
step();
assert.equal(dust.length, 0);
step();
assert.equal(F.list.length, 0);
assert.deepEqual(dust.map(p => [p.x, p.y, p.kind]), [[100, 380, 'icicle'], [200, 380, 'icicle']]);
assert.equal(rewards.list.length, 3);

// Only a bomb replaces the atlas cancel flash. An unrelated clear still
// has its original animation, even on the same simulation tick.
for (const x of [170, 395]) F.add({ x, y: 251 });
F.cancelWhere(b => b.x < 300, b => reward(b, 'petal'), { flash: false });
assert.equal(dust.at(-1).kind, 'petal');
assert.equal(F.cancels.length, 0);
F.cancelWhere(() => true);
assert.equal(F.cancels[0].x, 395);
for (let i = 0; i < 400; i++) F.add({ x: i + 30, y: 179 });
F.cancelWhere(() => true, b => reward(b, 'snow'), { flash: false });
assert.ok(dust.length <= 192);
assert.equal(rewards.list.length, 404);
const player = { alive: true, x: 300, y: 710 };
let collected = 0;
for (let frame = 0; frame < 80; frame++) {
    stepBursts(dust);
    rewards.step([player], item => { assert.equal(item.kind, 'star'); collected++; });
}
assert.equal(dust.length, 0);
assert.equal(collected, 404);
console.log('Bomb shatter timing, petal cancels, debris budget and all 404 pickups passed.');

for (const [char, focus, kind] of [
    ['cirno', false, 'snow'], ['cirno', true, 'icicle'], ['daiyousei', false, 'petal']
]) {
    const owner = { char, focus, x: 300, y: 710 };
    const field = new BulletField();
    const boss = { x: 300, y: 155, phase: {} };
    const run = { boss, enemies: [], bombBursts: [] };
    const near = field.add({ x: 305, y: 710 });
    const far = field.add({ x: 300, y: 320 });
    const fx = castBomb(owner, '', field, boss);
    assert.equal(fx.kind, kind);
    if (kind !== 'petal') {
        assert.ok(near.frozen && far.frozen);
        assert.ok(near.frostDelay < far.frostDelay);
    }
    const fresh = field.add({ x: 300, y: 695 });
    const high = field.add({ x: 300, y: 70 });
    const removed = [];
    let damage = 0, credits = 0;
    for (let t = 1; t <= fx.life; t++) {
        clearBomb(fx, field, b => removed.push(b));
        if (kind === 'petal') {
            assert.equal(removed.includes(near), true);
            assert.equal(removed.includes(far), fx.radius >= 390);
            assert.ok(!removed.includes(high));
        } else if (kind === 'icicle') {
            assert.ok(fresh.frozen);
            if (t === 1) assert.ok(!high.frozen);
            if (t === 20) assert.ok(high.frozen);
        } else assert.equal(!!fresh.frozen, t >= 10);
        strikeBomb(fx, run, (target, isBoss, amount, hits) => {
            assert.equal(target, boss);
            assert.ok(isBoss);
            damage += amount;
            credits += hits;
        });
        if (t < 18) assert.equal(damage, 0);
        if (t === 18) assert.ok(damage > 0);
    }
    assert.equal(damage, kind === 'petal' ? 288 : 296);
    assert.equal(credits, kind === 'petal' ? 32 : 37);
    assert.equal(fx.bolts.length, 0);

    const late = castBomb(owner, '', field, boss);
    for (let t = 1; t <= late.life; t++) {
        if (t === 10) boss.phase = {};
        clearBomb(late, field, () => {});
        strikeBomb(late, run, () => assert.fail('Bomb crossed a phase boundary'));
    }
}

const dying = createPlayer(1, 'cirno', 'daiyousei', 300, 710);
dying.dying = 5;
dying.input = { focus: true, bombEdge: true };
updatePlayer(dying, { tryBomb(p) { assert.equal(p.char, 'daiyousei'); return true; } });
assert.equal(dying.dying, 0);
console.log('Bomb fronts, death-bomb switching, impact damage, score and phase isolation passed.');
