// Album order and liner notes come from the campaign's cue sheet.
import { A } from './assets.js';
import * as music from './music.js';
import { HAN } from './typography.js';
import { listWindow, repeatRow, scrollStep } from './menu-list.js';

const LIST_TOP = 92, STEP = 32, VISIBLE = 13;
const LIST_BOTTOM = LIST_TOP + VISIBLE * STEP;
const DETAILS_Y = 525;
// Disc, notes and transport share the same local coordinates for drawing and input.
const SEEK_Y = 182, BUTTON_Y = 228;
const TRACK_LABELS = { title: 'Title', ending: 'Ending', staff: 'Staff Roll', playerScore: 'Game Over' };
const LATIN = 'Georgia,"Times New Roman",serif';
const GOLD = '#ffe0a6', WHITE = '#f4f9ff', ICE = '#b7d4f5';
const pad = n => String(n).padStart(2, '0');
const clock = t => Math.floor(t / 60) + ':' + pad(Math.floor(t % 60));

// Two lines of up to 30 full-width characters. Keep complete phrases together.
function noteLines(note) {
    if (note.length <= 30) return [note];
    const mid = note.length / 2;
    let cut = 0;
    for (let i = note.length - 30; i <= 30; i++) {
        if ('，。！？'.includes(note[i - 1]) && Math.abs(mid - i) < Math.abs(mid - cut)) cut = i;
    }
    return [note.slice(0, cut || 30), note.slice(cut || 30)];
}

export function enterRoom(R) {
    const cues = Object.values(A.cues);
    if (music.currentTrackId() !== 'title') music.playTrack('title');
    const p = music.playback();
    // The title theme may have looped any number of times before entry.
    R.room = {
        cues, cursor: 0, top: 0, scroll: 0, held: 0, direction: 0,
        playing: 0, paused: false, repeat: false,
        origin: p.loading ? 0 : p.elapsed - p.position,
        notes: cues.map(cue => noteLines(cue.comment))
    };
}

export function leaveRoom(R) {
    R.room = null;
    if (music.currentTrackId() === 'title' && !music.playback().failed) music.resumeTrack();
    else music.playTrack('title');
}

function selectTrack(r, index) {
    r.cursor = index;
    [r.top, r.scroll] = listWindow(index, r.cues.length, VISIBLE, r.top, r.scroll);
}

function scrollTracks(r, rows) {
    const top = Math.max(0, Math.min(r.cues.length - VISIBLE, r.top + rows));
    r.cursor += top - r.top;
    r.top = top;
}

function play(r, index, auto = false) {
    const i = (index + r.cues.length) % r.cues.length;
    // Let the listener browse while the album advances in the background.
    if (r.cursor !== i && (!auto || r.cursor === r.playing)) selectTrack(r, i);
    r.playing = i;
    r.paused = r.primed = false;
    r.origin = 0;
    // Keep the title theme's native loop when returning to the main menu.
    music.playTrack(r.cues[i].id, { preview: i !== 0 });
}

function toggle(r, p) {
    if (p.failed) return play(r, r.playing);
    r.paused = !r.paused;
    if (r.paused) music.pauseTrack();
    else music.resumeTrack();
}

function seek(r, p, sec) {
    if (p.loading || p.failed) return;
    music.seekTrack(sec);
    r.origin = 0;
}

function click(r, p, { x, y, phase }) {
    const localY = y - DETAILS_Y;
    if (Math.abs(localY - SEEK_Y) <= 16 && x >= 82 && x <= 518 && !r.drag) r.drag = 'seek';
    if (Math.abs(localY - BUTTON_Y) <= 24 && x >= 442 && x <= 574 && !r.drag) r.drag = 'volume';
    if (r.drag) {
        const release = phase === 'up' || !phase;
        if (r.drag === 'volume') {
            music.setMusicVolume(Math.max(0, Math.min(1, (x - 452) / 108)));
        } else {
            // Preview the drag, then restart the audio source only once.
            r.scrub = p.duration * Math.max(0, Math.min(1, (x - 96) / 408));
            if (release) seek(r, p, r.scrub);
        }
        if (release) r.drag = null;
        return;
    }
    if (y < 78 && x > 452) return 'back';
    if (y >= LIST_TOP && y < LIST_BOTTOM && x >= 18) {
        if (x >= 568) {
            if (y < LIST_TOP + STEP) scrollTracks(r, -1);
            if (y >= LIST_BOTTOM - STEP) scrollTracks(r, 1);
            return;
        }
        const row = Math.floor((y - LIST_TOP) / STEP + r.scroll);
        if (row >= r.cues.length) return;
        r.cursor = row;
        r.top = Math.min(row, Math.max(r.top, row - VISIBLE + 1));
        return row === r.playing ? toggle(r, p) : play(r, row);
    }
    if (Math.abs(localY - BUTTON_Y) > 24) return;
    if (x >= 30 && x < 166) r.repeat = !r.repeat;
    else if (Math.abs(x - 243) < 26) play(r, r.playing - 1);
    else if (Math.abs(x - 300) < 28) toggle(r, p);
    else if (Math.abs(x - 357) < 26) play(r, r.playing + 1);
}

