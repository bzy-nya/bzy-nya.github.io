# Gen 浏览器对局

网站直接加载 `gen/wasm/`，不依赖 Python 服务、CDN 或本机路径。每场对局在独立的 Web Worker 里运行。只加载引擎和选中的策略，同一策略的多个席位使用不同的 WebAssembly 实例。

## 更新策略

本次构建使用相邻目录 `../generals-rl` 的 `70bd8c65f463aed0ca824358f0a45d9afbd016bc` 和 Zig 0.14.1。在主页仓库根目录执行以下命令，或通过 `ZIG` 指定 Zig 路径。

```sh
python3 gen/native/build.py
node gen/native/check.mjs
```

可单独运行 `python3 gen/native/build.py engine` 或 `python3 gen/native/build.py oracle`。通过 `--root` 选择其他本地 Arena 目录。每个启发式算法只编译编号最大的 `policy-v数字.cpp`，跳过候选版和历史分支。新增算法时在 `gen/js/ai.js` 登记一次即可。Anonymous 使用 Arena 注册的基线，授权说明与二进制一起保存在 `gen/wasm/`。WAIT 固定返回 0，仅供手动选择。

## 规则和验证

- `map.cpp` 实现单个 32 位种子的 NumPy PCG64 随机序列和多人地图流程，复用 Arena 的双人出生点、配对城市与地图校验。默认随机长宽，山脉和城市的 50% 分别对应密度参数 0.5，并非实际格数占比。
- `game.cpp` 使用原项目 CPU 单局结算。观战画面可读全图，每个策略只接收自己的 ABI 2 观测和上一回合反馈。3000 步未决出胜者则平局。
- `check.mjs` 使用 Node 22 或更高版本检查地图、随机命名、所有可选策略、产兵和 2–8 人基线对局。地图种子只决定地图。玩家有独立种子，部分策略有基于实际耗时的搜索预算，跨设备行动序列可能不同。
