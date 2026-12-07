# Puzzle Diamond — Playable Ads

基于 **Cocos Creator 3.8.8** 开发的钻石拼图类 **Playable Ads（试玩广告）**：点击连通同色宝石，移入托盘或目标坑位，全部归位即通关。

## 交付物

| 内容 | 路径 |
|------|------|
| 可玩产物（单文件 HTML，2.3MB） | [`output/game.html`](output/game.html) |
| 完整工程 | 当前仓库 |
| 设计文档 | [`doc/README.md`](doc/README.md) |

## 关键指标

| 指标 | 数值 |
|------|------|
| 最终产物 | 2.3 MB（单 HTML，自包含） |
| 资源体积 | 52.3 MB → 0.8 MB |
| 场景数量 | 1 |
| 外链 / 运行时请求 | 0 |
| 设计分辨率 | 720 × 1280（竖屏） |

## 技术栈

- Cocos Creator 3.8.8 + TypeScript
- 2D UI（Canvas + Sprite）、Tween 动画
- 单场景 + 事件总线（EventBus）
- 单文件内联打包，适配 AppLovin / Unity / Google / Meta / Mintegral / TikTok 等渠道

## 文档

- [设计文档](doc/README.md) — 技术选型、实现思路、Playable 指标、拆解还原、协作思考

## 演示

https://github.com/user-attachments/assets/9f3ad73e-3f16-4ff1-9825-c9832de33a9e
