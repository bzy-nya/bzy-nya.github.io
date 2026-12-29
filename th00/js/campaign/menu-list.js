// Spell Cards and Music Room scroll in rows. The target is an integer,
// while painting and pointer hit tests use the animated position.
export function listWindow(index, count, visible, top, scroll) {
    // Keep two rows of context ahead of the selection. Snap on wraparound.
    const target = Math.max(index - visible + 3, Math.min(top, index - 2));
    top = Math.max(0, Math.min(count - visible, target));
    if (index < scroll || index >= scroll + visible) scroll = top;
    return [top, scroll];
}

export function scrollStep(scroll, top) {
    const delta = top - scroll;
    return Math.abs(delta) < .01 ? top : scroll + delta * .34;
}

// The first press is handled immediately. Repeat on the simulation clock
// so the keyboard and D-pad have identical timing.
export function repeatRow(held) {
    return held >= 18 && (held - 18) % 5 === 0;
}
