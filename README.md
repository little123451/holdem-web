# 河牌夜话 · 单机像素德州扑克

一个在浏览器里本地运行的单机德州扑克小游戏：1–5 个风格各异的机器人、像素风牌桌、可选的牌桌提示，以及每手结束后的复盘。自动保存当前对局和历史记录，可在本机继续上一局、回看统计。纯前端，无后端、无账号、无联机、无内购。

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
- 竖版大字牌：约 5:7 的奶油纸面、圆角、深墨边框、细内框与层次阴影，超大点数与花色（F 方案升级）；暗牌同形，为深蓝菱纹牌背；人类底牌至少 56px 宽、公共牌至少 46px 宽，1–5 个对手分别排位
- 标准无限注德州扑克：按钮轮换、单挑顺序、边池、平分余数、不足额 all-in、未跟注退回等由已验证的 `@pokertools/engine` 处理
- 机器人输光 → 下一手离桌换人（1000 筹码、随机新风格）；你输光 → 本局结束，仍可复盘最后一手，或重新开始
- 默认关闭的提示：当前牌型、对随机对手手牌估算的胜率、面对下注时的底池赔率；不给行动建议；对手座位的风格标签只在提示开启时显示
- 每手结束显示结果与「下一手」「复盘本手」；不会自动开始下一手
- 复盘：按街行动过程、全部玩家底牌与牌型、底池/赢家、你的每个决策点当时的真实胜率与底池赔率（不受提示开关影响）；复盘里的玩法风格标签始终显示
  - 真实胜率 = 当时未弃牌对手的实际底牌 + 我方底牌 + 当时公共牌下，枚举所有剩余公共牌发法得到的赢/平局分池概率；已知死牌（含已弃牌者底牌）从牌堆扣除；不是最终输赢 0/100%
- 自动保存当前对局：刷新/退出重进后恢复上次的进行中手牌、摊牌结果页或出局页；「收桌」清除当前存档
- 「记录与统计」：IndexedDB 本地保存最近 1000 手；总手数、累计净筹码、每百手 BB、入池率 VPIP、翻前加注率 PFR、翻牌后主动率、摊牌率 WTSD、摊牌胜率 W$SD；点任意一手打开完整复盘
- 手机竖屏优先的像素风界面、触摸友好的操作区，以及可选金额的下注/加注滑杆与快捷尺度
- 行动音效：过牌、跟注、下注、加注、全下、弃牌六种事件，所有玩家都播；Kenney CC0 素材预取解码；音效开关在顶部齿轮「设置」内，默认关闭且不记忆。BGM 位置已预留（暂无曲目）；顶部只保留提示 / 收桌 / 图标齿轮，记录入口在设置内
- 提示沿用 Web Worker 里的蒙特卡洛估算；复盘真实胜率用 Worker 精确枚举（最多 1,712,304 个 runout）；结果都按快照缓存

## 代码结构

```text
src/
  core/               纯 TypeScript 规则/状态逻辑（不依赖 React）
    engineGateway.ts  @pokertools/engine 适配、合法动作与显示换算
    gameSession.ts     多手牌生命周期、机器人调度、换人、重开
    actionEvents.ts    行动成功事件与全下分类（供音效层订阅）
    handRecorder.ts    决策快照与赛后复盘数据
    equity.ts / equity.worker.ts / equityClient.ts   随机估算 + 复盘精确枚举 + Worker 客户端
    handHistory.ts     复盘记录（HandRecord）与 IndexedDB 历史库
    analytics.ts       VPIP/PFR/摊牌率等纯统计函数
    bot.ts / botStyles.ts    五种风格机器人与参数
  audio/               actionSfx.ts（Kenney 音效）与 bgm.ts（空曲目配置占位）
  ui/                  React 界面（开局、牌桌、行动区、提示、复盘、记录与统计、设置面板）
  assets/              Fusion Pixel 字体、Kenney 卡牌与音效素材及 CC0/OFL 许可证
  styles.css           像素风主题与响应式布局
docs/                  文档索引 docs/README.md；当前暂停需求 + archive 历史 + mockups 设计稿
scripts/               轻量冒烟脚本
validation/            选型阶段的一次性验证留档（非产品代码）
```

## 轻量冒烟

```powershell
npm run smoke        # 自动打几手（含加注/跟注/弃牌、底池守恒、复盘字段）
npm run smoke:allin  # 人类 all-in 到结算/出局的路径
npm run smoke:actual # 真实胜率：河牌定局/平局/死牌、翻牌前与 6 人性能
npm run smoke:analytics  # VPIP/PFR、翻牌后主动率、WTSD/W$SD 的确定性 fixture
npm run smoke:history    # 历史写入 + 人类回合/结果页/机器人回合恢复；收桌不清历史
```

此前的 F 大字牌版本曾用 Edge 预览在 390×844 和 360×844 实际检查；现在按最新约定，界面视觉效果由用户人工验证，开发流程不再自动做浏览器或线上验证。1 个与 5 个对手的规则路径由前期验证和核心冒烟覆盖。

## 说明

- 当前对局自动保存在本机浏览器 `localStorage`（键 `holdem-web:save-v1`）：刷新或重新进入同源页面会直接恢复。仅在当前浏览器当前源有效；清站点数据会丢；「收桌」会清除当前存档。
- 历史记录单独存在本机 IndexedDB（`holdem-web-history/hands`），最多保留最近 1000 手；「收桌」不会清历史，只有记录页的「清空记录」会清。
- 旧的「只保留最近一手复盘」仍指对局结果用的最后复盘；此外已有独立的多手历史库。
- 提示默认关闭；提示开关不跨刷新保存（恢复牌局后需要再次点开）。提示关闭时牌桌不显示对手风格，开启时显示；复盘里的风格始终显示。对局提示仍是随机估算，只有复盘用真实底牌精确枚举。
- 前期验证脚本仅作选型证据，不纳入日常流程；详见 [validation/README.md](validation/README.md)。
- 文档索引：[docs/README.md](docs/README.md)（当前有效文档、`docs/archive/` 已实施/历史方案、`docs/mockups/` 设计稿、`validation/` 选型留档）。
- 已讨论、暂缓实现的需求：[10-下次更新-手机工作台主题.md](docs/10-下次更新-手机工作台主题.md)（只考虑手机端；C 方案移动工作台主题；手动切换、默认原版、主题偏好保持；C 子方向与牌色待选；未改游戏代码、未部署；本地静态对比稿 [workbench-mockups.html](docs/mockups/workbench-mockups.html)）
- 已实现并部署、待手机实测的需求：[11-下次更新-动效与音效.md](docs/11-下次更新-动效与音效.md)（六个行动音效、所有玩家、Kenney CC0；BGM 留位；顶栏只留提示 / 收桌 / 图标齿轮，设置含音效、音乐占位、记录入口；动效未接入；小样 [action-feedback-lab.html](docs/mockups/action-feedback-lab.html) 保留作对照）
- 牌面为本地对照页选定的 F 方案大字牌（[card-ui-options.html](docs/mockups/card-ui-options.html) 是历史对照稿；当前为竖版质感版本）；暗牌为 CSS 深蓝菱纹牌背。Kenney Playing Cards Pack 素材仍保留在 `src/assets/cards/` 与 `src/assets/licenses/` 作对照（CC0）；中文字体为 Fusion Pixel Font（SIL OFL 1.1，见 `src/assets/fonts/OFL.txt`）。
