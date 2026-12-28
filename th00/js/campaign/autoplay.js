import { W, H } from './bullets.js';
import { POC_Y } from './items.js';
import { inPlane } from './enemies.js';
import { CHARS, HITBOX } from './player.js';
import { createPlanner, HORIZON } from '../systems/route.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const pilots = new WeakMap();

// Observe current velocity. Never invoke a pattern callback speculatively:
// it can split bullets, consume random numbers or enqueue the next volley.
function predict(run, p, planner, speed) {
    planner.reset(p);
    if (p.invuln > HORIZON) return;
    for (const b of run.F.list) {
        if (b.dead || b.frozen || b.delay >= HORIZON) continue;
        const r = HITBOX + b.r;
        const driftX = b.update && !b.spd ? b.driftX : 0;
        const driftY = b.update && !b.spd ? b.driftY : 0;
        const vmax = Math.abs(b.spd) + Math.abs(b.accel) * HORIZON + Math.max(Math.abs(driftX), Math.abs(driftY));
        const reach = r + 16 + HORIZON * (speed + vmax);
        if (Math.abs(b.x - p.x) > reach || Math.abs(b.y - p.y) > reach) continue;
        let { x, y, spd } = b;
        let dx = Math.cos(b.ang), dy = Math.sin(b.ang);
        const cos = Math.cos(b.angVel), sin = Math.sin(b.angVel);
        let live = Math.max(p.invuln, b.delay + b.grace);
        if (!b.age && !b.delay && b.warmup < 17 && (p.x - x) ** 2 + (p.y - y) ** 2 < (52 - speed + b.r) ** 2) {
            live = Math.max(live, b.delay + 17 - b.warmup);
        }
        for (let t = b.delay + 1; t <= HORIZON; t++) {
            spd = clamp(spd + b.accel, b.minSpd, b.maxSpd);
            if (b.angVel) {
                const oldX = dx;
                dx = dx * cos - dy * sin;
                dy = dy * cos + oldX * sin;
            }
            x += dx * spd + driftX;
            y += dy * spd + driftY;
            if (t >= live) planner.add(t, x, y, r);
        }
    }
    for (const e of run.enemies) {
        if (e.dead || e.gone || !inPlane(e)) continue;
        for (let t = Math.max(p.invuln, 1); t <= HORIZON; t++) {
            planner.add(t, e.x + t * e.vx, e.y + t * e.vy, HITBOX + e.r * .6 * (e.depthScale ?? 1));
        }
    }
}

function aim(run, p, memory) {
    const side = p.coop ? (p.slot === 1 ? -1 : 1) : 0;
    const goal = { x: W / 2 + side * 115, y: 596 + side * 30, wx: .025, wy: .036 };
    const b = run.boss || run.midboss;
    if (b && !b.done && !b.leaving) {
        const m = b.mv;
        const flight = Math.max(0, p.y - b.y - 36) / 15;
        const x = m ? m.x1 + (m.x0 - m.x1) * Math.max(0, 1 - (m.t + flight) / m.d) ** 3 : b.x;
        goal.x = x + side * 9;
        goal.wx = .144;
        goal.boss = b.phase && !b.gap;
        memory.target = b;
        return goal;
    }
    let best = Infinity, target;
    for (const e of run.enemies) {
        if (e.dead || e.gone || e.leaving || !inPlane(e) || e.y > p.y - 32) continue;
        const flight = clamp((p.y - e.y - 32) / Math.max(8, 15 + e.vy), 0, 38);
        const x = e.x + e.vx * flight;
        if (x < -20 || x > W + 20) continue;
        const cost = Math.abs(p.x - x) + Math.max(0, e.invuln - flight) * 4
            + (e.y < -10 ? 48 : 0) - (e === memory.target ? 45 : 0)
            - (e.charge ? 55 : 0) - (e.kind === 'bigFairy' ? 45 : 0)
            - side * (x - W / 2) * .44;
        if (cost < best) {
            best = cost;
            target = e;
            goal.x = clamp(x, 32, W - 32);
            goal.wx = .112;
        }
    }
    memory.target = target;
    return goal;
}

