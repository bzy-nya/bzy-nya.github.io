// From the repository root: node --experimental-default-type=module th00/tests/music-room.mjs
// Exercise the real transport and cue sheet with a controllable WebAudio clock.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { A } from '../js/campaign/assets.js';
import { TH00_ASSET_PATHS } from '../js/core/config.js';
import * as music from '../js/campaign/music.js';
import { enterRoom, leaveRoom, roomInput } from '../js/campaign/music-room.js';

const cues = JSON.parse(readFileSync(new URL('../assets/music/astral/cues.json', import.meta.url), 'utf8'));
for (const cue of cues) A.cues[cue.id] = cue;
const starts = [], requests = [], delays = new Map();
let now = 0, fail;
globalThis.performance = { now: () => now * 1000 };
globalThis.window = { AudioContext: class {
    get currentTime() { return now; }
    createGain() {
        return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} }, connect() {} };
    }
    createBufferSource() {
        return { connect(node) { return node; }, start(t, offset) { starts.push({ id: this.buffer.id, offset }); }, stop() {} };
    }
    decodeAudioData(cue, resolve) { resolve({ id: cue.id, duration: cue.loopEndSec }); }
} };
globalThis.fetch = async file => {
    const cue = cues.find(c => c.file === file);
    requests.push(cue.id);
    if (delays.has(cue.id)) await new Promise(resolve => delays.set(cue.id, resolve));
    return { ok: fail !== cue.id, arrayBuffer: async () => cue };
};
const settle = () => new Promise(resolve => setImmediate(resolve));
const R = {};
const key = code => roomInput(R, code);
const click = (x, y) => roomInput(R, undefined, { x, y });
const wheel = rows => roomInput(R, null, { phase: 'wheel', rows });
const tick = (frames, direction = 0) => {
    for (let i = 0; i < frames; i++) roomInput(R, undefined, undefined, direction);
};
const select = i => {
    if (i < R.room.top) wheel(i - R.room.top);
    if (i >= R.room.top + 13) wheel(i - R.room.top - 12);
    tick(20);
    click(200, 108 + 32 * (i - R.room.scroll));
};
assert.equal(cues.at(-1).id, 'playerScore');
assert.equal(A.cues.playerScore.file, TH00_ASSET_PATHS.music.playerScore);
assert.equal(A.cues.playerScore.title, "Player's Score");

await music.playTrack('title');
now = 152; // The title theme has already looped once.
enterRoom(R);
key();
assert.equal(starts.length, 1);
assert.ok(music.playback().position < A.cues.title.loopEndSec);
key(38);
assert.equal(R.room.cursor, cues.length - 1);
assert.equal(R.room.scroll, 3);
assert.equal(music.currentTrackId(), 'title');
key(40);
assert.equal(R.room.scroll, 0);
key(40);
tick(17, 1);
assert.equal(R.room.cursor, 1);
tick(1, 1);
assert.equal(R.room.cursor, 2);
tick(120, 1);
assert.deepEqual([R.room.cursor, R.room.scroll], [15, 3]);
tick(120, -1);
assert.deepEqual([R.room.cursor, R.room.scroll], [0, 0]);
click(580, 492);
tick(20);
assert.equal(R.room.scroll, 1);
click(580, 108);
tick(20);
assert.equal(R.room.scroll, 0);
assert.equal(starts.length, 1, 'Browsing does not start another track');
wheel(3);
tick(1);
assert.ok(R.room.scroll > 1 && R.room.scroll < 2);
click(200, 108); // Select the row under the pointer during the slide.
await settle();
assert.deepEqual(starts.at(-1), { id: 'stage1', offset: 0 });
key(32);
const drag = (phase, x) => roomInput(R, null, { x, y: 707, phase });
drag('down', 108);
wheel(2);
assert.equal(R.room.top, 1);
drag('move', 486);
assert.equal(music.playback().position, 0, 'Dragging should only preview the position');
drag('up', 300);
now += 10;
assert.equal(music.time(), A.cues.stage1.loopEndSec / 2);
assert.ok(music.playback().paused);
click(300, 753);
click(452, 753);
key(187);
assert.equal(music.playback().volume, .05);

click(504, 707);
key();
await settle();
assert.equal(requests.at(-1), 'boss1');
now += .2;
key();
await settle();
assert.equal(music.currentTrackId(), 'boss1');
assert.equal(R.room.cursor, 2);
key(76);
const beforeRepeat = starts.length;
now += A.cues.boss1.loopEndSec + .1;
key();
await settle();
assert.equal(starts.length, beforeRepeat + 1);
assert.deepEqual(starts.at(-1), { id: 'boss1', offset: 0 });

for (let i = 0; i < cues.length; i++) {
    select(i);
    await settle();
    assert.equal(starts.at(-1).id, cues[i].id);
}
assert.equal(music.currentTrackId(), 'playerScore');
assert.equal(music.playback().duration, A.cues.playerScore.loopEndSec);
key(76); // Switch back to sequential playback at the last track.
now += A.cues.playerScore.loopEndSec + .1;
key();
await settle();
assert.equal(music.currentTrackId(), 'title');
assert.deepEqual([R.room.cursor, R.room.scroll], [0, 0]);

// If the listener is browsing elsewhere, the player should advance without
// pulling the window back to the playing track.
wheel(3);
tick(20);
now += A.cues.title.loopEndSec + .1;
key();
await settle();
assert.equal(music.currentTrackId(), 'stage1');
assert.deepEqual([R.room.cursor, R.room.scroll], [3, 3]);

