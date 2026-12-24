// Training modes: unify GA/RL integration behind a common interface.
// The game loop should not contain algorithm-specific logic.

// 固定时长的训练轮次，避免某个个体一直存活导致训练不再更新。
const TRAINING_FRAME_LIMIT = 30 * 60;
const ACTION_FRAMES = { jump: 1, idle: 3, crouch: 14 };

class BaseTrainer {
    start(game) {
        // Return an array of dinos
        return [];
    }

    beforeUpdate(game) {}

    getInputs(dino, speed, obstacles) {
        return dino.getNetworkInputs(speed, obstacles).inputs;
    }

    // 两种算法共享按键时长，跳跃期间不采样。每次落地都可以重新决策。
    beforeDinoUpdate(game, dino, obstacles) {
        if (dino.isJumping) return;
        if (dino.holdFrames > 0) {
            dino.holdFrames--;
            return;
        }
        const inputs = this.getInputs(dino, game.gameSpeed, obstacles);
        const action = this.chooseAction(dino, inputs);
        dino.holdFrames = ACTION_FRAMES[action] - 1;
        return dino.executeAction(action, obstacles);
    }

    afterDinoUpdate(game, dino, obstacles) {}

    onDinoDeath(game, dino) {}

    postUpdate(game) {}

    getProgressNumber() {
        return 0;
    }

    getStats() {
        return null;
    }

    // Optional: allow UI to set params without knowing internals
    setPopulationSize(value) {}
    setLearningRate(value) {}
    setRewardScale(value) {}
    setGamma(value) {}
    setMutationRate(value) {}
    setCrossoverRate(value) {}
    setElitismCount(value) {}
}

class GATrainer extends BaseTrainer {
    constructor() {
        super();
        this.ga = new GeneticAlgorithm(20);
    }

    start(game) {
        // IMPORTANT: do not recreate population every time start() is called.
        // start() is called every generation to rebuild dinos; GA evolution lives in this.ga.population.
        if (!this.ga.population || this.ga.population.length === 0) {
            this.ga.createInitialPopulation();
        }
        if (this.ga.generation === 0) {
            this.inputMean = null;
            this.inputCount = 0;
        }
        this.ga._needsDinoRebuild = false;

        const dinos = [];
        for (let i = 0; i < this.ga.population.length; i++) {
            // Every genome must face exactly the same course. Rendering offsets
            // also change collision timing, which biases fitness by array index.
            const dino = new Dino(80, game.groundY, this.ga.population[i]);

            const hue = (i * 360 / this.ga.population.length) % 360;
            dino.color = `hsl(${hue}, 60%, 40%)`;
            dino.alpha = 0.8;
            dino.dinoId = i;
            dino.isAI = true;

            dinos.push(dino);
        }
        // 保留原种群顺序。死亡个体从画面移除后，仍然按原编号参与选择。
        this.cohort = dinos.slice();
        return dinos;
    }

    beforeUpdate(game) {
        if (!this.ga._needsDinoRebuild) return;
        game.resetEnvironment();
        game.dinos = this.start(game);
    }

    getInputs(dino, speed, obstacles) {
        const { inputs, minDistance } = dino.getNetworkInputs(speed, obstacles);
        // 进化时用长短两种时间尺度描述远近，降低宽度、绝对速度对随机突变的影响。
        const frames = minDistance / speed;
        inputs[2] = Math.min(1, frames / 100);
        inputs[3] = Math.min(1, frames / 20);
        inputs[4] *= 0.25;
        inputs[6] *= 0.1;
        return inputs;
    }

    chooseAction(dino, inputs) {
        const outputs = dino.brain.predict(inputs);
        return ['jump', 'idle', 'crouch'][outputs.indexOf(Math.max(...outputs))];
    }

    observeCourse(game, dino) {
        // 每帧只采样一次共同赛道，不让群体规模或跳跃时长改变样本权重。
        const inputs = this.getInputs(dino, game.gameSpeed, game.obstacleManager.getObstacles());
        if (inputs[3] >= 1) return; // 距离过远时，接触时间被截断，不能估计近处的分布。
        // 所有决策都在地面发生，按静止时的高度和竖直速度统计。
        inputs[0] = 0;
        inputs[1] = 0.5;
        if (!this.inputMean) this.inputMean = new Array(inputs.length).fill(0);
        this.inputCount++;
        for (let i = 0; i < inputs.length; i++) {
            this.inputMean[i] += (inputs[i] - this.inputMean[i]) / this.inputCount;
        }
    }

