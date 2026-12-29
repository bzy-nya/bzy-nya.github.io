// Display lettering for the title and difficulty screens. Coordinates are
// in hundredths of the cap height, with a little overshoot on round letters.
import { HAN } from './typography.js';

export const DIFFS = [
    { id: 'easy', name: 'Easy', desc: '散步顺便捡星星的难度', color: '#9ff0bb' },
    { id: 'normal', name: 'Normal', desc: '正经去踹天球的难度', color: '#a8d8ff' },
    { id: 'hard', name: 'Hard', desc: '连星星都开始认真了', color: '#ffc07a' },
    { id: 'lunatic', name: 'Lunatic', desc: '只有幻想乡最强才敢选！', color: '#ff9cd5' }
];

// Advance and outline. Small capitals share the carved terminals and the
// long tails of the initials, without depending on installed desktop fonts.
const glyphs = {
    A: [88, 'M-2 100L9 92L44 -3H49L85 93L94 100H55L65 93L56 68H26L17 93L29 100ZM29 60H53L41 26Z'],
    C: [84, 'M80 -3L78 32Q65 5 48 5C9 5 9 95 48 95Q67 95 82 66L78 94C37 114 1 94 1 51C1 12 30 -13 72 3Z'],
    D: [95, 'M0 0H39Q92 0 92 48Q92 100 37 100H0L11 93V7ZM30 7V92C84 101 86 -1 30 7Z'],
    E: [75, 'M0 0H70L73 26L56 8H29V43H51L61 29V65L51 51H29V92H57L76 70L70 100H0L11 93V7Z'],
    G: [96, 'M86 -3L84 30Q71 5 51 5C12 5 9 95 51 95Q61 95 70 89V60L55 52H100L88 60V96L81 93C41 115 1 95 1 50C1 13 32 -14 77 3Z'],
    H: [99, 'M0 0H41L30 7V44H69V7L58 0H99L88 7V93L99 100H58L69 93V52H30V93L41 100H0L11 93V7Z'],
    I: [43, 'M0 0H43L31 7V93L43 100H0L12 93V7Z'],
    L: [74, 'M0 0H44L30 7V92H55L76 67L71 100H0L11 93V7Z'],
    M: [116, 'M0 0H31L60 71L89 0H117L106 7V92L116 100H76L87 92V26L55 103H51L20 26V92L32 100H-1L11 92V9Z'],
    N: [96, 'M0 0H29L76 68V8L63 0H97L85 8V103H80L20 19V92L33 100H-1L11 92V9Z'],
    O: [97, 'M48 -2C110 -2 110 102 48 102C-14 102 -14 -2 48 -2ZM48 5C13 5 15 95 48 95C83 95 81 5 48 5Z'],
    P: [79, 'M0 0H43C92 0 86 63 30 57V92L44 100H0L11 93V7ZM30 7V50C65 54 68 2 30 7Z'],
    R: [88, 'M0 0H43C85 0 89 42 54 51C70 59 72 91 99 104C58 105 59 82 43 59Q39 54 30 54V93L42 100H0L11 93V7ZM30 7V47C66 51 67 2 30 7Z'],
    S: [73, 'M65 -4L64 27C48 -8 3 3 21 28C33 42 73 42 69 75C67 99 40 109 10 97L2 104L3 68C20 105 59 100 54 77C50 58 2 59 4 25C6 1 34 -9 56 3Z'],
    T: [85, 'M1 0H84L87 28L70 8H52V92L66 100H19L33 92V8H16L-2 28Z'],
    U: [93, 'M0 0H42L30 7V65C30 103 72 102 72 65V8L59 0H94L82 8V66C82 114 11 115 11 66V7Z'],
    Y: [88, 'M-3 0H40L29 7L50 47L70 7L59 0H91L80 8L55 57V93L68 100H23L36 93V58L8 7Z']
};

