// 「东方星蚀夜 ～ Frozen Astral Orrery」 runtime: in-canvas menus, stage flow locked
// to the soundtrack, players / bullets / items / bosses, presentation.

import { A, BOSS_IDS, PORTRAIT_IDS, drawFrame, loadCampaignAssets } from './assets.js';
import { BulletField, W, H, S } from './bullets.js';
import { ItemField, POC_Y } from './items.js';
import { autoplay } from './autoplay.js';
import { CHARS, TEAMS, HITBOX, GRAZE_R, createPlayer, readInput, updatePlayer, renderPlayer, renderShots, renderFocus } from './player.js';
import { createEnemy, stepEnemy, renderEnemy, renderDeaths, inPlane } from './enemies.js';
import { renderTakeoffs } from './takeoff.js';
import { castPortrait, castTitle } from './player-cutin.js';
import { bombBurst, stepBursts, renderBombFx } from './bomb-effects.js';
import { castBomb, clearBomb, strikeBomb } from './bomb.js';
import { createBoss, phaseHealth, PHASE_INVULN_FRAMES, stepBossMotion, renderBoss, bossMoveTo, startBossCast, remainingSpells } from './boss.js';
import { STAGE_SCRIPTS, BOSSES, reprise, spellName } from './stages.js';
import { CAST, STAGE_INFO, STAFF_ROLL, getRouteId, getStageDialogue, getEnding } from './story.js';
import * as music from './music.js';
import { enterRoom, leaveRoom, roomInput, renderRoom } from './music-room.js';
import { cardInput, tickCards, resultInput, selectedCard, renderCards, renderCardChoice, renderCardResult } from './spell-cards.js';
import { loadSfx, sfx } from './sfx.js';
import { openPause, pauseInput } from './pause.js';
import { advanceStageScene, prepareStageScene, renderStageScene, resetStageScene, stageSceneReady, stageOrigin } from './scenes3d.js';
import {
    renderHud, renderResources, renderBossBar, renderSpellName, SPELL_SLIDE_END, renderCutin, renderEnemyMarker,
    renderBanners, renderDialogue, renderStageTitle, renderBgm
} from './hud.js';
import { HAN } from './typography.js';
import { DIFFS, drawMenuLabel, drawDifficulty } from './menu-lettering.js';

const LATIN = '"Hoefler Text", "Georgia", "Times New Roman", serif';
const TEAM_ORDER = ['pair_cirno', 'pair_daiyousei', 'solo_cirno', 'solo_daiyousei', 'coop'];
const TITLE_ITEMS = [
    { id: 'story', label: 'Game Start' },
    { id: 'practice', label: 'Practice Start' },
    { id: 'cards', label: 'Spell Cards' },
    { id: 'music', label: 'Music Room' }
];
export const PRACTICE_LABELS = Object.values(STAGE_INFO).map(({ label, title }, i, stages) =>
    `${i === stages.length - 1 ? 'Finale' : label}　${title}`);
const TITLE_Y = 505, TITLE_STEP = 54;
const DIFF_Y = 351, DIFF_STEP = 94;
const STAGE_Y = 330, STAGE_STEP = 52;
const TEAM_SIDE = 140;
const KEYS = { up: 38, down: 40, left: 37, right: 39, z: 90, x: 88, enter: 13, esc: 27, w: 87, s: 83, a: 65, d: 68 };

function loadHistory(key = 'astral.history') {
    try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch (_) { return {}; }
}
function saveHistory(h, key = 'astral.history') {
    try { localStorage.setItem(key, JSON.stringify(h)); } catch (_) { /* private mode */ }
}
function loadHi() {
    try { return Number(localStorage.getItem('astral.hiscore') || 0); } catch (_) { return 0; }
}

// ---------------------------------------------------------------------------
// Construction
// ---------------------------------------------------------------------------
export function createAstral(game, options = {}) {
    const R = {
        game,
        state: 'loading',
        frame: 0,
        menu: {
            cursor: 0, diff: 1, team: 0, stage: 0, practice: false, spells: false, t: 0,
            cardStage: 0, cardIndex: 0, cardTop: 0, cardScroll: 0, cardHeld: 0
        },
        get previewCoop() {
            return ['team', 'stagesel'].includes(this.state) && TEAM_ORDER[this.menu.team] === 'coop';
        },
        prev: new Uint8Array(256),
        keys: null,
        run: null,
        error: null,
        hiScore: loadHi(),
        history: loadHistory(),
        cardHistory: loadHistory('astral.cards'),
        options
    };
    window.__astral = R;
    R.previewEnding = (route = 'pair', isTrue = true) => {
        if (!R.run) {
            const teamId = route === 'cirno' ? 'solo_cirno' : route === 'daiyousei' ? 'solo_daiyousei' : 'pair_cirno';
            R.menu.team = Math.max(0, TEAM_ORDER.indexOf(teamId));
            startRun(R, 6);
            R.run.preparing = false;
        }
        R.state = 'play';
        R.run.continues = isTrue ? 0 : 1;
        beginEnding(R, { route, isTrue });
    };
    loadCampaignAssets(game.renderCache)
        .then(() => Promise.all([loadSfx(), prepareStageScene(1), music.preloadTrack('title')]))
        .then(() => {
            if (game.campaign !== R || (!game.state.isRunning && !game.state.isPaused)) return;
            R.state = 'title';
            music.playTrack('title');
            if (game.state.isPaused) music.pauseTrack();
        })
        .catch((err) => {
            console.error(err);
            R.error = String(err.message || err);
        });
    return R;
}

function pressed(R, code) {
    return !!R.keys[code] && !R.prev[code];
}

const parentMenu = { stagesel: 'team', spellsel: 'title', cardResult: 'spellsel', team: 'diff', diff: 'title', music: 'title' };
function returnToCards(R) {
    R.run = R.api = null;
    R.state = 'spellsel';
    R.menu.t = 0;
    resetStageScene(1);
    music.playTrack('title');
}

