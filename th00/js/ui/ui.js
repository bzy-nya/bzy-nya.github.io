// DOM references
import { TH00_DEFAULT_MODE, TH00_INPUT_STATE, TH00_MODE_MAP } from '../core/config.js';
import {
    clickAdvanceCampaignDialogue,
    game,
    isCampaignMode,
    preloadGameAssets,
    setBulletGenerator,
    setGameCallbacks
} from '../core/game.js';
import { playSound } from './audio.js';
import { createControlGuide } from './controlGuide.js';

let canvas_dom, game_container_dom, scr, grz_dom, fps_dom, info_dom, updateGuide, devices, padButton;
let mouseButtons = 0;
let isStartingGame = false;
const modeControls = '#other-modes summary, .controls-container button';
let loadFailed = false;
let gamepadWarning = '';
let lastInfo;
let previousGamepadButtons = {
    shoot: false,
    pause: false
};

// Initialize UI
export function initUI() {
    // Get DOM references
    canvas_dom = document.getElementById("canvas");
    game_container_dom = document.querySelector('.game-container');
    scr = canvas_dom.getContext("2d", { alpha: false });
    scr.fillStyle = '#000';
    scr.fillRect(0, 0, canvas_dom.width, canvas_dom.height);
    grz_dom = document.getElementById("graze");
    fps_dom = document.getElementById("fps");
    info_dom = document.getElementById("info");
    lastInfo = info_dom.textContent;
    devices = document.querySelector('.segmented');
    padButton = document.getElementById('input_gamepad');
    updateGuide = createControlGuide(document.getElementById('control_hint'));
    set_mode(TH00_DEFAULT_MODE);
    setupEventListeners();
    pollGamepadControls();
}

// Set up all event listeners
function setupEventListeners() {
    // Keyboard events
    document.addEventListener("keyup", handleKeyUp);
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("keydown", handleGameControls);
    // Keep keyboard navigation available, but return the keys to the game after a pointer click.
    document.querySelectorAll(modeControls).forEach(control => {
        control.addEventListener('click', event => {
            if (event.detail) control.blur();
        });
    });
    
    // Mouse events
    canvas_dom.addEventListener("mousemove", handleMouseMove);
    canvas_dom.addEventListener("mouseleave", clearPointer);
    let wheelDelta = 0, lastWheel = 0;
    canvas_dom.addEventListener('wheel', e => {
        const state = game.campaign?.state;
        if ((state !== 'spellsel' && state !== 'music') || !game.state.isRunning || e.ctrlKey || !e.deltaY) return;
        e.preventDefault();
        if (game.campaign.room?.drag) return;
        if (e.timeStamp - lastWheel > 180 || wheelDelta * e.deltaY < 0) wheelDelta = 0;
        lastWheel = e.timeStamp;
        wheelDelta += e.deltaMode ? Math.sign(e.deltaY) : e.deltaY / (state === 'music' ? 32 : 46);
        const rows = Math.trunc(wheelDelta);
        wheelDelta -= rows;
        if (rows) game.campaignInput(null, { phase: 'wheel', rows: Math.max(-3, Math.min(3, rows)) });
    }, { passive: false });
    game_container_dom.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mousemove", e => {
        if (game.campaign?.room?.drag) game.campaignPointer(e.clientX, e.clientY, 'move');
    });
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("blur", clearActiveInput);
    document.addEventListener("visibilitychange", () => {
        // WebAudio can keep running while the browser suspends animation.
        if (document.hidden && game.campaign && game.state.isRunning) {
            game.pause();
        } else if (!document.hidden && game.campaign?.state === 'music' && game.state.isPaused) {
            game.resume();
        }
    });
    game_container_dom.addEventListener("contextmenu", (e) => e.preventDefault());
    
    // Gamepad events
    window.addEventListener("gamepadconnected", refreshGamepad);
    window.addEventListener("gamepaddisconnected", refreshGamepad);
}

// Keyboard event handlers
function handleKeyUp(e) {
    TH00_INPUT_STATE.keys[e.keyCode] = false;
    game.scene.player.precisionMode = e.shiftKey;
}

function isModeControlKey(e) {
    return (e.key === 'Enter' || e.key === ' ') && e.target.matches?.(modeControls);
}

