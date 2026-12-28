// Try one exact input now, then progressively longer runs between turns.
// Only commit the first input. Replan every tick as new volleys appear.
const TURNS = [1, 4, 8, 12, 17, 22];
const LAST_TURN = TURNS.at(-1);
export const HORIZON = LAST_TURN + 10;
const BEST_ROUTES = 6;
const MARGIN = 16;
const CELL = 48;

function directions(fast, slow) {
    const moves = [{ mx: 0, my: 0, dx: 0, dy: 0, focus: true }];
    for (const focus of [true, false]) {
        for (let mx = -1; mx <= 1; mx++) for (let my = -1; my <= 1; my++) {
            if (!mx && !my) continue;
            const step = (focus ? slow : fast) * (mx && my ? Math.SQRT1_2 : 1);
            moves.push({ mx, my, dx: mx * step, dy: my * step, focus });
        }
    }
    return moves;
}

// Reuse local, time-indexed buckets. Even in a dense spell, each trial
// position only needs the projectiles that can reach its cell that tick.
export function createPlanner(fast, slow, left, top, right, bottom) {
    const moves = directions(fast, slow);
    const reach = Math.ceil(fast * LAST_TURN) + 1;
    const n = Math.ceil(2 * reach / CELL);
    const cells = Array.from({ length: n * n * (HORIZON + 1) }, () => []);
    const used = [];
    let ox, oy;

    function reset(player) {
        ox = player.x - reach;
        oy = player.y - reach;
        for (const list of used) list.length = 0;
        used.length = 0;
    }

    function add(t, x, y, radius) {
        const r = radius + MARGIN;
        const max = fast * Math.min(t, LAST_TURN) + r;
        x -= ox;
        y -= oy;
        if ((x - reach) ** 2 + (y - reach) ** 2 > max * max) return;
        const x0 = Math.max(0, Math.floor((x - r) / CELL));
        const x1 = Math.min(n - 1, Math.floor((x + r) / CELL));
        const y0 = Math.max(0, Math.floor((y - r) / CELL));
        const y1 = Math.min(n - 1, Math.floor((y + r) / CELL));
        for (let row = y0; row <= y1; row++) for (let col = x0; col <= x1; col++) {
            const list = cells[(t * n + row) * n + col];
            if (!list.length) used.push(list);
            list.push(x + ox, y + oy, radius);
        }
    }

    function danger(t, x, y) {
        const list = cells[(t * n + Math.floor((y - oy) / CELL)) * n + Math.floor((x - ox) / CELL)];
        let gap = MARGIN;
        for (let i = 0; i < list.length; i += 3) {
            const d2 = (x - list[i]) ** 2 + (y - list[i + 1]) ** 2;
            const r = list[i + 2];
            if (d2 <= r * r) return Infinity;
            if (d2 < (r + gap) ** 2) gap = Math.sqrt(d2) - r;
        }
        // Spend clearance reluctantly, but still fit through narrow openings.
        return (MARGIN - gap) ** 2 * .013 + Math.max(0, 4 - gap) ** 2 * 1.8;
    }

    function plan(player, goal) {
        const horizon = used.length ? LAST_TURN : 1;
        let routes = [{ x: player.x, y: player.y, cost: 0 }];
        let start = 1;
        for (const end of TURNS) {
            const choices = [];
            let fallback, latest = 0;
            for (const route of routes) for (const move of moves) {
                let { x, y, cost } = route;
                const first = route.first || move;
                for (let t = start; t <= end; t++) {
                    x = Math.max(left, Math.min(right, x + move.dx));
                    y = Math.max(top, Math.min(bottom, y + move.dy));
                    const risk = danger(t, x, y);
                    if (risk === Infinity) {
                        // When boxed in, prefer the last collision-free prefix.
                        if (t > latest || (t === latest && cost < fallback.cost)) {
                            latest = t;
                            fallback = { first, cost };
                        }
                        cost = Infinity;
                        break;
                    }
                    const edge = Math.min(x - left, right - x, y - top, bottom - y);
                    cost += risk + Math.max(0, 20 - edge) * .05;
                }
                if (!Number.isFinite(cost)) continue;
                // Fleeing straight down can appear safe right until the
                // screen ends. Prefer exits with room to stop after the turn.
                if (end === LAST_TURN) {
                    for (let t = end + 1; t <= HORIZON; t++) {
                        cost += Math.min(7, danger(t, x, y));
                    }
                }
                cost += Math.abs(x - goal.x) * goal.wx + Math.abs(y - goal.y) * goal.wy;
                if (move !== moves[0]) cost += move.focus ? .06 : .26;
                if (start === 1 && goal.inputCost) cost += goal.inputCost(move);
                choices.push({ x, y, first, cost });
            }
            if (!choices.length) return fallback.first;
            choices.sort((a, b) => a.cost - b.cost);
            if (end === horizon) return choices[0].first;
            // Keep exits on both sides of a wall. Tiny variations on the same
            // path otherwise push out all the more distant exits.
            routes = [];
            const spacing = end === 1 ? slow : 13;
            for (const c of choices) {
                if (routes.some(r => (r.x - c.x) ** 2 + (r.y - c.y) ** 2 < spacing ** 2)) continue;
                routes.push(c);
                if (routes.length === BEST_ROUTES) break;
            }
            // A wall's opening may still be beyond the cheap routes. Keep
            // one escape in each direction until the wave has passed.
            for (const axis of ['x', 'y']) for (const sign of [-1, 1]) {
                let escape = choices[0];
                for (const c of choices) {
                    if (c.cost - escape.cost < sign * 2 * (c[axis] - escape[axis])) escape = c;
                }
                if (!routes.includes(escape)) routes.push(escape);
            }
            start = end + 1;
        }
    }
    return { reset, add, plan, get empty() { return !used.length; } };
}