function goBack(R) {
    const parent = R.state === 'team' && R.menu.spells ? 'spellsel' : parentMenu[R.state];
    if (!parent) return 'exit';
    if (R.state === 'music') leaveRoom(R);
    if (R.state === 'spellsel') R.menu.cardHeld = 0;
    if (R.state === 'cardResult') returnToCards(R);
    R.state = parent;
    R.menu.t = 0;
    sfx('select');
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------
function heldDirection(R) {
    const up = R.keys[KEYS.up] || R.keys[KEYS.w] || R.gamepad?.buttons[12]?.pressed;
    const down = R.keys[KEYS.down] || R.keys[KEYS.s] || R.gamepad?.buttons[13]?.pressed;
    return Number(!!down) - Number(!!up);
}

function menuTick(R, code, point) {
    const m = R.menu;
    if (code === undefined) m.t++;
    const hit = key => code === undefined ? pressed(R, key) : code === key;
    const up = hit(KEYS.up) || hit(KEYS.w);
    const down = hit(KEYS.down) || hit(KEYS.s);
    const left = hit(KEYS.left) || hit(KEYS.a);
    const right = hit(KEYS.right) || hit(KEYS.d);
    const ok = hit(KEYS.z) || hit(KEYS.enter);
    if (hit(KEYS.x) && parentMenu[R.state]) return goBack(R);
    if (R.state === 'music') {
        const direction = code === undefined && !point ? heldDirection(R) : 0;
        if (roomInput(R, code, point, direction) === 'back') return goBack(R);
        return;
    }
    if (R.state === 'spellsel' || R.state === 'cardResult') {
        const keys = { up, down, left, right, ok };
        let action;
        if (R.state === 'spellsel') {
            if (code === undefined && !point) {
                action = tickCards(m, heldDirection(R));
            }
            action ??= cardInput(m, keys, point);
        } else action = resultInput(R.run, keys, point);
        if (action === 'back') return goBack(R);
        if (action === 'team') {
            R.state = 'team';
            m.cardHeld = 0;
            m.cardScroll = m.cardTop;
            m.t = 0;
            sfx('ok');
        } else if (action === 'retry') {
            sfx('ok');
            startRun(R, R.run.stageN, R.run.card);
        } else if (action === 'select') {
            m.t = 0;
            sfx('select');
        } else if (R.state === 'spellsel' && m.t === 12) {
            const card = selectedCard(m);
            prepareStageScene(card.stageN);
            music.preloadTrack(card.trackId);
        }
        return;
    }
    if (point && parentMenu[R.state] && point.x >= 460 && point.y < 76) return goBack(R);
    const move = (key, n, d) => { m[key] = (m[key] + d + n) % n; sfx('select'); };

    if (R.state === 'title') {
        if (up) move('cursor', TITLE_ITEMS.length, -1);
        if (down) move('cursor', TITLE_ITEMS.length, 1);
        if (point) {
            const i = Math.round((point.y - TITLE_Y) / TITLE_STEP);
            if (i < 0 || i >= TITLE_ITEMS.length || point.x < 218 || point.x > W - 28) return;
            m.cursor = i;
        }
        if (ok || point) {
            m.t = 0;
            sfx('ok');
            const mode = TITLE_ITEMS[m.cursor].id;
            if (mode === 'music') {
                R.state = 'music';
                enterRoom(R);
            } else {
                m.spells = mode === 'cards';
                m.practice = mode !== 'story';
                if (!m.practice) music.preloadTrack(STAGE_INFO[1].stage);
                R.state = m.spells ? 'spellsel' : 'diff';
            }
        }
    } else if (R.state === 'diff') {
        if (up) move('diff', DIFFS.length, -1);
        if (down) move('diff', DIFFS.length, 1);
        if (point) {
            const i = Math.floor((point.y - DIFF_Y) / DIFF_STEP + .5);
            if (i < 0 || i >= DIFFS.length || Math.abs(point.x - W / 2) > 140) return;
            m.diff = i;
        }
        if (ok || point) { R.state = 'team'; m.t = 0; sfx('ok'); }
    } else if (R.state === 'team') {
        if (left || up) move('team', TEAM_ORDER.length, -1);
        if (right || down) move('team', TEAM_ORDER.length, 1);
        if (point) {
            if (point.y < 240 || point.y >= H - 36) return;
            if (point.x < TEAM_SIDE) return move('team', TEAM_ORDER.length, -1);
            if (point.x > W - TEAM_SIDE) return move('team', TEAM_ORDER.length, 1);
        }
        if (ok || point) {
            sfx('ok');
            if (m.spells) {
                const card = selectedCard(m);
                startRun(R, card.stageN, card);
            } else if (m.practice) {
                R.state = 'stagesel';
                m.t = 0;
                prepareStageScene(m.stage + 1);
            } else startRun(R, 1);
        }
    } else if (R.state === 'stagesel') {
        if (up) move('stage', PRACTICE_LABELS.length, -1);
        if (down) move('stage', PRACTICE_LABELS.length, 1);
        if (up || down) {
            m.t = 0;
            prepareStageScene(m.stage + 1);
        }
        // Avoid decoding every track while the player scrolls through stages.
        if (m.t === 12) music.preloadTrack(STAGE_INFO[m.stage + 1].stage);
        if (point) {
            const i = Math.floor((point.y - STAGE_Y + 8) / STAGE_STEP + .5);
            if (i < 0 || i >= PRACTICE_LABELS.length || point.x < W - 380 || point.x > W - 32) return;
            m.stage = i;
        }
        if (ok || point) { sfx('ok'); startRun(R, m.stage + 1); }
    }
}

// ---------------------------------------------------------------------------
// Run / stage setup
// ---------------------------------------------------------------------------
function startRun(R, stageN, card = null) {
    R.api = null;
    R.clickAdvance = false;
    const m = R.menu;
    const teamId = TEAM_ORDER[m.team];
    const team = TEAMS[teamId];
    const players = team.coop
        ? [createPlayer(1, 'cirno', 'cirno', W * 0.36, H - 90, true), createPlayer(2, 'daiyousei', 'daiyousei', W * 0.64, H - 90, true)]
        : [createPlayer(1, team.fast, team.slow, W / 2, H - 90, false)];
    const d = card?.difficulty ?? m.diff;
    R.run = {
        teamId, team, players, d, practice: m.practice, card,
        keepCardMusic: !!card && R.run?.card === card && music.currentTrackId() === card.trackId && !music.playback().failed,
        stageN: 0,
        score: 0,
        lives: card ? 0 : m.practice ? 7 : [4, 3, 3, 3][d] - 1,
        bombs: card ? 0 : 3,
        lifePieces: 0, bombPieces: 0,
        graze: 0, pointItems: 0, pointValue: 10000,
        continues: 0,
        spellsCleared: 0, spellsTotal: 0,
        misses: 0, bombsUsed: 0,
        F: new BulletField(), items: new ItemField(),
        shots: [], enemies: [], deaths: [], banners: [],
        bombFx: [], bombBursts: [], freezeFx: [], sparks: [],
        boss: null, midboss: null
    };
    if (m.practice) R.run.players.forEach((p) => { p.power = 4; });
    R.state = 'play';
    beginStage(R, stageN);
}

function beginStage(R, n) {
    const run = R.run;
    const info = STAGE_INFO[n];
    run.stageN = n;
    run.info = info;
    run.phase = 'stage'; // stage | bossIntro | boss | bossDown | clear | ending | over
    run.F.clear();
    run.items.clear();
    run.shots.length = 0;
    run.enemies.length = 0;
    run.deaths.length = 0;
    run.banners.length = 0;
    run.bombFx.length = 0;
    run.bombBursts.length = 0;
    run.freezeFx.length = 0;
    run.boss = null;
    run.midboss = null;
    run.midCleared = false;
    run.formationIndex = 0;
    run.dialogue = null;
    run.spellDec = null;
    run.cutin = null;
    run.spellBg = 0;
    run.sched = [];
    run.stageFrame = 0;
    run.bp = 0;
    run.spellFrame = 0;
    run.accent = 0;
    spellTex(info.bossId);
    run.held = false;
    run.backdropShade = 0;
    run.clearT = 0;
    run.trackId = run.card?.trackId ?? info.stage;
    run.stageTitle = run.card ? null : { t: -100, label: info.label, title: info.title, sub: info.sub };
    run.bgm = null;
    run.lastBeat = -1;
    run.lastHalf = -1;
    run.sceneEvents = [];
    resetStageScene(n);
    run.players.forEach((p) => {
        p.pointer = null;
        p.x = p.coop ? (p.slot === 1 ? W * 0.36 : W * 0.64) : W / 2;
        p.y = H - 90;
        p.invuln = 120;
        p.alive = true;
        p.respawn = 0;
        p.dying = 0;
    });
    // Keep beat zero and the opening shot together even on a cold cache.
    // Enter on a game tick so an old load cannot restart a paused/ended run.
    run.preparing = stageSceneReady(n) ? null : 'scene';
    if (!run.preparing) startEncounter(R);
    else if (!run.keepCardMusic) {
        music.stopTrack();
        music.preloadTrack(run.trackId);
    }
    if (run.card) return;
    music.preloadTrack(info.boss);
    // build event list on the stage theme timeline
    run.events = STAGE_SCRIPTS[n].map(([sec, barOff, beat, fn]) => {
        const s = music.section(info.stage, sec);
        const bar = (s ? s.startBar : 1) + barOff;
        return { beat: (bar - 1) * (music.cueOf(info.stage).beatsPerBar || 4) + beat, fn, sec };
    }).sort((a, b) => a.beat - b.beat);
    run.evIdx = 0;
    const mid = music.section(info.stage, 'midboss');
    run.midbossEnd = mid ? music.timeOfBar(info.stage, mid.endBar, 0) : Infinity;
    // Reserve the final 60% of the interlude for the spell, even on the
    // short opening stage where the non-spell alone used to take longer.
    run.midSpellTime = mid ? music.timeOfBar(info.stage, mid.startBar + Math.round((mid.endBar - mid.startBar) * .4)) : Infinity;
    const cue = music.cueOf(info.stage);
    run.bgm = { t: -120, title: `${cue.title || info.title}${cue.subtitle ? ' ～ ' + cue.subtitle : ''}` };
}

function startEncounter(R) {
    const run = R.run;
    const { card, trackId } = run;
    if (card && run.preparing !== 'music') {
        // Don't spend the spell timer while the intro is still decoding.
        if (!run.keepCardMusic) music.playTrack(trackId, { waitForBuffer: true });
        if (music.playback().loading) {
            run.preparing = 'music';
            return;
        }
    }
    run.preparing = null;
    if (!card) {
        music.playTrack(trackId);
        return;
    }
    // Both retry menus keep the same clock. A pickup already heard during
    // the result screen must not fire again on the first tick of the retry.
    if (run.keepCardMusic) {
        run.bp = Math.max(0, music.beatPosition());
        run.lastBeat = Math.floor(run.bp);
        run.lastHalf = Math.floor(run.bp * 2);
    }
    run.phase = 'boss';
    run.assisted = R.game.settings.autoplay || R.game.settings.observer;
    const def = BOSSES[run.info.bossId];
    const b = run.boss = createBoss({ ...def, phases: [card.phase] }, W / 2, 150);
    b.isMid = card.mid;
    R.api = makeApi(R);
    R.api.fx('motif', { part: 'entry', side: 0, index: 0, strength: 1 });
    nextPhase(R, b);
}

function finishCard(R, outcome) {
    const run = R.run;
    const { key, history } = run.spellDec;
    if (!run.assisted) {
        if (outcome === 'capture') history[0]++;
        R.cardHistory[key] = history;
        saveHistory(R.cardHistory, 'astral.cards');
    }
    run.cardResult = { outcome, cursor: 0 };
    run.spellDec.failed = outcome !== 'capture';
    R.state = 'cardResult';
    R.menu.t = 0;
    sfx(outcome === 'capture' ? 'cancel' : outcome === 'hit' ? 'playerDie' : 'enemyDie', R.frame);
}

// ---------------------------------------------------------------------------
// Script API handed to enemy / boss patterns
// ---------------------------------------------------------------------------
function makeApi(R) {
    const run = R.run;
    const api = {
        F: run.F,
        d: run.d,
        beat: 0, onBeat: false, half: 0, onHalf: false,
        frame: 0,
        cur: null,
        nearestPlayer(x, y) {
            let best = null; let bd = Infinity;
            for (const p of run.players) {
                if (!p.alive && p.respawn <= 0) continue;
                const d = (p.x - x) ** 2 + (p.y - y) ** 2;
                if (d < bd) { bd = d; best = p; }
            }
            return best || { x: W / 2, y: H - 90 };
        },
        aim(x, y) {
            const p = api.nearestPlayer(x, y);
            return Math.atan2(p.y - y, p.x - x);
        },
        spawn(spec) {
            const e = createEnemy(spec);
            // A visible charge protects the first attack of the formation.
            // The other escorts are still vulnerable to an early kill.
            const leader = e.kind !== 'fairy';
            const primed = leader || run.formationIndex++ % 3 !== 2;
            if (primed && e.think) e.charge = Math.ceil(api.framesPerBeat * (leader ? 4 : 3.25));
            const hp = e.hp * (leader ? 1.35 : 1) * (run.team.coop ? 1.38 : 1);
            e.hp = e.maxHp = Math.round(hp);
            run.enemies.push(e);
            return e;
        },
        after(beats, fn) {
            run.sched.push({ beat: api.anchor + beats, fn, owner: api.cur });
        },
        sfx(name) { sfx(name, R.frame); },
        // raise a background set-piece event (handled by the stage scene director)
        origin: side => stageOrigin(run.stageN, side),
        fx(name, data = {}) {
            if (run.sceneEvents.length < 64) run.sceneEvents.push({ name, ...data });
        },
        midboss() { spawnMidboss(R); },
        boss() { spawnBoss(R); }
    };
    return api;
}

function spawnMidboss(R) {
    const run = R.run;
    const def = BOSSES[run.info.bossId];
    const b = createBoss({ ...def, phases: def.midboss }, W / 2, -50);
    b.isMid = true;
    run.midboss = b;
    R.api.fx('motif', { part: 'entry', side: 0, index: 0, strength: 1 });
    nextPhase(R, b);
}

function spawnBoss(R, returning = null) {
    const run = R.run;
    // remaining fairies flee
    run.enemies.forEach((e) => { e.motion = (en) => { en.y -= 3; }; e.think = null; });
    run.F.cancelAll((b) => run.items.spawn('star', b.x, b.y, { auto: true }));
    const def = BOSSES[run.info.bossId];
    run.boss = createBoss(def, returning?.x ?? W / 2, returning?.y ?? -60);
    if (returning) {
        run.boss.t = returning.t;
        run.boss.circleAlpha = returning.circleAlpha;
    }
    bossMoveTo(run.boss, W / 2, 160, 90);
    run.phase = 'bossIntro';
    run.sched.length = 0;
    startDialogue(R, getStageDialogue(run.stageN, run.teamId, 'pre'), () => {
        run.phase = 'boss';
        run.trackId = run.info.boss;
        music.playTrack(run.info.boss);
        run.bp = 0;
        R.api.fx('motif', { part: 'entry', side: 0, index: 0, strength: 1 });
        // The current tick began on the stage track. Don't fire twice when
        // the dialogue happens to end on its downbeat.
        R.api.onBeat = R.api.onHalf = false;
        run.lastBeat = -1;
        run.lastHalf = -1;
        const cue = music.cueOf(run.info.boss);
        run.bgm = { t: 0, title: `${cue.title}${cue.subtitle ? ' ～ ' + cue.subtitle : ''}` };
        nextPhase(R, run.boss);
    });
}

function nextPhase(R, b) {
    const run = R.run;
    b.pi++;
    const ph = b.def.phases[b.pi];
    if (!ph) {
        b.done = true;
        return;
    }
    b.phase = ph;
    b.pose = null;
    b.maxHp = b.hp = phaseHealth(ph, run.d, b.isMid, run.team.coop);
    b.timer = ph.time * 60;
    if (b.isMid && !run.card) {
        const deadline = ph.kind === 'spell' ? run.midbossEnd : run.midSpellTime - 1; // 60-frame gap
        b.timer = Math.min(b.timer, Math.max(1, Math.round((deadline - music.time()) * 60)));
    }
    b.phaseT = 0;
    b.captured = true;
    b.invuln = PHASE_INVULN_FRAMES;
    b.data = {};
    b.castAge = null;
    b.lastAccent = -Infinity;
    b.circleAlpha = Math.max(b.circleAlpha, 0.2);
    ph.init?.(b, R.api);
    if (ph.kind === 'spell') {
        startBossCast(b, Math.round(1800 / music.cueOf(run.trackId).bpm));
        const key = `${b.id}:${ph.name}:${run.d}`;
        const [wins, tries] = (run.card ? R.cardHistory : R.history)[key] || [0, 0];
        const h = [wins, tries + (run.assisted ? 0 : 1)];
        if (!run.card) {
            R.history[key] = h;
            saveHistory(R.history);
        }
        run.spellDec = { name: spellName(ph, run.d), t: 0, bonus: ph.bonus || 1000000, history: h, failed: false, key, boss: b };
        run.cutin = { id: b.id, t: 0 };
        run.sceneEvents.push({ name: 'spell' });
        run.F.cancelAll((x) => run.items.spawn('star', x.x, x.y, { auto: true }));
        sfx('spell', R.frame);
    } else {
        run.spellDec = null;
    }
}

function endPhase(R, b, byTimeout) {
    const run = R.run;
    const ph = b.phase;
    run.sched = run.sched.filter((s) => s.owner !== b);
    if (run.held) run.sceneEvents.push({ name: run.stageN === 6 ? 'resume' : 'tick' });
    run.F.cancelAll((x) => run.items.spawn('star', x.x, x.y, { auto: true }));
    run.items.autoCollectAll();
    sfx('cancel', R.frame);
    if (ph.kind === 'spell') {
        run.spellsTotal++;
        const success = b.captured && (!byTimeout || ph.survival);
        if (success) {
            run.spellsCleared++;
            const bonus = Math.floor(run.spellDec.bonus / 10) * 10;
            run.score += bonus;
            const h = R.history[run.spellDec.key];
            h[0]++;
            saveHistory(R.history);
            run.banners.push({ key: 'getSpellCardBonus', y: 170, t: 0, life: 150, value: bonus });
            run.items.spawn(b.isMid ? 'bombPiece' : 'lifePiece', b.x, b.y);
        } else {
            run.banners.push({ key: 'bonusFailed', y: 170, t: 0, life: 110 });
        }
    }
    if (!byTimeout || ph.kind === 'non') {
        run.items.burst('power', 6, b.x, b.y, 40);
        run.items.burst('point', 6, b.x, b.y, 40);
    }
    run.spellDec = null;
    run.deaths.push({ x: b.x, y: b.y, t: 0, big: true });
    if (b.isMid && b.pi === b.def.phases.length - 1) run.sceneEvents.push({ name: 'midbossExit' });
    run.sceneEvents.push({ name: 'shake', amp: 7 }, { name: 'flash', amp: 0.5 });
    sfx('enemyDie', R.frame);
    b.gap = 60;
    b.invuln = 60;
}

// ---------------------------------------------------------------------------
// Dialogue
// ---------------------------------------------------------------------------
function teamMembers(run) {
    if (run.team.coop) return ['cirno', 'daiyousei'];
    return [...new Set([run.team.fast, run.team.slow])];
}

function startDialogue(R, lines, done) {
    const run = R.run;
    const members = teamMembers(run);
    const filtered = lines.filter((l) => !CHARS[l.who] || members.includes(l.who));
    if (filtered.length === 0) { done(); return; }
    run.dialogue = { lines: filtered, index: 0, chars: 0, t: 0,
        sides: { left: members[0] }, portraits: {}, moods: {}, done };
    beginLine(run.dialogue);
}

function beginLine(dlg) {
    const line = dlg.lines[dlg.index];
    dlg.sides[CAST[line.who].side] = line.who;
    dlg.rows = null;
    // Keep each participant's expression until the script changes it.
    if (line.mood) dlg.moods[line.who] = line.mood;
}

function dialogueTick(R) {
    const run = R.run;
    const dlg = run.dialogue;
    dlg.t++;
    const line = dlg.lines[dlg.index];
    for (const side of ['left', 'right']) {
        const id = dlg.sides[side];
        if (!id) continue;
        const prev = dlg.portraits[side];
        // Fade one face out before replacing it, including during fast-forward.
        if (prev && prev.id !== id && prev.u > .2) {
            prev.u -= .2;
            continue;
        }
        const focus = id === line.who ? 1 : 0;
        if (!prev || prev.id !== id) dlg.portraits[side] = { id, u: 0, focus };
        const pose = dlg.portraits[side];
        pose.u = Math.min(1, pose.u + .1);
        pose.focus += .21 * (focus - pose.focus);
    }
    dlg.chars = Math.min(line.text.length, dlg.chars + 1.2);
    const skip = R.keys[17];
    const auto = R.game.settings.autoplay && dlg.t % 110 === 109;
    const adv = pressed(R, KEYS.z) || pressed(R, KEYS.enter) || R.clickAdvance || (skip && dlg.t % 6 === 0) || auto;
    R.clickAdvance = false;
    if (adv) {
        if (dlg.chars < line.text.length) dlg.chars = line.text.length;
        else {
            dlg.index++;
            dlg.chars = 0;
            if (dlg.index >= dlg.lines.length) {
                run.dialogue = null;
                dlg.done();
            } else {
                beginLine(dlg);
            }
        }
    }
}

export function astralClick(R) {
    if (R?.run?.dialogue) { R.clickAdvance = true; return true; }
    if (R?.run?.phase === 'ending') { endingTick(R, null, { x: W / 2, y: H / 2 }); return true; }
    return false;
}

// ---------------------------------------------------------------------------
// Player-world callbacks
// ---------------------------------------------------------------------------
function worldFor(R) {
    const run = R.run;
    return {
        shots: run.shots,
        noShoot: !!run.dialogue || run.phase === 'clear',
        autoplay: R.game.settings.autoplay ? (p) => autoplay(run, p) : null,
        tryBomb(p) {
            if (run.bombs <= 0 || run.bombFx.some((f) => f.t < f.life * 0.7)) return false;
            run.bombs--;
            run.bombsUsed++;
            p.invuln = Math.max(p.invuln, 210);
            p.dying = 0;
            if (run.boss) run.boss.captured = false;
            if (run.midboss) run.midboss.captured = false;
            if (run.spellDec) run.spellDec.failed = true;
            const name = p.focus ? CHARS[p.char].bombNameFocus : CHARS[p.char].bombName;
            run.bombFx.push(castBomb(p, name, run.F, run.boss || run.midboss));
            sfx('spell', R.frame);
            sfx(p.char === 'cirno' ? 'freeze' : 'warp', R.frame);
            run.items.autoCollectAll();
            run.sceneEvents.push({ name: 'shake', amp: 6 }, { name: 'flash', amp: 0.21, color: p.char === 'cirno' ? [0.7, 0.9, 1] : [0.7, 1, 0.75] });
            return true;
        },
        killPlayer(p) { killPlayer(R, p); },
        freezeBurst(p, radius) {
            run.freezeFx.push({ x: p.x, y: p.y, r: radius, t: 0 });
            const r2 = radius * radius;
            for (const b of run.F.list) {
                if (b.frozen > 0) continue;
                if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 < r2) b.frozen = 70;
            }
            for (const e of run.enemies) if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 < r2) damageEnemy(R, e, 30);
            sfx('freeze', R.frame);
        },
        teleportBurst(p, from) {
            let n = 0;
            run.F.cancelWhere((b) => (b.x - from.x) ** 2 + (b.y - from.y) ** 2 < 80 * 80, (b) => {
                run.items.spawn('star', b.x, b.y, { auto: true });
                n++;
            });
            sfx('warp', R.frame);
            if (n) run.score += n * 200;
        },
        onSwap() {}
    };
}

