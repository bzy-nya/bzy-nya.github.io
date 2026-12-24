// 绘制和碰撞共用两帧像素块，避免把鸟周围的留白也算作身体。
function makeBirdFrame(wing, tip) {
    const rects = [
        [15, 15, 16, 10], [10, 12, 8, 8], [30, 16, 8, 6], [8, 16, 3, 2],
        wing, tip
    ];
    return {
        rects,
        left: Math.min(...rects.map(([x]) => x)),
        right: Math.max(...rects.map(([x, , w]) => x + w)),
        top: Math.min(...rects.map(([, y]) => y)),
        bottom: Math.max(...rects.map(([, y, , h]) => y + h))
    };
}

const BIRD_WINGS_UP = makeBirdFrame([12, 8, 12, 4], [16, 4, 8, 4]);
const BIRD_WINGS_DOWN = makeBirdFrame([12, 25, 12, 4], [16, 29, 8, 4]);

class Obstacle {
    constructor(x, groundY, type = 'cactus') {
        this.x = x;
        this.groundY = groundY;
        this.type = type;
        this.speed = 0;
        
        // 根据类型设置尺寸
        this.setupDimensions();
        
        // 设置位置
        if (this.isFlying && this.flyingHeight) {
            this.flightFrame = 0;
            this.birdFrame = BIRD_WINGS_DOWN;
            this.y = this.groundY - this.flyingHeight;
        } else {
            // 地面障碍物
            this.y = this.groundY - this.height;
        }
        
        // 碰撞检测偏移
        this.collisionOffsetX = 2;
        this.collisionOffsetY = 2;
    }
    
    // 设置障碍物尺寸
    setupDimensions() {
        switch (this.type) {
            case 'cactus_small':
                this.width = 17;
                this.height = 35;
                break;
            case 'cactus_large':
                this.width = 25;
                this.height = 50;
                break;
            case 'cactus_double':
                this.width = 40; // 2个仙人掌并排
                this.height = 35;
                break;
            case 'cactus_triple':
                this.width = 60; // 3个仙人掌并排
                this.height = 40;
                break;
            case 'cactus_quad':
                this.width = 80; // 4个仙人掌并排
                this.height = 45;
                break;
            case 'bird_high':
            case 'bird_medium':
            case 'bird_low':
            case 'bird': // 保持兼容性，默认为中等高度
                this.width = 46;
                this.height = 40;
                this.isFlying = true;
                // 按可见身体（底部 y + 25）定高，整个摆幅内高鸟可站、中鸟可蹲、低鸟须跳。
                this.flyingHeight = this.type === 'bird_high' ? 100 : this.type === 'bird_low' ? 40 : 65;
                break;
            default: // 'cactus'
                this.width = 17;
                this.height = 35;
                this.type = 'cactus_small';
        }
    }
    
    // 更新障碍物位置
    update(gameSpeed) {
        this.speed = gameSpeed;
        this.x -= this.speed;
        
        // 每次更新为 1/60 秒。暂停和训练倍速都不改变相同模拟帧下的飞行姿态。
        if (this.isFlying) {
            const seconds = ++this.flightFrame / 60;
            this.y = this.groundY - this.flyingHeight + Math.sin(seconds * 5) * 4;
            this.birdFrame = Math.sin(seconds * 10) > 0 ? BIRD_WINGS_UP : BIRD_WINGS_DOWN;
        }
    }
    
    // 检查是否超出屏幕
    isOffScreen() {
        return this.x + this.width < 0;
    }
    
    // 绘制障碍物
    draw(ctx) {
        // 根据模式设置颜色
        if (document.body.classList.contains('rl-mode')) {
            ctx.fillStyle = '#f7f7f7';
        } else {
            ctx.fillStyle = '#535353';
        }
        
        switch (this.type) {
            case 'cactus_small':
                this.drawSmallCactus(ctx);
                break;
            case 'cactus_large':
                this.drawLargeCactus(ctx);
                break;
            case 'cactus_double':
                this.drawDoubleCactus(ctx);
                break;
            case 'cactus_triple':
                this.drawTripleCactus(ctx);
                break;
            case 'cactus_quad':
                this.drawQuadCactus(ctx);
                break;
            case 'bird_high':
            case 'bird_medium':
            case 'bird_low':
            case 'bird':
                this.drawBird(ctx);
                break;
        }
    }
    
    // 绘制小仙人掌
    drawSmallCactus(ctx) {
        const x = this.x;
        const y = this.y;
        
        // 主干
        ctx.fillRect(x + 6, y + 15, 4, 20);
        
        // 左臂
        ctx.fillRect(x + 2, y + 20, 4, 8);
        ctx.fillRect(x, y + 18, 2, 6);
        
        // 右臂
        ctx.fillRect(x + 10, y + 25, 4, 6);
        ctx.fillRect(x + 14, y + 23, 2, 4);
        
        // 顶部
        ctx.fillRect(x + 4, y + 10, 8, 8);
        ctx.fillRect(x + 6, y + 8, 4, 4);
        
        // 刺
        this.drawSpikes(ctx, x, y, this.width, this.height);
    }
    
