// The bundled face covers Chinese and punctuation. Preserve the Latin
// numerals and italics in bilingual captions.
export const HAN = '"Astral WenKai",Georgia,"Kaiti SC",STKaiti,KaiTi,"Noto Serif SC","Songti SC",serif';

export function loadLettering() {
    // Canvas shares the page's @font-face. Allow system fallback on a failed load.
    return globalThis.document?.fonts?.load?.('21px "Astral WenKai"', '冷气').catch(() => {});
}

// Choose the breaks for the complete sentence once, before the typewriter
// starts. Prefer clauses, avoid a lone last word and keep …… and —— intact.
export function dialogueLines(g, value, width) {
    const lines = [];
    const fits = s => g.measureText(s).width <= width;
    while (!fits(value)) {
        const middle = Math.ceil(value.length / 2);
        let best = -1, score = Infinity;
        for (let i = 1; i < value.length; i++) {
            const first = value.slice(0, i);
            if (!fits(first)) break;
            if (/^[。，！？：、…—”」』）]/.test(value.slice(i)) || /[“「『（]$/.test(first)) continue;
            const cost = Math.abs(i - middle) + (/[。！？]$/.test(first) ? 0 : /[，：…]$/.test(first) ? 2 : 8)
                + (fits(value.slice(i)) ? 0 : 100 - i);
            if (cost < score) { best = i; score = cost; }
        }
        if (best < 1) best = 1;
        lines.push(value.slice(0, best));
        value = value.slice(best);
    }
    return lines.concat(value);
}