function handleKeyDown(e) {
    if (isModeControlKey(e)) return;
    if ((e.keyCode === 90 || e.keyCode === 27 || (37 <= e.keyCode && e.keyCode <= 40)) &&
        e.target.matches?.(modeControls)) e.target.blur();
    if(37 <= e.keyCode && e.keyCode <= 40) {
        e.preventDefault();
    }
    if (e.keyCode === 27 || e.keyCode === "Z".charCodeAt(0) || (isCampaignMode() && (e.keyCode === 32 || e.keyCode === 13))) {
        e.preventDefault();
    }
    TH00_INPUT_STATE.keys[e.keyCode] = true;
    game.scene.player.precisionMode = e.shiftKey;
}

function clearGameEffects() {
    const overlay = document.getElementById('game-over-overlay');
    if (overlay) {
        overlay.remove();
    }

    const effectsContainer = document.querySelector('.effects-container');
    if (effectsContainer) {
        effectsContainer.remove();
    }
}

async function startOrResumeGame() {
    if (isStartingGame) return;
    clearGameEffects();

    if (!game.state.hasStarted || game.state.isGameOver || game.state.isStageClear ) {
        isStartingGame = true;
        loadFailed = false;
        try {
            await preloadGameAssets();
            game.stop();
            game.init(scr);
        } catch (error) {
            console.error(error);
            loadFailed = true;
        } finally {
            isStartingGame = false;
        }
        return;
    }

    if (game.state.isPaused) game.resume();
}

function handleGameControls(e) {
    if (isModeControlKey(e)) return;
    const campaign = game.campaign;
    if (campaign && (campaign.pauseMenu || e.keyCode === 27 ||
        (game.state.isRunning && (campaign.state !== 'play' || campaign.run?.phase === 'over')))) {
        if (!e.repeat) game.campaignInput(e.keyCode);
        return;
    }
    if (e.repeat && (e.keyCode === "Z".charCodeAt(0) || e.keyCode === 27)) {
        return;
    }

    if(e.keyCode == "Z".charCodeAt(0) && (isCampaignMode() || game.settings.inputMode !== "mouse")) {
        startOrResumeGame();
    }

    if (e.keyCode === 27 && game.state.isRunning) game.pause();
}

// Co-op always assigns the mouse to 2P, regardless of the solo device.
function pointerPilot() {
    const campaign = game.campaign;
    const run = campaign?.run;
    if (!game.state.isRunning || campaign?.state !== 'play' ||
        run.preparing || run.dialogue || game.settings.autoplay ||
        (run.phase !== 'stage' && run.phase !== 'boss')) return null;
    if (run.team.coop) return run.players[1];
    return game.settings.inputMode === 'mouse' ? run.players[0] : null;
}

function clearPointer() {
    mouseButtons = 0;
    const players = game.campaign?.run?.players;
    if (players) for (const p of players) p.pointer = null;
}

function updateMousePosition(e, pilot) {
    const rect = canvas_dom.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    if (pilot) {
        // The CSS border isn't playable space. Keep the four corners of
        // the target inside the field, including on a scaled-down canvas.
        const x = (mouseX - canvas_dom.clientLeft) * canvas_dom.width / canvas_dom.clientWidth;
        const y = (mouseY - canvas_dom.clientTop) * canvas_dom.height / canvas_dom.clientHeight;
        const pointer = pilot.pointer ??= {};
        pointer.x = Math.min(canvas_dom.width - 14, Math.max(14, x));
        pointer.y = Math.min(canvas_dom.height - 26, Math.max(34, y));
        return pointer;
    }

    TH00_INPUT_STATE.mouseX = mouseX * (canvas_dom.width / rect.width);
    TH00_INPUT_STATE.mouseY = mouseY * (canvas_dom.height / rect.height);
}

// Mouse event handler
function handleMouseMove(e) {
    if (game.campaign?.pauseMenu) return;
    const pilot = pointerPilot();
    if (pilot || game.settings.inputMode === "mouse") updateMousePosition(e, pilot);
}

function inCampaignMenu(R) {
    return R && (R.pauseMenu || R.state !== 'play' || R.run.phase === 'over' || R.run.phase === 'ending');
}

