// 站立和蹲下的轮廓同时用于渲染和飞鸟碰撞。眼睛和腿都在轮廓内。
const DINO_STANDING = [
    [22, 0, 22, 22], [44, 10, 2, 4], [6, 22, 30, 25], [0, 25, 8, 8]
];
const DINO_CROUCHING = [
    [25, 5, 22, 15], [47, 12, 2, 3], [6, 15, 35, 10], [5, 17, 6, 4], [35, 17, 6, 4]
];
const DINO_MAX_WIDTH = Math.max(...[...DINO_STANDING, ...DINO_CROUCHING].map(([x, , w]) => x + w));

class Dino {
    constructor(x, groundY, brain = null, yOffset = 0) {
        this.x = x;
        this.standardGroundY = groundY; // 保存标准地面高度（用于神经网络计算）
        this.groundY = groundY + yOffset; // 实际渲染位置
        this.width = 44;
        this.height = 47;
        
        // 恐龙站在地面上，Y坐标是地面减去身高
        this.y = this.groundY - this.height;
        
        // 物理属性
        this.velocityY = 0;
        this.gravity = 0.6;
        this.jumpPower = -12;
        this.isJumping = false;
        this.isDead = false;
        this.isCrouching = false; // 蹲下状态
        this.crouchHeight = 25; // 蹲下时的高度
        this.normalHeight = 47; // 正常高度
        
        // AI属性
        this.brain = brain;
        this.isAI = brain !== null;
        
        // 统计数据
        this.score = 0;
        this.jumpCount = 0;
        this.crouchCount = 0; // 蹲下次数
        this.aliveTime = 0;
        this.fitness = 0;
        this.obstaclesPassed = 0; // 成功跳过的障碍物数量
        this.invalidJumps = 0; // 无效跳跃数量（没有障碍物时跳跃）
        this.holdFrames = 0;
        this.crouchAvoids = 0; // 成功蹲下躲避（主要针对飞行障碍）
        this.invalidCrouches = 0; // 无效下蹲数量（附近没有需要下蹲的飞行障碍）
        
        // 动画属性
        this.animationFrame = 0;
        this.animationSpeed = 0.2;
        this.runAnimation = true;
        
        // 碰撞检测偏移
        this.collisionOffsetX = 8;
        this.collisionOffsetY = 8;
        this.collisionWidth = this.width - this.collisionOffsetX * 2;
        this.collisionHeight = this.height - this.collisionOffsetY;
        
        // 绘制颜色（用于区分AI）
        this.color = this.isAI ? '#666' : '#535353';
        this.alpha = this.isAI ? 0.7 : 1.0;

        // 为通过障碍计数提供稳定ID（避免把对象引用塞进障碍物上导致潜在内存问题）
        Dino._nextUid = (Dino._nextUid || 1);
        this.uid = Dino._nextUid++;
    }
    
    // 更新恐龙状态
    update(gameSpeed, obstacles) {
        // 死亡的恐龙跟随地面移动
        if (this.isDead) {
            this.x -= gameSpeed;
            return;
        }
        
        this.aliveTime += 1/60; // 假设60FPS
        this.score += gameSpeed * 0.1;
        
        // 检测跳过的障碍物
        this.checkPassedObstacles(obstacles);
        
        // 物理更新
        this.updatePhysics();
        
        // 动画更新
        if (!this.isJumping) {
            this.animationFrame += this.animationSpeed * gameSpeed;
        }
    }
    
    // 障碍物进入身前后距离保持为零，直到尾缘完全通过。
    obstacleDistance(obstacle) {
        const right = obstacle.collisionRight ?? obstacle.x + obstacle.width;
        if (right <= this.x) return Infinity;
        return Math.max(0, (obstacle.collisionLeft ?? obstacle.x) - (this.x + this.width));
    }

