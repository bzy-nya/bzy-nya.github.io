import { resolveEnemyTexture } from '../patterns/texture.js';

function normalizeColorKey(color) {
    const match = `${color}`.match(/rgba?\(([^)]+)\)/);
    if (!match) return `${color}`;
    const values = match[1]
        .split(',')
        .map((value) => Number.parseFloat(value.trim()))
        .filter((value) => Number.isFinite(value));
    if (values.length < 3) return `${color}`;
    const alpha = values.length > 3 ? Math.round(values[3] * 100) / 100 : 1;
    const quantized = values.slice(0, 3).map((value) => Math.round(value / 24) * 24);
    return `${quantized.join('-')}-${alpha}`;
}

function scaleCssColor(color, scale, alphaScale = 1) {
    const hex = `${color}`.trim().match(/^#([0-9a-f]{6})$/i);
    if (hex) {
        const value = hex[1];
        const r = Math.max(0, Math.min(255, Math.round(parseInt(value.slice(0, 2), 16) * scale)));
        const g = Math.max(0, Math.min(255, Math.round(parseInt(value.slice(2, 4), 16) * scale)));
        const b = Math.max(0, Math.min(255, Math.round(parseInt(value.slice(4, 6), 16) * scale)));
        return `rgb(${r}, ${g}, ${b})`;
    }

    const match = `${color}`.match(/rgba?\(([^)]+)\)/);
    if (!match) return color;
    const values = match[1]
        .split(',')
        .map((value) => Number.parseFloat(value.trim()));
    if (values.length < 3 || values.slice(0, 3).some((value) => !Number.isFinite(value))) return color;

    const r = Math.max(0, Math.min(255, Math.round(values[0] * scale)));
    const g = Math.max(0, Math.min(255, Math.round(values[1] * scale)));
    const b = Math.max(0, Math.min(255, Math.round(values[2] * scale)));
    const a = Math.max(0, Math.min(1, (Number.isFinite(values[3]) ? values[3] : 1) * alphaScale));
    return `rgba(${r}, ${g}, ${b}, ${Math.round(a * 1000) / 1000})`;
}

function getBulletStyleSignature(bullet, isDarkTheme) {
    return [
        isDarkTheme ? 'dark' : 'light',
        bullet.color,
        bullet.glowColor,
        bullet.coreColor,
        bullet.outlineColor,
        bullet.dayColor,
        bullet.dayGlowColor,
        bullet.dayCoreColor,
        bullet.dayOutlineColor,
        bullet.dayTrailColor,
        bullet.trailColor
    ].join('|');
}

export function getBulletRenderStyle(bullet, isDarkTheme = document.body.classList.contains('dark-theme')) {
    const signature = getBulletStyleSignature(bullet, isDarkTheme);
    if (bullet._renderStyleSignature === signature && bullet._renderStyle) {
        return bullet._renderStyle;
    }

    let style;
    if (isDarkTheme) {
        style = {
            color: bullet.color || '#fff',
            glowColor: bullet.glowColor || bullet.color || 'rgba(255,255,255,0.4)',
            coreColor: bullet.coreColor || '#fff',
            outlineColor: bullet.outlineColor || 'rgba(8, 18, 38, 0.72)',
            rimColor: 'rgba(255, 255, 255, 0.72)',
            outerStrokeColor: 'rgba(7, 59, 76, 0.50)',
            shadowColor: 'rgba(0, 0, 0, 0)',
            shadowScale: 1,
            visualScale: 1,
            trailColor: bullet.trailColor || bullet.glowColor || bullet.color || 'rgba(255,255,255,0.3)',
            compositeOperation: 'lighter'
        };
    } else {
        style = {
            color: bullet.dayColor ? scaleCssColor(bullet.dayColor, 1.48) : scaleCssColor(bullet.color || '#fff', 0.90),
            glowColor: bullet.dayGlowColor
                ? scaleCssColor(bullet.dayGlowColor, 1.08, 0.22)
                : scaleCssColor(bullet.glowColor || bullet.color || 'rgba(0,0,0,0.18)', 0.78, 0.20),
            coreColor: bullet.dayColor ? scaleCssColor(bullet.dayColor, 1.72) : (bullet.dayCoreColor || bullet.coreColor || '#fff'),
            outlineColor: bullet.dayOutlineColor || 'rgba(0, 0, 0, 0.88)',
            rimColor: 'rgba(255, 255, 255, 0.34)',
            outerStrokeColor: 'rgba(0, 0, 0, 1)',
            shadowColor: 'rgba(0, 0, 0, 0.36)',
            shadowScale: 1,
            visualScale: 1,
            trailColor: bullet.dayTrailColor || scaleCssColor(bullet.trailColor || bullet.glowColor || bullet.color || 'rgba(0,0,0,0.12)', 0.76, 0.86),
            compositeOperation: 'source-over'
        };
    }

    bullet._renderStyleSignature = signature;
    bullet._renderStyle = style;
    return style;
}