function handleMouseDown(e) {
    mouseButtons = e.buttons;
    if (inCampaignMenu(game.campaign)) {
        e.preventDefault();
        if (e.button === 0) game.campaignPointer(e.clientX, e.clientY, 'down');
        return;
    }

    const pilot = pointerPilot();
    if (pilot) {
        e.preventDefault();
        const pointer = updateMousePosition(e, pilot);
        if (e.button === 0) {
            if (pilot.coop) pointer.focus = true;
            else pointer.shoot = true;
        }
        if (e.button === 1) pointer.bomb = true;
        if (e.button === 2) {
            pointer.special = true;
            if (!pilot.coop) pointer.specialTap = true;
        }
        return;
    }

    if (e.button !== 0) return;

    if (isCampaignMode() && game.state.isRunning && clickAdvanceCampaignDialogue()) {
        e.preventDefault();
        return;
    }

    // A click on the black canvas starts any mode without changing the pilot's device.
    if (game.settings.inputMode === 'mouse') {
        updateMousePosition(e);
        TH00_INPUT_STATE.mouseDown = true;
    } else if (game.state.hasStarted || e.target !== canvas_dom) return;

    e.preventDefault();
    startOrResumeGame();
}

function handleMouseUp(e) {
    mouseButtons &= e.buttons;
    const pilot = pointerPilot();
    if (e.button === 2 && pilot?.pointer && !pilot.coop) pilot.pointer.special = false;
    if (e.button !== 0) return;
    if (game.campaign?.room?.drag) game.campaignPointer(e.clientX, e.clientY, 'up');
    if (pilot?.pointer) pilot.pointer.focus = pilot.pointer.shoot = false;
    TH00_INPUT_STATE.mouseDown = false;
}

function clearActiveInput() {
    if (game.campaign?.room) game.campaign.room.drag = null;
    clearPointer();
    TH00_INPUT_STATE.mouseDown = false;
    TH00_INPUT_STATE.keys.fill(false);
    game.scene.player.precisionMode = false;
    previousGamepadButtons.shoot = false;
    previousGamepadButtons.pause = false;
}

// Gamepad discovery is independent of the selected device. A browser may
// expose an empty list until the user presses a button, or deny access.
function get_gamepad() {
    try {
        return navigator.getGamepads?.() || navigator.webkitGetGamepads?.() || [];
    } catch {
        return [];
    }
}

function getActiveGamepad() {
    return Array.from(get_gamepad()).find(pad => pad && pad.connected !== false) || null;
}

function refreshGamepad() {
    const pad = getActiveGamepad();
    if (padButton.disabled !== !pad) {
        padButton.disabled = !pad;
        padButton.title = pad ? '' : '连接手柄并按任意键启用';
    }
    if (pad) gamepadWarning = '';
    else if (game.settings.inputMode === 'gamepad') {
        setInputMode('keyboard', 'default');
        gamepadWarning = '手柄已断开，已切换到键盘。';
    }
    return pad;
}

function isGamepadButtonPressed(gamepad, index) {
    return !!(gamepad?.buttons?.[index]?.pressed);
}

function pollGamepadControls() {
    const pad = refreshGamepad();
    const gamepad = game.settings.inputMode === 'gamepad' ? pad : null;
    if (game.campaign) game.campaign.gamepad = gamepad;
    syncGameUI(gamepad);
    const shootPressed = isGamepadButtonPressed(gamepad, 0);
    const pausePressed = isGamepadButtonPressed(gamepad, 9);
    const menu = inCampaignMenu(game.campaign);

    if (shootPressed && !previousGamepadButtons.shoot) {
        if (menu) game.campaignInput(90);
        else if (game.campaign?.run?.dialogue) clickAdvanceCampaignDialogue();
        else startOrResumeGame();
    }

    if (pausePressed && !previousGamepadButtons.pause) {
        if (game.campaign) game.campaignInput(27);
        else if (game.state.isRunning) game.pause();
    }
    if (menu && gamepad) {
        const arrow = [12, 13, 14, 15, 1, 2].find(i => isGamepadButtonPressed(gamepad, i));
        if (arrow && arrow !== previousGamepadButtons.arrow) {
            game.campaignInput(({12: 38, 13: 40, 14: 37, 15: 39, 1: 88, 2: 32})[arrow]);
        }
        previousGamepadButtons.arrow = arrow;
    } else previousGamepadButtons.arrow = null;

    previousGamepadButtons.shoot = shootPressed;
    previousGamepadButtons.pause = pausePressed;
    requestAnimationFrame(pollGamepadControls);
}