// Separate the collection trip from the return. The collection line flags
// every item at once, so only one pilot needs to leave the firing lane.
function collect(run, p, memory, goal) {
    let count = 0, best = Infinity, item;
    for (const it of run.items.list) {
        if (it.auto || it.magnet || it.kind === 'star') continue;
        count++;
        const rare = it.kind !== 'point' && it.kind !== 'power';
        const valuable = rare || (it.kind === 'power' && p.power < 4);
        const dx = Math.abs(it.x - p.x), dy = it.y - p.y;
        const dist = Math.hypot(dx, dy);
        const detour = Math.abs(it.x - goal.x);
        if ((dy > 170 && !rare) || (it.y > 728 && dx > 65 + 2.2 * (H - it.y))) continue;
        const cost = dist + detour * (goal.boss ? 1 : .24) - (rare ? 220 : valuable ? 46 : 0)
            - (it === memory.item ? 32 : 0) - (it.y > 585 ? 40 : 0);
        if (cost < best) {
            item = it;
            best = cost;
        }
    }

    if (p.y < POC_Y || !count || goal.boss || run.stageFrame > memory.until) memory.sweep = false;
    const runner = !p.coop || p.slot === 2 || !run.players[1].alive;
    if (runner && !goal.boss && !memory.sweep && p.y > 430 && count >= 5 &&
        run.stageFrame > memory.next && (p.invuln > 80 || run.F.list.length < 85)) {
        memory.sweep = true;
        memory.until = run.stageFrame + 118;
        memory.next = run.stageFrame + 245;
    }
    memory.item = null;
    if (memory.sweep) {
        goal.y = POC_Y - 10;
        goal.wy = .145;
        goal.wx = .056;
    } else if (item && best < (goal.boss ? 83 : memory.target ? 172 : 390)) {
        memory.item = item;
        const dt = clamp(Math.hypot(item.x - p.x, item.y - p.y) / 6, 1, 26);
        goal.x = clamp(item.x + item.vx * Math.min(dt, 16), 32, W - 32);
        goal.y = clamp(item.y + item.vy * dt, 285, H - 55);
        goal.wx = goal.wy = .094;
    } else if (p.y < 395) {
        goal.wy = .12;
    }
}

export function autoplay(run, p) {
    if (run.dialogue || run.phase === 'clear') return { mx: 0, my: 0, focus: p.focus };
    const speed = CHARS[p.fast].speed;
    let memory = pilots.get(p);
    if (!memory || memory.frame + 1 !== run.stageFrame) {
        const planner = createPlanner(speed, CHARS[p.slow].focusSpeed, 14, 34, W - 14, H - 26);
        memory = { planner, next: 0, sweep: false, until: 0, swapped: -Infinity, mx: 0, my: 0 };
        pilots.set(p, memory);
    }
    memory.frame = run.stageFrame;
    const goal = aim(run, p, memory);
    collect(run, p, memory, goal);
    const { planner } = memory;
    predict(run, p, planner, speed);
    const dx = goal.x - p.x, dy = goal.y - p.y;
    const distance = Math.max(Math.abs(dx), Math.abs(dy) * (goal.boss ? .32 : 1));
    // A crossing fairy can outrun focused movement. Stay fast until the
    // predicted intercept is within the main shot's hit width.
    const tracking = !memory.item && !memory.sweep && Math.abs(memory.target?.vx) >= CHARS[p.slow].focusSpeed;
    const focus = distance < (p.focus ? 65 : 32) && (!tracking || Math.abs(dx) < (p.focus ? 15 : 5));
    const hold = run.stageFrame - memory.swapped < 10;
    let input;
    if (planner.empty) {
        // Empty lane: centre the main shot, then use focus to pull drops in.
        input = {
            mx: Math.abs(dx) > (focus ? 3 : 6) ? Math.sign(dx) : 0,
            my: Math.abs(dy) > 6 ? Math.sign(dy) : 0,
            focus: hold ? p.focus : focus
        };
    } else {
        // Prefer continuing a move to chasing sub-pixel changes in aim.
        // Safety still wins, including a fast escape during a focus hold.
        goal.inputCost = move => {
            let cost = move.focus === focus ? 0 : 1.6;
            if (move.focus !== p.focus) cost += hold ? 12 : 1.2;
            if (move.mx * memory.mx < 0 || move.my * memory.my < 0) cost += 2.8;
            return cost;
        };
        input = planner.plan(p, goal);
    }
    if (input.focus !== p.focus) memory.swapped = run.stageFrame;
    memory.mx = input.mx;
    memory.my = input.my;
    return input;
}
