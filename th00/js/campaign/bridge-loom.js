// The cord sways with the music. Both the scene and the firing script
// use the lower finial of the same pendant as their origin.
export function pendant(i, count, beat) {
    const u = (i + .5) / count;
    const wave = beat * Math.PI / 8 + i * .65;
    return {
        x: 600 * u + 18 * Math.sin(wave),
        y: 112 + 41 * Math.sin(Math.PI * u) + 5 * Math.cos(wave)
    };
}
