// Run with node --test .github/scripts/dino.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const sources = ['neuralNetwork', 'geneticAlgorithm', 'reinforcementLearning', 'dino', 'obstacle', 'training', 'game']
    .map(name => readFileSync(new URL(`../../dino/js/${name}.js`, import.meta.url), 'utf8'));

function loadGame() {
    const canvas = Object.assign(new EventTarget(), { width: 800, height: 200, getContext() {} });
    const document = Object.assign(new EventTarget(), { getElementById: () => canvas });
    const context = vm.createContext({ document, requestAnimationFrame() {} });
    for (const source of sources) vm.runInContext(source, context);
    vm.runInContext('DinoGame.prototype.draw = () => {}', context);
    return vm.runInContext('({ game: new DinoGame("gameCanvas"), document, Dino, Obstacle, Math, Date })', context);
}

test('pause blocks clicks and Space without buffering a jump', () => {
    const { game, document } = loadGame();
    game.togglePause();
    assert.equal(game.isPaused, false);
    game.startManualGame();
    game.togglePause();
    game.canvas.dispatchEvent(new Event('click'));
    document.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Space' }));
    game.togglePause();
    game.update();
    assert.equal(game.manualDino.jumpCount, 0);
    game.canvas.dispatchEvent(new Event('click'));
    assert.equal(game.manualDino.jumpCount, 1);
});

test('GA retains the final frame score across generations and clears it on reset', () => {
    const { game, Obstacle } = loadGame();
    game.startSimulation();
    const ga = game.trainer.ga;
    for (const dino of game.dinos) dino.brain.predict = () => [0, 1, 0];
    game.obstacleManager.obstacles = [new Obstacle(106, game.groundY, 'cactus_small')];
    game.update();
    assert.equal(game.stats.iteration, 1);
    assert.ok(game.stats.highScore > 0);
    assert.equal(game.stats.highScore, ga.stats.bestScoreHistory[0]);
    game.update();
    game.reset();
    assert.deepEqual({ ...game.stats }, {
        iteration: 0, aliveCount: 0, highScore: 0, averageScore: 0, bestIndividual: null
    });
});

test('GA adaptation respects high and low manual settings', () => {
    const { game } = loadGame();
    const { ga } = game.trainer;
    ga.stats.bestScoreHistory = Array(10).fill(100);
    ga.setMutationRate(0.5);
    ga.stagnantGenerations = 5;
    ga.adaptParameters();
    assert.equal(ga.mutationRate, 0.5);
    ga.setMutationRate(0.18);
    ga.stagnantGenerations = 15;
    ga.adaptParameters();
    assert.ok(ga.mutationRate >= 0.18);
    ga.setMutationRate(0.01);
    ga.stats.bestScoreHistory[9] = 125;
    ga.adaptParameters();
    assert.equal(ga.mutationRate, 0.01);
});

test('GA records the parent actually copied when crossover is skipped', () => {
    const { game } = loadGame();
    const { ga } = game.trainer;
    ga.setPopulationSize(2);
    ga.setElitismCount(1);
    ga.crossoverRate = 0;
    ga.fitnessScores = [1, 2];
    const parents = [...ga.population];
    ga.selectParent = () => parents.shift();
    ga.createNextGeneration();
    const child = ga.lineageHistory[1][1];
    assert.equal(child.method, 'copy');
    assert.deepEqual([...child.from], [1, null]);
});

test('RL resizes before sampling, including on an impending collision', () => {
    const { game } = loadGame();
    game.setAIMode('RL');
    const trainer = game.trainer;
    trainer.setPopulationSize(3);
    game.startSimulation();
    game.update();
    assert.equal(game.frame, 1);
    for (const size of [9, 2]) {
        for (const dino of game.dinos) dino.checkCollision = () => true;
        trainer.setPopulationSize(size);
        game.update();
        assert.equal(game.frame, 1);
        assert.equal(game.stats.aliveCount, size);
        assert.equal(trainer.rl.episode, 0);
        for (const agent of trainer.rl.population) {
            assert.equal(agent.isDead, false);
            assert.equal(agent.trajectory.length, 1);
            assert.equal(agent.score, game.dinos[0].score);
        }
        trainer.setPopulationSize(size);
        game.update();
        assert.equal(game.frame, 2);
    }
    for (const dino of game.dinos) dino.checkCollision = () => true;
    game.update();
    assert.equal(trainer.rl.episode, 1);
    for (let i = 0; i < 6; i++) game.update();
    assert.equal(game.frame, 0);
    assert.equal(game.stats.aliveCount, 2);
});

