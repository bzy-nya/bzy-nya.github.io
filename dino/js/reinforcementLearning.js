// 同步 Actor-Critic。整批使用同一份策略，只有批次结束后才更新网络。
class RLNetwork extends NeuralNetwork {
    constructor(outputs) {
        super(7, 12, outputs);
        this.neutralizeOutputBias();
        this.parameters = [this.weightsInputHidden, this.biasHidden, this.weightsHiddenOutput, this.biasOutput];
        const zeros = () => this.parameters.map(matrix => matrix.map(row => row.map(() => 0)));
        this.gradient = zeros();
        this.firstMoment = zeros();
        this.secondMoment = zeros();
        this.updates = 0;
    }

    // 策略网络输出动作概率，价值网络输出无界的标量。
    getDetailedActivations(inputs) {
        const hidden = this.weightsInputHidden.map((row, i) => {
            let z = this.biasHidden[i][0];
            for (let k = 0; k < row.length; k++) z += row[k] * (2 * inputs[k] - 1);
            return this.sigmoid(z);
        });
        let outputs = this.weightsHiddenOutput.map((row, i) => {
            let z = this.biasOutput[i][0];
            for (let k = 0; k < row.length; k++) z += row[k] * (2 * hidden[k] - 1);
            return z;
        });
        if (outputs.length > 1) {
            const max = Math.max(...outputs);
            const exp = outputs.map(v => Math.exp(v - max));
            const sum = exp.reduce((a, b) => a + b, 0);
            outputs = exp.map(v => v / sum);
        }
        return { inputs, hidden, outputs };
    }

    predict(inputs) {
        return this.getDetailedActivations(inputs).outputs;
    }

    accumulate({ inputs, hidden }, deltas) {
        const [w1, b1, w2, b2] = this.gradient;
        for (let i = 0; i < deltas.length; i++) {
            b2[i][0] += deltas[i];
            for (let j = 0; j < hidden.length; j++) w2[i][j] += deltas[i] * (2 * hidden[j] - 1);
        }
        for (let j = 0; j < hidden.length; j++) {
            let delta = 0;
            for (let i = 0; i < deltas.length; i++) delta += deltas[i] * this.weightsHiddenOutput[i][j];
            delta *= 2 * hidden[j] * (1 - hidden[j]);
            b1[j][0] += delta;
            for (let k = 0; k < inputs.length; k++) w1[j][k] += delta * (2 * inputs[k] - 1);
        }
    }

    applyAdam(count, learningRate) {
        const t = ++this.updates;
        const rate = learningRate * Math.sqrt(1 - 0.999 ** t) / (1 - 0.9 ** t);
        this.parameters.forEach((matrix, i) => {
            for (let j = 0; j < matrix.length; j++) {
                const m = this.firstMoment[i][j], v = this.secondMoment[i][j], grad = this.gradient[i][j];
                for (let k = 0; k < grad.length; k++) {
                    const g = grad[k] / count;
                    m[k] = 0.9 * m[k] + 0.1 * g;
                    v[k] = 0.999 * v[k] + 0.001 * g * g;
                    matrix[j][k] += rate * m[k] / (Math.sqrt(v[k]) + 1e-8);
                    grad[k] = 0;
                }
            }
        });
    }
}

class ReinforcementLearning {
    constructor() {
        this.populationSize = 8;
        this.learningRate = 0.03;
        this.gamma = 0.98;
        this.rewardScale = 0.2;
        this.reset();
    }

    reset() {
        this.sharedBrain = new RLNetwork(3);
        this.critic = new RLNetwork(1);
        this.resetBatch();
        this.episode = 0;
        this.averageReward = 0;
        this.stats = { episodeHistory: [], rewardHistory: [], avgRewardHistory: [] };
    }

    resetBatch() {
        this.population = Array.from({ length: this.populationSize }, () => ({
            trajectory: [], totalReward: 0, score: 0, isDead: false,
            passed: 0, avoided: 0, jumps: 0
        }));
    }

