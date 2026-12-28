// Only lighting and presentation use the audio dynamics. Timings and hitboxes
// are authored in beats, so a muted run and a cold audio cache play identically.
const halfBeats = cue => cue.beatsPerBar * cue.totalBars * 2;
const clamp = x => Math.max(0, Math.min(1, x));

// Measure an attack against the sound immediately before it. Short differences
// catch percussion, while the mean over each 4 ms block picks up bass accents.
function envelope(samples, from, to, block) {
    let full = 0, treble = 0, bass = 0;
    for (let i = Math.max(1, from); i + block <= Math.min(samples.length, to); i += block) {
        let sum = 0;
        for (let j = i; j < i + block; j++) {
            const v = samples[j];
            sum += v;
            full += v * v;
            treble += (v - samples[j - 1]) ** 2;
        }
        bass += sum * sum / block;
    }
    return Math.sqrt(full) + 2.2 * Math.sqrt(treble) + .85 * Math.sqrt(bass);
}

export function measureAccents(buffer, cue) {
    if (!buffer?.getChannelData || !cue.totalBars) return null;
    const data = buffer.getChannelData(0), rate = buffer.sampleRate;
    const block = Math.max(1, Math.round(.004 * rate));
    const levels = new Float32Array(halfBeats(cue));
    for (let i = 0; i < levels.length; i++) {
        const t = Math.round(((cue.offsetSec || 0) + i * 30 / cue.bpm) * rate);
        const before = envelope(data, t - 13 * block, t - block, block);
        const after = envelope(data, t, t + 12 * block, block);
        levels[i] = .34 * after + .66 * Math.max(0, after - before);
    }
    const sorted = levels.slice().sort();
    const floor = sorted[Math.floor(levels.length * .08)];
    const range = Math.max(.001, sorted[Math.floor(levels.length * .96)] - floor);
    for (let i = 0; i < levels.length; i++) levels[i] = clamp((levels[i] - floor) / range);
    return levels;
}

export function accentAt(levels, cue, half) {
    if (!levels) return half % 2 ? .2 : .7;
    if (half >= levels.length) {
        const loop = Math.round((cue.loopStartSec - (cue.offsetSec || 0)) * cue.bpm / 30);
        half = loop + (half - loop) % (levels.length - loop);
    }
    return levels[half] ?? 0;
}

// The two raised cosines meet at zero. Crossing a subdivision never produces
// a discontinuous brightness change, even at the loop point.
export function musicPulse(levels, cue, bp) {
    const half = Math.round(bp * 2);
    const beat = Math.round(bp);
    const bar = Math.round(bp / cue.beatsPerBar) * cue.beatsPerBar;
    const peak = (.5 + .5 * Math.cos((bp - beat) * Math.PI * 2)) ** 3;
    const off = half % 2 ? Math.cos((bp - half / 2) * Math.PI * 2) ** 2 : 0;
    const strength = accentAt(levels, cue, half);
    return {
        strength,
        pulse: peak * (.33 + .6 * accentAt(levels, cue, beat * 2)) + off * .55 * strength,
        barPulse: (.5 + .5 * Math.cos((bp - bar) * Math.PI * 2 / cue.beatsPerBar)) ** (4 * cue.beatsPerBar)
            * (.4 + .6 * accentAt(levels, cue, bar * 2))
    };
}
