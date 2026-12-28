import { createPlanner, HORIZON } from './route.js';
import { GAME_CONSTANTS } from '../core/config.js';
import { check_range } from '../core/utils.js';
import { bulletLinearTrajectory, getTrajectory } from '../patterns/trajectory.js';

const { PLAYER, SCREEN: { WIDTH, HEIGHT } } = GAME_CONSTANTS;
const planner = createPlanner(PLAYER.NORMAL_SPEED, PLAYER.PRECISE_SPEED, 1, 1, WIDTH, HEIGHT);

function predictBullets({ bullets }) {
    for (const bullet of bullets) {
        if (bullet.removed) continue;
        // Color drift has a separate, deterministic physics transform. Never run
        // its visual RNG or modify the live bullet while considering moves.
        const transform = bullet.simulationTransform || bullet.transform;
        const linear = !transform || transform === bulletLinearTrajectory;
        const copy = linear ? null : { ...bullet };
        let { x, y, r } = bullet;
        for (let t = 1; t <= HORIZON; t++) {
            if (linear) {
                x += bullet.dx;
                y += bullet.dy;
            } else {
                ({ x, y, r } = transform(copy) ?? copy);
            }
            if (x < 0 || x > WIDTH || y < 0 || y > HEIGHT) break;
            planner.add(t, x, y, r + PLAYER.COLLISION_RADIUS);
        }
    }
}

// Avoid spending an entire shot flight (often nearly one second) firing at
// an enemy that should already die from shots in the air.
function countPendingHits(enemy, shots, t) {
    for (let i = shots.length - 1; i >= 0 && enemy.hp > 0; i--) {
        const shot = shots[i];
        const reach = enemy.radius + shot.radius;
        const dy = shot.y + shot.dy * t - enemy.y;
        if (Math.abs(dy) > reach) continue;
        const dx = shot.x + shot.dx * t - enemy.x;
        if (dx * dx + dy * dy <= reach * reach) {
            enemy.hp -= shot.power;
            shots[i] = shots[shots.length - 1];
            shots.pop();
        }
    }
}

// The shot moves before the enemy in tick(), but contact is tested after the
// enemy moves. Use the actual trajectory for both, including Dream dashes.
function predictEnemies({ enemies, player, playerBullets = [] }) {
    let best = Infinity;
    let targetX = null;
    const muzzleY = player.y - 22;
    const flightLimit = Math.ceil((muzzleY + 30) / PLAYER.SHOT_SPEED);

    const forecasts = enemies.filter(e => !e.removed && e.hp > 0)
        .map(e => ({ ...e, aiming: e.y < player.y }));
    // Share shots across the predictions so one shot can only kill one enemy.
    const shots = forecasts.length > 1 ? playerBullets.slice() : [];
    for (let t = 1; t <= Math.max(HORIZON, flightLimit); t++) {
        for (const future of forecasts) {
            if (future.removed || (!future.aiming && t > HORIZON)) continue;
            if (future.aiming && shots.length) {
                countPendingHits(future, shots, t);
                if (future.hp <= 0) future.aiming = false;
            }
            if (future.aiming && muzzleY - t * PLAYER.SHOT_SPEED <= future.y) {
                future.aiming = false;
                if (future.x >= 0 && future.x <= WIDTH && future.y >= -30) {
                    const priority = Math.abs(future.x - player.x) + t * 0.45
                        - (future.isBoss ? 120 : 0) - (future.hp < future.maxHp ? 34 : 0);
                    if (priority < best) {
                        best = priority;
                        targetX = future.x;
                    }
                }
            }

            future.age++;
            if (future.exitAt != null && future.age >= future.exitAt) {
                future.trajectory = future.exitTrajectory;
            }
            if (future.trajectory) getTrajectory(future.trajectory).update(future);
            if (t <= HORIZON) {
                planner.add(t, future.x, future.y, future.radius + PLAYER.COLLISION_RADIUS + 2);
            }
            future.removed = future.age >= future.modeLifetime || future.y < -120 ||
                future.x < -120 || future.x > WIDTH + 120;
        }
    }
    return targetX;
}

export function updatePlayerAI({ scene, settings }) {
    const { player } = scene;
    planner.reset(player);
    predictBullets(scene);
    const targetX = predictEnemies(scene);
    const move = planner.plan(player, {
        x: targetX ?? WIDTH / 2, y: HEIGHT * .72,
        wx: targetX == null ? .06 : .20, wy: .065
    });
    player.x = check_range(player.x + move.dx, 1, WIDTH);
    player.y = check_range(player.y + move.dy, 1, HEIGHT);
    player.precisionMode = move.focus;
    const keys = player.pilotKeys ??= {};
    keys.mx = move.mx;
    keys.my = move.my;
    keys.focus = move.focus;
    keys.shoot = !settings?.observer;
}