test('reset generates the first obstacle at starting difficulty', () => {
    const { game, Math: math } = loadGame();
    math.random = () => 0.8;
    const manager = game.obstacleManager;
    function firstObstacle(previousSpeed) {
        manager.adjustDifficulty(previousSpeed);
        manager.reset();
        manager.update(6);
        return [manager.obstacles[0].type, manager.nextSpawnDistance];
    }
    assert.deepEqual(firstObstacle(12), firstObstacle(6));
});

test('bird collisions exclude transparent areas and ignore wall clock time', () => {
    const { Dino, Obstacle, Date: clock } = loadGame();
    const dino = new Dino(80, 150);
    const flight = ms => {
        clock.now = () => ms;
        const bird = new Obstacle(110, 150, 'bird_medium');
        bird.update(6);
        const pixels = [];
        bird.drawBird({ fillRect(...rect) { pixels.push(rect); } });
        return { bird, pixels };
    };
    const { bird, pixels } = flight(715);
    assert.deepEqual(pixels, flight(1343).pixels);
    assert.ok(dino.checkCollision(bird));
    bird.y = 72; // Visible bottom at 97, head at 103, old hitbox ended at 112.
    assert.equal(dino.checkCollision(bird), false);
});

test('bird heights preserve the standing, duck and jump rules at different speeds', () => {
    const { Dino, Obstacle } = loadGame();
    for (const speed of [6, 7.2, 9.5, 10, 12]) {
        for (const [type, hitsStanding, hitsDucking] of [
            ['bird_high', false, false], ['bird_medium', true, false], ['bird_low', true, true]
        ]) {
            const standing = new Dino(80, 150);
            const ducking = new Dino(80, 150);
            const jumping = new Dino(80, 150);
            ducking.crouch();
            const bird = new Obstacle(850, 150, type);
            let stood = false, ducked = false;
            const jumpStart = Math.round((bird.x - 90) / speed) - 18;
            for (let frame = 0; frame < Math.ceil(830 / speed); frame++) {
                bird.update(speed);
                stood ||= standing.checkCollision(bird);
                ducked ||= ducking.checkCollision(bird);
                if (frame === jumpStart) jumping.jump([bird]);
                jumping.updatePhysics();
                if (hitsStanding) assert.equal(jumping.checkCollision(bird), false, type);
            }
            assert.equal(stood, hitsStanding, type);
            assert.equal(ducked, hitsDucking, type);
        }
    }
});

test('a single crouch decision can cover the bird and earn just one avoidance bonus', () => {
    const { game, Dino, Obstacle } = loadGame();
    game.setAIMode('RL');
    game.trainer.setPopulationSize(1);
    game.startSimulation();
    const rl = game.trainer.rl;
    const dino = game.dinos[0];
    const standing = new Dino(80, game.groundY);
    const bird = new Obstacle(140, game.groundY, 'bird_medium');
    const next = new Obstacle(500, game.groundY, 'cactus_small');
    game.obstacleManager.obstacles = [bird, next];
    let decisions = 0;
    rl.makeDecision = () => ++decisions === 1 ? 'crouch' : 'idle';
    for (let i = 0; i < 20; i++) {
        game.update();
        if (standing.checkCollision(bird)) {
            const observation = dino.getNetworkInputs(6, [bird, next]);
            assert.equal(observation.inputs[2], 0);
            assert.equal(observation.nearestObstacle, bird);
            assert.equal(dino.isCrouching, true);
            assert.equal(decisions, 1);
        }
    }
    assert.equal(dino.isDead, false);
    assert.equal(dino.isCrouching, false);
    assert.equal(dino.invalidCrouches, 0);
    assert.equal(dino.crouchAvoids, 1);
    assert.equal(dino.obstaclesPassed, 1);
    assert.equal(dino.getNetworkInputs(6, [bird, next]).nearestObstacle, next);
    assert.ok(Math.abs(rl.population[0].totalReward - (10 + 8 - 14 * 0.025)) < 1e-8);
});

