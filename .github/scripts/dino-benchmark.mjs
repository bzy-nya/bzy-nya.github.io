// Run with node .github/scripts/dino-benchmark.mjs [seed count].
// Train through the real game loop, then evaluate frozen greedy policies without updates.
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import assert from 'node:assert/strict';

const sources = ['neuralNetwork', 'geneticAlgorithm', 'reinforcementLearning', 'dino', 'obstacle', 'training', 'game']
    .map(name => readFileSync(new URL(`../../dino/js/${name}.js`, import.meta.url), 'utf8'));
const load = compileFunction(sources.join('\n') + `
    DinoGame.prototype.gameLoop = () => {};
    return { DinoGame, Dino, Obstacle, ObstacleManager, GATrainer };
`, ['Math', 'console', 'document']);
const canvas = { width: 800, height: 200, getContext() {}, addEventListener() {} };
const document = { getElementById: () => canvas, addEventListener() {} };

function seededMath(seed) {
    const math = Object.create(Math);
    math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    return math;
}

const seeds = Number(process.argv[2] ?? 10);
assert.ok(Number.isInteger(seeds) && seeds > 0);
const types = ['cactus_small', 'cactus_large', 'cactus_double', 'cactus_triple', 'cactus_quad',
    'bird_low', 'bird_medium', 'bird_high'];
const results = [];

function measure(mode, rounds) {
    const result = { mode, rounds, seeds, passed: 0, trials: 0, ducked: 0, medium: 0, tracks: 0, finished: 0 };
    for (let seed = 1; seed <= seeds; seed++) {
        const math = seededMath(seed);
        const { DinoGame, Dino, Obstacle, ObstacleManager, GATrainer } = load(math, { log() {}, warn() {} }, document);
        const game = new DinoGame('gameCanvas');
        game.setAIMode(mode);
        game.trainer.setPopulationSize(mode === 'RL' ? 8 : 20);
        game.startSimulation();
        const trainer = game.trainer;
        for (let i = 0; trainer.getProgressNumber() < rounds; i++) {
            assert.ok(i < rounds * 1900, 'training stalled');
            game.update();
        }

        // Both models take the highest-scoring action. Keep their respective input transforms.
        const brain = mode === 'RL' ? trainer.rl.sharedBrain : trainer.ga.population[0];
        trainer.chooseAction = GATrainer.prototype.chooseAction;
        function run(speed, obstacle = null) {
            const dino = new Dino(80, 150, brain);
            const course = new ObstacleManager(150, 800);
            course.adjustDifficulty(speed);
            for (let frame = 0; frame < 1800; frame++) {
                if (obstacle) obstacle.update(speed);
                else course.update(speed);
                const objects = obstacle ? [obstacle] : course.getObstacles();
                trainer.beforeDinoUpdate({ gameSpeed: speed }, dino, objects);
                dino.update(speed, objects);
                if (objects.some(o => dino.checkCollision(o))) return null;
                if (obstacle && dino.obstaclesPassed) break;
            }
            return dino;
        }

        for (const speed of [6, 8, 10, 12]) {
            for (let route = 0; route < 10; route++) {
                for (const type of types) {
                    const dino = run(speed, new Obstacle(789 + route * 7, 150, type));
                    result.trials++;
                    if (dino) result.passed++;
                    if (type === 'bird_medium') {
                        result.medium++;
                        if (dino?.crouchAvoids) result.ducked++;
                    }
                }
                math.random = seededMath(1000000 + speed * 10000 + route * 81303).random;
                result.tracks++;
                if (run(speed)) result.finished++;
            }
        }
    }
    results.push(result);
}

for (const mode of ['GA', 'RL']) {
    measure(mode, 0);
    measure(mode, mode === 'GA' ? 30 : 200);
}
console.table(results);
for (const mode of ['GA', 'RL']) {
    const [before, after] = results.filter(r => r.mode === mode);
    assert.ok(after.passed > before.passed && after.finished > before.finished, mode + ' obstacle performance');
    assert.ok(after.ducked > before.ducked && after.ducked > after.medium * 0.6, mode + ' crouch learning');
}
