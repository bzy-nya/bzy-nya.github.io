// Soundtrack player: decoded mp3 buffers played through WebAudio with
// sample-accurate loop points, plus a monotonic musical clock (bars / beats)
// read from the cue sheet so stage scripts and danmaku stay locked to music.

import { A } from './assets.js';
import { measureAccents, musicPulse } from './rhythm.js';

let ctx = null;
let master = null;
const buffers = new Map();
const accents = new WeakMap();
let cur = null;
let volume = 0.62;

function audio() {
    if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = volume;
        master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
}

export function unlockAudio() {
    audio();
}

export function getAudioContext() {
    return audio();
}

export function cueOf(id) {
    return A.cues[id] || { id, bpm: 150, beatsPerBar: 4, offsetSec: 0, sections: [] };
}

export function hasTrack(id) {
    return Boolean(A.cues[id]?.file);
}

// [destination bar, album bar]. Crossfade just BEFORE each attack so the
// downbeat stays sample-aligned. The album and its Music Room loop stay intact.
export function stageEdit(ac, source, cue) {
    const rate = source.sampleRate;
    const bar = rate * 60 / cue.bpm * cue.beatsPerBar;
    const sample = n => Math.round((n - 1) * bar);
    const mix = ac.createBuffer(source.numberOfChannels, sample(cue.totalBars + 1), rate);
    const fade = Math.round(.032 * rate);
    for (let ch = 0; ch < mix.numberOfChannels; ch++) {
        const from = source.getChannelData(ch), to = mix.getChannelData(ch);
        cue.editBars.forEach(([dest, original], i) => {
            const pos = sample(dest), at = sample(original);
            const end = sample(cue.editBars[i + 1]?.[0] ?? cue.totalBars + 1);
            to.set(from.subarray(at, at + end - pos), pos);
            if (!i) return;
            for (let j = 1; j <= fade; j++) {
                const weight = .5 + .5 * Math.cos(Math.PI * j / fade);
                to[pos - j] += (from[at - j] - to[pos - j]) * weight;
            }
        });
    }
    return mix;
}

export function preloadTrack(id, preview = false) {
    const cue = A.cues[id];
    const key = preview && cue?.editBars ? id + ':album' : id;
    if (buffers.has(key)) {
        const hit = buffers.get(key);
        buffers.delete(key);
        buffers.set(key, hit);
        return hit;
    }
    if (!cue || !cue.file) return Promise.resolve(null);
    const p = fetch(cue.file)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(cue.file))))
        .then((data) => buffers.get(key) === p
            ? new Promise((resolve, reject) => audio().decodeAudioData(data, resolve, reject))
            : null)
        .then(buffer => {
            if (buffer && cue.editBars && !preview) buffer = stageEdit(audio(), buffer, cue);
            if (buffer && id !== 'title' && key === id) accents.set(buffer, measureAccents(buffer, cue));
            return buffer;
        })
        .catch((err) => {
            if (buffers.get(key) === p) buffers.delete(key);
            console.warn('[astral] music unavailable', id, err);
            return null;
        });
    buffers.set(key, p);
    // Keep the title and two recent tracks. Browsing the album shouldn't
    // pin the whole collection of decoded audio in memory.
    if (buffers.size > 3) buffers.delete([...buffers.keys()].find(key => key !== 'title'));
    return p;
}

const spb = (cue) => 60 / (cue.bpm || 150);

// Absolute timeline seconds of a bar/beat position in a track (bars 1-indexed).
export function timeOfBar(id, bar, beat = 0) {
    const cue = cueOf(id);
    return (cue.offsetSec || 0) + (((bar - 1) * (cue.beatsPerBar || 4)) + beat) * spb(cue);
}

export function section(id, name) {
    return cueOf(id).sections?.find((x) => x.name === name) || null;
}

function wrapPos(t) {
    const cue = cur.cue;
    if (cur.preview || !cur.buffer || !cue.loopEndSec) return Math.min(t, cur.buffer ? cur.buffer.duration - 0.01 : t);
    const ls = cue.loopStartSec || 0;
    const le = Math.min(cue.loopEndSec, cur.buffer.duration);
    if (t < le) return t;
    return ls + ((t - ls) % (le - ls));
}

