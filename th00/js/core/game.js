// Core game object that encapsulates all game state
import { GAME_CONSTANTS, TH00_ASSET_PATHS, TH00_DEFAULT_MODE, TH00_INPUT_STATE, TH00_MODE_MAP } from './config.js';
import { check_range, dist, lerp } from './utils.js';
import { createStageBackground, drawBloom as drawSceneBloom, renderBackground as renderStageBackground } from './scene.js';
import { getBulletRenderStyle, getBulletSprite, getEnemySprite } from './texture.js';
import { DEFAULT_STAGE, resolveStage } from '../patterns/stage.js';
import { generateEnemyBullets as generateMobBullets, updateEnemies as updateMobs } from './mob.js';
import { bullet_generator_template } from '../patterns/danmaku.js';
import { updatePlayerAI } from '../systems/ai.js';
import { createBreakEffect, renderBreakEffects, updateBreakEffects } from '../systems/effects.js';
import { pauseStageMusic, playPlayerScore, playSound, playStageMusic, resetAudioState, resumeStageMusic, stopStageMusic } from '../ui/audio.js';
import {
    astralClick,
    astralMenuInput,
    astralPause,
    astralRender,
    astralResume,
    astralStop,
    astralTick,
    createAstral
} from '../campaign/controller.js';

const gameCallbacks = {
    onGameOver: null,
    onGameStatUpdate: null,
    onStageClear: null,
    showGrazeEffect: null,
    getGamepad: null
};

export function setGameCallbacks(callbacks) {
    Object.assign(gameCallbacks, callbacks);
}