function killPlayer(R, p) {
    const run = R.run;
    sfx('playerDie', R.frame);
    run.sceneEvents.push({ name: 'shake', amp: 10 });
    run.deaths.push({ x: p.x, y: p.y, t: 0, big: true });
    run.sparks.push({ x: p.x, y: p.y, t: 0, kind: 'death' });
    const lost = Math.min(0.5, p.power - 1);
    p.power = Math.max(1, p.power - 0.5);
    for (let i = 0; i < (lost > 0 ? 5 : 2); i++) run.items.spawn(i === 0 ? 'powerBig' : 'power', p.x, p.y - 20, { spread: 3 });
    if (run.boss) run.boss.captured = false;
    if (run.midboss) run.midboss.captured = false;
    if (run.spellDec) run.spellDec.failed = true;
    run.F.cancelAll((b) => run.items.spawn('star', b.x, b.y));
    p.alive = false;
    p.respawn = 50;
    p.invuln = 230;
    p.y = H + 40;
    run.lives--;
    run.misses++;
    run.bombs = Math.max(run.bombs, 3);
    if (run.lives < 0) {
        run.lives = 0;
        run.continuePhase = run.phase;
        run.phase = 'over';
        run.overCursor = 0;
        music.playTrack('playerScore', { interrupt: true, waitForBuffer: true });
    } else if (run.lives === 0) music.preloadTrack('playerScore');
}

