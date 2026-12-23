# 河牌夜话 · 单机像素德州扑克

一个在浏览器里本地运行的单机德州扑克小游戏：1–5 个风格各异的机器人、像素风牌桌、可选的牌桌提示，以及每手结束后的复盘。纯前端，无后端、无账号、无联机、无内购。

## 运行

需要 Node.js（本项目在 Node 26.3.1 / npm 11.16 上验证）。

```powershell
npm install
npm run dev
```

打开终端里显示的地址（默认 `http://localhost:5173/`）。手机浏览器可访问同一 Wi-Fi 下的局域网地址；正式部署时把 `dist/` 放到任意静态托管即可。

```powershell
npm run build     # 类型检查 + Vite 生产构建，输出到 dist/
npm run preview   # 本地预览 dist/
```

## 已实现的功能

- 1–5 个对手可选；每人 1000 筹码，固定 10/20 盲注；五个风格（紧弱、松凶、跟注站、平衡、松弱）随机不重复落座
- 标准无限注德州扑克：按钮轮换、单挑顺序、边池、平分余数、不足额 all-in、未跟注退回等由已验证的 `@pokertools/engine` 处理
- 机器人输光 → 下一手离桌换人（1000 筹码、随机新风格）；你输光 → 本局结束，仍可复盘最后一手，或重新开始
- 默认关闭的提示：当前牌型、胜率、面对下注时的底池赔率；不给行动建议
- 每手结束显示结果与「下一手」「复盘本手」；不会自动开始下一手
- 复盘：按街行动过程、全部玩家底牌与牌型、底池/赢家、你的每个决策点当时的胜率与底池赔率（不受提示开关影响）
- 手机竖屏优先的像素风界面、触摸友好的操作区，以及可选金额的下注/加注滑杆与快捷尺度
- 提示与复盘胜率由 Web Worker 里的蒙特卡洛模拟计算；结果按快照缓存

## 代码结构

```text
src/
  core/               纯 TypeScript 规则/状态逻辑（不依赖 React）
    engineGateway.ts  @pokertools/engine 适配、合法动作与显示换算
    gameSession.ts     多手牌生命周期、机器人调度、换人、重开
    handRecorder.ts    决策快照与赛后复盘数据
    equity.ts / equity.worker.ts / equityClient.ts   胜率计算与 Worker 客户端
    bot.ts / botStyles.ts    五种风格机器人与参数
  ui/                  React 界面（开局、牌桌、行动区、提示、复盘）
  assets/              Kenney CC0 牌面、Fusion Pixel 字体与许可证
  styles.css           像素风主题与响应式布局
docs/                  需求基线、前期验证报告、架构规划
scripts/               轻量冒烟脚本
validation/            选型阶段的一次性验证留档（非产品代码）
```

## 轻量冒烟

```powershell
npm run smoke        # 自动打几手（含加注/跟注/弃牌、底池守恒、复盘字段）
npm run smoke:allin  # 人类 all-in 到结算/出局的路径
```

开发时主要靠实际浏览器里走一遍。本次开发已在 Edge 的 390×844 移动视口验证：3 个与 5 个对手开局、提示开关、跟注/加注/弃牌、复盘、下一手，以及 5 个对手时的座位布局；1 个对手（单挑）与 all-in/输光路径由前期规则验证和核心冒烟覆盖。无头 Chrome 在本机沙箱中无法启动，所以未建立自动化浏览器测试套件。

## 说明

- 不保存游戏进度：刷新页面即回到开局页。
- 默认只保留最近一手复盘；点「下一手」后覆盖。
- 提示默认关闭，每次进入开局页重新开局时恢复关闭。
- 前期验证脚本仅作选型证据，不纳入日常流程；详见 [validation/README.md](validation/README.md)。
- 规划文档见 [docs/01-需求基线-v1.md](docs/01-需求基线-v1.md)、[docs/02-前期验证报告.md](docs/02-前期验证报告.md)、[docs/03-架构规划.md](docs/03-架构规划.md)。
- 牌面素材来自 Kenney Playing Cards Pack（CC0，来源与许可说明见 `src/assets/licenses/`）；中文字体为 Fusion Pixel Font（SIL OFL 1.1，见 `src/assets/fonts/OFL.txt`）。
