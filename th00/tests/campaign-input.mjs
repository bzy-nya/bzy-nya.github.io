// From the repository root, run node --experimental-default-type=module th00/tests/campaign-input.mjs
import assert from 'node:assert/strict';
import { astralMenuInput, astralResume } from '../js/campaign/controller.js';
import { CHARS, createPlayer, readInput, updatePlayer } from '../js/campaign/player.js';
import { createControlGuide } from '../js/ui/controlGuide.js';

const player = () => createPlayer(1, 'cirno', 'daiyousei', 300, 600);
const pad = (axes, ...buttons) => ({
    axes, buttons: Array.from({ length: 16 }, (_, index) => ({ pressed: buttons.includes(index) }))
});

{
    const p = player();
    const world = { shots: [] };
    readInput(p, {}, false, false, pad([.15, -.19]));
    updatePlayer(p, world);
    assert.deepEqual([p.x, p.y], [300, 600]);
    readInput(p, {}, false, false, pad([.5, 0], 0, 6));
    updatePlayer(p, world);
    assert.equal(p.x, 300 + CHARS.daiyousei.focusSpeed * .5);
    assert.equal(p.char, 'daiyousei');
    assert.ok(world.shots.length);
    const { x, y } = p;
    readInput(p, {}, false, false, pad([1, 1]));
    updatePlayer(p, world);
    assert.ok(Math.abs(Math.hypot(p.x - x, p.y - y) - CHARS.cirno.speed) < 1e-8);
    const at = p.x;
    readInput(p, {}, false, false, pad([0, 1], 14));
    updatePlayer(p, world);
    assert.equal(p.x, at - CHARS.cirno.speed);
    readInput(p, {}, false, false, { ...pad([1, 1], 0, 6), connected: false });
    updatePlayer(p, world);
    assert.equal(p.x, at - CHARS.cirno.speed);
    assert.ok(!p.input.shoot && !p.focus);
}

{
    const p = player();
    const gamepad = pad([], 1, 2);
    astralResume({ run: { team: {}, players: [p] }, gamepad });
    readInput(p, {}, false, false, gamepad);
    assert.ok(!p.input.bombEdge && p.input.specEdgeDown);
    readInput(p, {}, false, false, pad([]));
    assert.ok(p.input.specEdgeUp);
    readInput(p, {}, false, false, gamepad);
    assert.ok(p.input.bombEdge);
    readInput(p, {}, false, false, gamepad);
    assert.ok(!p.input.bombEdge);
}

{
    const p = player();
    let bombs = 0, burst = 0;
    const world = { shots: [], tryBomb() { bombs++; }, freezeBurst() { burst++; } };
    p.pointer = { x: 510, y: 545, shoot: true, bomb: true, special: true, specialTap: true };
    for (let t = 0; t < 12; t++) {
        readInput(p, {}, false, false);
        updatePlayer(p, world);
    }
    assert.ok(p.x > 300 && p.y < 600 && world.shots.length);
    assert.equal(bombs, 1);
    assert.equal(p.charge, 12);
    p.pointer.special = false;
    readInput(p, {}, false, false);
    updatePlayer(p, world);
    assert.equal(burst, 1);
    p.pointer.specialTap = true;
    readInput(p, { 16: true }, false, false);
    assert.ok(p.input.specEdgeDown && p.input.focus);
    readInput(p, {}, false, false);
    assert.ok(p.input.specEdgeUp);
}

{
    const p1 = createPlayer(1, 'cirno', 'cirno', 300, 600, true);
    const p2 = createPlayer(2, 'daiyousei', 'daiyousei', 300, 600, true);
    const gamepad = pad([1, 0], 1, 2, 6);
    for (const p of [p1, p2]) {
        readInput(p, {}, true, false, gamepad);
        updatePlayer(p, { shots: [] });
        assert.ok(!p.focus && p.input.shoot && !p.input.bombEdge && !p.input.specEdgeDown);
        assert.equal(p.x, 300);
    }
}

{
    const R = { state: 'title', prev: new Uint8Array(256), menu: { team: 0 } };
    const click = (x, y) => astralMenuInput(R, null, { x, y });
    click(448, 556);
    assert.equal(R.state, 'diff');
    assert.ok(R.menu.practice);
    click(15, 520);
    assert.equal(R.state, 'diff');
    click(300, 523);
    assert.equal(R.menu.diff, 2);
    assert.equal(R.state, 'team');
    click(70, 665);
    assert.equal(R.menu.team, 4);
    click(530, 665);
    assert.equal(R.menu.team, 0);
    click(550, 783);
    assert.equal(R.state, 'team', 'The old footer must not have an invisible back button');
    click(550, 46);
    assert.equal(R.state, 'diff');
    R.state = 'play';
    R.run = { phase: 'over', overCursor: 1, players: [], continues: 0 };
    astralMenuInput(R, 38);
    astralMenuInput(R, 90);
    assert.equal(R.run.phase, 'stage');
    assert.equal(R.run.continues, 1);
    R.run.phase = 'ending';
    R.run.endT = 241;
    click(300, 600);
    assert.equal(R.state, 'title');
}

{
    const root = { dataset: {}, classList: { toggle() {} }, querySelectorAll: () => [] };
    const update = createControlGuide(root);
    const game = { campaign: { state: 'music' }, state: {}, settings: { inputMode: 'keyboard' } };
    update(game, true, false);
    const legends = [...root.innerHTML.matchAll(/<g class="legend [^"]*">([\s\S]*?)<\/g>/g)];
    const keys = legends.map(([, group]) =>
        [...group.matchAll(/<text class="key-face"[^>]*>([^<]+)<\/text>/g)].map(match => match[1]));
    assert.deepEqual(keys, [['↑', '↓'], ['Z'], ['Space'], ['←', '→'], ['−', '+'], ['L']]);

    game.campaign.state = 'title';
    const lights = () => root.innerHTML.match(/<rect [^>]+width="10" height="5"[^>]+>/g);
    update(game, true, false);
    const manual = lights();
    assert.equal(manual.length, 3);
    game.settings.autoplay = true;
    update(game, true, false);
    assert.deepEqual(lights(), manual);
    assert.doesNotMatch(root.innerHTML, /亮起的键|AI|●/);
    update(game, true, true);
    assert.equal(lights().length, 6);
    assert.doesNotMatch(root.innerHTML, /亮起的键|AI|●/);
}

console.log('Campaign keyboard, pointer, controller, guide and menu checks passed.');