function damageEnemy(R, e, dmg, shot = false) {
    const run = R.run;
    if (e.dead || e.invuln > 0 || !inPlane(e)) return;
    // Bombs and specials can interrupt a charge. Normal fire still reduces
    // HP while the blue seal is present, so lining up early pays off.
    e.hp = shot && e.charge ? Math.max(1, e.hp - dmg * .55) : e.hp - dmg;
    e.flash = 4;
    if (e.hp <= 0) {
        e.dead = true;
        run.deaths.push({ x: e.x, y: e.y, t: 0, big: e.kind === 'bigFairy' });
        sfx('enemyDie', R.frame);
        run.score += e.kind === 'bigFairy' ? 20000 : e.kind === 'orb' ? 5000 : 1500;
        const dr = e.drops || {};
        for (let i = 0; i < (dr.power || 0); i++) run.items.spawn(i === 0 && e.kind === 'bigFairy' ? 'powerBig' : 'power', e.x + (Math.random() - 0.5) * 20, e.y);
        for (let i = 0; i < (dr.point || 0); i++) run.items.spawn('point', e.x + (Math.random() - 0.5) * 20, e.y);
    }
}

function damageBoss(R, b, dmg, hits = 1) {
    if (!b || b.gap > 0 || b.invuln > 0 || !b.phase) return;
    b.hp -= dmg;
    b.flash = 3;
    R.run.score += 10 * hits;
    if (b.hp < b.maxHp * 0.2) sfx('damage', R.frame);
}

function collectItem(R, it, p) {
    const run = R.run;
    sfx('item', R.frame);
    switch (it.kind) {
        case 'power':
        case 'powerBig': {
            const inc = it.kind === 'power' ? 0.02 : 0.25;
            if (p.power >= 4) { run.score += 2560; break; }
            const was = Math.floor(p.power);
            p.power = Math.min(4, p.power + inc);
            if (p.power >= 4) { run.banners.push({ key: 'fullPowerMode', y: 200, t: 0, life: 120 }); run.items.autoCollectAll(); }
            else if (Math.floor(p.power) > was) sfx('ok', R.frame);
            run.score += 10;
            break;
        }
        case 'fullPower':
            p.power = 4;
            run.banners.push({ key: 'fullPowerMode', y: 200, t: 0, life: 120 });
            break;
        case 'point': {
            const v = it.auto || p.y < POC_Y ? run.pointValue : Math.floor(run.pointValue * Math.max(0.3, 1 - (p.y - POC_Y) / 900));
            run.score += v;
            run.pointItems++;
            run.items.popup(it.x, it.y, String(v), v === run.pointValue ? '#ffe58a' : '#ffffff');
            break;
        }
        case 'star':
            run.score += 100 + Math.floor(run.graze / 10) * 10;
            run.pointValue += 10;
            break;
        case 'lifePiece':
            run.lifePieces++;
            if (run.lifePieces >= 3) { run.lifePieces = 0; run.lives++; run.banners.push({ key: 'extend', y: 230, t: 0, life: 120 }); sfx('extend', R.frame); }
            break;
        case 'life':
            run.lives++; run.banners.push({ key: 'extend', y: 230, t: 0, life: 120 }); sfx('extend', R.frame);
            break;
        case 'bombPiece':
            run.bombPieces++;
            if (run.bombPieces >= 3) { run.bombPieces = 0; run.bombs++; }
            break;
        case 'bomb':
            run.bombs++;
            break;
        default: break;
    }
    p.gauge = Math.min(100, p.gauge + (it.kind === 'star' ? 0.25 : 0.6));
}

// ---------------------------------------------------------------------------
// Frame update
// ---------------------------------------------------------------------------
export function astralTick(R, keys, lag = 0) {
    R.frame++;
    R.keys = keys;
    if (R.state === 'loading') { R.prev.set(keys.map((k) => (k ? 1 : 0))); return; }
    if (R.state !== 'play') {
        menuTick(R);
    } else if (R.run.preparing) {
        const ready = R.run.preparing === 'music' ? !music.playback()?.loading : stageSceneReady(R.run.stageN);
        if (ready) startEncounter(R);
    } else {
        playTick(R, lag);
    }
    if (R.state === 'play' && !R.run.preparing && R.run.phase !== 'over') {
        const run = R.run;
        const sc = sceneContext(run);
        for (const e of sc.events) {
            if (e.name === 'fermata' || e.name === 'freeze') run.held = true;
            if (e.name === 'resume' || e.name === 'tick') run.held = false;
        }
        if (!run.held || sc.sec === 'clear') {
            run.spellFrame++;
            const crest = sc.dynamics?.pulse ?? 0;
            run.accent += (crest - run.accent) * .32;
        }
        advanceStageScene(run.stageN, run.stageFrame, sc);
    }
    for (let i = 0; i < 256; i++) R.prev[i] = keys[i] ? 1 : 0;
}

// The light answers the actual launch, including a change of bank during
// the wind-up. Cancelled volleys never reach this callback.
function markVolley(api, leader, first) {
    const shots = api.F.list;
    if (first === shots.length || api.bp - (leader.lastAccent ?? -Infinity) < 1.9) return;
    const shot = shots[first];
    if (shot.onLaunch || !shot.warmup) return;
    const release = shot.launchBeat ?? api.bp + shot.warmup / api.framesPerBeat;
    const index = Math.floor(release / 2);
    const strength = Math.min(1, .53 + (shots.length - first) / 42);
    leader.lastAccent = api.bp;
    shot.onLaunch = () => {
        const side = Math.abs(shot.x - W / 2) < 45 ? 0 : Math.sign(shot.x - W / 2);
        api.fx('motif', { part: 'answer', side, index, strength });
    };
}

