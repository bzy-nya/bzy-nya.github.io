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

let canvas_dom, game_container_dom, scr, grz_dom, fps_dom, info_dom, control_hint_dom;
let isStartingGame = false;
const modeControls = '#other-modes summary, .mode';
let loadFailed = false;
let gamepadWarning = '';
let lastInfo;
let previousGamepadButtons = {
    shoot: false,
    pause: false
};

const CONTROL_HINTS = {
    keyboard: '键盘：Z 开始 / 射击 / 继续，方向键或 WASD 移动，Shift 精准移动，Esc 暂停。',
    mouse: '鼠标：移动鼠标控制位置，按住左键开始 / 射击 / 继续，Esc 暂停。',
    gamepad: '手柄：A / 按钮 0 开始 / 射击 / 继续，左摇杆移动，L2 精准移动，Start 暂停。'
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
    control_hint_dom = document.getElementById("control_hint");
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
    canvas_dom.addEventListener("mouseleave", clearCoopPointer);
    game_container_dom.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("blur", clearActiveInput);
    document.addEventListener("visibilitychange", () => {
        // WebAudio can keep running while the browser suspends animation.
        if (document.hidden && game.campaign && game.state.isRunning) {
            game.pause();
        }
    });
    game_container_dom.addEventListener("contextmenu", (e) => e.preventDefault());
    
    // Gamepad events
    window.addEventListener("gamepadconnected", handleGamepadConnected);
    window.addEventListener("gamepaddisconnected", handleGamepadDisconnected);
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
        (game.state.isRunning && campaign.state !== 'play'))) {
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

// The co-op pilot owns her pointer independently of the arcade input mode.
function coopPilot() {
    const campaign = game.campaign;
    const run = campaign?.run;
    if (!game.state.isRunning || campaign?.state !== 'play' || !run?.team.coop ||
        run.preparing || run.dialogue || game.settings.autoplay ||
        (run.phase !== 'stage' && run.phase !== 'boss')) return null;
    return run.players[1];
}

function clearCoopPointer() {
    const p = game.campaign?.run?.players[1];
    if (p) p.pointer = null;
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
    const pilot = coopPilot();
    if (pilot || game.settings.inputMode === "mouse") updateMousePosition(e, pilot);
}

function handleMouseDown(e) {
    if (game.campaign?.pauseMenu) {
        e.preventDefault();
        if (e.button === 0) game.pauseClick(e.clientX, e.clientY);
        return;
    }

    const pilot = coopPilot();
    if (pilot) {
        e.preventDefault();
        const pointer = updateMousePosition(e, pilot);
        if (e.button === 0) pointer.focus = true;
        if (e.button === 1) pointer.bomb = true;
        if (e.button === 2) pointer.special = true;
        return;
    }

    if (e.button !== 0) return;

    if (isCampaignMode() && game.state.isRunning && clickAdvanceCampaignDialogue()) {
        e.preventDefault();
        return;
    }

    if (game.settings.inputMode !== "mouse") return;

    e.preventDefault();
    updateMousePosition(e);
    TH00_INPUT_STATE.mouseDown = true;
    startOrResumeGame();
}

function handleMouseUp(e) {
    if (e.button !== 0) return;
    const pointer = game.campaign?.run?.players[1]?.pointer;
    if (pointer) pointer.focus = false;
    TH00_INPUT_STATE.mouseDown = false;
}

function clearActiveInput() {
    clearCoopPointer();
    TH00_INPUT_STATE.mouseDown = false;
    TH00_INPUT_STATE.keys.fill(false);
    game.scene.player.precisionMode = false;
    previousGamepadButtons.shoot = false;
    previousGamepadButtons.pause = false;
}

// Gamepad event handlers
function handleGamepadConnected() {
    gamepadWarning = '';
}

function handleGamepadDisconnected() {
    if (game.settings.inputMode === 'gamepad' && !getActiveGamepad()) {
        gamepadWarning = '手柄已断开，请重新连接或切换操作方式。';
    }
}

// Gamepad utilities
function get_gamepad() {
    // Use standard API first, fallback to WebKit if needed
    const gamepads = navigator.getGamepads 
        ? navigator.getGamepads() 
        : (navigator.webkitGetGamepads 
            ? navigator.webkitGetGamepads() 
            : []);
    
    // Return the array of gamepads or an empty array if none available
    return gamepads || [];
}

function getActiveGamepad() {
    return Array.from(get_gamepad()).find((pad) => pad && pad.connected !== false) || null;
}

function isGamepadButtonPressed(gamepad, index) {
    return !!(gamepad?.buttons?.[index]?.pressed);
}

function pollGamepadControls() {
    syncGameUI();
    const gamepad = game.settings.inputMode === "gamepad" ? getActiveGamepad() : null;
    const shootPressed = isGamepadButtonPressed(gamepad, 0);
    const pausePressed = isGamepadButtonPressed(gamepad, 9);

    if (shootPressed && !previousGamepadButtons.shoot) {
        if (game.campaign?.pauseMenu) game.campaignInput(90);
        else startOrResumeGame();
    }

    if (pausePressed && !previousGamepadButtons.pause) {
        if (game.campaign) game.campaignInput(27);
        else if (game.state.isRunning) game.pause();
    }
    if (game.campaign?.pauseMenu && gamepad) {
        const arrow = [12, 13, 14, 15, 1].find(i => isGamepadButtonPressed(gamepad, i));
        if (arrow && arrow !== previousGamepadButtons.arrow) {
            game.campaignInput(({12: 38, 13: 40, 14: 37, 15: 39, 1: 88})[arrow]);
        }
        previousGamepadButtons.arrow = arrow;
    }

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
    }

    game.settings[settingName] = value;
    document.getElementById(buttonId).classList.toggle('active', value);
}