function setActiveButton(selector, activeId) {
    document.querySelectorAll(selector).forEach((element) => {
        element.classList.toggle('active', element.id === activeId);
        element.setAttribute('aria-pressed', String(element.id === activeId));
    });
}

function setExclusiveMode(settingName, buttonId, value, excludedSettingName, excludedButtonId) {
    if (excludedSettingName && value && game.settings[excludedSettingName]) {
        game.settings[excludedSettingName] = false;
        document.getElementById(excludedButtonId).classList.remove('active');
        document.getElementById(excludedButtonId).setAttribute('aria-pressed', 'false');
    }

    if (value) {
        clearPointer();
        game.scene.player.pilotKeys = null;
        for (const p of game.campaign?.run?.players ?? []) p.pilotKeys = null;
    }
    game.scene.player.precisionMode = !!TH00_INPUT_STATE.keys[16];
    game.settings[settingName] = value;
    document.getElementById(buttonId).classList.toggle('active', value);
    document.getElementById(buttonId).setAttribute('aria-pressed', String(value));
}

let deviceLayout = '';
function isCoop() {
    const R = game.campaign;
    return !!(R?.run?.team.coop || R?.previewCoop);
}

function syncGameUI(gamepad) {
    // Keep routine events out of the live region, including pause and menu changes.
    const info = loadFailed || game.campaign?.error
        ? '资源加载失败，请刷新后重试。'
        : gamepadWarning || 'Cirno happy~';
    if (info !== lastInfo) {
        info_dom.textContent = info;
        lastInfo = info;
    }
    const coop = isCoop();
    const layout = coop ? 'coop' : game.settings.inputMode;
    if (deviceLayout !== layout) {
        devices.classList.toggle('coop', coop);
        for (const button of devices.children) {
            const active = coop ? button !== padButton : button.id === 'input_' + layout;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        }
        deviceLayout = layout;
    }
    const pilot = pointerPilot();
    if (!pilot && game.campaign?.run?.players.some(p => p.pointer)) clearPointer();
    const hide = isCampaignMode() ? !!pilot?.pointer : game.settings.inputMode === 'mouse' && !game.settings.autoplay;
    const cursor = hide ? 'none' : 'default';
    if (canvas_dom.style.cursor !== cursor) canvas_dom.style.cursor = cursor;
    updateGuide(game, isCampaignMode(), coop, TH00_INPUT_STATE, gamepad, mouseButtons);
}

// Game mode and settings functions
function set_mode(modeNumber) {
    const generatorName = TH00_MODE_MAP[modeNumber];
    if (!generatorName) return;
    if (game.scene.currentGeneratorName !== generatorName && !setBulletGenerator(generatorName)) return;

    setActiveButton('.mode', `mode${modeNumber}`);
    const otherModes = document.getElementById('other-modes');
    otherModes.open = !isCampaignMode();
    document.getElementById('selected-mode').textContent = isCampaignMode()
        ? '' : document.getElementById(`mode${modeNumber}`).textContent.trim();
}

function set_observe() {
    setExclusiveMode('observer', 'show_only', !game.settings.observer, 'autoplay', 'auto_play');
}

function set_autoplay() {
    setExclusiveMode('autoplay', 'auto_play', !game.settings.autoplay, 'observer', 'show_only');
}

function setInputMode(modeName, cursor) {
    gamepadWarning = '';
    game.settings.inputMode = modeName;
    if (game.campaign && modeName !== 'gamepad') game.campaign.gamepad = null;
    canvas_dom.style.cursor = cursor;
    TH00_INPUT_STATE.mouseDown = false;
    game.scene.player.precisionMode = !!TH00_INPUT_STATE.keys[16];
    if (!isCoop()) clearPointer();
}

function set_keyboard() { setInputMode('keyboard', 'default'); }

function set_mouse() { setInputMode('mouse', 'none'); }

function set_gamepad() {
    const activeGamepad = getActiveGamepad();
    
    if (!activeGamepad) {
        gamepadWarning = '未检测到手柄，请连接后按任意按钮激活。';
        return;
    }
    
    setInputMode('gamepad', 'default');
}