test('holding a wrong crouch is counted once until the dinosaur stands up', () => {
    const { Dino } = loadGame();
    const dino = new Dino(80, 150);
    for (let i = 0; i < 30; i++) dino.executeAction('crouch', []);
    assert.equal(dino.invalidCrouches, 1);
    dino.executeAction('idle', []);
    dino.executeAction('crouch', []);
    assert.equal(dino.invalidCrouches, 2);
});

test('one jump produces one RL step, with elapsed frames included in its discount', () => {
    const { game, Math: math } = loadGame();
    game.setAIMode('RL');
    game.trainer.setPopulationSize(1);
    game.startSimulation();
    const rl = game.trainer.rl;
    // Force the sampled action via the RNG, keeping the real trajectory code.
    math.random = () => 0;
    for (let i = 0; i < 30; i++) game.update();
    assert.equal(game.dinos[0].isJumping, true);
    assert.equal(rl.population[0].trajectory.length, 1);
    const step = rl.population[0].trajectory[0];
    assert.ok(step.reward < 0);
    assert.ok(Math.abs(step.discount - rl.gamma ** 30) < 1e-10);
});

test('actor and critic update together only after the full batch', () => {
    const { game, Math: math } = loadGame();
    game.setAIMode('RL');
    const rl = game.trainer.rl;
    rl.setPopulationSize(2);
    const state = [0, 0.5, 0.2, 0.5, 0.2, 0, 0];
    const initial = rl.sharedBrain.predict(state);
    math.random = () => 0;
    rl.makeDecision(0, state);
    rl.update(0, 10);
    rl.endEpisode(0);
    assert.deepEqual(rl.sharedBrain.predict(state), initial);
    math.random = () => 0.999999;
    rl.makeDecision(1, state);
    rl.update(1, -8);
    rl.endEpisode(1);
    assert.equal(rl.sharedBrain.updates, 1);
    assert.equal(rl.critic.updates, 1);
    const learned = rl.sharedBrain.predict(state);
    assert.ok(learned[0] > initial[0] && learned[2] < initial[2]);
    assert.ok(Math.abs(learned.reduce((a, b) => a + b) - 1) < 1e-10);
    rl.setPopulationSize(7);
    assert.deepEqual(rl.sharedBrain.predict(state), learned);
    assert.ok(rl.population.every(a => !a.trajectory.length));
});

test('AI rounds advance even if all agents survive, manual games continue', () => {
    for (const mode of ['GA', 'RL', 'MANUAL']) {
        const { game } = loadGame();
        if (mode === 'MANUAL') game.startManualGame();
        else {
            game.setAIMode(mode);
            game.startSimulation();
        }
        game.frame = 1799;
        game.update();
        assert.ok(game.stats.highScore > 0);
        if (mode === 'MANUAL') assert.equal(game.frame, 1800);
        else {
            assert.equal(game.frame, 0);
            assert.equal(game.stats.iteration, 1);
            assert.ok(game.stats.aliveCount > 0);
        }
    }
});

test('normal courses introduce birds with speed and avoid long runs of a single family', () => {
    const { game, Math: math } = loadGame();
    const manager = game.obstacleManager;
    let seed = 41;
    math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    function sample(training, speed) {
        manager.reset(training);
        manager.adjustDifficulty(speed);
        let birds = 0, medium = 0, previous, count;
        for (let i = 0; i < 2000; i++) {
            const type = manager.getRandomObstacleType();
            const family = type.startsWith('bird_') ? 'bird' : type;
            if (family === 'bird') birds++;
            if (type === 'bird_medium') medium++;
            count = family === previous ? count + 1 : 1;
            assert.ok(count <= 2);
            previous = family;
            assert.ok(manager.getRandomDistance() > 33 * speed);
        }
        return { birds, medium };
    }
    assert.equal(sample(false, 6).birds, 0);
    assert.ok(sample(false, 9).birds > 400);
    assert.ok(sample(true, 6).medium > 400);
});
