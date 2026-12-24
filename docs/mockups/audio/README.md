# 行动反馈小样 · Kenney CC0 音效

本目录只服务 [action-feedback-lab.html](../action-feedback-lab.html)，不是正式游戏资源。正式接入时再迁入 `src/assets/audio/` 并更新游戏配置。

来源：

- [Kenney Casino Audio](https://kenney.nl/assets/casino-audio)（CC0，v1.1）
- [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds)（CC0，v1.0）

复制到本目录的文件保持原样（OGG），只挑选了以下 6 个短音：

| 游戏内事件 | 文件 | 原始时长约 |
|---|---|---:|
| 过牌 | `interface/click_001.ogg` | 0.10s |
| 跟注 | `casino/chip-lay-1.ogg` | 0.17s |
| 下注 | `casino/chip-lay-2.ogg` | 0.23s |
| 加注 | `casino/chips-stack-3.ogg` | 0.37s |
| 全下 | `casino/chips-handle-5.ogg` | 0.83s |
| 弃牌 | `casino/card-slide-4.ogg` | 0.46s |

许可原文见同目录的 `LICENSE-Casino-Audio-CC0.txt`、`LICENSE-Interface-Sounds-CC0.txt`。CC0 不要求署名，这里保留出处与许可记录。

注意：手机浏览器对 OGG 的兼容性不完全一致；正式接入时会转换成兼容性更稳的格式并再验证。当前小样页通过本地 Vite 的 `/docs/mockups/audio/...` 路径加载。

小样页会在页面打开时预取并解码这 6 个 OGG 文件，点击动作时用 `AudioBufferSourceNode` 立即起音，并先于动画触发，避免首次播放的加载延迟。
