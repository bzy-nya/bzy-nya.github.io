// From the repository root: node --experimental-default-type=module th00/tests/spell-cards.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { astralMenuInput, PRACTICE_LABELS } from '../js/campaign/controller.js';
import { CARD_PAGES, cardInput, selectedCard } from '../js/campaign/spell-cards.js';
import { BOSSES } from '../js/campaign/stages.js';
import { STAGE_INFO } from '../js/campaign/story.js';

const cues = JSON.parse(readFileSync(new URL('../assets/music/astral/cues.json', import.meta.url)));
const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI'];
assert.equal(PRACTICE_LABELS.length, 6);
assert.equal(PRACTICE_LABELS[5], 'Finale　天球星殿');
assert.deepEqual(CARD_PAGES.map(page => page.length), [3, 3, 3, 4, 4, 5]);
let number = 0;
for (const [i, page] of CARD_PAGES.entries()) {
    const info = STAGE_INFO[i + 1];
    assert.equal(info.label, 'Stage ' + numerals[i]);
    if (i < 5) assert.equal(PRACTICE_LABELS[i], `${info.label}　${info.title}`);
    const boss = BOSSES[info.bossId];
    const spells = [...boss.midboss, ...boss.phases].filter(p => p.kind === 'spell');
    assert.equal(page.length, spells.length);
    for (const [index, card] of page.entries()) {
        assert.equal(card.number, ++number);
        assert.equal(card.stageN, i + 1);
        assert.equal(card.phase, spells[index], 'Practice must use the live campaign phase');
        assert.equal(card.mid, boss.midboss.includes(card.phase));
        assert.equal(card.trackId, card.mid ? info.stage : info.boss);
        const track = cues.find(c => c.id === card.trackId);
        assert.ok(track.sections.some(s => s.name === card.section), card.phase.name);
        if (card.mid) assert.equal(card.section, 'midboss');
    }
}

// Navigate via the same key codes emitted by the keyboard and gamepad.
// Stop at the card list, before a battle would initialise WebGL.
const menu = { cursor: 0, stage: 0, cardIndex: 0, practice: false, spells: false, diff: 1, team: 0, t: 0 };
const R = { state: 'title', prev: new Uint8Array(256), menu, history: {} };
const key = code => astralMenuInput(R, code);
const up = 38, down = 40, left = 37, right = 39, z = 90, enter = 13, esc = 27, x = 88;
key(down);
key(down);
assert.equal(menu.cursor, 2);
key(z);
assert.equal(R.state, 'diff');
assert.ok(menu.spells);
key(down);
key(enter);
assert.equal(R.state, 'team');
key(left);
key(z);
assert.equal(R.state, 'spellsel');
assert.deepEqual([menu.diff, menu.team], [2, 4]);

for (const [stage, page] of CARD_PAGES.entries()) {
    if (stage) key(right);
    assert.deepEqual([menu.stage, menu.cardIndex], [stage, 0]);
    for (const [index, card] of page.entries()) {
        if (index) key(down);
        assert.equal(selectedCard(menu), card);
        assert.equal(cardInput(menu, { ok: true }), 'start');
    }
    key(up);
    assert.equal(menu.cardIndex, page.length - 2);
}
// A transition from a five-card page must not leave the cursor out of bounds.
key(down);
key(left);
assert.deepEqual([menu.stage, menu.cardIndex], [4, 0]);

// Pointer tabs switch pages. Selecting a row launches that exact phase.
astralMenuInput(R, null, { x: 525, y: 108 });
assert.deepEqual([menu.stage, menu.cardIndex], [5, 0]);
assert.equal(cardInput(menu, {}, { x: 300, y: 640 }), 'start');
assert.equal(selectedCard(menu).number, 22);
astralMenuInput(R, null, { x: 75, y: 108 });
assert.deepEqual([menu.stage, menu.cardIndex], [0, 0]);
assert.equal(cardInput(menu, {}, { x: 300, y: 640 }), undefined);
key(up);
assert.equal(selectedCard(menu).number, 3);
key(down);
assert.equal(selectedCard(menu).number, 1);
key(esc);
assert.equal(R.state, 'team');
key(x);
assert.equal(R.state, 'diff');
key(esc);
assert.equal(R.state, 'title');

// Selecting ordinary stage practice after backing out clears the spell mode.
astralMenuInput(R, null, { x: 448, y: 556 });
assert.equal(R.state, 'diff');
assert.ok(menu.practice && !menu.spells);
console.log('Spell Cards passed: six stage labels, 22 campaign spells, track sections and menu navigation.');
