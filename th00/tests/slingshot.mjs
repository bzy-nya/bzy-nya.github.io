import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BulletField } from '../js/campaign/bullets.js';
import { createEnemy, stepEnemy } from '../js/campaign/enemies.js';
import { STAGE_SCRIPTS } from '../js/campaign/stages.js';
import { eclipseView } from '../js/campaign/slingshot.js';

const cue = JSON.parse(readFileSync(new URL('../assets/music/astral/cues.json', import.meta.url)))
    .find(c => c.id === 'stage5');
const fpb = 3600 / cue.bpm;

function run(section, interrupt = false) {
    const final = section === 'climax';
    const offset = final ? 20 : 12;
    const start = (cue.sections.find(s => s.name === section).startBar - 1) * cue.beatsPerBar;
    const entry = STAGE_SCRIPTS[5].find(([name, bar, beat]) => name === section && bar * cue.beatsPerBar + beat === offset);
    const F = new BulletField(), casters = [], cues = [];
    const ctx = {
        F, framesPerBeat: fpb, anchor: start + offset, d: 1,
        spawn: s => casters.push(createEnemy(s)),
        sfx() {},
        fx(name, { hand }) {
            if (name === 'slingshot') cues.push([hand, Math.floor(ctx.bp * 2) / 2 - start]);
        }
    };
    entry[3](ctx);
    assert.equal(casters.length, 2);
    let turns = 0, heading;
    for (let frame = 0; frame < 60 * fpb; frame++) {
        const t = frame / fpb;
        const bp = ctx.bp = ctx.anchor + t;
        const half = Math.floor(bp * 2);
        ctx.onHalf = half !== ctx.half;
        ctx.half = half;
        F.sync(bp, fpb);
        if (interrupt && t > 9 && casters.length) {
            F.cancelAll();
            casters.length = 0;
        }
        for (const e of casters) if (!e.gone) stepEnemy(e, ctx);
        const lead = F.list[0], pending = lead?.update;
        F.step(ctx);
        if (!pending || !lead.age) continue;
        const centre = eclipseView(section, bp - start);
        assert.equal(centre.weight, 1, 'camera lost the orbit');
        const angle = Math.atan2(lead.y - centre.y, lead.x - centre.x);
        if (heading != null) {
            const da = angle - heading;
            turns += Math.atan2(Math.sin(da), Math.cos(da));
        }
        heading = angle;
        if (!lead.update) {
            assert.equal(lead.hint, null);
            assert.ok(Math.abs(Math.cos(angle - lead.ang)) < .055, 'non-tangential release');
        }
    }
    if (interrupt) return assert.equal(cues.length, 0, 'cancelled volley still flashed');
    const expected = [];
    for (let i = 0; i < (final ? 8 : 5); i++) {
        if (final) expected.push([-1, 34.5 + 4 * i], [1, 35.5 + 4 * i]);
        else expected.push([1, 22 + 4 * i], [-1, 24 + 4 * i]);
    }
    assert.deepEqual(cues, expected);
    assert.ok(final ? turns > 2 * Math.PI : turns > Math.PI / 2 && turns < 2 * Math.PI);
}
run('b');
run('climax');
run('climax', true);