function playTick(R, lag) {
    const run = R.run;
    if (run.card && (R.game.settings.autoplay || R.game.settings.observer)) run.assisted = true;
    const api = R.api || (R.api = makeApi(R));
    if (api.F !== run.F) { R.api = makeApi(R); return; }
    if (run.phase === 'over') { overTick(R); return; }
    run.stageFrame++;
    if (run.phase === 'ending') { endingTick(R); return; }

    // music clock
    const t = Math.max(0, music.time() - lag);
    // AudioContext and animation callbacks are sampled on different clocks.
    // A catch-up frame must never replay a beat we already crossed.
    const bp = run.bp = Math.max(run.bp, music.beatPosition(t));
    api.bp = bp;
    api.framesPerBeat = 3600 / music.cueOf(run.trackId).bpm;
    run.F.sync(bp, api.framesPerBeat);
    const beat = Math.floor(bp);
    const half = Math.floor(bp * 2);
    api.onBeat = beat !== run.lastBeat && bp >= 0;
    api.onHalf = half !== run.lastHalf && bp >= 0;
    api.beat = beat;
    api.half = half;
    api.frame = run.stageFrame;
    run.lastBeat = beat;
    run.lastHalf = half;

    if (run.stageTitle) { run.stageTitle.t++; if (run.stageTitle.t > 320) run.stageTitle = null; }
    if (run.bgm) run.bgm.t++;

    // stage events
    if (run.phase === 'stage') {
        if (run.midCleared && api.onBeat && beat % 8 === 0 && t + 6 * api.framesPerBeat / 60 < run.midbossEnd) {
            api.anchor = beat;
            reprise(api, run.stageN, beat / 4);
        }
        while (run.evIdx < run.events.length && run.events[run.evIdx].beat <= bp) {
            const ev = run.events[run.evIdx++];
            if (ev.sec === 'midboss' && run.midboss) continue;
            api.anchor = ev.beat;
            ev.fn(api);
        }
    }
    // Keep nested quarter/half-beat volleys on the original musical grid.
    // A due callback can enqueue the first note of a new phrase immediately.
    for (let i = 0; i < run.sched.length;) {
        const s = run.sched[i];
        if (s.beat > bp) { i++; continue; }
        run.sched.splice(i, 1);
        if (s.owner && (s.owner.leaving || s.owner.gap || s.owner.done)) continue;
        api.anchor = s.beat;
        api.cur = s.owner;
        s.fn(api);
        api.cur = null;
    }
    api.anchor = half / 2;

    // players
    const world = worldFor(R);
    for (const p of run.players) {
        readInput(p, R.keys, p.coop, !!R.game.settings.autoplay, R.gamepad);
        if (run.dialogue) {
            p.input.shoot = p.input.bomb = p.input.bombEdge = false;
            p.input.special = p.input.specEdgeDown = p.input.specEdgeUp = false;
        }
        updatePlayer(p, world);
        // Freeze both pilots and any pending stage transitions on the
        // final miss. A simultaneous co-op hit must not restart the music.
        if (run.phase === 'over') return;
    }

    if (run.dialogue) dialogueTick(R);

    // enemies
    for (const e of run.enemies) {
        const before = run.F.list.length;
        stepEnemy(e, api);
        if (e.kind === 'fairy' || run.phase !== 'stage') continue;
        if (e.t === 1) {
            const side = Math.abs(e.x - W / 2) < 45 ? 0 : Math.sign(e.x - W / 2);
            api.fx('motif', { part: 'entry', side, index: beat, strength: .8 });
        }
        markVolley(api, e, before);
    }
    // bosses
    for (const b of [run.midboss, run.boss]) {
        if (!b) continue;
        stepBossMotion(b);
        b.circleAlpha = Math.min(1, b.circleAlpha + 0.02);
        if (b.invuln > 0) b.invuln--;
        if (b.gap > 0) {
            b.gap--;
            if (b.gap === 0) nextPhase(R, b);
            continue;
        }
        if (!b.phase || run.dialogue || b.done) continue;
        b.phaseT++;
        api.cur = b;
        const before = run.F.list.length;
        b.phase.think?.(b, api);
        api.cur = null;
        if (run.F.list.length > before) {
            startBossCast(b, run.F.spawnFrames);
            markVolley(api, b, before);
        }
        b.timer--;
        if (run.card && (b.hp <= 0 || b.timer <= 0)) {
            return finishCard(R, b.hp <= 0 || b.phase.survival ? 'capture' : 'timeout');
        }
        if (b.hp <= 0 || b.timer <= 0) endPhase(R, b, b.hp > 0);
    }
    // Sorane stays in the nave after the prelude. If it ended early, crossfade
    // to the dialogue loop instead of waiting for the interlude deadline.
    if (run.stageN === 6 && run.midboss && (run.midboss.done || t >= run.midbossEnd)) {
        const mb = run.midboss;
        run.midboss = null;
        run.spellDec = run.cutin = null;
        if (t < run.midbossEnd) music.playTrack(run.trackId, { fromSec: run.midbossEnd });
        spawnBoss(R, mb);
    }
    // Elsewhere the midboss leaves the stage to the next procession.
    if (run.midboss) {
        const mb = run.midboss;
        if ((mb.done || t >= run.midbossEnd) && !mb.leaving) {
            mb.leaving = true;
            run.midCleared = mb.done;
            mb.gap = 0;
            mb.phase = null;
            if (run.spellDec?.boss === mb) {
                run.spellDec = null;
                run.cutin = null;
            }
            if (!mb.done) run.F.cancelAll((b) => run.items.spawn('star', b.x, b.y, { auto: true }));
            bossMoveTo(mb, mb.x, -100, 60);
        }
        if (mb.leaving && mb.y < -80) run.midboss = null;
    }
    if (run.boss && run.boss.done && run.phase === 'boss') bossDefeated(R);

    // bullets
    stepBursts(run.bombBursts);
    run.F.step({
        nearestPlayer: api.nearestPlayer, aim: api.aim, F: run.F, d: run.d, sfx: api.sfx, fx: api.fx, bp,
        players: run.players, framesPerBeat: api.framesPerBeat,
        onShatter: (b) => {
            if (b.frost) bombBurst(run.bombBursts, b, b.frost);
            run.items.spawn('star', b.x, b.y, { auto: true, spell: b.frost });
            run.score += 100;
        }
    });
    for (const f of run.bombFx) {
        clearBomb(f, run.F, b => {
            bombBurst(run.bombBursts, b, 'petal');
            run.items.spawn('star', b.x, b.y, { auto: true, spell: 'petal' });
        });
    }
    collide(R);
    // There is no death-bomb window or continue in a single-card attempt.
    if (run.card && run.players.some(p => p.dying)) return finishCard(R, 'hit');

    // shots
    shotsTick(R);

    // items
    const bombing = run.bombFx.length > 0;
    run.items.step(run.players.map((p) => ({ x: p.x, y: p.y, alive: p.alive && p.respawn <= 0, focus: p.focus, dying: p.dying, ref: p })),
        (it, tp) => collectItem(R, it, tp.ref), bombing);

    // bombs
    for (let i = run.bombFx.length - 1; i >= 0; i--) {
        const f = run.bombFx[i];
        strikeBomb(f, run, (target, boss, amount, hits) => {
            const before = target.hp;
            if (boss) damageBoss(R, target, amount, hits);
            else damageEnemy(R, target, amount);
            if (target.hp < before) bombBurst(run.bombBursts, target, f.kind, true);
        });
        if (f.t >= f.life) run.bombFx.splice(i, 1);
    }
    for (let i = run.freezeFx.length - 1; i >= 0; i--) if (++run.freezeFx[i].t > 30) run.freezeFx.splice(i, 1);
    for (let i = run.deaths.length - 1; i >= 0; i--) if (++run.deaths[i].t > 16) run.deaths.splice(i, 1);
    for (let i = run.sparks.length - 1; i >= 0; i--) if (++run.sparks[i].t > 40) run.sparks.splice(i, 1);
    for (let i = run.banners.length - 1; i >= 0; i--) if (++run.banners[i].t > run.banners[i].life) run.banners.splice(i, 1);
    if (run.spellDec) run.spellDec.t++;
    if (run.cutin) { run.cutin.t++; if (run.cutin.t > 100) run.cutin = null; }
    const wantBg = run.spellDec ? 1 : 0;
    run.spellBg += (wantBg - run.spellBg) * 0.04;
    // Let the sky come back between waves. Only the backdrop is attenuated.
    const crowd = Math.min(1, run.F.list.length / 130);
    run.backdropShade += (crowd - run.backdropShade) * .065;

    run.enemies = run.enemies.filter((e) => !e.dead && !e.gone);

    if (run.phase === 'clear') clearTick(R);
}

function collide(R) {
    const run = R.run;
    const obs = R.game.settings.observer;
    for (const p of run.players) {
        if (!p.alive || p.respawn > 0) continue;
        const hitOk = p.invuln <= 0 && p.dying <= 0 && !obs;
        for (const b of run.F.list) {
            if (b.delay > 0 || !b.age || b.grace > 0 || b.frozen > 0 || b.dead) continue;
            const dx = b.x - p.x;
            const dy = b.y - p.y;
            const d2 = dx * dx + dy * dy;
            const hr = b.r + HITBOX;
            if (d2 < hr * hr) {
                if (hitOk) { p.dying = 8; b.dead = true; }
                continue;
            }
            if (!b.grazed) {
                const gr = b.r + GRAZE_R;
                if (d2 < gr * gr) {
                    b.grazed = true;
                    run.graze++;
                    run.pointValue += 10;
                    run.score += 500;
                    p.gauge = Math.min(100, p.gauge + 0.9);
                    run.sparks.push({ x: (b.x + p.x) / 2, y: (b.y + p.y) / 2, t: 0, kind: 'graze' });
                    sfx('graze', R.frame);
                }
            }
        }
        if (hitOk) {
            for (const e of run.enemies) {
                if (inPlane(e) && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < (e.r * .6 * e.depthScale + HITBOX) ** 2) p.dying = 8;
            }
        }
    }
    run.F.list = run.F.list.filter((b) => !b.dead);
}

function shotsTick(R) {
    const run = R.run;
    const S2 = run.shots;
    const targets = run.enemies.filter((e) => inPlane(e) && e.y > -10 && e.y < H);
    const bosses = [run.boss, run.midboss].filter((b) => b && b.phase && b.y > 0 && !b.leaving);
    let w = 0;
    for (let i = 0; i < S2.length; i++) {
        const s = S2[i];
        if (s.homing) {
            let tg = null; let bd = Infinity;
            for (const e of [...targets, ...bosses]) {
                const d = (e.x - s.x) ** 2 + (e.y - s.y) ** 2;
                if (d < bd) { bd = d; tg = e; }
            }
            if (tg) {
                const a = Math.atan2(tg.y - s.y, tg.x - s.x);
                const sp = 11;
                s.vx += (Math.cos(a) * sp - s.vx) * 0.18;
                s.vy += (Math.sin(a) * sp - s.vy) * 0.18;
            }
        }
        s.x += s.vx;
        s.y += s.vy;
        if (s.y < -30 || s.y > H + 20 || s.x < -30 || s.x > W + 30) continue;
        let hit = false;
        for (const e of targets) {
            if (e.dead) continue;
            if (Math.abs(e.x - s.x) < e.r * e.depthScale + 6 && Math.abs(e.y - s.y) < e.r * e.depthScale + 10) {
                damageEnemy(R, e, s.dmg, true);
                hit = true;
                break;
            }
        }
        if (!hit) {
            for (const b of bosses) {
                if (Math.abs(b.x - s.x) < 34 && Math.abs(b.y - s.y) < 40) {
                    damageBoss(R, b, s.dmg);
                    hit = true;
                    break;
                }
            }
        }
        if (hit) { run.sparks.push({ x: s.x, y: s.y, t: 26, kind: 'hit' }); continue; }
        S2[w++] = s;
    }
    S2.length = w;
}

function bossDefeated(R) {
    const run = R.run;
    run.phase = 'bossDown';
    const b = run.boss;
    run.F.cancelAll((x) => run.items.spawn('star', x.x, x.y, { auto: true }));
    for (let i = 0; i < 6; i++) run.deaths.push({ x: b.x + (Math.random() - 0.5) * 60, y: b.y + (Math.random() - 0.5) * 60, t: -i * 3, big: true });
    run.sceneEvents.push({ name: 'shake', amp: 12 }, { name: 'flash', amp: 1 });
    run.items.burst('powerBig', 3, b.x, b.y, 50);
    run.items.burst('point', 12, b.x, b.y, 60);
    run.items.autoCollectAll();
    sfx('enemyDie', R.frame);
    b.phase = null;
    startDialogue(R, getStageDialogue(run.stageN, run.teamId, 'post', { isBad: run.continues > 0 }), () => {
        bossMoveTo(b, b.x, -120, 70);
        run.phase = 'clear';
        run.clearT = 0;
        const bonus = 1000000 * run.stageN + run.graze * 100;
        run.clearBonus = bonus;
        run.score += bonus;
        run.banners.push({ key: 'stageClear', y: 300, t: 0, life: 200, value: bonus });
    });
}

function clearTick(R) {
    const run = R.run;
    run.clearT++;
    if (run.clearT === 1 && !run.practice && run.stageN < 6) {
        prepareStageScene(run.stageN + 1);
        music.preloadTrack(STAGE_INFO[run.stageN + 1].stage);
    }
    if (run.clearT === 60) music.fadeOutTrack(2.5);
    if (run.clearT >= 240) {
        saveHi(R);
        if (run.practice || run.stageN >= 6) {
            if (run.stageN >= 6 && !run.practice) beginEnding(R);
            else { R.state = 'title'; R.run = null; R.api = null; music.playTrack('title'); }
        } else {
            beginStage(R, run.stageN + 1);
        }
    }
}

