// From the repository root: node --experimental-default-type=module th00/tests/spell-cards.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { astralMenuInput, PRACTICE_LABELS } from '../js/campaign/controller.js';
import { CARD_PAGES, resultInput, selectedCard, tickCards } from '../js/campaign/spell-cards.js';
import { BOSSES } from '../js/campaign/stages.js';
import { STAGE_INFO } from '../js/campaign/story.js';

const cues = JSON.parse(readFileSync(new URL('../assets/music/astral/cues.json', import.meta.url)));
const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI'];
assert.equal(PRACTICE_LABELS.length, 6);
assert.equal(PRACTICE_LABELS[5], 'Finale　天球星殿');
assert.deepEqual(CARD_PAGES.map(page => page.length), [12, 12, 12, 16, 16, 20]);
const records = new Set();
let number = 0;
for (const [i, page] of CARD_PAGES.entries()) {
    const info = STAGE_INFO[i + 1];
    assert.equal(info.label, 'Chapter ' + numerals[i]);
    if (i < 5) assert.equal(PRACTICE_LABELS[i], `${info.label}　${info.title}`);
    const boss = BOSSES[info.bossId];
    const spells = [...boss.midboss, ...boss.phases].filter(p => p.kind === 'spell');
    assert.equal(page.length, spells.length * 4);
    for (const [index, card] of page.entries()) {
        assert.equal(card.number, ++number);
        assert.equal(card.stageN, i + 1);
        assert.equal(card.difficulty, index % 4);
        records.add(card.id + ':' + card.difficulty);
        assert.equal(card.phase, spells[Math.floor(index / 4)], 'Practice must use the live campaign phase');
        assert.equal(card.mid, boss.midboss.includes(card.phase));
        assert.equal(card.trackId, info.boss, card.phase.name);
        assert.ok(cues.find(c => c.id === card.trackId)?.file, card.phase.name);
    }
}

assert.equal(records.size, 88);

// Go as far as the team screen. Confirming a team starts a WebGL battle.
const menu = {
    cursor: 0, stage: 3, practice: false, spells: false, diff: 1, team: 0, t: 0,
    cardStage: 0, cardIndex: 0, cardTop: 0, cardScroll: 0, cardHeld: 0
};
const R = { state: 'title', prev: new Uint8Array(256), menu, history: {} };
const key = code => astralMenuInput(R, code);
const click = (x, y) => astralMenuInput(R, null, { x, y });
const ticks = (n, direction = 0) => {
    for (let i = 0; i < n; i++) tickCards(menu, direction);
};
const up = 38, down = 40, left = 37, right = 39, z = 90, enter = 13, esc = 27, x = 88;
key(down);
key(down);
key(z);
assert.equal(R.state, 'spellsel');
assert.ok(menu.spells && menu.practice);
for (const [stage, page] of CARD_PAGES.entries()) {
    if (stage) key(right);
    assert.deepEqual([menu.cardStage, menu.cardIndex, menu.cardTop, menu.cardScroll], [stage, 0, 0, 0]);
    for (const [index, card] of page.entries()) {
        if (index) key(down);
        assert.equal(selectedCard(menu), card);
        assert.ok(menu.cardTop <= index && index < menu.cardTop + 9);
        key(enter);
        assert.equal(R.state, 'team');
        key(index % 2 ? esc : x);
        assert.equal(R.state, 'spellsel');
        assert.equal(selectedCard(menu), card);
        assert.equal(menu.cardScroll, menu.cardTop);
    }
}
assert.deepEqual([menu.diff, menu.stage], [1, 3], 'Regular practice keeps its previous selection');
key(left);
assert.deepEqual([menu.cardStage, menu.cardIndex, menu.cardScroll], [4, 0, 0]);
click(525, 105);
assert.deepEqual([menu.cardStage, menu.cardIndex], [5, 0]);

// A short tap, the first repeat, smooth scrolling, release and end stops.
key(down);
ticks(17, 1);
assert.equal(menu.cardIndex, 1);
ticks(1, 1);
assert.equal(menu.cardIndex, 2);
ticks(25, 1);
assert.equal(menu.cardIndex, 7);
assert.ok(menu.cardScroll > 0 && menu.cardScroll < menu.cardTop);
ticks(25);
assert.deepEqual([menu.cardIndex, menu.cardScroll], [7, 1]);
ticks(140, 1);
assert.deepEqual([menu.cardIndex, menu.cardScroll], [19, 11]);
ticks(1);
key(up);
ticks(155, -1);
assert.deepEqual([menu.cardIndex, menu.cardScroll], [0, 0]);
ticks(1);
key(up);
assert.equal(selectedCard(menu).number, 88);
assert.equal(menu.cardScroll, 11);
key(down);
assert.equal(selectedCard(menu).number, 69);
assert.equal(menu.cardScroll, 0);

// Hit tests use the visible row, even while the wheel animation is in flight.
astralMenuInput(R, null, { phase: 'wheel', rows: 3 });
ticks(1);
assert.equal(menu.cardTop, 3);
click(300, 319);
assert.equal(R.state, 'team');
assert.equal(menu.cardIndex, 1);
key(left);
assert.equal(menu.team, 4);
key(esc);
assert.equal(menu.cardScroll, 1);
click(580, 687);
ticks(20);
assert.equal(menu.cardScroll, 2);
click(580, 319);
ticks(20);
assert.equal(menu.cardScroll, 1);
click(300, 687);
assert.equal(selectedCard(menu).number, 78);
assert.equal(R.state, 'team');
key(esc);
key(esc);
assert.equal(R.state, 'title');
click(448, 613);
assert.equal(R.state, 'spellsel');
assert.equal(selectedCard(menu).number, 78);
key(x);

const run = { cardResult: { cursor: 0 } };
assert.equal(resultInput(run, { ok: true }), 'retry');
assert.equal(resultInput(run, { left: true }), 'select');
assert.equal(resultInput(run, { ok: true }), 'back');

// The other two modes retain the normal difficulty and team screens.
for (const practice of [true, false]) {
    click(448, practice ? 556 : 505);
    assert.equal(R.state, 'diff');
    assert.equal(menu.practice, practice);
    assert.equal(menu.spells, false);
    key(z);
    assert.equal(R.state, 'team');
    key(esc);
    assert.equal(R.state, 'diff');
    key(x);
    assert.equal(R.state, 'title');
}
console.log('Spell Cards passed: 88 ranked entries, boss themes, scroll, selection and back navigation.');