function startSource(fadeIn) {
    const ac = audio();
    const src = ac.createBufferSource();
    src.buffer = cur.buffer;
    const cue = cur.cue;
    if (!cur.preview && cue.loopEndSec && cue.loopEndSec > (cue.loopStartSec || 0)) {
        src.loop = true;
        src.loopStart = cue.loopStartSec || 0;
        src.loopEnd = Math.min(cue.loopEndSec, cur.buffer.duration);
    }
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, ac.currentTime);
    gain.gain.linearRampToValueAtTime(1, ac.currentTime + Math.max(0.01, fadeIn));
    src.connect(gain).connect(master);
    const when = ac.currentTime + 0.03;
    src.start(when, wrapPos(cur.base));
    cur.src = src;
    cur.gain = gain;
    cur.startAt = when;
    cur.silent = false;
}

export async function playTrack(id, { fadeIn = 0.04, fromSec = 0, preview = false, waitForBuffer = false, interrupt = false } = {}) {
    // Hold the battle clock and its exact buffer, even if the interlude
    // evicts it from the cache. Leaving for the title drops both tracks.
    const interrupted = interrupt ? cur : null;
    if (interrupted) pauseTrack();
    stopTrack(preview || cur?.preview ? 0.05 : 0.3);
    const token = {};
    cur = {
        id, cue: cueOf(id), token, buffer: null, src: null, gain: null,
        base: fromSec, startAt: 0, paused: false, silent: true, preview, waitForBuffer, interrupted,
        silentStart: performance.now() / 1000
    };
    const buffer = await preloadTrack(id, preview);
    if (!cur || cur.token !== token) return;
    if (!buffer) {
        cur.failed = true;
        if (cur.waitForBuffer) cur.silentStart = performance.now() / 1000;
        return;
    }
    cur.base = time();
    cur.buffer = buffer;
    if (!cur.paused) startSource(fadeIn);
}

export function stopTrack(fade = 0.3) {
    if (!cur) return;
    const c = cur;
    cur = null;
    if (c.src && ctx) {
        const t = ctx.currentTime;
        try {
            c.gain.gain.cancelScheduledValues(t);
            c.gain.gain.setValueAtTime(Math.max(0.0001, c.gain.gain.value), t);
            c.gain.gain.linearRampToValueAtTime(0.0001, t + fade);
            c.src.stop(t + fade + 0.02);
        } catch (_) { /* already stopped */ }
    }
}

export function pauseTrack() {
    if (!cur || cur.paused) return;
    cur.base = time();
    cur.paused = true;
    if (cur.src) {
        try { cur.src.stop(); } catch (_) { /* noop */ }
        cur.src = null;
    }
}

export function resumeTrack() {
    if (!cur || !cur.paused) return;
    cur.paused = false;
    if (cur.buffer) startSource(0.08);
    else { cur.silent = true; cur.silentStart = performance.now() / 1000; }
}

export function resumeInterruptedTrack() {
    const battle = cur?.interrupted;
    if (!battle) return;
    stopTrack(.08);
    if (!battle.buffer) return playTrack(battle.id, { fromSec: battle.base });
    cur = battle;
    resumeTrack();
}

// Monotonic seconds on the track timeline (loops keep counting forward).
export function time() {
    if (!cur) return 0;
    // Spell practice and Music Room preserve the intro across a slow decode.
    // If practice audio fails, the silent gameplay clock still takes over.
    if (cur.paused || (!cur.buffer && (cur.preview || (cur.waitForBuffer && !cur.failed)))) return cur.base;
    if (cur.silent || !cur.src) return cur.base + (performance.now() / 1000 - cur.silentStart);
    return cur.base + Math.max(0, ctx.currentTime - cur.startAt);
}

export function currentTrackId() {
    return cur ? cur.id : null;
}

export function dynamics(bp) {
    if (!cur?.cue.beatsPerBar) return null;
    return musicPulse(accents.get(cur.buffer), cur.cue, bp);
}

export function playback() {
    if (!cur) return null;
    const elapsed = time();
    return {
        elapsed, position: cur.buffer ? wrapPos(elapsed) : 0, volume, paused: cur.paused,
        duration: Math.min((cur.preview && cur.cue.albumEndSec) || cur.cue.loopEndSec, cur.buffer?.duration ?? Infinity),
        loading: !cur.buffer && !cur.failed, failed: !!cur.failed
    };
}

export function seekTrack(sec) {
    if (!cur?.buffer) return;
    const { paused, duration } = playback();
    pauseTrack();
    cur.base = Math.max(0, Math.min(sec, duration - .05));
    if (!paused) resumeTrack();
}

// Beats elapsed since bar 1 beat 0 (float).
export function beatPosition(seconds = time()) {
    if (!cur) return 0;
    return (seconds - (cur.cue.offsetSec || 0)) / spb(cur.cue);
}

export function fadeOutTrack(sec = 1.5) {
    stopTrack(sec);
}

export function setMusicVolume(v) {
    volume = v;
    if (master) master.gain.value = v;
}
