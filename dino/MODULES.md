# Dino 模块与函数速览

面向维护的索引文档，按文件列出核心模块与主要函数。用于快速定位修改点与职责边界。

## UI 与入口
`index.html`
- 入口页面与 UI 结构，脚本加载顺序决定依赖关系（SVG → NN → GA/RL → 实体 → 训练 → 游戏 → UI）。

`js/main.js`
- `applyModeConfig(mode)`：切换模式 UI/主题，并同步滑动条范围与数值。
- `handleSliderChange(key, rawValue, applyToTrainer)`：滑动条值显示与写入 trainer。
- `refreshParameterDisplay(applyToTrainer)`：批量刷新滑动条对应数值。
- `syncSlidersFromTrainer(trainerStats)`：trainer 变化时同步滑动条与显示。
- `syncSpeedDisplay()`：速度倍率显示与实际倍率对齐。
- `setupControls()`：按钮/键盘事件绑定。
- `setupParameterControls()`：滑动条事件绑定与状态跟踪。
- `updateStatsDisplay()`：UI 数据刷新与个体预览驱动。
- `drawIndividualPreview()`/`drawDinoStyleNetwork()`：个体与网络可视化。

`js/uiConfig.js`
- `MODE_CONFIG`：GA/RL 的文案、滑动条范围和参数映射。
- `SLIDER_VALUE_FIELDS`/`SLIDER_INPUT_FIELDS`：滑动条与 DOM 字段映射。

## 游戏循环与渲染
`js/game.js`
- `class DinoGame`
  - 生命周期：`startSimulation()`/`startManualGame()`/`resetEnvironment()`/`reset()`
  - 循环：`gameLoop()`/`update()`/`draw()`
  - 逻辑：`updateDinos()`/`updateStats()`/`updateGameSpeed()`
  - 渲染：`drawBackground()`/`drawClouds()`/`drawGround()`/`drawUI()` 等

## 实体与物理
`js/dino.js`
- `class Dino`
  - 行为：`update()`/`updatePhysics()`/`jump()`/`crouch()`/`stopCrouch()`/`executeAction()`
  - 感知：`obstacleDistance()`/`obstacleClearance()`/`getNetworkInputs()`/`isCrouchRelevantFlyingObstacle()`
  - 统计：`checkPassedObstacles()`/`getStateInfo()`
  - 碰撞/渲染：`checkCollision()`/`draw()`/`drawDinoBody()`/`drawDeadEyes()`

`js/obstacle.js`
- `class Obstacle`
  - 初始化尺寸：`setupDimensions()`
  - 更新与绘制：`update()`/`draw()`（含 cactus/bird 子绘制）
- `class ObstacleManager`
  - 生成：`spawnObstacles()`/`getRandomObstacleType()`/`getRandomDistance()`
  - 难度：`adjustDifficulty()`
  - 生命周期：`update()`/`reset()`/`getObstacles()`

## 神经网络与算法
`js/neuralNetwork.js`
- `class NeuralNetwork`
  - 前向：`predict()`/`matrixMultiply()`/`applyActivation()`
  - 进化：`mutate()`/`crossover()`/`crossoverMatrix()`/`mutateMatrix()`
  - 工具：`copy()`/`neutralizeOutputBias()`/`getDetailedActivations()`

`js/geneticAlgorithm.js`
- `class GeneticAlgorithm`
  - 初始化：`createInitialPopulation()`/`reset()`
  - 评估：`calculateFitness()`/`computeFitness()`/`computeFitnessForDino()`
  - 选择/繁殖：`selectParent()`/`tournamentSelection()`/`createNextGeneration()`
  - 统计：`getStats()`/`getElites()`/`getBestIndividual()`/`adaptParameters()`

`js/reinforcementLearning.js`
- `class RLNetwork`：策略和价值网络共用的前向、梯度累积与 Adam 更新
- `class ReinforcementLearning`（同步 Actor-Critic）
  - 采样与回报：`makeDecision()`/`update()`
  - 批次训练：`endEpisode()`/`finishBatch()`/`resetBatch()`
  - 配置：`setPopulationSize()`/`setLearningRate()`/`setRewardScale()`/`setGamma()`/`reset()`/`getStats()`

## 训练接口层
`js/training.js`
- `class BaseTrainer`：统一钩子接口，`beforeDinoUpdate()` 处理跳跃期间跳过决策、动作保持和执行。
- `class GATrainer`
  - `start()`：构建 GA dinos
  - `getInputs()`/`observeCourse()`/`chooseAction()`：特征缩放、赛道统计和最大输出动作选择
  - `postUpdate()`：记录统计并触发 GA 迭代
- `class RLTrainer`
  - `start()`：创建并行 agent
  - `chooseAction()`/`afterDinoUpdate()`：采样动作与记录实际避障结果
  - `onDinoDeath()`/`postUpdate()`：收集轨迹并推进 episode
- `createTrainerForMode(mode)`：工厂函数。

## 图标
`js/svgIcons.js`
- `SVGIcons`：内联 SVG 模板集合。
- `createSVGIcon()`：生成 SVG HTML。
- `insertSVGIcon()`：注入指定 DOM。