const endingCgs = new Map();
function getEndingCg(name) {
    if (!name) return null;
    if (!endingCgs.has(name)) {
        const img = new Image();
        img.src = `assets/images/astral/endings/${name}.png`;
        endingCgs.set(name, img);
    }
    const img = endingCgs.get(name);
    return img.complete && img.naturalWidth > 0 ? img : null;
}

function recordEndingProgress(ending) {
    try {
        const raw = localStorage.getItem('astral.progress');
        const data = raw ? JSON.parse(raw) : {};
        const endings = Array.isArray(data.endings) ? data.endings : [];
        if (ending?.id && !endings.includes(ending.id)) endings.push(ending.id);
        const next = {
            ...data,
            endings,
            extraUnlocked: Boolean(data.extraUnlocked || ending?.unlocksExtra)
        };
        localStorage.setItem('astral.progress', JSON.stringify(next));
    } catch (_) { /* noop */ }
}

function playEndingTrack(id, fallback = 'title') {
    const track = music.hasTrack?.(id) ? id : fallback;
    music.playTrack(track);
}

function beginEnding(R, override = null) {
    const run = R.run;
    const route = override?.route || getRouteId(run.teamId);
    const isTrue = override?.isTrue !== undefined ? Boolean(override.isTrue) : run.continues === 0;
    const data = getEnding(route, isTrue);
    recordEndingProgress(data);
    prepareStageScene(data.scene || 1);
    getEndingCg(data.cg);
    if (data.staffCg) getEndingCg(data.staffCg);
    run.phase = 'ending';
    run.endT = 0;
    run.ending = {
        route,
        isTrue,
        data,
        stage: 'story', // story | staff | result
        page: 0,
        pageT: 0,
        staffY: H + 60,
        staffT: 0,
        resultT: 0
    };
    playEndingTrack(data.track, 'title');
}

function endingTick(R, code, point) {
    const run = R.run;
    const end = run.ending;
    if (!end) {
        R.state = 'title';
        R.run = null;
        R.api = null;
        return;
    }

    const tick = code === undefined && !point;
    const confirm = tick
        ? pressed(R, KEYS.z) || pressed(R, KEYS.enter)
        : Boolean(point) || code === KEYS.z || code === KEYS.enter;
    const cancel = tick ? pressed(R, KEYS.esc) : code === KEYS.esc;
    const fast = Boolean(R.keys[17] || R.keys[KEYS.z]);

    if (tick) run.endT++;

    if (end.stage === 'story') {
        const page = end.data.pages[end.page];
        const readyFrames = 45 + (page?.lines?.length || 1) * 34;
        if (tick) end.pageT += R.keys[17] ? 4 : 1;
        if (confirm) {
            if (end.pageT < readyFrames) {
                end.pageT = readyFrames;
            } else if (end.page + 1 < end.data.pages.length) {
                end.page++;
                end.pageT = 0;
                sfx('select');
            } else if (end.isTrue) {
                end.stage = 'staff';
                end.staffT = 0;
                end.staffY = H + 70;
                sfx('ok');
                playEndingTrack(end.data.staffTrack, 'title');
            } else {
                end.stage = 'result';
                end.resultT = 0;
                sfx('ok');
            }
        } else if (cancel && end.pageT > 20) {
            end.stage = end.isTrue ? 'staff' : 'result';
            end.staffT = 0;
            end.staffY = H + 70;
            end.resultT = 0;
            if (end.stage === 'staff') playEndingTrack(end.data.staffTrack, 'title');
        }
        return;
    }

    if (end.stage === 'staff') {
        const totalHeight = staffRollHeight();
        if (tick) {
            end.staffT++;
            end.staffY -= fast ? 3.2 : 0.85;
            if (end.staffY + totalHeight < -80) {
                end.stage = 'result';
                end.resultT = 0;
            }
        }
        if ((cancel || (confirm && end.staffT > 90 && !tick)) && end.staffT > 30) {
            end.stage = 'result';
            end.resultT = 0;
            sfx('select');
        }
        return;
    }

    if (end.stage === 'result') {
        if (tick) end.resultT++;
        if (end.resultT > 40 && (confirm || cancel)) {
            sfx('ok');
            R.state = 'title';
            R.run = null;
            R.api = null;
            music.playTrack('title');
        }
    }
}

function staffRollHeight() {
    let y = 0;
    for (const item of STAFF_ROLL) {
        if (item.kind === 'title') y += 110;
        else if (item.kind === 'heading') y += 54;
        else if (item.kind === 'credit') y += 52;
        else if (item.kind === 'fin') y += 120;
        else y += 36;
    }
    return y;
}

function saveHi(R) {
    if (R.run?.card) return;
    const s = R.run?.score || 0;
    if (s > R.hiScore) {
        R.hiScore = s;
        try { localStorage.setItem('astral.hiscore', String(s)); } catch (_) { /* noop */ }
    }
}