    // 统一的“状态特征提取”：GA 和 RL 共用
    getNetworkInputs(gameSpeed, obstacles) {
        // 获取最近的障碍物
        let nearestObstacle = null;
        let minDistance = Infinity;

        for (let obstacle of obstacles) {
            const frontDistance = this.obstacleDistance(obstacle);
            if (frontDistance < minDistance) {
                minDistance = frontDistance;
                nearestObstacle = obstacle;
            }
        }

        // 实际离地间隙随振翅变化。输入只描述几何与运动，不指定动作。
        const inputs = [
            (this.standardGroundY - this.y - this.height) / 120,
            (this.velocityY + 15) / 30,
            minDistance / 600,
            minDistance / (30 * gameSpeed), // 以 30 帧为尺度的预计接触时间
            (nearestObstacle?.width ?? 0) / 100,
            this.obstacleClearance(nearestObstacle) / 80,
            (gameSpeed - 6) / 7
        ].map(v => Math.max(0, Math.min(1, v)));

        return { inputs, nearestObstacle, minDistance };
    }

    obstacleClearance(obstacle) {
        if (!obstacle) return 0;
        const bottom = obstacle.y + (obstacle.birdFrame?.bottom ?? obstacle.height);
        return Math.max(0, this.standardGroundY - bottom);
    }

    isCrouchRelevantFlyingObstacle(obstacle) {
        const clearance = this.obstacleClearance(obstacle);
        return clearance >= this.crouchHeight && clearance < this.normalHeight;
    }

    // 执行AI决策的动作
    executeAction(action, obstacles) {
        // Return a structured result so trainers (especially RL) can shape rewards.
        // For non-jump actions, wasInvalid is always false.
        switch (action) {
            case 'jump':
                if (!this.isJumping) {
                    const result = this.jump(obstacles);
                    this.stopCrouch(); // 停止蹲下
                    return result;
                }
                this.stopCrouch(); // 停止蹲下
                return { didJump: false, wasInvalid: false };
            case 'crouch':
                if (!this.isJumping) { // 只有在地面时才能蹲下
                    // 一次持续的按键只计一次，避免每帧重复处罚。
                    if (this.isCrouching) return { didCrouch: false, wasInvalidCrouch: false };
                    const hasNearbyCrouchRelevantBird = (obstacles || []).some(obstacle =>
                        this.isCrouchRelevantFlyingObstacle(obstacle) && this.obstacleDistance(obstacle) < 400
                    );
                    this.crouch();
                    if (!hasNearbyCrouchRelevantBird) {
                        this.invalidCrouches++;
                    }
                    this.lastCrouchWasInvalid = !hasNearbyCrouchRelevantBird;
                    return { didCrouch: true, wasInvalid: false, wasInvalidCrouch: !hasNearbyCrouchRelevantBird };
                }
                this.lastCrouchWasInvalid = false;
                return { didCrouch: false, wasInvalid: false, wasInvalidCrouch: false };
            case 'idle':
            default:
                this.stopCrouch(); // 停止蹲下，回到正常状态
                this.lastCrouchWasInvalid = false;
                return { didJump: false, wasInvalid: false, wasInvalidCrouch: false };
        }
    }
    
    // 检测跳过的障碍物
    checkPassedObstacles(obstacles) {
        for (const obstacle of obstacles) {
            const distance = this.obstacleDistance(obstacle);
            if (distance === Infinity) {
                if (!obstacle.passedByDinos) obstacle.passedByDinos = new Set();
                if (obstacle.passedByDinos.has(this.uid)) continue;
                obstacle.passedByDinos.add(this.uid);
                this.obstaclesPassed++;
                if (obstacle.duckedByDinos?.has(this.uid)) this.crouchAvoids++;
            } else if (distance === 0 && this.isCrouching && obstacle.isFlying
                && !obstacle.duckedByDinos?.has(this.uid) && this.checkCollision(obstacle, true)) {
                // 记录站立会撞到的那一帧。尾缘通过时已起身，也算成功躲避。
                if (!obstacle.duckedByDinos) obstacle.duckedByDinos = new Set();
                obstacle.duckedByDinos.add(this.uid);
            }
        }
    }
    