    // 绘制大仙人掌
    drawLargeCactus(ctx) {
        const x = this.x;
        const y = this.y;
        
        // 主干
        ctx.fillRect(x + 8, y + 20, 8, 30);
        
        // 左臂
        ctx.fillRect(x + 2, y + 25, 6, 12);
        ctx.fillRect(x, y + 22, 2, 8);
        
        // 右臂
        ctx.fillRect(x + 16, y + 30, 6, 10);
        ctx.fillRect(x + 22, y + 28, 2, 6);
        
        // 顶部
        ctx.fillRect(x + 6, y + 15, 12, 10);
        ctx.fillRect(x + 8, y + 12, 8, 6);
        
        // 刺
        this.drawSpikes(ctx, x, y, this.width, this.height);
    }
    
    // 绘制鸟类
    drawBird(ctx) {
        const x = this.x;
        const y = this.y;
        
        // 根据鸟类类型选择颜色
        let birdColor = '#535353'; // 默认颜色
        switch (this.type) {
            case 'bird_high':
                birdColor = '#8B4513'; // 棕色 - 高鸟
                break;
            case 'bird_medium':
                birdColor = '#696969'; // 深灰色 - 中鸟
                break;
            case 'bird_low':
                birdColor = '#2F4F4F'; // 深蓝灰色 - 低鸟
                break;
            default:
                birdColor = '#535353'; // 默认灰色
        }
        
        ctx.fillStyle = birdColor;
        
        for (const [dx, dy, w, h] of this.birdFrame.rects) {
            ctx.fillRect(x + dx, y + dy, w, h);
        }
        
        // 眼睛
        ctx.fillStyle = 'white';
        ctx.fillRect(x + 12, y + 14, 2, 2);
        ctx.fillStyle = birdColor;
    }
    
    // 绘制双仙人掌
    drawDoubleCactus(ctx) {
        // 绘制两个小仙人掌并排
        this.drawSingleCactus(ctx, this.x, this.y, 17, 35);
        this.drawSingleCactus(ctx, this.x + 20, this.y, 17, 35);
    }
    
    // 绘制三仙人掌
    drawTripleCactus(ctx) {
        // 绘制三个小仙人掌并排，中间稍高
        this.drawSingleCactus(ctx, this.x, this.y + 5, 17, 35);
        this.drawSingleCactus(ctx, this.x + 20, this.y, 17, 40);
        this.drawSingleCactus(ctx, this.x + 40, this.y + 5, 17, 35);
    }
    
    // 绘制四仙人掌
    drawQuadCactus(ctx) {
        // 绘制四个仙人掌并排，高度略有变化
        this.drawSingleCactus(ctx, this.x, this.y + 5, 17, 35);
        this.drawSingleCactus(ctx, this.x + 18, this.y, 17, 40);
        this.drawSingleCactus(ctx, this.x + 36, this.y + 3, 17, 37);
        this.drawSingleCactus(ctx, this.x + 54, this.y + 2, 17, 38);
    }
    
    // 绘制单个仙人掌（通用方法）
    drawSingleCactus(ctx, x, y, width, height) {
        const originalStyle = ctx.fillStyle;
        ctx.fillStyle = '#535353';
        
        // 主干
        ctx.fillRect(x + 6, y + 15, 4, Math.min(20, height - 15));
        
        // 左臂
        if (height > 25) {
            ctx.fillRect(x + 2, y + 20, 4, Math.min(8, height - 25));
            ctx.fillRect(x, y + 18, 2, Math.min(6, height - 27));
        }
        
        // 右臂
        if (height > 30) {
            ctx.fillRect(x + 10, y + 25, 4, Math.min(6, height - 30));
            ctx.fillRect(x + 14, y + 23, 2, Math.min(4, height - 32));
        }
        
        // 顶部
        ctx.fillRect(x + 4, y + 10, 8, 8);
        ctx.fillRect(x + 6, y + 8, 4, 4);
        
        // 简化的刺
        ctx.fillStyle = '#2d2d2d';
        for (let i = 0; i < 3; i++) {
            ctx.fillRect(x + 2 + i * 5, y + 12 + i * 8, 1, 2);
        }
        
        ctx.fillStyle = originalStyle;
    }
    
    // 绘制仙人掌刺
    drawSpikes(ctx, x, y, width, height) {
        ctx.fillStyle = '#2d2d2d';
        
        // 随机分布的小刺
        const spikePositions = [
            {x: 2, y: 5}, {x: width-3, y: 8}, {x: 1, y: 15},
            {x: width-2, y: 18}, {x: 3, y: 25}, {x: width-4, y: 28}
        ];
        
        for (let spike of spikePositions) {
            if (spike.y < height - 5) {
                ctx.fillRect(x + spike.x, y + spike.y, 1, 2);
            }
        }
    }
    