// Enhanced graze effect with color parameter
function showGrazeEffect(x, y, color = 'rgba(255,255,255,0.8)') {
    // Create container if it doesn't exist
    let container = document.querySelector('.effects-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'effects-container';
        game_container_dom.appendChild(container);
    }
    
    // Create the effect element
    const effect = document.createElement('div');
    effect.className = 'graze-effect';
    
    // Position it at the bullet's location
    const rect = canvas_dom.getBoundingClientRect();
    const scaleX = canvas_dom.width / rect.width;
    const scaleY = canvas_dom.height / rect.height;
    
    effect.style.left = `${x / scaleX}px`;
    effect.style.top = `${y / scaleY}px`;
    
    // Use the bullet's color for the effect or default to white
    effect.style.background = `radial-gradient(circle, ${color} 0%, rgba(255,255,255,0) 70%)`;
    
    // Add to container
    container.appendChild(effect);
    
    effect.addEventListener('animationend', () => {
        effect.remove();
        if (container.children.length === 0) {
            container.remove();
        }
    }, { once: true });

    // Add sound effect if available - now throttled
    if (typeof playSound === 'function') {
        playSound('graze', game.performance.frameCount);
    }
}

// Game over handler
function onGameOver(x, y) {
    const restartHint = game.settings.inputMode === "mouse"
        ? "按左键重新开始"
        : "按 Z 重新开始";
    const seconds = Math.max(0, game.scene.stageFrame / 60);

    // Create game over text overlay with ID for later removal
    const overlay = document.createElement('div');
    overlay.className = 'game-over-overlay result-overlay result-overlay--fail';
    overlay.id = 'game-over-overlay';
    overlay.innerHTML = `
        <div class="result-copy">
            <span class="result-title">满身疮痍</span>
            <div class="result-line">
                <span>Graze       ${game.graze}</span>
                <span>Survive       ${formatTime(seconds)}</span>
            </div>
            <small class="result-hint">${restartHint}</small>
        </div>
    `;
    game_container_dom.appendChild(overlay);
    
    // Add sound effect if available
    if (typeof playSound === 'function') {
        playSound('gameOver');
    }
}

function onStageClear(result) {
    let container = document.querySelector('.effects-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'effects-container';
        game_container_dom.appendChild(container);
    }

    const overlay = document.createElement('div');
    overlay.className = 'game-over-overlay result-overlay result-overlay--clear';
    overlay.id = 'game-over-overlay';
    overlay.innerHTML = `
        <div class="result-copy">
            <span class="result-title">Stage Clear</span>
            <div class="result-line">
                <span>Graze ${result.graze}</span>
            </div>
        </div>
    `;
    game_container_dom.appendChild(overlay);
}

function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const rest = Math.floor(seconds % 60).toString().padStart(2, '0');
    return `${minutes}:${rest}`;
}

// Game update callback handler
function onGameStatUpdate(fps, graze) {
    // Paint the final AI decision in the same frame as the player sprite.
    if (game.settings.autoplay) updateGuide(game, isCampaignMode(), isCoop(), TH00_INPUT_STATE, null, 0);
    // Update graze counter every frame
    grz_dom.innerHTML = `Graze: ${graze}`;
    
    if (game.performance.frameCount % 10 === 0) {
        fps_dom.innerHTML = `FPS: ${fps}`;
    }
};

async function previewEnding(route = 'pair', isTrue = true) {
    if (!isCampaignMode()) set_mode(9);
    if (!game.campaign) await startOrResumeGame();
    const R = game.campaign;
    if (!R) return;
    while (R.state === 'loading' && !R.error) {
        await new Promise((resolve) => setTimeout(resolve, 40));
    }
    if (R.error) throw new Error(R.error);
    R.previewEnding(route, isTrue);
}

// Explicitly make functions available globally for HTML onclick handlers
window.set_mode = set_mode;
window.set_observe = set_observe;
window.set_autoplay = set_autoplay;
window.set_keyboard = set_keyboard;
window.set_mouse = set_mouse;
window.set_gamepad = set_gamepad;
window.previewEnding = previewEnding;

setGameCallbacks({
    onGameOver,
    onGameStatUpdate,
    onStageClear,
    showGrazeEffect,
    getGamepad: get_gamepad
});
