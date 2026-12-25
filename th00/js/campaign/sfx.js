// Low-latency sound effects through WebAudio (many overlapping shots).

import { getAudioContext } from './music.js';

const FILES = {
    tan: 'assets/sounds/tan_01.wav',
    tan2: 'assets/sounds/tan_02.wav',
    graze: 'assets/sounds/se_graze.wav',
    damage: 'assets/sounds/damage00.wav',
    enemyDie: 'assets/sounds/blowup.wav',
    playerDie: 'assets/sounds/Touhou_Death_Sound.ogg',
    pause: 'assets/sounds/touhou-pause-sfx.mp3'
};

const VOL = { tan: 0.16, tan2: 0.18, graze: 0.22, damage: 0.1, enemyDie: 0.2, playerDie: 0.35, pause: 0.3, item: 0.12, spell: 0.3, freeze: 0.25, warp: 0.22, extend: 0.3, cancel: 0.2, select: 0.2, ok: 0.25 };
const MIN_GAP = { tan: 3, tan2: 4, graze: 3, damage: 3, enemyDie: 2, item: 2, cancel: 6 };

const buf = {};
const last = {};
let out = null;
let loading = null;

export function loadSfx() {
    if (loading) return loading;
    const ac = getAudioContext();
    out = ac.createGain();
    out.gain.value = 0.9;
    out.connect(ac.destination);
    loading = Promise.all(Object.entries(FILES).map(async ([k, url]) => {
        try {
            const data = await (await fetch(url)).arrayBuffer();
            buf[k] = await new Promise((res, rej) => ac.decodeAudioData(data, res, rej));
        } catch (_) { /* optional */ }
    }));
    return loading;
}

function synth(kind, ac, t, g) {
    const o = ac.createOscillator();
    const e = ac.createGain();
    o.connect(e).connect(g);
    switch (kind) {
        case 'item':
            o.type = 'square'; o.frequency.setValueAtTime(1660, t); o.frequency.exponentialRampToValueAtTime(2480, t + 0.04);
            e.gain.setValueAtTime(0.5, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
            o.start(t); o.stop(t + 0.08); break;
        case 'select':
            o.type = 'triangle'; o.frequency.setValueAtTime(880, t);
            e.gain.setValueAtTime(0.6, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
            o.start(t); o.stop(t + 0.07); break;
        case 'ok':
            o.type = 'triangle'; o.frequency.setValueAtTime(660, t); o.frequency.setValueAtTime(990, t + 0.06);
            e.gain.setValueAtTime(0.6, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
            o.start(t); o.stop(t + 0.2); break;
        case 'spell':
        case 'warp':
        case 'freeze':
        case 'cancel': {
            const n = ac.createBufferSource();
            const len = Math.floor(ac.sampleRate * 0.6);
            const b = ac.createBuffer(1, len, ac.sampleRate);
            const d = b.getChannelData(0);
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
            n.buffer = b;
            const f = ac.createBiquadFilter();
            f.type = 'bandpass';
            const f0 = kind === 'freeze' ? 5200 : kind === 'warp' ? 2400 : kind === 'cancel' ? 3800 : 900;
            const f1 = kind === 'freeze' ? 9000 : kind === 'warp' ? 600 : kind === 'cancel' ? 1500 : 4200;
            f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + 0.5);
            f.Q.value = kind === 'freeze' ? 4 : 1.2;
            n.connect(f).connect(e);
            e.gain.setValueAtTime(0.9, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
            n.start(t); n.stop(t + 0.6);
            o.disconnect();
            break;
        }
        case 'extend':
            o.type = 'square';
            [880, 1108, 1318, 1760].forEach((fq, i) => o.frequency.setValueAtTime(fq, t + i * 0.07));
            e.gain.setValueAtTime(0.4, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
            o.start(t); o.stop(t + 0.42); break;
        default:
            o.disconnect();
    }
}

export function sfx(name, frame = 0) {
    if (!out) return;
    const gap = MIN_GAP[name];
    if (gap && last[name] != null && frame - last[name] < gap && frame >= last[name]) return;
    last[name] = frame;
    const ac = getAudioContext();
    const g = ac.createGain();
    g.gain.value = VOL[name] ?? 0.2;
    g.connect(out);
    const t = ac.currentTime;
    if (buf[name]) {
        const s = ac.createBufferSource();
        s.buffer = buf[name];
        s.connect(g);
        s.start(t);
    } else {
        synth(name, ac, t, g);
    }
}