export function roomInput(R, code, point, direction = 0) {
    const r = R.room, p = music.playback();
    if (point?.phase === 'wheel') {
        if (!r.drag) scrollTracks(r, point.rows);
        return;
    }
    if (point) return click(r, p, point);
    if (r.drag) return;
    if (code === undefined) {
        if (!direction || direction !== r.direction) r.held = 0;
        r.direction = direction;
        if (direction && repeatRow(++r.held)) {
            const next = r.cursor + direction;
            if (next >= 0 && next < r.cues.length) selectTrack(r, next);
        }
        r.scroll = scrollStep(r.scroll, r.top);
    }
    switch (code) {
        case 38: case 87: case 40: case 83: {
            r.held = 0;
            const step = code === 38 || code === 87 ? -1 : 1;
            selectTrack(r, (r.cursor + step + r.cues.length) % r.cues.length);
            break;
        }
        case 90: case 13:
            if (r.cursor !== r.playing || p.failed) play(r, r.cursor);
            else if (r.paused) toggle(r, p);
            else seek(r, p, 0);
            break;
        case 32: toggle(r, p); break;
        case 37: case 65: seek(r, p, p.position - 5); break;
        case 39: case 68: seek(r, p, p.position + 5); break;
        case 189: case 109: music.setMusicVolume(Math.max(0, p.volume - .05)); break;
        case 187: case 107: music.setMusicVolume(Math.min(1, p.volume + .05)); break;
        case 76: r.repeat = !r.repeat; break;
        default: {
            if (p.paused || p.loading || p.failed) return;
            const next = (r.playing + 1) % r.cues.length;
            // In-game stage loops can be just four bars. Replay the entire
            // piece here and prefetch the next song only near the end.
            const left = r.origin + p.duration - p.elapsed;
            if (left <= 0) play(r, r.repeat ? r.playing : next, true);
            else if (!r.repeat && !r.primed && left < 6) {
                r.primed = true;
                music.preloadTrack(r.cues[next].id, true);
            }
        }
    }
}

function text(g, s, x, y, font, color, align = 'left') {
    g.font = font;
    g.fillStyle = color;
    g.textAlign = align;
    g.fillText(s, x, y);
}

function star(g, x, y, size, color) {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, d = size * (i % 2 ? .29 : 1);
        g.lineTo(x + d * Math.cos(a), y + d * Math.sin(a));
    }
    g.closePath();
    g.fill();
}

function disc(g, beats) {
    g.save();
    g.translate(87, 60);
    g.rotate(beats * Math.PI / 48);
    g.lineWidth = 1;
    g.strokeStyle = '#b9dbfb99';
    for (const r of [22, 38, 45]) {
        g.beginPath();
        g.arc(0, 0, r, 0, Math.PI * 2);
        g.stroke();
    }
    g.fillStyle = ICE;
    for (let i = 0; i < 48; i++) {
        g.fillRect(-.5, 39, 1, i % 4 ? 2 : 5);
        g.rotate(Math.PI / 24);
    }
    for (let i = 0; i < 3; i++) {
        g.rotate(Math.PI / 3);
        g.beginPath();
        g.ellipse(0, 0, 11, 34, 0, 0, Math.PI * 2);
        g.stroke();
        star(g, 0, 34, 4, WHITE);
    }
    star(g, 0, 0, 12 + 2 * Math.cos(beats * Math.PI * 2), GOLD);
    star(g, 0, -45, 7, GOLD);
    g.restore();
}

function trackList(g, r, beats) {
    const band = g.createLinearGradient(10, 0, 590, 0);
    band.addColorStop(0, '#659beb00');
    band.addColorStop(.15, '#568ada9e');
    band.addColorStop(.82, '#446ab580');
    band.addColorStop(1, '#659beb00');
    g.save();
    g.beginPath();
    g.rect(0, LIST_TOP, 600, LIST_BOTTOM - LIST_TOP);
    g.clip();
    const first = Math.floor(r.scroll);
    for (let i = first; i < Math.min(r.cues.length, first + VISIBLE + 1); i++) {
        const cue = r.cues[i];
        const y = LIST_TOP + (i - r.scroll + .5) * STEP;
        const selected = i === r.cursor, playing = i === r.playing;
        const color = playing ? GOLD : selected ? WHITE : ICE;
        if (selected) {
            g.fillStyle = band;
            g.fillRect(10, y - STEP / 2 + 1, 580, STEP - 2);
            star(g, 30, y, 7, GOLD);
        }
        text(g, pad(i + 1), 68, y, 'italic 17px ' + LATIN, color, 'right');
        text(g, cue.title, 91, y, (selected ? '700 ' : '') + '18px ' + HAN, playing ? GOLD : WHITE);
        if (playing) {
            g.fillStyle = GOLD;
            for (let j = 0; j < 4; j++) {
                const h = 9 + Math.round(5 * Math.sin(beats * Math.PI + j * 2));
                g.fillRect(351 + j * 5, y + 7 - h, 3, h);
            }
        }
        const label = TRACK_LABELS[cue.id] ?? (cue.id.startsWith('boss') ? 'Boss ' : 'Stage ') + cue.id.slice(-1);
        text(g, label, 461, y, 'italic 16px ' + LATIN, color, 'right');
        text(g, clock(cue.albumEndSec ?? cue.loopEndSec), 560, y, '16px ' + LATIN, color, 'right');
    }
    g.restore();
    if (r.top > 0) text(g, '▲', 580, LIST_TOP + STEP / 2, '15px serif', GOLD, 'center');
    if (r.top + VISIBLE < r.cues.length) text(g, '▼', 580, LIST_BOTTOM - STEP / 2, '15px serif', GOLD, 'center');
}