    // 物理更新
    updatePhysics() {
        // 重力
        this.velocityY += this.gravity;
        
        // 更新位置
        this.y += this.velocityY;
        
        // 着地检查 - 恐龙的底部接触地面
        const dinoBottom = this.y + this.height;
        if (dinoBottom >= this.groundY) {
            this.y = this.groundY - this.height;
            this.velocityY = 0;
            this.isJumping = false;
        }
        
        // 边界检查：确保恐龙不会超出画布顶部
        if (this.y < 0) {
            this.y = 0;
            this.velocityY = Math.max(0, this.velocityY); // 防止向上穿越
        }
    }
    
    // 跳跃
    jump(obstacles = []) {
        if (!this.isJumping && !this.isDead) {
            this.velocityY = this.jumpPower;
            this.isJumping = true;
            this.jumpCount++;
            this.stopCrouch(); // 跳跃时停止蹲下
            
            const hasNearbyObstacle = obstacles.some(obstacle => this.obstacleDistance(obstacle) < 400);
            
            if (!hasNearbyObstacle) {
                this.invalidJumps++;
            }

            // 供 RL 奖励函数使用
            this.lastJumpWasInvalid = !hasNearbyObstacle;

            return { didJump: true, wasInvalid: !hasNearbyObstacle };
        }

        // 没有执行 jump（例如正在空中）
        this.lastJumpWasInvalid = false;
        return { didJump: false, wasInvalid: false };
    }
    
    // 蹲下
    crouch() {
        if (!this.isDead && !this.isJumping && !this.isCrouching) {
            this.isCrouching = true;
            this.height = this.crouchHeight;
            // 调整Y位置保持底部在地面
            this.y = this.groundY - this.height;
            this.crouchCount++; // 增加蹲下计数
        }
    }
    
    // 停止蹲下
    stopCrouch() {
        if (this.isCrouching) {
            this.isCrouching = false;
            this.height = this.normalHeight;
            // 调整Y位置保持底部在地面
            this.y = this.groundY - this.height;
        }
    }
    
    // 站立（用于RL，确保不蹲下）
    stand() {
        this.stopCrouch();
    }
    
    // 碰撞检测
    checkCollision(obstacle, assumeStanding = false) {
        const crouching = this.isCrouching && !assumeStanding;
        const height = assumeStanding ? this.normalHeight : this.height;
        const y = assumeStanding ? this.groundY - height : this.y;

        if (obstacle.birdFrame) {
            const dx = obstacle.x - this.x;
            const dy = obstacle.y - y;
            if (obstacle.collisionRight <= this.x || obstacle.collisionLeft >= this.x + DINO_MAX_WIDTH) return false;
            for (const [x, top, w, h] of crouching ? DINO_CROUCHING : DINO_STANDING) {
                for (const [bx, by, bw, bh] of obstacle.birdFrame.rects) {
                    if (dx + bx < x + w && dx + bx + bw > x &&
                        dy + by < top + h && dy + by + bh > top) return true;
                }
            }
            return false;
        }

        const dinoLeft = this.x + this.collisionOffsetX;
        const dinoRight = this.x + this.width - this.collisionOffsetX;
        
        // 蹲下时调整顶部偏移量
        const topOffset = crouching ? 3 : this.collisionOffsetY;
        const bottomOffset = crouching ? 2 : this.collisionOffsetY;
        
        const dinoTop = y + topOffset;
        const dinoBottom = y + height - bottomOffset;
        
        const obstacleLeft = obstacle.x;
        const obstacleRight = obstacle.x + obstacle.width;
        const obstacleTop = obstacle.y;
        const obstacleBottom = obstacle.y + obstacle.height;
        
        return (dinoLeft < obstacleRight &&
                dinoRight > obstacleLeft &&
                dinoTop < obstacleBottom &&
                dinoBottom > obstacleTop);
    }
    
    // 死亡
    die() {
        this.isDead = true;
        this.runAnimation = false;
    }
    
    // 重置
    reset() {
        this.height = this.normalHeight; // 重置为正常高度
        this.y = this.groundY - this.height;
        this.velocityY = 0;
        this.isJumping = false;
        this.isCrouching = false;
        this.isDead = false;
        this.score = 0;
        this.jumpCount = 0;
        this.crouchCount = 0;
        this.aliveTime = 0;
        this.fitness = 0;
        this.obstaclesPassed = 0;
        this.invalidJumps = 0;
        this.holdFrames = 0;
        this.crouchAvoids = 0;
        this.invalidCrouches = 0;
        this.animationFrame = 0;
        this.runAnimation = true;
    }
    