// Only the eight fixed labels use these outlines. Build a single path per
// label once, so the shimmer and selection don't re-layout individual letters.
const words = new Map();
function compose(label) {
    if (words.has(label)) return words.get(label);
    const path = new Path2D();
    let x = 0;
    for (const letter of label) {
        if (letter === ' ') { x += 29; continue; }
        const upper = letter.toUpperCase();
        const [width, commands] = glyphs[upper];
        const size = upper === letter ? 1 : .73;
        path.addPath(new Path2D(commands), new DOMMatrix([size, 0, -.14 * size, size, x + 14 * size, 100 * (1 - size)]));
        x += width * size + 6;
    }
    const word = { path, width: x + 4 };
    words.set(label, word);
    return word;
}

export function lettering(g, label, x, y, height, align, selected, color = '#91d8ff') {
    const { path, width } = compose(label);
    const s = height / 100;
    const left = align === 'center' ? x - width * s / 2 : align === 'right' ? x - width * s : x;
    g.save();
    g.translate(left, y - height * .54);
    g.scale(s, s);
    g.lineJoin = 'round';
    g.lineWidth = (selected ? 3.8 : 3) / s;
    g.strokeStyle = '#080f2b';
    g.shadowColor = selected ? color : '#010723';
    g.shadowBlur = selected ? 9 : 5;
    g.stroke(path);
    g.shadowBlur = 0;
    const ink = g.createLinearGradient(0, 0, 0, 104);
    ink.addColorStop(0, selected ? '#fff2c2' : '#e8f4ff');
    ink.addColorStop(.4, selected ? '#ffffff' : '#d6e5f7');
    ink.addColorStop(.68, color);
    ink.addColorStop(1, selected ? '#fbfdff' : color);
    g.fillStyle = ink;
    g.fill(path);
    g.lineWidth = selected ? 1.5 : .6;
    g.strokeStyle = selected ? '#ffffffc4' : '#f1f9ff88';
    g.stroke(path);
    g.restore();
    return width * s;
}

// A four-pointed star at the focus of a small tilted orbit.
function cursor(g, x, y, frame) {
    const angle = frame * .032;
    g.save();
    g.translate(x, y);
    g.rotate(-.43);
    g.strokeStyle = '#ffdb91ca';
    g.lineWidth = 1;
    g.beginPath();
    g.ellipse(0, 0, 18, 6, 0, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#fff8d2';
    g.beginPath();
    g.arc(18 * Math.cos(angle), 6 * Math.sin(angle), 1.8, 0, Math.PI * 2);
    g.fill();
    g.rotate(.43);
    const pulse = 1 + .06 * Math.sin(angle * 2);
    g.scale(pulse, pulse);
    g.shadowColor = '#ffc869';
    g.shadowBlur = 7;
    g.beginPath();
    g.moveTo(0, -16);
    g.quadraticCurveTo(1, -2, 11, 0);
    g.quadraticCurveTo(1, 2, 0, 16);
    g.quadraticCurveTo(-1, 2, -11, 0);
    g.quadraticCurveTo(-1, -2, 0, -16);
    g.fill();
    g.restore();
}

export function drawMenuLabel(g, label, x, y, selected, frame) {
    lettering(g, label, x, y, selected ? 33 : 29, 'right', selected, selected ? '#87dfff' : '#9aafd5');
    if (selected) cursor(g, x + 24, y, frame);
}

export function drawDifficulty(g, rank, x, y, selected, frame) {
    g.save();
    const width = lettering(g, rank.name, x, y - 10, selected ? 42 : 34, 'center', selected, rank.color);
    if (selected) cursor(g, x - width / 2 - 26, y - 10, frame);
    g.font = (selected ? '700 17px ' : '16px ') + HAN;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.fillStyle = selected ? '#fff1cc' : '#d4e4ff';
    g.shadowColor = '#010622';
    g.shadowBlur = 5;
    g.fillText(rank.desc, x, y + 24);
    g.restore();
}
