import assert from 'node:assert/strict';
import { DIALOGUE } from '../js/campaign/story.js';
import { dialogueLines } from '../js/campaign/typography.js';

// Approximate the full-width 21px body with letter spacing, including a
// conservative fallback advance when the local font is unavailable.
const g = { measureText: s => ({ width: s.length * 22 }) };
const wrap = text => dialogueLines(g, text, 514);
for (const route of Object.values(DIALOGUE).flatMap(stage => Object.values(stage))) {
    for (const { text } of [...route.pre, ...route.post]) {
        const lines = wrap(text);
        assert.equal(lines.join(''), text);
        assert.ok(lines.length <= 2, text);
        for (const line of lines) assert.ok(g.measureText(line).width <= 514, line);
        if (lines.length > 1) {
            assert.doesNotMatch(lines[0], /[“「『（]$/);
            assert.doesNotMatch(lines[1], /^[。，！？：、…—”」』）]/);
        }
    }
}
assert.deepEqual(wrap('千年来星辰一直走调。我想让它们停在最完美的和弦上。'),
    ['千年来星辰一直走调。', '我想让它们停在最完美的和弦上。']);