function rememberBulletSprite(renderCache, key, sprite) {
    const cache = renderCache.bulletSprites;
    const maxSprites = 320;
    if (cache.size >= maxSprites && !cache.has(key)) {
        cache.delete(cache.keys().next().value);
    }
    cache.set(key, sprite);
}

export function getBulletSprite(renderCache, bullet, isDarkTheme) {
    const style = getBulletRenderStyle(bullet, isDarkTheme);
    const key = [
        bullet.sprite || 'orb',
        Math.round((bullet.r || 4) * 10) / 10,
        Math.round((style.visualScale || 1) * 100) / 100,
        normalizeColorKey(style.color),
        normalizeColorKey(style.glowColor),
        normalizeColorKey(style.coreColor),
        normalizeColorKey(style.outlineColor),
        normalizeColorKey(style.shadowColor),
        Math.round((style.shadowScale || 1) * 100) / 100
    ].join('|');

    if (bullet._renderSpriteKey === key && bullet._renderSprite) {
        return bullet._renderSprite;
    }

    if (renderCache.bulletSprites.has(key)) {
        const cachedSprite = renderCache.bulletSprites.get(key);
        bullet._renderSpriteKey = key;
        bullet._renderSprite = cachedSprite;
        return cachedSprite;
    }

    const radius = (bullet.r || 4) * (style.visualScale || 1);
    const padding = radius * 3;
    const size = Math.ceil(radius * 2 + padding * 2);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const center = size / 2;

    const glowRadius = radius + padding * 0.7;
    const glowGradient = ctx.createRadialGradient(center, center, 0, center, center, glowRadius);
    glowGradient.addColorStop(0, style.glowColor);
    glowGradient.addColorStop(0.42, style.glowColor);
    glowGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = glowGradient;
    ctx.beginPath();
    ctx.arc(center, center, glowRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    if (style.shadowColor && style.shadowColor !== 'rgba(0, 0, 0, 0)') {
        const shadowRadius = radius * (style.shadowScale || 1.25);
        const shadow = ctx.createRadialGradient(center, center, radius * 0.90, center, center, shadowRadius);
        shadow.addColorStop(0, 'rgba(0, 0, 0, 0)');
        shadow.addColorStop(0.35, style.shadowColor);
        shadow.addColorStop(0.82, style.shadowColor);
        shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = shadow;
        ctx.beginPath();
        ctx.arc(center, center, shadowRadius, 0, Math.PI * 2);
        ctx.fill();
    }

    const outlineColor = style.outlineColor;
    ctx.fillStyle = style.color;
    if (bullet.sprite === 'needle') {
        ctx.translate(center, center);
        ctx.strokeStyle = outlineColor;
        ctx.lineWidth = Math.max(1.25, radius * 0.28);
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(radius * 1.45, 0);
        ctx.lineTo(-radius * 1.15, radius * 0.62);
        ctx.lineTo(-radius * 0.55, 0);
        ctx.lineTo(-radius * 1.15, -radius * 0.62);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
        ctx.fillStyle = style.coreColor;
        ctx.beginPath();
        ctx.moveTo(radius * 0.7, 0);
        ctx.lineTo(-radius * 0.55, radius * 0.3);
        ctx.lineTo(-radius * 0.15, 0);
        ctx.lineTo(-radius * 0.55, -radius * 0.3);
        ctx.closePath();
        ctx.fill();
    } else if (bullet.sprite === 'petal') {
        ctx.translate(center, center);
        ctx.strokeStyle = outlineColor;
        ctx.lineWidth = Math.max(1.25, radius * 0.22);
        ctx.beginPath();
        ctx.moveTo(0, -radius * 1.2);
        ctx.quadraticCurveTo(radius * 0.9, -radius * 0.2, 0, radius * 1.15);
        ctx.quadraticCurveTo(-radius * 0.9, -radius * 0.2, 0, -radius * 1.2);
        ctx.stroke();
        ctx.fill();
        ctx.fillStyle = style.coreColor;
        ctx.beginPath();
        ctx.ellipse(0, 0, radius * 0.25, radius * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
    } else if (bullet.sprite === 'star') {
        ctx.translate(center, center);
        ctx.strokeStyle = outlineColor;
        ctx.lineWidth = Math.max(1.2, radius * 0.22);
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const a = (i * Math.PI) / 5 - Math.PI / 2;
            const rad = i % 2 === 0 ? radius * 1.25 : radius * 0.54;
            const sx = Math.cos(a) * rad;
            const sy = Math.sin(a) * rad;
            if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
        ctx.fillStyle = style.coreColor;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(1.4, radius * 0.36), 0, Math.PI * 2);
        ctx.fill();
    } else if (bullet.sprite === 'crystal') {
        ctx.translate(center, center);
        ctx.strokeStyle = outlineColor;
        ctx.lineWidth = Math.max(1.2, radius * 0.24);
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(radius * 1.35, 0);
        ctx.lineTo(0, radius * 0.72);
        ctx.lineTo(-radius * 1.35, 0);
        ctx.lineTo(0, -radius * 0.72);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
        ctx.fillStyle = style.coreColor;
        ctx.beginPath();
        ctx.moveTo(radius * 0.65, 0);
        ctx.lineTo(0, radius * 0.34);
        ctx.lineTo(-radius * 0.65, 0);
        ctx.lineTo(0, -radius * 0.34);
        ctx.closePath();
        ctx.fill();
    } else {
        ctx.strokeStyle = outlineColor;
        ctx.lineWidth = Math.max(1.2, radius * 0.22);
        ctx.beginPath();
        ctx.arc(center, center, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fill();
        ctx.fillStyle = style.coreColor;
        ctx.beginPath();
        ctx.arc(center, center, Math.max(1.2, radius * 0.34), 0, Math.PI * 2);
        ctx.fill();
    }

    if (!bullet.sprite || bullet.sprite === 'orb') {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.lineWidth = Math.max(1.2, radius * 0.12);
        ctx.strokeStyle = style.outerStrokeColor;
        ctx.beginPath();
        ctx.arc(center, center, radius + ctx.lineWidth * 0.55, 0, Math.PI * 2);
        ctx.stroke();

        ctx.lineWidth = Math.max(0.8, radius * 0.06);
        ctx.strokeStyle = style.rimColor;
        ctx.beginPath();
        ctx.arc(center, center, Math.max(1, radius * 0.76), 0, Math.PI * 2);
        ctx.stroke();
    } else {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    const sprite = {
        canvas,
        size,
        center
    };
    rememberBulletSprite(renderCache, key, sprite);
    bullet._renderSpriteKey = key;
    bullet._renderSprite = sprite;
    return sprite;
}

export function getEnemySprite(renderCache, enemy) {
    const texture = resolveEnemyTexture(enemy);
    const frameIndex = texture.frameLoop[Math.floor(enemy.age / 8) % texture.frameLoop.length];
    const direction = enemy.facingDirection < 0 ? 'left' : enemy.facingDirection > 0 ? 'right' : 'idle';
    const moving = enemy.renderDirection !== 0;
    const turning = moving && enemy.turnAge < (texture.turnFrames || 10);
    const rowIndex = moving
        ? (turning ? texture.rowByMotion.rightTurn : texture.rowByMotion.rightMove)
        : texture.rowByMotion.idle;
    const flipX = direction === 'left';
    const key = `${enemy.texture || (enemy.isBoss ? 'bossFairy' : 'fairyMob')}-${direction}-${turning ? 'turn' : moving ? 'move' : 'idle'}-${frameIndex}`;
    if (renderCache.enemySprites.has(key)) {
        return renderCache.enemySprites.get(key);
    }

    if (!renderCache.enemySpriteLoaded || !renderCache.enemySpriteSheet) {
        return null;
    }

    const size = texture.cacheSize;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const srcX = texture.sourceXOffset + frameIndex * texture.frameWidth;
    const srcY = texture.sourceY + rowIndex * texture.frameHeight;
    const drawWidth = texture.drawWidth;
    const drawHeight = texture.drawHeight;
    if (flipX) {
        ctx.translate(size, 0);
        ctx.scale(-1, 1);
    }
    ctx.drawImage(
        renderCache.enemySpriteSheet,
        srcX,
        srcY,
        texture.frameWidth,
        texture.frameHeight,
        flipX ? size - (size - drawWidth) / 2 - drawWidth : (size - drawWidth) / 2,
        (size - drawHeight) / 2,
        drawWidth,
        drawHeight
    );

    const sprite = { canvas, size };
    renderCache.enemySprites.set(key, sprite);
    return sprite;
}