export const game = {
	context: null, // Canvas context for rendering
    renderCache: {
        bulletSprites: new Map(),
        enemySprites: new Map(),
        enemySpriteSheet: null,
        enemySpriteLoaded: false,
        playerShotSprite: null,
        cirnoSprite: null,
        cirnoSpriteLoaded: false,
        cirnoFrameWidth: 32,
        cirnoFrameHeight: 45,
        cirnoSourceX: 11,
        cirnoSourceY: 16,
        cirnoFrameGroups: 3,
        cirnoFramesPerGroup: 8
    },
    assets: {
        preloadPromise: null,
        loaded: false
    },

    // Game scene containing all game entities
    scene: {
			bullets: [],
        playerBullets: [],
			enemies: [],
        effects: [],
        enemySystem: {
            spawnCooldown: 0,
            waveCounter: 0,
            nextId: 1
        },
        stage: DEFAULT_STAGE,
        stageFrame: 0,
        stageClearPending: false,
        background: null,
			player: {
				x: GAME_CONSTANTS.SCREEN.WIDTH / 2,
				y: GAME_CONSTANTS.SCREEN.HEIGHT * 9 / 10,
				precisionMode: false,
            trail: [],
            auraPhase: 0,
            shotCooldown: 0,
            renderDirection: 0,
            previousX: GAME_CONSTANTS.SCREEN.WIDTH / 2
			},
		bulletGenerator: null,
        currentGeneratorName: TH00_MODE_MAP[TH00_DEFAULT_MODE]
    },
    
    graze: 0,
    campaign: null,
    
    // Settings
    settings: {
		observer: false,
		autoplay: false,
		inputMode: "keyboard",
		visualGrazeFeedback: true // Enable visual feedback for grazes
    },

    state: {
        hasStarted: false,
        isRunning: false,
        isPaused: false,
        isGameOver: false,
        isStageClear: false
    },
    
    // Performance
    performance: {
		frameCount: 0,
		requestId: 0,
        loopId: 0,
        fps: 0,
        fpsSampleFrame: 0,
        fpsSampleTime: 0,
        lastStepTime: 0,
        accumulator: 0,
        renderIsDarkTheme: false,
        renderTransformIsIdentity: true
    },
    
    // Initialize/reset game
    init: function(context) {
        if (this.performance.requestId) {
            cancelAnimationFrame(this.performance.requestId);
            this.performance.requestId = 0;
        }
        this.performance.loopId++;

		// Store canvas context
		this.context = context;
		
			// Reset game state
			this.scene.bullets = [];
            this.scene.playerBullets = [];
        this.scene.effects = [];
			this.scene.player.x = GAME_CONSTANTS.SCREEN.WIDTH / 2;
				this.scene.player.y = GAME_CONSTANTS.SCREEN.HEIGHT * 9 / 10;
				this.scene.player.precisionMode = false;
        this.scene.player.pilotKeys = null;
        this.scene.player.trail = [];
        this.scene.player.auraPhase = 0;
        this.scene.player.shotCooldown = 0;
        this.scene.player.renderDirection = 0;
        this.scene.player.previousX = this.scene.player.x;
        this.scene.enemies = [];
        this.scene.enemySystem.spawnCooldown = 0;
        this.scene.enemySystem.waveCounter = 0;
        this.scene.enemySystem.nextId = 1;
        this.scene.enemySystem.timeline = { fired: new Set() };
        this.scene.stage = resolveStage(this.scene.currentGeneratorName);
        this.scene.stageFrame = 0;
        this.scene.stageClearPending = false;
        this.scene.background = createStageBackground();
		this.graze = 0;
		
        // The campaign uses its own scripts. Only arcade modes need a generator.
        this.scene.bulletGenerator = bullet_generator_template[this.scene.currentGeneratorName] ?? null;
        resetStageGenerators(this.scene.stage);

        if (!this.assets.loaded) {
            throw new Error('TH00 assets must be loaded before starting the game.');
        }
		
		// Reset performance metrics
		this.performance.frameCount = 0;
        this.performance.fps = 0;
        this.performance.fpsSampleFrame = 0;
        this.performance.fpsSampleTime = 0;
        this.performance.lastStepTime = 0;
        this.performance.accumulator = 0;
        this.performance.renderTransformIsIdentity = true;
        resetAudioState();

        if (this.scene.currentGeneratorName === 'AstralCampaign') {
            stopStageMusic();
            if (this.campaign) astralStop();
            this.campaign = createAstral(this);
            // A warm asset cache can enter the title before the first tick.
            // The key opening the campaign must not also select Game Start.
            this.campaign.prev.set(TH00_INPUT_STATE.keys);
        } else {
            if (this.campaign) astralStop();
            this.campaign = null;
            playStageMusic(this.scene.stage.background?.music);
        }

        this.state.hasStarted = true;
        this.state.isRunning = true;
        this.state.isPaused = false;
        this.state.isGameOver = false;
        this.state.isStageClear = false;
		
		// Start game loop
		scheduleMainLoop(this.performance.loopId);
    },

    // Stop the game
    stop: function() {
    	cancelAnimationFrame(this.performance.requestId);
        this.performance.requestId = 0;
        this.performance.loopId++;
        this.state.isRunning = false;
        this.state.isPaused = false;
        this.state.isStageClear = false;
        stopStageMusic();
        if (this.campaign) astralStop();
    },

    pause: function() {
        if (!this.state.isRunning || this.state.isGameOver) return;
        cancelAnimationFrame(this.performance.requestId);
        this.performance.requestId = 0;
        this.performance.loopId++;
        this.state.isRunning = false;
        this.state.isPaused = true;
        pauseStageMusic();
        if (this.campaign) {
            TH00_INPUT_STATE.keys.fill(false);
            astralPause(this.campaign);
            if (this.campaign.pauseMenu) {
                this.context.canvas.style.cursor = 'default';
            }
        }
        playSound('pause');
    },

    campaignInput: function(code, point) {
        const R = this.campaign;
        if (!R) return;
        if (code === 27 && R.state === 'play' && !this.state.isPaused) {
            this.pause();
            return;
        }
        if (this.state.isPaused && !R.pauseMenu) this.resume();
        const action = astralMenuInput(R, code, point);
        if (action === 'resume') this.resume();
        if (action === 'exit') {
            this.stop();
            this.context.resetTransform();
            this.context.clearRect(0, 0, this.context.canvas.width, this.context.canvas.height);
            this.state.hasStarted = false;
            this.campaign = null;
            window.__astral = null;
            TH00_INPUT_STATE.keys.fill(false);
            gameCallbacks.onGameStatUpdate?.(0, 0);
        }
    },

    campaignPointer: function(clientX, clientY, phase) {
        const canvas = this.context.canvas;
        const rect = canvas.getBoundingClientRect();
        this.campaignInput(null, {
            phase,
            x: (clientX - rect.left - canvas.clientLeft) * canvas.width / canvas.clientWidth,
            y: (clientY - rect.top - canvas.clientTop) * canvas.height / canvas.clientHeight
        });
    },

    resume: function() {
        if (!this.state.isPaused || this.state.isGameOver) return;
        this.state.isPaused = false;
        this.state.isRunning = true;
        this.performance.loopId++;
        this.performance.fpsSampleTime = 0;
        this.performance.fpsSampleFrame = this.performance.frameCount;
        this.performance.lastStepTime = 0;
        this.performance.accumulator = 0;
        this.performance.renderTransformIsIdentity = true;
        if (this.campaign) {
            this.campaign.pauseMenu = null;
            TH00_INPUT_STATE.keys.fill(false);
            this.campaign.prev.fill(0);
            if (this.campaign.run?.phase !== 'over') astralResume(this.campaign);
        } else {
            resumeStageMusic();
        }
        scheduleMainLoop(this.performance.loopId);
    },

    markGameOver: function() {
        cancelAnimationFrame(this.performance.requestId);
        this.performance.requestId = 0;
        this.performance.loopId++;
        this.state.isRunning = false;
        this.state.isPaused = false;
        this.state.isGameOver = true;
        this.state.isStageClear = false;
        stopStageMusic();
        if (this.campaign) astralStop();
        playPlayerScore();
    },

    markStageClear: function() {
        cancelAnimationFrame(this.performance.requestId);
        this.performance.requestId = 0;
        this.performance.loopId++;
        this.state.isRunning = false;
        this.state.isPaused = false;
        this.state.isGameOver = false;
        this.state.isStageClear = true;
        stopStageMusic();
        if (this.campaign) astralStop();
    }
};

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Failed to load image: ${src}`));
        image.src = src;
    });
}

export function preloadGameAssets() {
    if (game.assets.loaded) {
        return Promise.resolve();
    }

    if (!game.assets.preloadPromise) {
        game.assets.preloadPromise = Promise.all([
            loadImage(TH00_ASSET_PATHS.images.cirno),
            loadImage(TH00_ASSET_PATHS.images.enemySpriteSheet)
        ]).then(([cirnoSprite, enemySpriteSheet]) => {
            game.renderCache.cirnoSprite = cirnoSprite;
            game.renderCache.cirnoSpriteLoaded = true;
            game.renderCache.enemySpriteSheet = enemySpriteSheet;
            game.renderCache.enemySpriteLoaded = true;
            game.renderCache.enemySprites.clear();
            game.assets.loaded = true;
        }).catch((error) => {
            game.assets.preloadPromise = null;
            throw error;
        });
    }

    return game.assets.preloadPromise;
}

function drawBloom(x, y, radius, color, alpha = 1) {
    drawSceneBloom(game.context, x, y, radius, color, alpha);
}

function resetStageGenerators(stage) {
    const generatorNames = new Set([stage.defaultGenerator]);
    stage.timeline.forEach((event) => {
        if (event.generator) generatorNames.add(event.generator);
    });
    generatorNames.forEach((name) => {
        if (bullet_generator_template[name]?.reset) {
            bullet_generator_template[name].reset();
        } else if (bullet_generator_template[name]?.state) {
            bullet_generator_template[name].state = {};
        }
    });
}

function pushBullets(newBullets) {
    game.scene.bullets.push(...newBullets);
    if (game.scene.bullets.length > GAME_CONSTANTS.BULLET_LIMIT) {
        game.scene.bullets.splice(0, game.scene.bullets.length - GAME_CONSTANTS.BULLET_LIMIT);
    }
}

function spawnBreakEffect(source, options = {}) {
    game.scene.effects.push(createBreakEffect(source, options));
}

function spawnEnemyBreakEffect(enemy) {
    spawnBreakEffect(enemy);
}

function spawnPlayerBreakEffect(position) {
    spawnBreakEffect({
        x: position.x,
        y: position.y,
        radius: 18,
        hue: 196,
        isBoss: false
    }, {
        pieces: 22,
        lifetime: 40,
        colors: ['rgba(136, 230, 255, 0.96)', 'rgba(255, 111, 175, 0.92)', 'rgba(255, 255, 255, 0.88)']
    });
}

function updateEffects() {
    updateBreakEffects(game.scene.effects);
}

function renderEffects() {
    renderBreakEffects(game.context, game.scene.effects);
}

function renderEnemies() {
    const ctx = game.context;
    game.scene.enemies.forEach((enemy) => {
        const glowColor = `hsla(${enemy.hue}, 100%, 78%, 0.32)`;
        drawBloom(enemy.x, enemy.y, (enemy.isBoss ? 44 : 28) + enemy.flash * 16, glowColor, 0.85);
        if (enemy.hitFlash > 0) {
            drawBloom(enemy.x, enemy.y, 24 + enemy.hitFlash * 12, 'rgba(255,255,255,0.48)', enemy.hitFlash);
        }

        const sprite = getEnemySprite(game.renderCache, enemy);
        if (!sprite) return;
        ctx.save();
        ctx.fillStyle = 'rgba(12, 18, 33, 0.28)';
        ctx.beginPath();
        ctx.ellipse(enemy.x, enemy.y + enemy.radius + 10, enemy.radius + 12, enemy.isBoss ? 10 : 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.9 + enemy.flash * 0.1;
        ctx.drawImage(sprite.canvas, enemy.x - sprite.size / 2, enemy.y - sprite.size / 2, sprite.size, sprite.size);
        ctx.restore();

        ctx.save();
        const normalizedHp = enemy.hp / enemy.maxHp;
        ctx.fillStyle = 'rgba(9, 15, 30, 0.55)';
        const hpWidth = enemy.isBoss ? 64 : 32;
        ctx.fillRect(enemy.x - hpWidth / 2, enemy.y - enemy.radius - 14, hpWidth, 4);
        ctx.fillStyle = 'rgba(122, 236, 255, 0.9)';
        ctx.fillRect(enemy.x - hpWidth / 2, enemy.y - enemy.radius - 14, hpWidth * normalizedHp, 4);

        ctx.restore();
    });
}

function updatePlayerTrail() {
    const player = game.scene.player;
    player.auraPhase++;
    player.trail.unshift({
        x: player.x,
        y: player.y,
        precisionMode: player.precisionMode
    });
    if (player.trail.length > GAME_CONSTANTS.PLAYER.TRAIL_LENGTH) {
        player.trail.length = GAME_CONSTANTS.PLAYER.TRAIL_LENGTH;
    }
}

function spawnPlayerShot(x, y, dx = 0) {
    game.scene.playerBullets.push({
        x,
        y,
        dx,
        dy: -GAME_CONSTANTS.PLAYER.SHOT_SPEED,
        radius: GAME_CONSTANTS.PLAYER.SHOT_RADIUS,
        power: GAME_CONSTANTS.PLAYER.SHOT_POWER,
        removed: false
    });
}

function updatePlayerShooting() {
    const player = game.scene.player;
    player.shotCooldown = Math.max(0, player.shotCooldown - 1);

    const gamepad = game.settings.inputMode === "gamepad" ? getActiveGamepad() : null;
    const gamepadShooting = isGamepadButtonPressed(gamepad, 0);
    const mouseShooting = game.settings.inputMode === "mouse" && TH00_INPUT_STATE.mouseDown;
    const keyboardShooting = game.settings.inputMode === "keyboard" && !!TH00_INPUT_STATE.keys["Z".charCodeAt(0)];
    const isShooting = game.settings.autoplay ||
        keyboardShooting ||
        mouseShooting ||
        gamepadShooting;

    if (!isShooting || game.settings.observer) {
        return;
    }

    while (player.shotCooldown <= 0) {
        const focus = player.precisionMode ? 1 : 0;
        const optionDistance = lerp(GAME_CONSTANTS.PLAYER.OPTION_DISTANCE, 14, focus);
        const originY = player.y - 22;

        spawnPlayerShot(player.x, originY, 0);
        spawnPlayerShot(player.x - optionDistance * 0.55, originY + 8, -0.5);
        spawnPlayerShot(player.x + optionDistance * 0.55, originY + 8, 0.5);

        player.shotCooldown += GAME_CONSTANTS.PLAYER.SHOT_INTERVAL_FRAMES;
    }
}

function updatePlayerBullets() {
    const shots = game.scene.playerBullets;
    const enemies = game.scene.enemies;
    let shotWriteIndex = 0;

    for (let i = 0; i < shots.length; i++) {
        const shot = shots[i];
        shot.x += shot.dx;
        shot.y += shot.dy;

        if (
            shot.x < -20 || shot.x > GAME_CONSTANTS.SCREEN.WIDTH + 20 ||
            shot.y < -30 || shot.y > GAME_CONSTANTS.SCREEN.HEIGHT + 30
        ) {
            shot.removed = true;
            continue;
        }

        for (let j = 0; j < enemies.length; j++) {
            const enemy = enemies[j];
            if (enemy.removed) continue;

            if (dist(shot.x, shot.y, enemy.x, enemy.y) <= enemy.radius + shot.radius) {
                enemy.hp -= shot.power;
                enemy.hitFlash = 1;
                enemy.flash = Math.max(enemy.flash, 0.55);
                shot.removed = true;
                playSound('damage', game.performance.frameCount);
                if (enemy.hp <= 0) {
                    spawnEnemyBreakEffect(enemy);
                    playSound('blowup', game.performance.frameCount);
                    enemy.removed = true;
                    enemy.flash = 1;
                }
                break;
            }
        }

        if (!shot.removed) {
            shots[shotWriteIndex++] = shot;
        }
    }

    shots.length = shotWriteIndex;

    let enemyWriteIndex = 0;
    for (let i = 0; i < enemies.length; i++) {
        const enemy = enemies[i];
        if (!enemy.removed) {
            enemies[enemyWriteIndex++] = enemy;
        }
    }
    enemies.length = enemyWriteIndex;
}

function getPlayerShotSprite() {
    if (game.renderCache.playerShotSprite) {
        return game.renderCache.playerShotSprite;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 18;
    canvas.height = 34;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(9, 1, 9, 33);
    gradient.addColorStop(0, 'rgba(255,255,255,0.96)');
    gradient.addColorStop(0.45, 'rgba(163, 245, 255, 0.92)');
    gradient.addColorStop(1, 'rgba(66, 181, 255, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(9, 1);
    ctx.lineTo(13.5, 21);
    ctx.lineTo(9, 27);
    ctx.lineTo(4.5, 21);
    ctx.closePath();
    ctx.fill();

    game.renderCache.playerShotSprite = canvas;
    return canvas;
}

function renderPlayerBullets() {
    const ctx = game.context;
    const sprite = getPlayerShotSprite();
    const shots = game.scene.playerBullets;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < shots.length; i++) {
        const shot = shots[i];
        ctx.drawImage(sprite, shot.x - 9, shot.y - 17, 18, 34);
    }
    ctx.restore();
}

function drawBulletTrail(ctx, bullet, bulletCount, isDarkTheme) {
    const prevX = bullet.prevX ?? bullet.x - bullet.dx;
    const prevY = bullet.prevY ?? bullet.y - bullet.dy;
    const trailWidth = Math.max(1, bullet.r * 0.52);
    const style = getBulletRenderStyle(bullet, isDarkTheme);

    if (style.trailColor && bulletCount <= GAME_CONSTANTS.PERFORMANCE.TRAIL_BULLET_THRESHOLD) {
        ctx.strokeStyle = style.trailColor;
        ctx.lineWidth = trailWidth;
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(bullet.x, bullet.y);
        ctx.stroke();
    }
}

function drawBulletSprite(ctx, bullet, isDarkTheme) {
    const sprite = getBulletSprite(game.renderCache, bullet, isDarkTheme);

    if (
        bullet.sprite === 'needle' ||
        bullet.sprite === 'petal' ||
        bullet.sprite === 'crystal' ||
        bullet.sprite === 'star'
    ) {
        let rotation = bullet.rotation || 0;
        if (bullet.sprite === 'petal') {
            rotation += Math.PI / 2;
        } else if (bullet.sprite === 'star') {
            rotation += (bullet.age || 0) * 0.08;
        }
        const cos = Math.cos(rotation);
        const sin = Math.sin(rotation);
        ctx.setTransform(cos, sin, -sin, cos, bullet.x, bullet.y);
        game.performance.renderTransformIsIdentity = false;
        ctx.drawImage(sprite.canvas, -sprite.center, -sprite.center, sprite.size, sprite.size);
        return;
    }

    if (!game.performance.renderTransformIsIdentity) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        game.performance.renderTransformIsIdentity = true;
    }
    ctx.drawImage(sprite.canvas, bullet.x - sprite.center, bullet.y - sprite.center, sprite.size, sprite.size);
}

function renderEnemyBullets() {
    const ctx = game.context;
    const bullets = game.scene.bullets;
    const bulletCount = bullets.length;
    if (bulletCount === 0) return;
    const isDarkTheme = game.performance.renderIsDarkTheme;
    const bulletStyle = getBulletRenderStyle(bullets[0], isDarkTheme);

    if (bulletCount <= GAME_CONSTANTS.PERFORMANCE.TRAIL_BULLET_THRESHOLD) {
        ctx.save();
        ctx.lineCap = 'round';
        for (let i = 0; i < bulletCount; i++) {
            drawBulletTrail(ctx, bullets[i], bulletCount, isDarkTheme);
        }
        ctx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = bulletStyle.compositeOperation;
    game.performance.renderTransformIsIdentity = true;
    for (let i = 0; i < bulletCount; i++) {
        drawBulletSprite(ctx, bullets[i], isDarkTheme);
    }
    if (!game.performance.renderTransformIsIdentity) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        game.performance.renderTransformIsIdentity = true;
    }
    ctx.restore();
}

function cls() {
    game.context.clearRect(0, 0, GAME_CONSTANTS.SCREEN.WIDTH, GAME_CONSTANTS.SCREEN.HEIGHT);
}

function getFpsTimestamp() {
    return window.performance ? window.performance.now() : 0;
}

function updateGameState() {
    game.performance.frameCount++;
    const timestamp = getFpsTimestamp();

    if (!game.performance.fpsSampleTime) {
        game.performance.fpsSampleTime = timestamp;
        game.performance.fpsSampleFrame = game.performance.frameCount;
        game.performance.fps = GAME_CONSTANTS.TIMING.TARGET_FPS;
        return game.performance.fps;
    }

    const sampledFrames = game.performance.frameCount - game.performance.fpsSampleFrame;
    const elapsed = timestamp - game.performance.fpsSampleTime;
    if (sampledFrames >= 20 && elapsed > 0) {
        game.performance.fps = Math.round((sampledFrames * 1000) / elapsed);
        game.performance.fpsSampleFrame = game.performance.frameCount;
        game.performance.fpsSampleTime = timestamp;
    }

    return game.performance.fps;
}

// Process bullet movement and collision detection with graze cooldown
function updateBullets() {
    let game_over = false;
    let gameOverPosition = { x: 0, y: 0 };  // Store position for game over effect
    const bullets = game.scene.bullets;
    const currentFrame = game.performance.frameCount;
    const player = game.scene.player;
    const collisionRadius = GAME_CONSTANTS.PLAYER.COLLISION_RADIUS;
    const grazeRadius = GAME_CONSTANTS.PLAYER.GRAZE_RADIUS;
    let writeIndex = 0;

    for (let i = 0; i < bullets.length; i++) {
        const bullet_now = bullets[i].transform(bullets[i]);
        const { x, y, r } = bullet_now;

        // Remove bullets that go off-screen
        if(x < 0 || x > GAME_CONSTANTS.SCREEN.WIDTH || y < 0 || y > GAME_CONSTANTS.SCREEN.HEIGHT) {
            bullet_now.removed = true;
            continue;
        }

        // Check collisions with player
        if(!game.settings.observer) {
            const dx = x - player.x;
            const dy = y - player.y;
            const distanceSq = dx * dx + dy * dy;
            const hitRadius = collisionRadius + r;
            if(distanceSq <= hitRadius * hitRadius) {
                game_over = true;
                gameOverPosition = { x: player.x, y: player.y };
            }

            // Enhanced graze detection with cooldown
            const grazeDistance = grazeRadius + r;
            if(distanceSq > hitRadius * hitRadius && distanceSq <= grazeDistance * grazeDistance) {
                // Initialize lastGrazed if it doesn't exist
                if (typeof bullet_now.lastGrazed === 'undefined') {
                    bullet_now.lastGrazed = 0;
                }

                // Check if this bullet can register a new graze
                if (currentFrame - bullet_now.lastGrazed >= GAME_CONSTANTS.GRAZE_COOLDOWN_FRAMES) {
                    game.graze++;
                    bullet_now.lastGrazed = currentFrame;

                    // Trigger visual effect for graze
                    if (game.settings.visualGrazeFeedback && gameCallbacks.showGrazeEffect) {
                        const style = getBulletRenderStyle(bullet_now, game.performance.renderIsDarkTheme);
                        gameCallbacks.showGrazeEffect(x, y, style.color);
                    }
                }
            }
        }

        bullets[writeIndex++] = bullet_now;
    }

    bullets.length = writeIndex;
    return { game_over, position: gameOverPosition };
}

// Update player position based on input
function updatePlayerPosition(mx, my, key_pressed) {
    if(game.settings.autoplay) {
        updatePlayerAI(game);
    } else {
        game.scene.player.pilotKeys = null;
        const baseSpeed = game.scene.player.precisionMode ? 
            GAME_CONSTANTS.PLAYER.PRECISE_SPEED : 
            GAME_CONSTANTS.PLAYER.NORMAL_SPEED;
        const move_speed = baseSpeed;
        
        if(game.settings.inputMode === "keyboard") {
            const horizontal = (key_pressed[39] || key_pressed["D".charCodeAt(0)] ? 1 : 0) -
                (key_pressed[37] || key_pressed["A".charCodeAt(0)] ? 1 : 0);
            const vertical = (key_pressed[40] || key_pressed["S".charCodeAt(0)] ? 1 : 0) -
                (key_pressed[38] || key_pressed["W".charCodeAt(0)] ? 1 : 0);
            const diagonalFactor = horizontal !== 0 && vertical !== 0 ? Math.SQRT1_2 : 1;
            game.scene.player.x += horizontal * move_speed * diagonalFactor;
            game.scene.player.y += vertical * move_speed * diagonalFactor;
        } 
        else if(game.settings.inputMode === "mouse") {
            game.scene.player.x = mx;
            game.scene.player.y = my;
        }
        else if(game.settings.inputMode === "gamepad") {
            const gp = getActiveGamepad();
            if(gp) {
                game.scene.player.precisionMode = isGamepadButtonPressed(gp, 6);
                const gamepad_speed = (game.scene.player.precisionMode ? 
                    GAME_CONSTANTS.PLAYER.PRECISE_SPEED : 
                    GAME_CONSTANTS.PLAYER.NORMAL_SPEED);
                
                const deadzone = GAME_CONSTANTS.INPUT.GAMEPAD_DEADZONE;
                const rawAxisX = getGamepadAxis(gp, 0);
                const rawAxisY = getGamepadAxis(gp, 1);
                let axisX = Math.abs(rawAxisX) > deadzone ? rawAxisX : 0;
                let axisY = Math.abs(rawAxisY) > deadzone ? rawAxisY : 0;
                const axisLength = Math.hypot(axisX, axisY);
                if (axisLength > 1) {
                    axisX /= axisLength;
                    axisY /= axisLength;
                }
                game.scene.player.x += axisX * gamepad_speed;
                game.scene.player.y += axisY * gamepad_speed;
            }
        }
    }

    const horizontalDelta = game.scene.player.x - game.scene.player.previousX;
    if (horizontalDelta < -0.4) {
        game.scene.player.renderDirection = -1;
    } else if (horizontalDelta > 0.4) {
        game.scene.player.renderDirection = 1;
    } else {
        game.scene.player.renderDirection = 0;
    }
    game.scene.player.previousX = game.scene.player.x;
    
    // Keep player within bounds
    game.scene.player.x = check_range(game.scene.player.x, 1, GAME_CONSTANTS.SCREEN.WIDTH);
    game.scene.player.y = check_range(game.scene.player.y, 1, GAME_CONSTANTS.SCREEN.HEIGHT);
}

function getActiveGamepad() {
    if (!gameCallbacks.getGamepad) return null;
    return Array.from(gameCallbacks.getGamepad()).find((pad) => pad && pad.connected !== false) || null;
}

function isGamepadButtonPressed(gamepad, index) {
    return !!(gamepad?.buttons?.[index]?.pressed);
}

function getGamepadAxis(gamepad, index) {
    const value = gamepad?.axes?.[index];
    return Number.isFinite(value) ? value : 0;
}

function getCirnoAnimFrame(frameGroup) {
    const tick = Math.floor(game.performance.frameCount / 6);
    if (frameGroup === 0) {
        const loop = [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1];
        return loop[tick % loop.length];
    }

    if (tick < 8) {
        return tick;
    }

    const loop = [3, 4, 5, 6, 7, 6, 5, 4];
    return loop[(tick - 8) % loop.length];
}

function drawCirnoSprite(ctx, player) {
    ctx.save();
    ctx.translate(player.x, player.y);
    if (game.renderCache.cirnoSpriteLoaded && game.renderCache.cirnoSprite) {
        const frameGroup = player.renderDirection < 0 ? 1 : player.renderDirection > 0 ? 2 : 0;
        const animFrame = getCirnoAnimFrame(frameGroup);
        const sx = game.renderCache.cirnoSourceX + animFrame * game.renderCache.cirnoFrameWidth;
        const sy = game.renderCache.cirnoSourceY + frameGroup * game.renderCache.cirnoFrameHeight;
        const drawWidth = 48;
        const drawHeight = 72;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
            game.renderCache.cirnoSprite,
            sx,
            sy,
            game.renderCache.cirnoFrameWidth,
            game.renderCache.cirnoFrameHeight,
            -drawWidth / 2,
            -drawHeight / 2,
            drawWidth,
            drawHeight
        );
    }
    ctx.restore();
}

// Render player
function renderPlayer() {
    if(!game.settings.observer) {
        const ctx = game.context;
        const player = game.scene.player;

        player.trail.forEach((afterImage, index) => {
            const alpha = (1 - index / player.trail.length) * 0.18;
            drawBloom(afterImage.x, afterImage.y + 4, 16, 'rgba(255, 126, 190, 0.4)', alpha);
        });

        drawBloom(player.x, player.y + 6, 40, 'rgba(255, 111, 175, 0.12)', 1);
        drawBloom(player.x, player.y, 24, 'rgba(136, 230, 255, 0.16)', 1);

        drawCirnoSprite(ctx, player);
        
        if(game.scene.player.precisionMode) {
            game.context.save();
            game.context.strokeStyle = "rgba(162, 239, 255, 0.72)";
            game.context.lineWidth = 1.4;
            game.context.beginPath();
            game.context.arc(game.scene.player.x, game.scene.player.y, GAME_CONSTANTS.PLAYER.GRAZE_RADIUS, 0, Math.PI * 2);
            game.context.stroke();
            game.context.fillStyle = "rgba(255,255,255,0.92)";
            game.context.beginPath();
            game.context.arc(game.scene.player.x, game.scene.player.y, GAME_CONSTANTS.PLAYER.HITBOX_RADIUS + 1.2, 0, Math.PI * 2);
            game.context.fill();
            game.context.fillStyle = "#1aaeff";
            game.context.beginPath();
            game.context.arc(game.scene.player.x, game.scene.player.y, GAME_CONSTANTS.PLAYER.HITBOX_RADIUS - 0.4, 0, Math.PI * 2);
            game.context.fill();
            game.context.restore();
        }
    }
}

function tick() {
	updatePlayerTrail();
    updatePlayerShooting();
    updatePlayerBullets();
    const collidedWithEnemy = updateMobs(game);
    generateMobBullets(game, pushBullets);
    updateEffects();
    return collidedWithEnemy;
}

function isStageClearReady() {
    return game.scene.stageClearPending &&
        game.scene.bullets.length === 0;
}

function clearStageProjectiles() {
    game.scene.bullets.length = 0;
    game.scene.playerBullets.length = 0;
}

function renderStoppedEffectFrame() {
    cls();
    if (game.campaign) {
        astralRender(game.campaign, game.context);
        return;
    }
    renderStageBackground(
        game.context,
        game.scene.background,
        game.performance.frameCount,
        game.scene.bullets.length,
        document.body.classList.contains('dark-theme')
    );
    renderEnemyBullets();
    renderEnemies();
    renderPlayerBullets();
    renderEffects();
}

function scheduleStoppedEffectLoop(loopId) {
    if (loopId !== game.performance.loopId || game.scene.effects.length === 0) return;
    game.performance.requestId = requestAnimationFrame((timestamp) => {
        if (loopId !== game.performance.loopId) return;
        game.performance.requestId = 0;

        const targetFrameTime = 1000 / GAME_CONSTANTS.TIMING.TARGET_FPS;
        if (!game.performance.lastStepTime) {
            game.performance.lastStepTime = timestamp;
        }
        const elapsedSinceLastStep = timestamp - game.performance.lastStepTime;
        if (elapsedSinceLastStep + 0.25 < targetFrameTime) {
            scheduleStoppedEffectLoop(loopId);
            return;
        }
        if (elapsedSinceLastStep <= targetFrameTime * 1.5) {
            game.performance.lastStepTime += targetFrameTime;
        } else {
            game.performance.lastStepTime = timestamp;
        }

        game.performance.frameCount++;
        game.performance.renderIsDarkTheme = document.body.classList.contains('dark-theme');
        updateEffects();
        renderStoppedEffectFrame();
        scheduleStoppedEffectLoop(loopId);
    });
}

function scheduleMainLoop(loopId) {
    if (loopId !== game.performance.loopId || !game.state.isRunning) return;
    if (game.performance.requestId) {
        cancelAnimationFrame(game.performance.requestId);
    }
    game.performance.requestId = requestAnimationFrame((timestamp) => main_loop(timestamp, loopId));
}

// Main game loop
function main_loop(currentTime = 0, loopId) {
    if (loopId !== game.performance.loopId || !game.state.isRunning) {
        return;
    }
    game.performance.requestId = 0;

    const targetFrameTime = 1000 / GAME_CONSTANTS.TIMING.TARGET_FPS;
    if (!game.performance.lastStepTime) {
        game.performance.lastStepTime = currentTime;
    }

    const elapsedSinceLastStep = Math.max(0, currentTime - game.performance.lastStepTime);
    game.performance.lastStepTime = currentTime;
    game.performance.accumulator = Math.min(
        game.performance.accumulator + elapsedSinceLastStep,
        targetFrameTime * GAME_CONSTANTS.PERFORMANCE.MAX_FRAME_CATCH_UP
    );

    if (game.performance.accumulator < targetFrameTime) {
        scheduleMainLoop(loopId);
        return;
    }
    game.performance.accumulator -= targetFrameTime;

    const fps = updateGameState();

    // 「东方星蚀夜」 campaign owns the whole frame (menus, stages, HUD).
    if (game.campaign) {
        // Simulate each missing 60 Hz step against its own point on the
        // score. A slower display should not halve the speed of a curtain.
        while (game.performance.accumulator + 1e-6 >= targetFrameTime) {
            const lag = Math.floor((game.performance.accumulator + 1e-6) / targetFrameTime);
            astralTick(game.campaign, TH00_INPUT_STATE.keys, lag * targetFrameTime / 1000);
            game.performance.accumulator -= targetFrameTime;
        }
        astralTick(game.campaign, TH00_INPUT_STATE.keys);
        astralRender(game.campaign, game.context);
        if (gameCallbacks.onGameStatUpdate) {
            gameCallbacks.onGameStatUpdate(fps, game.campaign.run ? game.campaign.run.graze : 0);
        }
        scheduleMainLoop(loopId);
        return;
    }

    game.performance.renderIsDarkTheme = document.body.classList.contains('dark-theme');

	cls();
    renderStageBackground(
        game.context,
        game.scene.background,
        game.performance.frameCount,
        game.scene.bullets.length,
        game.performance.renderIsDarkTheme
    );

    // Update player position (input handled by UI)
    updatePlayerPosition(TH00_INPUT_STATE.mouseX, TH00_INPUT_STATE.mouseY, TH00_INPUT_STATE.keys);

    const enemyCollision = tick();

    if (game.scene.stageClearPending) {
        clearStageProjectiles();
    }

    // Update bullets and check for game over
    const result = updateBullets();
    if(result.game_over || enemyCollision) {
        const position = enemyCollision
            ? { x: game.scene.player.x, y: game.scene.player.y }
            : result.position;
        spawnPlayerBreakEffect(position);
        game.markGameOver();
        renderStoppedEffectFrame();
        scheduleStoppedEffectLoop(game.performance.loopId);
        if (gameCallbacks.onGameOver) {
            gameCallbacks.onGameOver(position.x, position.y);
        }
        return;
    }

    if (isStageClearReady()) {
        game.markStageClear();
        if (gameCallbacks.onStageClear) {
            gameCallbacks.onStageClear({
                stage: game.scene.stage.id,
                graze: game.graze,
                frame: game.scene.stageFrame
            });
        }
        return;
    }

    renderEnemyBullets();
    renderEffects();
    renderEnemies();
    renderPlayerBullets();
    renderPlayer();
    
    // Notify UI about updates
    if (gameCallbacks.onGameStatUpdate) {
        gameCallbacks.onGameStatUpdate(fps, game.graze);
    }

    scheduleMainLoop(loopId);
}

export function isCampaignMode() {
    return game.scene.currentGeneratorName === 'AstralCampaign';
}

export function clickAdvanceCampaignDialogue() {
    return game.campaign ? astralClick(game.campaign) : false;
}

// Update setBulletGenerator function to work with new template naming
export function setBulletGenerator(generatorName) {
    if (generatorName === 'AstralCampaign') {
        game.scene.currentGeneratorName = 'AstralCampaign';
        game.scene.bullets = [];
        game.scene.playerBullets = [];
        game.scene.enemies = [];
        game.scene.stageFrame = 0;
        game.scene.stageClearPending = false;
        stopStageMusic();
        if (game.state.hasStarted && !game.state.isGameOver && game.context) {
            game.init(game.context);
        } else if (game.campaign) {
            astralStop();
        }
        return true;
    }

    // Check if the generator exists
    if (bullet_generator_template[generatorName]) {
        const fromCampaign = !!game.campaign;
        if (fromCampaign) {
            astralStop();
            game.campaign = null;
            window.__astral = null;
            TH00_INPUT_STATE.keys.fill(false);
        }
        game.scene.stage = resolveStage(generatorName);
        game.scene.bulletGenerator = bullet_generator_template[generatorName];
        game.scene.currentGeneratorName = generatorName;
        game.scene.bullets = [];
        game.scene.playerBullets = [];
        game.scene.enemies = [];
        game.scene.enemySystem.spawnCooldown = 0;
        game.scene.enemySystem.waveCounter = 0;
        game.scene.enemySystem.timeline = { fired: new Set() };
        game.scene.stageFrame = 0;
        game.scene.stageClearPending = false;
        
        resetStageGenerators(game.scene.stage);
        syncStageMusicForCurrentState();
        if (fromCampaign && game.state.isPaused) renderStoppedEffectFrame();
        
        // Return success
        return true;
    }
    
    // Return false if generator not found
    return false;
}

function syncStageMusicForCurrentState() {
    if (!game.state.hasStarted || game.state.isGameOver || game.state.isStageClear) {
        stopStageMusic();
        return;
    }

    playStageMusic(game.scene.stage.background?.music);
    if (game.state.isPaused) {
        pauseStageMusic();
    }
}

window.game = game;
