// Run from the repository root with node --experimental-default-type=module th00/tests/practice-ai.mjs
import assert from 'node:assert/strict';
import { GAME_CONSTANTS } from '../js/core/config.js';
import { bullet_template } from '../js/patterns/bullet.js';
import { updatePlayerAI } from '../js/systems/ai.js';

const { PLAYER, SCREEN } = GAME_CONSTANTS;
const enemy = x => ({ x, y: 120, hp: 1, maxHp: 1, radius: 14 });
const field = () => ({ player: { x: 300, y: 576 }, bullets: [], enemies: [], playerBullets: [] });

function tick(scene) {
    const { x, y } = scene.player;
    updatePlayerAI({ scene });
    const p = scene.player;
    assert.deepEqual(p.pilotKeys, {
        mx: Math.sign(p.x - x), my: Math.sign(p.y - y), focus: p.precisionMode, shoot: true
    });
    const speed = p.precisionMode ? PLAYER.PRECISE_SPEED : PLAYER.NORMAL_SPEED;
    assert.ok(Math.hypot(p.x - x, p.y - y) <= speed + 1e-8);
    assert.ok(p.x >= 1 && p.x <= SCREEN.WIDTH && p.y >= 1 && p.y <= SCREEN.HEIGHT);
    scene.bullets = scene.bullets.filter(b => {
        b.transform(b);
        if (b.x < 0 || b.x > SCREEN.WIDTH || b.y < 0 || b.y > SCREEN.HEIGHT) return false;
        assert.ok(Math.hypot(b.x - p.x, b.y - p.y) > b.r + PLAYER.COLLISION_RADIUS);
        return true;
    });
}

// No bullets on screen. Get into firing position, then hold still.
{
    const scene = field();
    scene.enemies.push({ ...enemy(300), y: 650 }, enemy(510));
    for (let t = 0; t < 32; t++) tick(scene);
    assert.ok(Math.abs(scene.player.x - 510) < PLAYER.SHOT_RADIUS);
    const x = scene.player.x;
    tick(scene);
    assert.equal(scene.player.x, x);
}

// The Dream dash moves from left of the player to the right during flight.
{
    const scene = field();
    const scout = Object.freeze({ ...enemy(200), trajectory: 'dreamDash', age: 0,
        originX: 200, originY: 120, targetY: 120, dashSpeed: 5.8, phase: 0, bobAmplitude: 0 });
    scene.enemies.push(scout);
    tick(scene);
    assert.ok(scene.player.x > 300);
}

// Don't wait for the finishing shot to land before targeting the next fairy.
{
    const scene = field();
    scene.enemies.push(Object.freeze(enemy(300)), enemy(120));
    scene.playerBullets.push(Object.freeze({ x: 300, y: 180, dx: 0, dy: -PLAYER.SHOT_SPEED,
        radius: PLAYER.SHOT_RADIUS, power: PLAYER.SHOT_POWER }));
    tick(scene);
    assert.ok(scene.player.x < 300);
    assert.equal(scene.playerBullets.length, 1);
}

// A dashing enemy body can reach the player before its first bullet.
{
    const scene = field();
    const scout = { ...enemy(274), trajectory: 'dreamDash', age: 0, y: 576,
        originX: 274, originY: 576, targetY: 576, dashSpeed: 12, phase: 0, bobAmplitude: 0 };
    scene.enemies.push(scout);
    tick(scene);
    assert.ok(Math.hypot(scene.player.x - 286, scene.player.y - 576) >
        scout.radius + PLAYER.COLLISION_RADIUS + 2);
}

// Two staggered gaps force a turn, even with a target pulling towards centre.
{
    const scene = field();
    scene.enemies.push(enemy(300));
    for (const [gap, y] of [[380, 476], [290, 361]]) {
        for (let x = 0; x <= SCREEN.WIDTH; x += 20) {
            if (Math.abs(x - gap) <= 20) continue;
            scene.bullets.push({ ...bullet_template.big, x, y, dx: 0, dy: 6 });
        }
    }
    for (let t = 0; t < 90; t++) tick(scene);
    assert.equal(scene.bullets.length, 0);
}

// A falling gravity bullet accelerates into the firing lane. Prediction
// must leave the live velocity and the colorful bullet's RNG untouched.
{
    const scene = field();
    const gravity = Object.freeze({ ...bullet_template.gravity, x: 300, y: 540, dx: 0, dy: 4 });
    scene.bullets.push(gravity, Object.freeze({ ...bullet_template.colorful, x: 326, y: 576,
        dx: 0, dy: 0, transform() { assert.fail('Visual transform used during prediction'); } }));
    updatePlayerAI({ scene });
    scene.bullets = [{ ...gravity }];
    for (let t = 0; t < 40; t++) tick(scene);
}

console.log('Practice AI targeting, movement and dodge checks passed.');