// Resolve out of order. Loading time must not consume the intro or revive a stale track.
delays.set('stage3', null);
delays.set('stage4', null);
select(5);
select(7);
now += 5;
assert.equal(music.time(), 0);
key(32);
delays.get('stage4')();
await settle();
assert.ok(music.playback().paused);
key(32);
delays.get('stage3')();
await settle();
assert.deepEqual(starts.at(-1), { id: 'stage4', offset: 0 });

const warn = console.warn;
try {
    fail = 'boss5';
    console.warn = (message, id) => assert.equal(id, fail);
    select(10);
    await settle();
    assert.ok(music.playback().failed);
    fail = null;
    key(32);
    await settle();
    assert.equal(starts.at(-1).id, 'boss5');

    delays.set('boss3', null);
    select(6);
    assert.equal(click(505, 38), 'back');
    leaveRoom(R);
    delays.get('boss3')();
    await settle();
    assert.equal(starts.at(-1).id, 'title');
    assert.equal(requests.filter(id => id === 'title').length, 1);

    fail = 'boss4';
    await music.playTrack('boss4');
    now += 6;
    assert.equal(music.time(), 6, 'The silent gameplay clock must still advance');

    // Spell practice preserves the full intro even on a cold cache, but
    // still loops like gameplay and can resume in the middle of a loop.
    fail = null;
    delays.set('boss6', null);
    const loading = music.playTrack('boss6', { waitForBuffer: true });
    now += 3;
    assert.equal(music.time(), 0);
    delays.get('boss6')();
    await loading;
    assert.deepEqual(starts.at(-1), { id: 'boss6', offset: 0 });
    now += A.cues.boss6.loopEndSec + 2;
    music.pauseTrack();
    const resumeAt = music.playback().position;
    const beat = music.beatPosition();
    assert.ok(resumeAt < A.cues.boss6.loopEndSec);
    now += 8;
    music.resumeTrack();
    assert.equal(music.beatPosition(), beat);
    assert.deepEqual(starts.at(-1), { id: 'boss6', offset: resumeAt });

    fail = 'boss4';
    await music.playTrack('boss4', { waitForBuffer: true });
    now += 1;
    assert.equal(music.time(), 1, 'A failed spell track must not stall the fight');
} finally {
    console.warn = warn;
}

// Game Over owns the transport until Continue, including while paused.
// The stage clock counts full loops and the source resumes at its wrapped offset.
for (const id of ['stage2', 'boss2']) {
    await music.playTrack(id);
    now += A.cues[id].loopEndSec + 2.5;
    const saved = music.playback();
    await music.playTrack('playerScore', { interrupt: true, waitForBuffer: true });
    assert.deepEqual(starts.at(-1), { id: 'playerScore', offset: 0 });
    assert.equal(music.dynamics(1), null, 'The unmetered Game Over cue has no scene accents');
    now += A.cues.playerScore.loopEndSec + 1;
    assert.ok(Math.abs(music.playback().position - .97) < .001);
    music.pauseTrack();
    now += 10;
    music.resumeTrack();
    assert.equal(starts.at(-1).id, 'playerScore');
    music.resumeInterruptedTrack();
    assert.deepEqual(starts.at(-1), { id, offset: saved.position });
    assert.equal(music.time(), saved.elapsed);
}

// A quick Continue before the Game Over MP3 decodes must win the race.
await music.preloadTrack('stage1');
await music.preloadTrack('boss1');
delays.set('playerScore', null);
const pending = music.playTrack('playerScore', { interrupt: true, waitForBuffer: true });
music.resumeInterruptedTrack();
delays.get('playerScore')();
await pending;
delays.delete('playerScore');
assert.equal(music.currentTrackId(), 'boss2');
assert.equal(starts.at(-1).id, 'boss2');

await music.playTrack('playerScore', { interrupt: true, waitForBuffer: true });
await music.playTrack('title');
music.resumeInterruptedTrack();
assert.equal(music.currentTrackId(), 'title');
// At 168 BPM, a 700 Hz test buffer has exactly 1000 samples per bar.
// Mark each channel separately to catch a shifted splice or a shared buffer.
const context = {
    createBuffer(numberOfChannels, length, sampleRate) {
        const data = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
        return { numberOfChannels, length, sampleRate, getChannelData: ch => data[ch] };
    }
};
const album = context.createBuffer(2, 124000, 700);
for (let ch = 0; ch < 2; ch++) {
    for (let i = 0; i < 124; i++) album.getChannelData(ch).fill(i + 1 + ch * 128, i * 1000, (i + 1) * 1000);
}
const edit = music.stageEdit(context, album, A.cues.stage6);
assert.equal(edit.length, 76000);
for (const [bar, original] of [[48, 48], [49, 109], [56, 116], [57, 57], [68, 68], [69, 117], [76, 124]]) {
    for (let ch = 0; ch < 2; ch++) {
        const start = (bar - 1) * 1000;
        assert.equal(edit.getChannelData(ch)[start], original + ch * 128);
        assert.equal(album.getChannelData(ch)[start], bar + ch * 128);
    }
}
console.log('Music Room passed: ' + cues.length + ' tracks, controls, looping, load races, retry, gameplay clock and stage VI edit');
