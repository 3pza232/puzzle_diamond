# Puzzle Diamond — Playable Ads 设计文档

基于 Cocos Creator 3.8.8 开发的 **Playable Ads（试玩广告）**。玩家点击连通的同色宝石，将其移入托盘或目标坑位，全部归位即通关。

---

## 1. 交付物

| 内容 | 路径 | 说明 |
|------|------|------|
| 可玩产物 | `output/game.html` | 单文件 HTML，约 2.0MB，浏览器直接打开 |
| 完整工程 | 仓库根目录 | Cocos Creator 工程 + 构建配置 |
| 设计文档 | `doc/README.md` | 本文 |

---

## 2. 技术选型

| 方向 | 选型 | 理由 |
|------|------|------|
| 引擎 | Cocos Creator 3.8.8 | 2D UI 工作流成熟，构建产物可内联为单 HTML |
| 语言 | TypeScript | 类型安全、编辑器提示、可维护性 |
| 渲染 | Canvas + Sprite | 纯 2D 玩法，无需 3D 管线，引擎体积更小 |
| 布局 | Widget + 固定设计分辨率 | 720×1280 竖屏，适配主流移动设备 |
| 架构 | 组件组合 + 事件总线 | 选中、移动、托盘逻辑解耦，避免循环依赖 |
| 动画 | Tween | 点击、选中、弹入动效统一由 Tween 驱动 |
| 配置 | Config.ts 常量表 | 坑位数据与逻辑分离，便于关卡编辑 |

**不采用的方案**

- **物理引擎**：交互为点选与位移，无碰撞需求
- **多场景**：Playable 的「开场 → 玩 → CTA」是单场景内的状态流转
- **Asset Bundle 分级**：资源规模小，单 bundle 即可

---

## 3. 交付规格

| 指标 | 数值 |
|------|------|
| 产物体积 | ≤ 5MB（实际约 2.0MB，满足主流渠道） |
| 交付形态 | 单个自包含 HTML，无外链、无运行时网络请求 |
| 场景数量 | 1（`game1.scene`） |
| 设计分辨率 | 720 × 1280，竖屏 |
| 首屏 | 无加载页、无主菜单，直接进入玩法 |
| 启动依赖 | 无 CDN、无远程配置，`remoteServer` 为空 |

构建时未启用 MD5 Cache，避免部分渠道资源加载失败。

---

## 4. 核心实现

### 4.1 坑位系统

```
Config.SLOT_DATA（526 条坑位定义：col / row / color）
  ↓
SlotManager.onLoad()
  ├─ buildSlots()        → SlotEntry[]，纯内存数据
  └─ instantiateGems()   → 实例化 7 色预制体，按打乱结果放置
```

- 坑位以数组管理，不生成中间节点
- 提供 `findEmptySlots()` / `placeGem()` / `clearSlot()` 等接口
- 坑位坐标由 `PositionRecorder` 在编辑器中点选导出，避免手写 526 条数据

### 4.2 选中系统

```
点击宝石
  → Gem.onTouch() 阻止冒泡
  → eventBus.emit(GEM_TAP, gem)
  → Selector 以点击位置为起点，按 8 方向 floodFill
  → 选中连通同色且未归位的宝石，播放脉冲动画
```

- 8 方向连通保证用户选中一整块颜色区域
- 点击异色宝石自动切换选中，省去手动取消

### 4.3 移动系统

| 操作 | 行为 |
|------|------|
| 选中 → 点击目标图空位 | floodFill 相连同色空位，逐颗移入 |
| 选中 → 点击托盘 | 从第一个空槽位顺序填入，自动压缩 |
| 选中托盘宝石 → 点击空位 | 销毁托盘节点，在目标坑位重新生成 |

每次移动后调用 `tryWin()` 检测全部归位。

### 4.4 局部打乱

Playable 的关键不是「错得多」，而是「错得集中、一眼可见」。整图保持正确，只在局部制造可修复的错乱：

```
随机选一个种子坑位
  → 8 方向 BFS 扩展出约 18 格的连通区域
  → 仅对该区域内宝石颜色洗牌，区域外保持正确
```