    get collisionLeft() {
        return this.x + (this.birdFrame?.left ?? 0);
    }

    get collisionRight() {
        return this.x + (this.birdFrame?.right ?? this.width);
    }

    // 获取碰撞盒
    getCollisionBox() {
        if (this.birdFrame) {
            const {left, right, top, bottom} = this.birdFrame;
            return {x: this.x + left, y: this.y + top, width: right - left, height: bottom - top};
        }
        return {
            x: this.x + this.collisionOffsetX,
            y: this.y + this.collisionOffsetY,
            width: this.width - this.collisionOffsetX * 2,
            height: this.height - this.collisionOffsetY * 2
        };
    }
}

// 障碍物生成器
class ObstacleManager {
    constructor(groundY, canvasWidth) {
        this.groundY = groundY;
        this.canvasWidth = canvasWidth;
        this.reset();
    }
    
    // 更新所有障碍物
    update(gameSpeed) {
        // 移动现有障碍物
        for (let i = this.obstacles.length - 1; i >= 0; i--) {
            this.obstacles[i].update(gameSpeed);
            
            // 移除超出屏幕的障碍物
            if (this.obstacles[i].isOffScreen()) {
                this.obstacles.splice(i, 1);
            }
        }
        
        // 上一个障碍离开画布后也要走完预留间隔。
        this.distanceSinceSpawn += gameSpeed;
        this.spawnObstacles();
    }
    
    // 生成新障碍物
    spawnObstacles() {
        if (this.distanceSinceSpawn < this.nextSpawnDistance) return;
        const obstacle = new Obstacle(this.canvasWidth + 50, this.groundY, this.getRandomObstacleType());
        this.obstacles.push(obstacle);
        this.distanceSinceSpawn = 0;
        this.nextSpawnDistance = obstacle.width + this.getRandomDistance();
    }
    
    // 获取随机障碍物类型
    getRandomObstacleType() {
        // 三种飞行高度算同一类。连续两次后从剩余类型中抽取，避免反复重抽。
        const choices = this.repeatCount < 2 ? this.obstacleTypes :
            this.obstacleTypes.filter(item => item.family !== this.lastFamily);
        let roll = Math.random() * choices.reduce((sum, item) => sum + item.weight, 0);
        let selected = choices[0];
        for (const item of choices) {
            selected = item;
            if (roll < item.weight) break;
            roll -= item.weight;
        }
        this.repeatCount = selected.family === this.lastFamily ? this.repeatCount + 1 : 1;
        this.lastFamily = selected.family;
        return selected.type;
    }
    
    // 从上一个障碍的尾缘开始算净空。
    getRandomDistance() {
        return this.minDistance + Math.random() * (this.maxDistance - this.minDistance);
    }
    
    // 绘制所有障碍物
    draw(ctx) {
        for (let obstacle of this.obstacles) {
            obstacle.draw(ctx);
        }
    }
    
    // 获取所有障碍物
    getObstacles() {
        return this.obstacles;
    }
    
    // 重置
    reset(training = false) {
        this.training = training;
        this.obstacles = [];
        this.lastFamily = null;
        this.repeatCount = 0;
        this.distanceSinceSpawn = 0;
        this.nextSpawnDistance = 0;
        this.gameSpeed = null;
        this.adjustDifficulty(6);
    }
    
    // 调整难度
    adjustDifficulty(gameSpeed) {
        if (this.gameSpeed === gameSpeed) return;
        this.gameSpeed = gameSpeed;
        // 当前起跳到落地需 33 帧，留足 40 帧再加反应距离，手动模式能连续起跳。
        this.minDistance = 40 * gameSpeed + 180;
        this.maxDistance = this.minDistance * 1.5;

        // 普通模式先出仙人掌，再逐步加入成组仙人掌和三种等概率的鸟。
        const groups = Math.min(1, Math.max(0, (gameSpeed - 6) / 1.6));
        const progress = Math.min(1, Math.max(0, (gameSpeed - 6.4) / 2.6));
        // 训练开局约三分之一是中鸟，提速后回到普通模式的分布。
        const practice = this.training ? 1 - progress : 0;
        const highOrLow = progress / 9 + 0.05 * practice;
        const medium = progress / 9 + 0.36 * practice;
        const cactus = 1 - 2 * highOrLow - medium;
        const single = cactus * (0.4 - 0.15 * groups);
        this.obstacleTypes = [
            { type: 'cactus_small', weight: single },
            { type: 'cactus_large', weight: single },
            { type: 'cactus_double', weight: cactus * 0.2 },
            { type: 'cactus_triple', weight: cactus * 0.2 * groups },
            { type: 'cactus_quad', weight: cactus * 0.1 * groups },
            { type: 'bird_high', weight: highOrLow },
            { type: 'bird_medium', weight: medium },
            { type: 'bird_low', weight: highOrLow }
        ].filter(item => item.weight > 0);
        for (const item of this.obstacleTypes) {
            item.family = item.type.startsWith('bird_') ? 'bird' : item.type;
        }
    }
}
