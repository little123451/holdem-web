# 前期验证（选型阶段留档）

这里的代码只用于选型时回答两个问题：候选规则库是否靠谱、评估器/胜率模拟是否够用。它们**不是产品代码**，也不需要纳入日常开发测试流程；只有升级规则引擎或大改适配器时才值得重跑对应场景。

## 文件

- `tests/engine-rules.test.mjs`：8 个定点规则场景（边池、弃牌者留下的筹码、短码 all-in 不重开下注、平局余数、未跟注退回、单挑顺序、视图遮蔽、机器人补位）
- `tests/engine-fuzz.test.mjs`：720 手随机对局检查（一次性覆盖面证据）
- `scripts/evaluator-check.mjs`：5 张牌频次、与 `pokersolver` 交叉核对、7 张牌吞吐、胜率模拟准确度/时延
- `scripts/browser-entry-smoke.mjs`：在 Node 里跑 `@pokertools/engine/browser` 的 Web Crypto 路径
- `browser-probe/`：用 Vite 构建的最小浏览器探针（只验证引擎+评估器能打包）
- `lib/`：验证辅助（构造确定牌局、筹码守恒检查、蒙特卡洛原型）
- `results/`：本次实测输出摘要

## 复跑

在 `holdem-web/validation` 下：

```powershell
npm install --ignore-scripts
node --test --test-isolation=none --test-reporter=spec tests/engine-rules.test.mjs tests/engine-fuzz.test.mjs
node scripts/evaluator-check.mjs
node scripts/browser-entry-smoke.mjs
node node_modules/vite/bin/vite.js build browser-probe --outDir ../dist/probe --emptyOutDir
```

`--test-isolation=none` 是因为当前沙箱不允许测试 runner 派生子进程；普通环境可去掉。

## 未完成

真实浏览器/手机上的加载与操作没有验证（当前沙箱拒绝启动无头 Chrome）。这项在实现阶段用普通浏览器或真机补一次即可。
