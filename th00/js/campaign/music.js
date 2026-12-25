// Soundtrack player: decoded mp3 buffers played through WebAudio with
// sample-accurate loop points, plus a monotonic musical clock (bars / beats)
// read from the cue sheet so stage scripts and danmaku stay locked to music.

import { A } from './assets.js';

let ctx = null;
let master = null;
const buffers = new Map();
// cur: { id, cue, token, buffer, src, gain, base, startAt, paused, silent, silentStart }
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

export function preloadTrack(id) {
    if (buffers.has(id)) return buffers.get(id);
    const cue = A.cues[id];
    if (!cue || !cue.file) return Promise.resolve(null);
    const p = fetch(cue.file)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(cue.file))))
        .then((data) => new Promise((resolve, reject) => audio().decodeAudioData(data, resolve, reject)))
        .catch((err) => {
            console.warn('[astral] music unavailable', id, err);
            return null;
        });
    buffers.set(id, p);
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
    if (!cur.buffer || !cue.loopEndSec) return Math.min(t, cur.buffer ? cur.buffer.duration - 0.01 : t);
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
    if (cue.loopEndSec && cue.loopEndSec > (cue.loopStartSec || 0)) {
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

export async function playTrack(id, { fadeIn = 0.04, fromSec = 0 } = {}) {
    stopTrack(0.3);
    const token = {};
    cur = {
        id, cue: cueOf(id), token, buffer: null, src: null, gain: null,
        base: fromSec, startAt: 0, paused: false, silent: true,
        silentStart: performance.now() / 1000
    };
    const buffer = await preloadTrack(id);
    if (!cur || cur.token !== token || !buffer) return;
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

// Monotonic seconds on the track timeline (loops keep counting forward).
export function time() {
    if (!cur) return 0;
    if (cur.paused) return cur.base;
    if (cur.silent || !cur.src) return cur.base + (performance.now() / 1000 - cur.silentStart);
    return cur.base + Math.max(0, ctx.currentTime - cur.startAt);
}

export function currentTrackId() {
    return cur ? cur.id : null;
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