let coopHint = false;
function syncGameUI() {
    // Keep routine events out of the live region, including pause and menu changes.
    const info = loadFailed || game.campaign?.error
        ? '资源加载失败，请刷新后重试。'
        : gamepadWarning || 'Cirno happy~';
    if (info !== lastInfo) {
        info_dom.textContent = info;
        lastInfo = info;
    }
    const coop = !!game.campaign?.run?.team.coop;
    if (coop !== coopHint) updateControlHint();
    const pilot = coopPilot();
    if (coop && !pilot) clearCoopPointer();
    const hide = isCampaignMode() ? !!pilot?.pointer : game.settings.inputMode === 'mouse';
    const cursor = hide ? 'none' : 'default';
    if (canvas_dom.style.cursor !== cursor) canvas_dom.style.cursor = cursor;
}

function updateControlHint() {
    if (!control_hint_dom) return;
    coopHint = !!game.campaign?.run?.team.coop;
    if (isCampaignMode()) {
        control_hint_dom.innerHTML = coopHint
            ? '双人同屏 · 双方自动射击<br>1P 琪露诺　方向键或 WASD 移动，Q 或 Shift 低速，E 符卡，R 蓄力冻结。<br>2P 大妖精　鼠标移动，按住左键低速，右键瞬移，中键或空格施放符卡。<br>Esc 打开暂停菜单。'
            : 'Z 开始、确定或射击，方向键或 WASD 移动，Shift 低速并切换组合角色，X 符卡，C 特技，Ctrl 快进对话。双人同屏时 2P 使用鼠标。Esc 返回上一级或打开暂停菜单。';
        return;
    }
    control_hint_dom.innerHTML = CONTROL_HINTS[game.settings.inputMode] || CONTROL_HINTS.keyboard;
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
    updateControlHint();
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
    canvas_dom.style.cursor = cursor;
    TH00_INPUT_STATE.mouseDown = false;
    setActiveButton('.input', `input_${modeName}`);
    updateControlHint();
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
    // Update graze counter every frame
    grz_dom.innerHTML = `Graze: ${graze}`;
    
    if (game.performance.frameCount % 10 === 0) {
        fps_dom.innerHTML = `FPS: ${fps}`;
    }
};

// Explicitly make functions available globally for HTML onclick handlers
window.set_mode = set_mode;
window.set_observe = set_observe;
window.set_autoplay = set_autoplay;
window.set_keyboard = set_keyboard;
window.set_mouse = set_mouse;
window.set_gamepad = set_gamepad;

setGameCallbacks({
    onGameOver,
    onGameStatUpdate,
    onStageClear,
    showGrazeEffect,
    getGamepad: get_gamepad
});