    makeDecision(agentIndex, inputs) {
        const policy = this.sharedBrain.getDetailedActivations(inputs);
        const value = this.critic.getDetailedActivations(inputs);
        const [jump, idle] = policy.outputs;
        const r = Math.random();
        const action = r < jump ? 0 : r < jump + idle ? 1 : 2;
        this.population[agentIndex].trajectory.push({ policy, value, action, reward: 0, discount: 1 });
        return ['jump', 'idle', 'crouch'][action];
    }

    // 一个决策覆盖多个模拟帧。按实际经过的帧数累计回报和折扣。
    update(agentIndex, reward) {
        const agent = this.population[agentIndex];
        agent.totalReward += reward;
        const step = agent.trajectory.at(-1);
        if (!step) return;
        step.reward += step.discount * reward;
        step.discount *= this.gamma;
    }

    endEpisode(agentIndex) {
        this.population[agentIndex].isDead = true;
        if (this.population.every(a => a.isDead)) this.finishBatch();
    }

    finishBatch() {
        const steps = [];
        for (const agent of this.population) {
            let nextValue = 0;
            let advantage = 0;
            for (let t = agent.trajectory.length - 1; t >= 0; t--) {
                const step = agent.trajectory[t];
                const value = step.value.outputs[0];
                const delta = step.reward * this.rewardScale + step.discount * nextValue - value;
                advantage = delta + 0.95 * step.discount * advantage;
                step.advantage = advantage;
                nextValue = value;
                steps.push(step);
            }
        }
        if (steps.length) {
            const mean = steps.reduce((s, step) => s + step.advantage, 0) / steps.length;
            const variance = steps.reduce((s, step) => s + (step.advantage - mean) ** 2, 0) / steps.length;
            for (const step of steps) {
                const probs = step.policy.outputs;
                const advantage = (step.advantage - mean) / Math.sqrt(variance + 1e-6);
                const logs = probs.map(p => Math.log(p + 1e-10));
                const entropy = -probs.reduce((s, p, i) => s + p * logs[i], 0);
                this.sharedBrain.accumulate(step.policy, probs.map((p, i) =>
                    ((i === step.action ? 1 : 0) - p) * advantage - 0.01 * p * (logs[i] + entropy)
                ));
                this.critic.accumulate(step.value, [step.advantage]);
            }
            this.sharedBrain.applyAdam(steps.length, this.learningRate);
            this.critic.applyAdam(steps.length, this.learningRate);
        }

        const meanReward = this.population.reduce((s, a) => s + a.totalReward, 0) / this.populationSize;
        this.stats.episodeHistory.push(++this.episode);
        this.stats.rewardHistory.push(meanReward);
        const recent = this.stats.rewardHistory.slice(-100);
        this.averageReward = recent.reduce((a, b) => a + b, 0) / recent.length;
        this.stats.avgRewardHistory.push(this.averageReward);
        this.resetBatch();
    }

    getStats() {
        return {
            episode: this.episode, populationSize: this.populationSize,
            totalReward: this.population.reduce((s, a) => s + a.totalReward, 0),
            averageReward: this.averageReward,
            currentMaxScore: Math.max(...this.population.map(a => a.score)),
            learningRate: this.learningRate, gamma: this.gamma, rewardScale: this.rewardScale,
            networkSize: '7-12-3', history: this.stats
        };
    }

    setPopulationSize(value) {
        const count = Math.floor(value);
        if (!Number.isFinite(count)) return false;
        const newSize = Math.max(1, Math.min(20, count));
        if (newSize === this.populationSize) return false;
        this.populationSize = newSize;
        this.resetBatch();
        return true;
    }

    setLearningRate(value) {
        this.learningRate = Math.max(0.0001, Math.min(0.1, value));
    }

    setGamma(value) {
        this.gamma = Math.max(0, Math.min(0.999, value));
    }

    setRewardScale(value) {
        this.rewardScale = Math.max(0.001, Math.min(0.2, value));
    }
}