function overTick(R, code, point) {
    const run = R.run;
    const hit = key => code === undefined && !point ? pressed(R, key) : code === key;
    if (hit(KEYS.up) || hit(KEYS.down)) { run.overCursor = 1 - run.overCursor; sfx('select'); }
    if (point) {
        const i = Math.floor((point.y - H * .5 + 7) / 38 + .5);
        if (i < 0 || i > 1 || Math.abs(point.x - W / 2) > 126) return;
        run.overCursor = i;
    }
    if (point || hit(KEYS.z) || hit(KEYS.enter)) {
        sfx('ok');
        if (run.overCursor === 0) {
            saveHi(R);
            run.continues++;
            run.score = run.continues;
            run.lives = 2;
            run.bombs = 3;
            run.phase = run.continuePhase ?? 'stage';
            run.players.forEach((p) => { p.dying = 0; p.respawn = 40; p.invuln = 240; });
            music.resumeInterruptedTrack();
        } else {
            saveHi(R);
            R.state = 'title';
            R.run = null;
            R.api = null;
            music.playTrack('title');
        }
    }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
export function astralRender(R, g) {
    g.save();
    g.fillStyle = '#05070f';
    g.fillRect(0, 0, W, H);
    if (R.error) {
        g.fillStyle = '#fff';
        g.font = `16px ${HAN}`;
        g.fillText(`资源加载失败：${R.error}`, 24, 60);
        g.restore();
        return;
    }
    if (R.state === 'loading' || (R.state === 'play' && R.run.preparing)) {
        renderLoading(g, R.frame);
    } else if (R.state === 'cardResult') {
        renderPlay(R, g);
        renderCardResult(R, g, DIFFS[R.run.d]);
    } else if (R.state === 'play') {
        renderPlay(R, g);
    } else {
        renderMenu(R, g);
    }
    g.restore();
}

function renderLoading(g, f) {
    g.fillStyle = '#ffffff';
    g.font = `italic 600 18px ${LATIN}`;
    g.textAlign = 'right';
    g.fillText('Now Loading' + '.'.repeat((f >> 4) % 4), W - 24, H - 24);
}

const spellImgs = {};
function spellTex(id) {
    if (!(id in spellImgs)) {
        spellImgs[id] = null;
        const img = new Image();
        img.onload = () => { spellImgs[id] = img; };
        img.src = `assets/images/astral/textures/spell_${id}.png`;
    }
    return spellImgs[id];
}

function spellBackground(g, run, frame) {
    if (run.spellBg < 0.02) return;
    const b = run.boss?.phase?.kind === 'spell' ? run.boss : run.midboss;
    const color = CAST[b?.id || run.info.bossId]?.color || '#9fb6ff';
    g.save();
    g.globalAlpha = run.spellBg * .44;
    g.fillStyle = '#07040f';
    g.fillRect(0, 0, W, H);
    g.globalAlpha = run.spellBg;
    const grd = g.createRadialGradient(b?.x ?? W/2, b?.y ?? 150, 40, W/2, H*.3, H*.68);
    grd.addColorStop(0, `${color}55`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    // per-boss spell background (falls back to the generic overlay pattern)
    const sb = spellTex(b?.id || run.info.bossId);
    if (sb) {
        g.globalAlpha = run.spellBg * (.28 + .035 * run.accent);
        const tile = 384;
        const ox = (frame * 0.5) % tile;
        const oy = (frame * 0.8) % tile;
        for (let y = -tile; y < H + tile; y += tile) {
            for (let x = -tile; x < W + tile; x += tile) g.drawImage(sb, x + ox, y + oy - tile, tile, tile);
        }
    }
    const at = A.atlases.effects;
    const f = at?.frames.spellOverlay;
    if (f) {
        g.globalAlpha = run.spellBg * (sb ? 0.12 : 0.28);
        g.globalCompositeOperation = 'lighter';
        const tile = 256;
        const ox = (frame * 0.6) % tile;
        const oy = (frame * 0.9) % tile;
        for (let y = -tile; y < H + tile; y += tile) {
            for (let x = -tile; x < W + tile; x += tile) {
                g.drawImage(at.image, f.x, f.y, f.w, f.h, x + ox, y + oy, tile, tile);
            }
        }
    }
    g.restore();
}

function sceneContext(run) {
    const bp = run.bp;
    let sec = 'a1';
    let bpb = 4;
    let startBeat;
    if (run.phase === 'stage') {
        const cue = music.cueOf(run.info.stage);
        bpb = cue.beatsPerBar || 4;
        const bar = Math.floor(bp / bpb) + 1;
        const s = cue.sections?.find((x) => bar >= x.startBar && bar < x.endBar);
        if (s) startBeat = (s.startBar - 1) * bpb;
        sec = s ? s.name : (bar < 1 ? 'intro' : 'outro_loop');
    } else if (run.phase === 'bossIntro') {
        sec = 'outro_loop';
    } else if (run.phase === 'boss') {
        sec = run.card?.mid ? 'midboss' : 'boss';
        bpb = music.cueOf(run.trackId).beatsPerBar || 4;
    } else {
        sec = 'clear';
    }
    const events = run.sceneEvents.splice(0);
    const dynamics = music.dynamics(bp);
    if (dynamics) {
        for (const e of events) {
            if (e.name === 'motif') e.strength = .65 * e.strength + .35 * (.4 + .6 * dynamics.strength);
        }
    }
    return { sec, bp, bpb, startBeat, events, dynamics, spell: run.spellBg };
}

function renderPlay(R, g) {
    const run = R.run;
    const f = run.stageFrame;
    renderStageScene(g, run.stageN, f);
    spellBackground(g, run, run.spellFrame);
    if (run.backdropShade > .01) {
        g.fillStyle = `rgba(5, 6, 24, ${run.backdropShade * (run.stageN === 1 ? .17 : .26)})`;
        g.fillRect(0, 0, W, H);
    }

    // The enemy cut-in stays behind the field. The player's cast gets
    // the final pass, including its type and foreground particles.
    renderTakeoffs(g, run);
    const cast = !run.dialogue && run.bombFx.find(fx => fx.t < 91);
    if (!cast) renderCutin(g, run.cutin);
    renderStageTitle(g, run.stageTitle, run.stageN);
    renderBgm(g, run.bgm, run.team.coop);
    renderBanners(g, run.banners);
    for (const b of [run.midboss, run.boss]) if (b) renderBoss(g, b, run.spellFrame, run.accent, run.bp);
    for (const e of run.enemies) renderEnemy(g, e);
    renderDeaths(g, run.deaths.filter((d) => d.t >= 0));
    renderShots(g, run.shots, run.backdropShade);
    // hit sparks
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const s of run.sparks) {
        if (s.kind === 'graze') drawFrame(g, 'effects', `graze.${Math.min(7, s.t >> 1)}`, s.x, s.y, 1.2);
        else if (s.kind === 'hit') drawFrame(g, 'effects', `graze.${Math.min(7, (s.t - 26) >> 1)}`, s.x, s.y, .68, 0, .24);
        else if (s.kind === 'death') drawFrame(g, 'effects', 'playerDeath', s.x, s.y, 0.6 + s.t * 0.06, 0, Math.max(0, 1 - s.t / 40));
    }
    for (const fx of run.freezeFx) {
        g.strokeStyle = `rgba(190, 240, 255, ${1 - fx.t / 30})`;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(fx.x, fx.y, fx.r * (0.6 + fx.t / 75), 0, Math.PI * 2);
        g.stroke();
    }
    g.restore();
    run.items.render(g);
    renderBombFx(g, run);
    renderResources(g, run);
    // During its entrance the title crosses the playable area.
    const declaring = run.spellDec && run.spellDec.t < SPELL_SLIDE_END;
    if (declaring && !cast) renderSpellName(g, run.spellDec);
    for (const p of run.players) renderPlayer(g, p, f);
    run.F.render(g);

    // presentation
    g.save();
    const top = Math.min(...run.players.map(p => p.y));
    g.globalAlpha = Math.max(.19, Math.min(1, (top - 100) / 85));
    const activeBoss = (run.boss && run.boss.phase && !run.dialogue) ? run.boss : (run.midboss && run.midboss.phase ? run.midboss : null);
    renderHud(g, run, R.hiScore, DIFFS[run.d].name, activeBoss);
    if (activeBoss) renderBossBar(g, activeBoss, remainingSpells(activeBoss));
    if (!declaring || cast) renderSpellName(g, run.spellDec, !!cast);
    g.restore();
    if (activeBoss) renderEnemyMarker(g, activeBoss.x);
    for (const p of run.players) renderFocus(g, p, f);
    renderDialogue(g, run.dialogue, CAST);
    if (cast) {
        castPortrait(g, cast);
        castTitle(g, cast);
    }
    if (run.phase === 'over') renderOver(g, run);
    if (run.phase === 'ending') renderEnding(g, run, R);
}


function renderOver(g, run) {
    g.save();
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.fillRect(0, 0, W, H);
    g.textAlign = 'center';
    g.font = `700 34px ${HAN}`;
    g.fillStyle = '#ff9ab8';
    g.fillText('满身疮痍', W / 2, H * 0.38);
    ['继续游戏 (Continue)', '返回标题 (Quit)'].forEach((s, i) => {
        g.font = `${i === run.overCursor ? 'italic 700' : '500'} 20px ${HAN}`;
        g.fillStyle = i === run.overCursor ? '#ffffff' : '#8a8fa8';
        g.fillText(s, W / 2, H * 0.5 + i * 38);
    });
    g.restore();
}

function drawCoverImage(g, img, alpha = 1) {
    if (!img) return false;
    const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    g.save();
    g.globalAlpha = alpha;
    g.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    g.restore();
    return true;
}

function drawEndingBackdrop(g, run, R, cgName, dim = 0.58) {
    const end = run.ending;
    const fade = Math.min(1, run.endT / 50);
    renderStageScene(g, end.data.scene || 1, R.frame, { sec: 'title', bp: music.beatPosition(), bpb: 4 });
    const cg = getEndingCg(cgName);
    if (cg) drawCoverImage(g, cg, fade * 0.92);
    g.fillStyle = `rgba(4, 7, 18, ${dim * fade})`;
    g.fillRect(0, 0, W, H);
}

function renderEnding(g, run, R) {
    const end = run.ending;
    if (!end) return;
    g.save();

    if (end.stage === 'story') {
        drawEndingBackdrop(g, run, R, end.data.cg, 0.42);
        const page = end.data.pages[end.page];
        const pageFade = Math.min(1, end.pageT / 28);

        // Soft character portraits in upper-mid stage
        const portraits = page?.portraits || [];
        portraits.forEach((p, idx) => {
            const imgs = A.portraits[p.id];
            const img = imgs?.[p.mood] || imgs?.normal;
            if (!img) return;
            const ph = 400;
            const pw = img.naturalWidth ? (img.naturalWidth / img.naturalHeight) * ph : 270;
            const solo = portraits.length === 1;
            const cx = solo ? W / 2 : (p.side === 'left' ? W * 0.27 : W * 0.73);
            const bob = Math.sin(R.frame * 0.03 + idx * 1.7) * 4;
            g.save();
            g.globalAlpha = pageFade * 0.9;
            g.drawImage(img, cx - pw / 2, 130 + bob, pw, ph);
            g.restore();
        });

        // Lower cinematic gradient panel for narration readability
        const grad = g.createLinearGradient(0, 420, 0, H);
        grad.addColorStop(0, 'rgba(4, 7, 18, 0)');
        grad.addColorStop(0.26, 'rgba(4, 7, 18, 0.78)');
        grad.addColorStop(1, 'rgba(4, 7, 18, 0.96)');
        g.fillStyle = grad;
        g.fillRect(0, 420, W, H - 420);

        // Ending badge & title at top
        g.textAlign = 'center';
        g.globalAlpha = Math.min(1, run.endT / 45);
        g.font = `600 13px ${LATIN}`;
        g.fillStyle = end.isTrue ? '#ffe59c' : '#ffb0c4';
        g.fillText(end.data.code, W / 2, 54);
        g.font = `700 24px ${HAN}`;
        g.fillStyle = '#ffffff';
        g.fillText(end.data.title, W / 2, 86);
        g.font = `italic 13px ${LATIN}`;
        g.fillStyle = 'rgba(216, 228, 255, 0.78)';
        g.fillText(end.data.sub || '', W / 2, 108);

        // Story lines
        g.font = `500 17px ${HAN}`;
        const lines = page?.lines || [];
        lines.forEach((line, i) => {
            const a = Math.max(0, Math.min(1, (end.pageT - 18 - i * 32) / 28));
            g.globalAlpha = a;
            g.fillStyle = '#f2f6ff';
            g.fillText(line, W / 2, 548 + i * 38);
        });

        // Page indicator & prompt
        g.globalAlpha = 0.72;
        g.font = `500 12px ${HAN}`;
        g.fillStyle = '#b9c8ee';
        g.fillText(`${end.page + 1} / ${end.data.pages.length}　·　按 Z / 点击继续　(Esc 跳过)`, W / 2, H - 34);
        g.restore();
        return;
    }

    if (end.stage === 'staff') {
        drawEndingBackdrop(g, run, R, end.data.staffCg || end.data.cg, 0.56);
        g.textAlign = 'center';
        let y = end.staffY;
        for (const item of STAFF_ROLL) {
            if (item.kind === 'title') {
                if (y > -120 && y < H + 120) {
                    g.font = `700 32px ${HAN}`;
                    g.fillStyle = '#ffffff';
                    g.fillText(item.text, W / 2, y);
                    if (item.sub) {
                        g.font = `italic 15px ${LATIN}`;
                        g.fillStyle = '#cfe0ff';
                        g.fillText(item.sub, W / 2, y + 30);
                    }
                }
                y += 110;
            } else if (item.kind === 'heading') {
                if (y > -60 && y < H + 60) {
                    g.font = `700 14px ${LATIN}`;
                    g.fillStyle = '#ffe39a';
                    g.fillText(`— ${item.text} —`, W / 2, y);
                }
                y += 54;
            } else if (item.kind === 'credit') {
                if (y > -60 && y < H + 60) {
                    g.font = `500 12px ${HAN}`;
                    g.fillStyle = 'rgba(195, 212, 245, 0.78)';
                    g.fillText(item.role, W / 2, y);
                    g.font = `600 18px ${HAN}`;
                    g.fillStyle = '#f5f8ff';
                    g.fillText(item.name, W / 2, y + 23);
                }
                y += 52;
            } else if (item.kind === 'fin') {
                if (y > -100 && y < H + 100) {
                    g.font = `700 24px ${LATIN}`;
                    g.fillStyle = '#ffe59c';
                    g.fillText(item.text, W / 2, y);
                    if (item.sub) {
                        g.font = `italic 14px ${LATIN}`;
                        g.fillStyle = '#b9d4ff';
                        g.fillText(item.sub, W / 2, y + 32);
                    }
                }
                y += 120;
            } else {
                y += 36;
            }
        }

        // Top & bottom soft vignette for credits readability
        const topFade = g.createLinearGradient(0, 0, 0, 90);
        topFade.addColorStop(0, 'rgba(4, 7, 18, 0.92)');
        topFade.addColorStop(1, 'rgba(4, 7, 18, 0)');
        g.fillStyle = topFade;
        g.fillRect(0, 0, W, 90);

        const botFade = g.createLinearGradient(0, H - 90, 0, H);
        botFade.addColorStop(0, 'rgba(4, 7, 18, 0)');
        botFade.addColorStop(1, 'rgba(4, 7, 18, 0.95)');
        g.fillStyle = botFade;
        g.fillRect(0, H - 90, W, 90);

        g.globalAlpha = 0.65;
        g.font = `500 12px ${HAN}`;
        g.fillStyle = '#b9c8ee';
        g.fillText('按住 Z / Ctrl 加速　·　Esc 跳过演职员表', W / 2, H - 24);
        g.restore();
        return;
    }

    // Phase 3: Clear Result Summary Card
    drawEndingBackdrop(g, run, R, end.data.cg, 0.66);
    const a = Math.min(1, end.resultT / 30);
    g.globalAlpha = a;

    const cardX = 68, cardY = 148, cardW = W - 136, cardH = 472;
    g.fillStyle = 'rgba(8, 13, 30, 0.84)';
    g.fillRect(cardX, cardY, cardW, cardH);
    g.strokeStyle = end.isTrue ? 'rgba(255, 229, 156, 0.55)' : 'rgba(255, 176, 196, 0.5)';
    g.lineWidth = 1.5;
    g.strokeRect(cardX, cardY, cardW, cardH);

    g.textAlign = 'center';
    g.font = `700 13px ${LATIN}`;
    g.fillStyle = end.isTrue ? '#ffe59c' : '#ffb0c4';
    g.fillText(end.data.code, W / 2, cardY + 42);

    g.font = `700 28px ${HAN}`;
    g.fillStyle = '#ffffff';
    g.fillText(end.isTrue ? 'ALL CLEAR!' : 'STAGE 6 CLEAR', W / 2, cardY + 80);

    g.font = `500 15px ${HAN}`;
    g.fillStyle = '#cfe0ff';
    g.fillText(`「${end.data.title}」`, W / 2, cardY + 110);

    const rows = [
        ['难度 Difficulty', DIFFS[run.d]?.name || 'Normal'],
        ['出击组合 Team', run.team?.label || ''],
        ['最终得分 Score', String(run.score || 0).replace(/\B(?=(\d{3})+(?!\d))/g, ',')],
        ['擦弹总数 Graze', String(run.graze || 0)],
        ['符卡收取 Spells', `${run.spellsCleared || 0} / ${run.spellsTotal || 0}`],
        ['续关次数 Continues', String(run.continues || 0)],
        ['被弹 / 符卡 Miss / Bomb', `${run.misses || 0} / ${run.bombsUsed || 0}`]
    ];

    rows.forEach(([k, v], i) => {
        const ry = cardY + 158 + i * 32;
        g.textAlign = 'left';
        g.font = `500 14px ${HAN}`;
        g.fillStyle = 'rgba(205, 218, 248, 0.82)';
        g.fillText(k, cardX + 36, ry);
        g.textAlign = 'right';
        g.font = `600 15px ${HAN}`;
        g.fillStyle = '#ffffff';
        g.fillText(v, cardX + cardW - 36, ry);
    });

    g.textAlign = 'center';
    g.font = `600 14px ${HAN}`;
    if (end.isTrue) {
        g.fillStyle = '#ffe59c';
        g.fillText('★ Extra Stage「Da Capo」线索已解锁', W / 2, cardY + cardH - 54);
    } else if (end.data.hint) {
        g.fillStyle = '#ffb8cc';
        g.fillText(end.data.hint, W / 2, cardY + cardH - 54);
    }

    g.font = `500 13px ${HAN}`;
    g.fillStyle = 'rgba(205, 218, 248, 0.8)';
    g.fillText('按 Z / Enter 或点击返回标题', W / 2, cardY + cardH - 22);
    g.restore();
}

// --- menus -------------------------------------------------------------------
function renderMenu(R, g) {
    const m = R.menu;
    const f = R.frame;
    renderStageScene(g, 1, f, { sec: 'title', bp: music.beatPosition(), bpb: 4 });
    if (R.state === 'music') return renderRoom(R, g);
    if (R.state === 'spellsel') return renderCards(R, g);
    g.fillStyle = 'rgba(3, 5, 16, 0.45)';
    g.fillRect(0, 0, W, H);

    if (R.state === 'team' && m.spells) renderCardChoice(g, selectedCard(m));
    else renderLogo(g);

    if (R.state === 'title') {
        TITLE_ITEMS.forEach(({ label }, i) => drawMenuLabel(g, label, 532, TITLE_Y + i * TITLE_STEP, i === m.cursor, f));
    } else if (R.state === 'diff') {
        DIFFS.forEach((d, i) => drawDifficulty(g, d, W / 2, DIFF_Y + i * DIFF_STEP, i === m.diff, f));
    } else if (R.state === 'team') {
        renderTeamSelect(g, R);
    } else if (R.state === 'stagesel') {
        PRACTICE_LABELS.forEach((label, i) => menuItem(g, label, W - 50, STAGE_Y + i * STAGE_STEP, i === m.stage, f, 22));
    }
    if (R.state !== 'title') {
        g.save();
        g.font = `16px ${HAN}`;
        g.fillStyle = '#d1def6';
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        g.fillText('‹  返回', 560, 46);
        g.restore();
    }
}

function renderLogo(g) {
    g.save();
    g.textAlign = 'left';
    g.shadowColor = 'rgba(120, 180, 255, 0.8)';
    g.shadowBlur = 18;
    g.fillStyle = '#ffffff';
    g.font = `700 22px ${HAN}`;
    g.fillText('东方', 52, 120);
    g.font = `700 64px ${HAN}`;
    g.fillText('星蚀夜', 46, 190);
    g.shadowBlur = 8;
    g.font = `italic 600 24px ${LATIN}`;
    g.fillStyle = '#cfe0ff';
    g.fillText('～ Frozen Astral Orrery', 105, 228);
    g.restore();
}

function menuItem(g, text, x, y, sel, f, size = 30) {
    g.save();
    g.textAlign = 'right';
    g.font = `italic 700 ${size}px ${LATIN}, ${HAN}`;
    g.shadowColor = 'rgba(0,0,0,0.9)';
    g.shadowBlur = 6;
    g.fillStyle = sel ? '#ffffff' : 'rgba(150, 160, 190, 0.75)';
    const jx = sel ? Math.sin(f * 0.15) * 1.5 : 0;
    g.fillText(text, x + jx, y);
    if (sel) {
        g.shadowBlur = 0;
        g.fillStyle = 'rgba(255, 150, 200, 0.85)';
        g.fillRect(x - g.measureText(text).width, y + 8, g.measureText(text).width, 2);
    }
    g.restore();
}

function renderTeamSelect(g, R) {
    const m = R.menu;
    const id = TEAM_ORDER[m.team];
    const team = TEAMS[id];
    const members = team.coop ? ['cirno', 'daiyousei'] : [...new Set([team.fast, team.slow])];
    const h = 550;
    members.forEach((c, i) => {
        const img = A.portraits[c]?.normal;
        if (!img) return;
        const w = img.width * (h / img.height);
        const x = members.length === 1 ? W / 2 - w / 2 : (i === 0 ? W * 0.02 : W * 0.98 - w);
        g.save();
        g.globalAlpha = Math.min(1, m.t / 12);
        if (members.length > 1 && i === 1) {
            g.translate(x + w, 0);
            g.scale(-1, 1);
            g.drawImage(img, 0, H - h - 60, w, h);
        } else {
            g.drawImage(img, x, H - h - 60, w, h);
        }
        g.restore();
    });
    g.save();
    g.textAlign = 'center';
    g.fillStyle = 'rgba(4, 6, 20, 0.7)';
    g.fillRect(0, H - 144, W, 84);
    g.font = `700 26px ${HAN}`;
    g.fillStyle = '#ffffff';
    g.fillText('◀', TEAM_SIDE / 2, H - 108);
    g.fillText(team.label, W / 2, H - 108);
    g.fillText('▶', W - TEAM_SIDE / 2, H - 108);
    g.font = `15px ${HAN}`;
    g.fillStyle = '#cfe0ff';
    g.fillText(team.sub, W / 2, H - 81);
    g.restore();
}

// ---------------------------------------------------------------------------
// lifecycle helpers for game.js
// ---------------------------------------------------------------------------
export function astralPause(R) {
    music.pauseTrack();
    if (R.state !== 'play') return;
    R.clickAdvance = false;
    for (const p of R.run.players) p.pointer = null;
    openPause(R, DIFFS[R.run.d].name);
}

export function astralMenuInput(R, code, point) {
    if (R.state !== 'play') {
        if (code === KEYS.esc) return goBack(R);
        if (R.state !== 'loading') {
            // Handle taps even when keyup precedes the next animation frame.
            if (code != null) R.prev[code] = 1;
            menuTick(R, code, point);
        }
        return;
    }
    if (!R.pauseMenu) {
        if (R.run.phase !== 'over' && R.run.phase !== 'ending') return;
        if (code != null) R.prev[code] = 1;
        if (R.run.phase === 'over') overTick(R, code, point);
        else endingTick(R, code, point);
        return;
    }
    const action = pauseInput(R, code, point);
    if (!action) return;
    if (action !== 'resume') {
        saveHi(R);
        sfx('ok');
        if (action === 'exit') return 'exit';
        if (action === 'retry') startRun(R, R.run.practice ? R.run.stageN : 1, R.run.card);
        if (action === 'cards') returnToCards(R);
        if (action === 'title') {
            R.state = 'title';
            R.run = R.api = null;
            R.menu.t = 0;
            music.playTrack('title');
        }
    }
    return 'resume';
}
export function astralResume(R) {
    // B also backs out of the pause menu. Do not spend a bomb until the
    // button has been released and pressed again in play.
    if (R.run && !R.run.team.coop && R.gamepad?.buttons?.[1]?.pressed) {
        R.run.players[0].input._bomb = true;
    }
    if (!R.room?.paused) music.resumeTrack();
}
export function astralStop() { music.stopTrack(0.2); }

export { PORTRAIT_IDS, BOSS_IDS };