function slider(g, x, y, w, fraction, color) {
    g.fillStyle = '#a8c8ef55';
    g.fillRect(x, y - 1, w, 3);
    g.fillStyle = color;
    g.fillRect(x, y - 1, w * fraction, 3);
    g.beginPath();
    g.arc(x + w * fraction, y, 5, 0, Math.PI * 2);
    g.fill();
}

function controls(g, r, p) {
    const position = r.drag === 'seek' ? r.scrub : p.position;
    text(g, clock(position), 40, SEEK_Y, '16px ' + LATIN, GOLD);
    slider(g, 96, SEEK_Y, 408, position / p.duration, GOLD);
    text(g, clock(p.duration), 560, SEEK_Y, '16px ' + LATIN, ICE, 'right');
    text(g, r.repeat ? 'L   单曲循环' : 'L   顺序播放', 40, BUTTON_Y, '16px ' + HAN, ICE);
    text(g, Math.round(p.volume * 100) + '%', 437, BUTTON_Y, '15px ' + LATIN, ICE, 'right');
    slider(g, 452, BUTTON_Y, 108, p.volume, ICE);
    g.strokeStyle = '#ffe0a6ae';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(300, BUTTON_Y, 22, 0, Math.PI * 2);
    g.stroke();
    for (const dir of [-1, 0, 1]) {
        g.save();
        g.translate(300 + dir * 57, BUTTON_Y);
        g.fillStyle = dir ? WHITE : GOLD;
        if (!dir && !p.paused && !p.failed) {
            g.fillRect(-7, -9, 5, 18);
            g.fillRect(2, -9, 5, 18);
        } else {
            if (dir) { g.scale(dir * .8, .8); g.fillRect(10, -11, 3, 22); }
            g.beginPath();
            g.moveTo(-6, -11);
            g.lineTo(11, 0);
            g.lineTo(-6, 11);
            g.fill();
        }
        g.restore();
    }
}

export function renderRoom(R, g) {
    const r = R.room, cue = r.cues[r.playing], p = music.playback();
    const beats = music.beatPosition(p.position);
    g.save();
    g.textBaseline = 'middle';
    const wash = g.createLinearGradient(0, 0, 0, 800);
    wash.addColorStop(0, '#070e29a0');
    wash.addColorStop(.32, '#091636b5');
    wash.addColorStop(.64, '#070f2bd6');
    wash.addColorStop(1, '#04091bf0');
    g.fillStyle = wash;
    g.fillRect(0, 0, 600, 800);
    g.shadowColor = '#7aaeff';
    g.shadowBlur = 12;
    text(g, 'Music Room', 37, 43, 'italic 700 40px ' + LATIN, WHITE);
    g.shadowBlur = 0;
    text(g, '音乐室', 316, 44, '700 21px ' + HAN, GOLD);
    text(g, 'Esc  返回', 560, 45, '16px ' + HAN, WHITE, 'right');
    const rule = g.createLinearGradient(0, 0, 600, 0);
    rule.addColorStop(0, '#f4cf9000');
    rule.addColorStop(.5, '#f4cf90cc');
    rule.addColorStop(1, '#f4cf9000');
    for (const y of [76, DETAILS_Y]) {
        g.fillStyle = rule;
        g.fillRect(0, y, 600, 1);
        star(g, 300, y, 5, GOLD);
    }
    trackList(g, r, beats);
    g.translate(0, DETAILS_Y);
    disc(g, beats);
    const status = p.failed ? '加载失败，空格重试' : p.paused ? '已暂停' : p.loading ? '载入中…' : '正在播放';
    text(g, cue.title, 160, 37, '700 25px ' + HAN, WHITE);
    text(g, cue.subtitle, 160, 65, 'italic 18px ' + LATIN, ICE);
    const detail = cue.bpm ? cue.bpm + ' BPM' : TRACK_LABELS[cue.id];
    text(g, status + '　·　' + detail, 160, 92, '15px ' + HAN, GOLD);
    const lines = r.notes[r.playing];
    lines.forEach((s, i) => text(g, s, 40, lines.length === 1 ? 139 : 127 + i * 24, '17px ' + HAN, WHITE));
    controls(g, r, p);
    g.restore();
}