    // 绘制恐龙
    draw(ctx) {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.fillStyle = this.color;
        
        // 绘制恐龙身体
        this.drawDinoBody(ctx);
        
        ctx.restore();
        
        // 如果是死亡状态，绘制X眼睛
        if (this.isDead) {
            this.drawDeadEyes(ctx);
        }
    }
    
    // 绘制恐龙身体
    drawDinoBody(ctx) {
        const x = this.x;
        const y = this.y;
        
        // 恐龙的基本形状（类似Google Dino）
        ctx.fillStyle = this.color;
        
        for (const [dx, dy, w, h] of this.isCrouching ? DINO_CROUCHING : DINO_STANDING) {
            ctx.fillRect(x + dx, y + dy, w, h);
        }
        if (this.isCrouching) {
            // 眼睛
            if (!this.isDead) {
                ctx.fillStyle = 'white';
                ctx.fillRect(x + 33, y + 8, 6, 4);
                ctx.fillStyle = 'black';
                ctx.fillRect(x + 35, y + 9, 2, 2);
            }
            
            ctx.fillStyle = this.color;
            
            // 腿部（贴地）
            ctx.fillRect(x + 10, y + 20, 8, 5);
            ctx.fillRect(x + 25, y + 20, 8, 5);
            
        } else {
            // 眼睛
            if (!this.isDead) {
                ctx.fillStyle = 'white';
                ctx.fillRect(x + 30, y + 6, 6, 6);
                ctx.fillStyle = 'black';
                ctx.fillRect(x + 32, y + 8, 2, 2);
            }
            
            ctx.fillStyle = this.color;
            
            // 腿部动画
            if (this.runAnimation && !this.isJumping && !this.isDead) {
                const legFrame = Math.floor(this.animationFrame) % 2;
                if (legFrame === 0) {
                    // 左腿前，右腿后
                    ctx.fillRect(x + 14, y + 40, 6, 7);
                    ctx.fillRect(x + 26, y + 42, 6, 5);
                } else {
                    // 右腿前，左腿后
                    ctx.fillRect(x + 14, y + 42, 6, 5);
                    ctx.fillRect(x + 26, y + 40, 6, 7);
                }
            } else {
                // 静态腿部
                ctx.fillRect(x + 14, y + 40, 6, 7);
                ctx.fillRect(x + 26, y + 40, 6, 7);
            }
            
            // 手臂
            if (this.isJumping) {
                // 跳跃时手臂向上
                ctx.fillRect(x + 8, y + 26, 4, 8);
                ctx.fillRect(x + 32, y + 26, 4, 8);
            } else {
                // 正常手臂
                ctx.fillRect(x + 8, y + 30, 4, 6);
                ctx.fillRect(x + 32, y + 30, 4, 6);
            }
        }
    }
    
    // 绘制死亡眼睛
    drawDeadEyes(ctx) {
        ctx.strokeStyle = 'red';
        ctx.lineWidth = 2;
        
        const eyeX = this.x + 30;
        const eyeY = this.y + 6;
        
        // 绘制X
        ctx.beginPath();
        ctx.moveTo(eyeX, eyeY);
        ctx.lineTo(eyeX + 6, eyeY + 6);
        ctx.moveTo(eyeX + 6, eyeY);
        ctx.lineTo(eyeX, eyeY + 6);
        ctx.stroke();
    }
    
    // 获取状态信息
    getStateInfo() {
        return {
            x: this.x,
            y: this.y,
            velocityY: this.velocityY,
            isJumping: this.isJumping,
            isDead: this.isDead,
            score: Math.floor(this.score),
            jumpCount: this.jumpCount,
            aliveTime: this.aliveTime,
            fitness: this.fitness,
            obstaclesPassed: this.obstaclesPassed,
            invalidJumps: this.invalidJumps
        };
    }
    
}