- 错位约 10~14 颗，集中在画面一小片区域
- 区域大小由 `difficulty`（占比）控制，默认 `0.035`
- `intensity = 1` 时不做额外整理，保持自然错乱
- 邻接表只构建一次并缓存

### 4.5 手型引导

`FloatingHand` 跟随触摸位置，在首次操作前提示可点击区域。

---

## 5. 结算与 CTA

### 5.1 结算面板

胜利后 `MoveHandler` 激活 `Panel`，其中包含：

| 按钮 | 行为 |
|------|------|
| Again | 重载当前场景，重置坑位与托盘 |
| Download | 调用统一 CTA 桥接 |

`ResultPanel` 在 `onEnable` 绑定按钮、`onDisable` 解绑，避免重复监听。

### 5.2 CTA 桥接

`PlayableBridge` 按运行环境自动选择平台 API，业务代码只调用 `openStore()`：

| 优先级 | 平台 | 调用 |
|---|---|---|
| 1 | Meta | `FbPlayableAd.onCTAClick()` |
| 2 | Google Ads | `ExitApi.exit()` |
| 3 | Mintegral | `window.install()` |
| 4 | TikTok / Pangle | `window.openAppStore()` |
| 5 | MRAID（AppLovin / Unity / Liftoff / Moloco） | `mraid.open()`，未 ready 时等待 `ready` 事件 |

不自行跳转，全部通过平台接口；本地预览无 SDK 时仅输出日志。

---

## 6. 性能

| 项目 | 处理 |
|------|------|
| 包体 | 产物约 2.0MB，低于渠道 5MB 红线 |
| 资源 | 仅保留场景实际引用的纹理，未引用资源已清理 |
| 邻接表 | 首次构建后缓存，避免重复 O(n²) 计算 |
| 节点 | 坑位纯数据化，不创建中间节点 |
| 场景 | 单场景单 bundle，无切换与额外请求 |

---

## 7. 与上下游协作

### 美术

| 需求 | 原因 |
|------|------|
| 按投放分辨率出图 | 按显示尺寸 1.5 倍交付即可，避免大图直出 |
| 纹理统一 64×64、透明通道干净 | 代码按预制体索引，尺寸不一致会导致排版偏移 |
| 提供 WebP / 压缩版本 | 控制整包体积在 3MB 预算内 |
| 图标合并图集 | 减少 DrawCall |

### 设计

| 需求 | 原因 |
|------|------|
| 坑位坐标在 Figma 标注 | `PositionRecorder` 可采集，但需先有网格 |
| 明确安全区 | 平台会在顶部/底部叠加倒计时与关闭按钮 |

### 策划

| 需求 | 原因 |
|------|------|
| 提供难度目标 | 当前 `difficulty` 为连续参数，需明确的通关时长/成功率目标 |
| 明确 CTA 文案 | 文案对转化率影响显著 |
| 提供可通关性测试数据 | 用于校准错位区域大小 |

### 通用约定

- **命名即 API**：预制体、纹理、节点统一 `序号_颜色` 格式
- **参数外化**：难度、聚集强度、动画时长均暴露为 Inspector 属性
- **可测试性**：`difficulty = 0` 全对，用于回归测试

---

## 8. 项目结构

```
assets/
├── scenes/
│   └── game1.scene              # 唯一玩法场景
├── prefabs/
│   └── 1_Black ~ 7_Yellow       # 7 色宝石预制体，预挂 Gem.ts
├── scripts/
│   ├── Config.ts                # 网格与 526 条坑位数据
│   ├── SlotManager.ts           # 坑位管理、局部打乱、邻接表
│   ├── Selector.ts              # 8 方向 floodFill 选中
│   ├── MoveHandler.ts           # 移动逻辑、胜利检测
│   ├── Gem.ts                   # 宝石点击与选中动画
│   ├── ResultPanel.ts           # 结算面板（Again / Download）
│   ├── PlayableBridge.ts        # 多平台 CTA 桥接
│   ├── FloatingHand.ts          # 手型引导
│   ├── PositionRecorder.ts      # 坑位坐标导出工具
│   └── events/GameEventBus.ts   # 事件总线
└── resources/
    └── 背景 / 主体图 / 托盘 / 手型 / 材质
output/
└── game.html                    # 最终交付产物
```