    postUpdate(game) {
        for (const dino of game.dinos) {
            dino.fitness = this.ga.computeFitnessForDino(dino);
        }

        const survivor = game.dinos.find(dino => !dino.isDead);
        if (survivor) this.observeCourse(game, survivor);
        // 每代最多 30 秒模拟时间，让稳定通过障碍的个体也能参与繁殖。
        if (survivor && game.frame < TRAINING_FRAME_LIMIT) return;

        const values = key => this.cohort.map(dino => dino[key]);
        this.ga.calculateFitness(
            values('score'), values('aliveTime'), values('jumpCount'), values('obstaclesPassed'),
            values('invalidJumps'), values('crouchCount'), values('crouchAvoids'), values('invalidCrouches')
        );
        this.ga.adaptParameters();
        this.ga.createNextGeneration(this.inputMean);

        game.resetEnvironment();
        game.dinos = this.start(game);
    }

    getProgressNumber() {
        return this.ga.generation;
    }

    getStats() {
        return this.ga.getStats();
    }

    setPopulationSize(value) { this.ga.setPopulationSize(value); }
    setMutationRate(value) { this.ga.setMutationRate(value); }
    setCrossoverRate(value) { this.ga.setCrossoverRate(value); }
    setElitismCount(value) { this.ga.setElitismCount(value); }
}

class RLTrainer extends BaseTrainer {
    constructor() {
        super();
        this.rl = new ReinforcementLearning();
        this._restartFrame = null;
        this._forceRebuild = false;
    }

    start(game) {
        this.rl.reset();
        this._restartFrame = null;
        this._forceRebuild = false;
        return this._createAgents(game);
    }

    beforeUpdate(game) {
        // 人数改变后，在采样第一步前同步替换场景和恐龙。
        if (this._forceRebuild) this._restartEpisode(game);
    }

    _restartEpisode(game) {
        this._forceRebuild = false;
        this._restartFrame = null;
        game.resetEnvironment();
        game.dinos = this._createAgents(game);
    }

    _createAgents(game) {
        const dinos = [];
        for (let i = 0; i < this.rl.populationSize; i++) {
            const dino = new Dino(80, game.groundY, this.rl.sharedBrain);

            const hue = (i * 360 / this.rl.populationSize) % 360;
            dino.color = `hsl(${hue}, 70%, 50%)`;
            dino.alpha = 0.8;
            dino.isRL = true;
            dino.agentId = i;

            dinos.push(dino);
        }
        return dinos;
    }

    chooseAction(dino, inputs) {
        return this.rl.makeDecision(dino.agentId, inputs);
    }

    afterDinoUpdate(game, dino) {
        const agent = this.rl.population[dino.agentId];
        // 只有实际过障或蹲避才给正奖励。跳跃按次计，持续占用蹲姿有少量时间成本。
        const reward = 10 * (dino.obstaclesPassed - agent.passed)
            + 8 * (dino.crouchAvoids - agent.avoided)
            - 0.6 * (dino.jumpCount - agent.jumps)
            - (dino.isCrouching ? 0.025 : 0)
            - (dino.isDead ? 12 : 0);
        this.rl.update(dino.agentId, reward);
        agent.passed = dino.obstaclesPassed;
        agent.avoided = dino.crouchAvoids;
        agent.jumps = dino.jumpCount;
        agent.score = dino.score;
    }

    onDinoDeath(game, dino) {
        this.rl.endEpisode(dino.agentId);
        if (game.dinos.every(dd => dd.isDead)) this._restartFrame = game.frame + 6;
    }

    postUpdate(game) {
        if (this._restartFrame !== null) {
            if (game.frame >= this._restartFrame) this._restartEpisode(game);
        } else if (game.frame >= TRAINING_FRAME_LIMIT) {
            this.rl.finishBatch();
            this._restartEpisode(game);
        }
    }

    getProgressNumber() {
        return this.rl.episode;
    }

    getStats() {
        return this.rl.getStats();
    }

    setPopulationSize(value) {
        if (this.rl.setPopulationSize(value)) this._forceRebuild = true;
    }
    setLearningRate(value) { this.rl.setLearningRate(value); }
    setRewardScale(value) { this.rl.setRewardScale(value); }
    setGamma(value) { this.rl.setGamma(value); }
}

function createTrainerForMode(aiMode) {
    if (aiMode === 'RL') return new RLTrainer();
    return new GATrainer();
}
