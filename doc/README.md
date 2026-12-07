# Puzzle Diamond — Playable Ads 设计文档

基于 Cocos Creator 3.8.8 开发的 **Playable Ads（试玩广告）**，玩法为「按颜色区域拼合宝石」：玩家点击连通同色宝石，移入托盘或目标坑位，全部归位即通关。

---

## 一、交付物

| 内容 | 路径 | 说明 |
|------|------|------|
| 可玩产物 | `output/game.html` | **单文件、2.3MB、双击即可在浏览器运行** |
| 完整工程 | 仓库根目录 | Cocos Creator 工程 + 构建配置 |
| 设计文档 | `doc/README.md` | 本文 |
| 过程记录 | 待补充 | 开发日志、拆解笔记、调试记录 |

产物特性：

- **单 HTML 自包含**：所有脚本、图片内联，无外链、无 CDN、无运行时网络请求
- **体积 2.3MB**：低于主流渠道 5MB 红线（AppLovin / Unity / Google / Mintegral 等）
- **单场景**：仅 `game1.scene`，无启动菜单、无场景切换
- **竖屏 720×1280**：一份构建，Canvas 自适应缩放

---

## 二、技术选型理由

| 方向 | 选型 | 理由 |
|------|------|------|
| 引擎 | Cocos Creator 3.8.8 | 2D UI 工作流成熟，构建产物可直接内联为单 HTML，适合 Playable |
| 语言 | TypeScript | 类型安全、编辑器智能提示、可维护性 |
| 渲染 | 2D UI（Canvas + Sprite） | 纯 2D 拼图玩法，无需 3D 渲染管线，引擎包体更小 |
| 布局 | Widget + 固定设计分辨率 | 720×1280 设计稿，适配主流竖屏设备 |
| 脚本 | Component 组合模式 | 每个功能拆独立脚本（SlotManager / Selector / MoveHandler / TrayManager），低耦合 |
| 事件 | EventBus（自建） | 避免组件间直接引用导致的循环依赖 |
| 动画 | Tween 系统 | 链式调用、支持 easing，控制动效节奏 |
| 数据 | 模块级常量（Config.ts） | 纯数据层，无引擎依赖，便于关卡编辑 |

### 为什么不用其他方案

- **不用 Prefab 嵌套布局**：坑位全部在代码中根据 Config 数据动态生成，避免在编辑器中手工排列 500+ 节点
- **不用物理引擎**：拼图交互是点击 → 选中 → 移动，无碰撞/刚体需求，省掉物理模块体积
- **不用多场景**：Playable 的「开场 → 玩 → CTA」是同一场景内的状态流转，切场景会带来额外加载与首屏空窗
- **不用 Asset Bundle 分级**：资源已压到 1MB 以内，单 bundle 足够，多 bundle 只会增加请求与初始化开销

---

## 三、Playable 关键指标与实现

Playable 和普通小游戏的评价标准不同：它是一条**广告素材**，核心指标是包体、首屏和转化路径。

### 1. 体积控制

| 阶段 | 体积 |
|------|------|
| 初始工程资源 | 52.3 MB |
| 压缩后资源 | **0.8 MB**（46 张图） |
| 最终单 HTML | **2.3 MB** |

主要手段：

- **删除死资源**：扫描发现 `菠萝2.png`（10.8MB）、`材质.png`（1.2MB）等 12.3MB 资源未被任何场景/预制体/脚本引用，直接从 `resources` 移除
- **纹理重压缩**：`bg.png` 28.2MB → 724KB，`菠萝3.png` 10.8MB → 97KB，`托盘.png` 961KB → 11KB
- **消除超采样**：背景节点实际显示 720×1280，主体图节点 `scale=0.4` 后实际显示约 538×845，按显示尺寸的合理倍率重新输出
- **单场景构建**：删除主菜单场景，构建产物只保留 `game1`
- **内联编码**：使用试玩打包工具将 JS/CSS/图片内联进单个 HTML

> 注：base64 内联会让资源体积膨胀约 33%，因此资源预算实际应控制在 3MB 以内。

### 2. 单文件与无外链

- `settings.js` 的 `remoteServer` 置空，所有资源从包内读取
- 构建未启用 MD5 Cache，避免部分渠道加载失败
- 产物检查：外链 0 个、`fetch/XHR` 调用 0 次

### 3. 首屏

- 移除启动菜单，构建后直接进入玩法场景
- 单场景、单 bundle，首帧无需额外加载
- 内联资源在 HTML 解析阶段即可用，避免串行请求

### 4. 屏幕适配

- 设计分辨率 720×1280，`fitHeight=true`
- 使用 Canvas + Widget 锚定，避免依赖固定像素坐标
- 平台注入的倒计时/关闭按钮通过安全区留白避让

---

## 四、关键实现思路

### 1. 坑位系统（SlotManager）

```
Config.SLOT_DATA（526 条坑位定义）
  ↓
SlotManager.onLoad()
  ├─ buildSlots() → 创建 SlotEntry[]（纯内存数据，无节点）
  └─ instantiateGems() → 实例化预制体 + 打乱 + 放置
```

- 坑位数据由 `PositionRecorder` 开发工具在编辑器中点击导出
- 运行时所有坑位以 `SlotEntry[]` 数组形式管理，无中间节点
- 提供 `findEmptySlots()` / `placeGem()` / `clearSlot()` 等接口供其他组件使用

### 2. 选中系统（Selector + GEM_TAP 事件）

```
手指点击宝石
  → Gem.onTouch() 捕获点击
  → event.propagationStopped = true（阻止冒泡）
  → eventBus.emit(GEM_TAP, this)

Selector.onGemTapped()
  → 查 SlotManager 确认是目标图宝石
  → 8 方向洪水填充同色未归位宝石
  → 选中 → 脉冲缩放动画
```

- 8 方向连通性保证玩家选中一整块「颜色区域」
- 脉冲动画使用 Tween 在 1.1↔0.8 倍率间循环
- 点击异色宝石自动切换选中，减少一次「取消」操作

### 3. 移动系统（MoveHandler）

```
选中宝石（有选中组）
  → 点击目标（空坑位 / 托盘）
  → MoveHandler 处理

点击目标图空坑位
  → floodFill 相连同色空位
  → 逐宝石移入（最左端优先，保持连续）

点击托盘区域
  → 从第一空位顺序填入
  → 销毁旧宝石 → 在新位置生成
  → 自动 compact（移走后前移）

从托盘移回目标图
  → 选中托盘宝石 → 点击目标图空坑位
  → 销毁托盘宝石 → 在坑位生成新宝石
```

- 移动后自动调用 `tryWin()`，全部归位时激活胜利面板
- 难度参数（`difficulty`）控制初始打乱比例

### 4. 打乱算法

```
partialShuffle(difficulty)
  → 按 difficulty 比例抽选下标
  → Fisher-Yates 洗牌选取的部分
  → 各色计数精确不变（仅 swap，不 rename）

beautify(intensity)
  → 多次遍历所有孤立宝石（≤1 同色邻居）
  → 与邻居交换以获得更高连通性
  → 自然成块，非机械的整行/整块
```

保证：

- 各色宝石总数 = 各色坑位数（数学精确）
- 错位宝石自然聚集，减少零散单颗
- `difficulty=0` → 全对（调试用）；`intensity=0` → 纯随机（压力测试）

### 5. 托盘宝石选中（TrayManager）

```
点击托盘宝石
  → Gem.onTouch → eventBus.emit(GEM_TAP)
  → TrayManager 捕获
  → 查 _traySlots 找到对应索引
  → 左右线性扫描同色
  → 选中（和目标图一致的脉冲效果）
```

- 托盘是线性结构，用一维扫描而非二维 floodFill
- 选中托盘宝石后可移回目标图空坑位
- 移走后自动 compact 前移

---

## 五、对参考 Playable 的拆解与还原

### 拆解分析

参考 Playable 的拼图机制可拆为：

1. **视图层**：卡通图 + 宝石 Sprite + 托盘
2. **交互层**：点击 → 选中连通同色 → 移动
3. **逻辑层**：坑位匹配 → 归位检测 → 胜利条件
4. **数值层**：初始乱序程度 = 难度

### 还原实现

| 原版特征 | 实现方式 |
|---------|---------|
| 宝石全在图上但位置不对 | `partialShuffle(difficulty)` 控制打乱比例 |
| 同色连通选中 | 8 方向 BFS floodFill |
| 托盘临时寄放 | `MoveHandler` → `_traySlots` 管理 |
| 正确坑位永久放置 | `gemColor === targetColor` 判定 |
| 全部归位即胜利 | `slots.every()` 检测 |
| 动画反馈 | `popGem()` 弹入效果 + `select()` 脉冲 |
| 手型引导 | `FloatingHand` 跟随触摸位置，引导玩家点击 |

### 交互上的取舍及原因

| 维度 | 参考实现 | 本实现 | 原因 |
|------|---------|--------|------|
| 选中切换 | 需手动取消 | 点异色自动切换 | 广告场景下用户耐心以秒计，减少一次操作即降低流失 |
| 托盘占用 | 点击到具体坑位 | 点击托盘区域自动取最早空位 | 托盘本身是「暂存区」，精确点选对休闲玩家是额外负担 |
| 坑位填充 | 点击到哪填到哪 | floodFill 相连空位，单端连续填充 | 保证同色块始终连续，视觉上更接近「拼合」直觉 |
| 手型引导 | 全程跟随 | 首次操作前出现，操作后淡出 | 避免引导遮挡画面，符合「最多一次视觉提示」的广告引导规范 |

以上差异均为**有意为之的交互简化**，目标是缩短首次交互时间，而非偏离玩法。

---

## 六、设计稿落地中的取舍

### 做的

- **坑位自动生成**：`PositionRecorder` 在预览中点击标记，一键导出 Config，避免手写 526 条坐标
- **托盘坐标整理**：通过编辑器 MCP 将复制导致的乱序 `Node1~Node70` 按 14×5 网格重新排列
- **预制体组件预挂**：7 色宝石预制体预先挂载 `Gem.ts`，避免运行时 `addComponent`
- **单场景重构**：移除主菜单场景，构建产物只保留玩法场景，减少包体与首屏时间

### 舍的

- **逐颗飞行动画**：原计划宝石移动时做世界坐标 tween，但 destroy → create 时序复杂，改为 `popGem` 弹入效果，保证逻辑稳定
- **多 Canvas 相机**：仅用单 Canvas + 单 Camera（UI_2D layer），Playable 无 3D 元素，双相机只会增加开销
- **3D 转场 / 粒子**：纯 2D 拼图，不引入多余渲染管线
- **主菜单 / 难度选择**：Playable 没有「选择」环节，直接进入玩法

---

## 七、性能

### 已做

- **资源轻量化**：52.3MB → 0.8MB，最终产物 2.3MB
- **单场景单 bundle**：无场景切换、无额外资源请求
- **坑位纯数据化**：526 个坑位以数组管理，不创建中间节点
- **预制体预挂组件**：避免运行时动态挂载带来的开销
- **纹理按显示尺寸输出**：消除超采样，降低显存占用与解码时间

### 后续可做

- 宝石节点对象池化，减少移动时的 destroy/instantiate 频次
- `beautify` 的邻居构建改为一次性预计算，避免重复遍历
- 图集合并 7 色宝石纹理，减少 DrawCall

---

## 八、已知缺口与接入方案

本次提交聚焦**玩法还原与轻量化交付**，以下为正式投放前需要补齐的部分：

### 1. 渠道 CTA 桥接（必须）

Playable 的转化出口是结束页的下载按钮，必须调用各平台提供的 API，不能自行跳转：

| 平台 | 调用方式 |
|------|---------|
| AppLovin / Unity LevelPlay | `mraid.open()`（需等 `mraid` ready） |
| Google Ads | `exitapi.js` → `ExitApi.exit()` |
| Meta | `FbPlayableAd.onCTAClick()` |
| Mintegral | `window.install()` |
| TikTok / Pangle | `window.openAppStore()` |

建议封装统一桥接层：

```ts
export function openStore() {
  if (typeof FbPlayableAd !== 'undefined') return FbPlayableAd.onCTAClick();
  if (typeof ExitApi !== 'undefined') return ExitApi.exit();
  if (typeof mraid !== 'undefined') return mraid.open();
  if (typeof (window as any).install === 'function') return (window as any).install();
}
```

### 2. 结束页 CTA 按钮

当前胜利面板只有「重玩」，需要增加「立即下载」按钮，并接上面的 `openStore()`。

### 3. 开场引导

当前为直接进入玩法。正式投放建议在首屏加入 3 秒内的手型引导或自动演示，确保玩家在关闭按钮出现前理解玩法。

### 4. 渠道产物

已用打包工具生成 AppLovin / Google / Unity / Facebook / Mintegral / TikTok 等目录，正式投放需按各渠道要求转换为单 HTML 或 ZIP，并补齐 `playable-sdk.js`、`config.json` 等结构。

---

## 九、对上下游协作的需求思考

### 与设计师协作

| 需求 | 原因 |
|------|------|
| 坑位坐标在 Figma 标注 | `PositionRecorder` 可自动采集，但前提是设计师已排好坑位网格 |
| 提供**投放分辨率**素材 | 本项目的 `bg.png` 最初为 3840×1920，实际只显示 720×1280；按显示尺寸 1.5 倍出图即可，避免 28MB 单图 |
| 明确安全区 | 平台会在顶部/底部叠加倒计时和关闭按钮，关键 UI 需避开 |

### 与美术协作

| 需求 | 原因 |
|------|------|
| 背景图与主体图分离 | 方便换主题（圣诞、万圣节等），也便于分别压缩 |
| 宝石纹理统一 64×64、透明通道干净 | 代码按预制体索引，尺寸不一致会导致排版偏移 |
| 提供 WebP / 压缩后版本 | PNG 原图直出是包体超标的首要原因 |
| 图标类资源合并图集 | 减少 DrawCall 与请求数 |

### 与策划协作

| 需求 | 原因 |
|------|------|
| 提供「可通关性」测试数据 | `difficulty` 影响初始布局，需策划调出「差一点就赢」的曲线 |
| 定义「太难/太简单」的量化标准 | 目前是 0~1 的连续参数，缺少投放侧的成功率目标 |
| 明确 CTA 文案 | 「继续玩」「领 100 宝石」等文案对转化率影响显著 |

### 通用建议

- **命名即 API**：预制体名、纹理名、节点名统一 `序号_颜色` 格式，减少沟通成本
- **参数外化**：`intensity`、`difficulty`、`animDuration` 暴露为 Inspector 可调的 `@property`
- **可测试性**：`difficulty=0` 即全对，用于回归测试；`intensity=0` 即纯随机，用于压力测试
- **体积预算前置**：在需求阶段就给美术定「整包 ≤3MB」的素材预算，而不是做完再压

---

## 十、项目结构

```
assets/
├── scenes/
│   └── game1.scene            # 唯一的玩法场景（构建产物只含此场景）
├── prefabs/
│   ├── 1_Black_Prefab.prefab
│   ├── 2_Blue_Prefab.prefab
│   ├── 3_Brown_Prefab.prefab
│   ├── 4_DarkGreen_Prefab.prefab
│   ├── 5_Green_Prefab.prefab
│   ├── 6_White_Prefab.prefab
│   └── 7_Yellow_Prefab.prefab   # 7 色宝石，均预挂 Gem.ts
├── scripts/
│   ├── Config.ts              # 纯数据（网格 + 526 条坑位表）
│   ├── Gem.ts                 # 宝石组件（点击发射 GEM_TAP + 选中动画）
│   ├── Selector.ts            # 宝石选中（8 方向 floodFill）
│   ├── SlotManager.ts         # 坑位管理 + 打乱算法
│   ├── MoveHandler.ts         # 移动逻辑（目标图 ↔ 托盘）
│   ├── TrayManager.ts         # 托盘槽位管理与一维选中
│   ├── FloatingHand.ts        # 手型引导（跟随触摸）
│   ├── PositionRecorder.ts    # 开发工具（点击导出坑位坐标）
│   ├── GameData.ts            # difficulty 参数（遗留，可并入 Config）
│   ├── StartScene.ts          # 主菜单逻辑（遗留，场景已移除，可删除）
│   └── events/
│       └── GameEventBus.ts    # 事件总线
└── resources/
    ├── bg.png                 # 背景（724KB）
    ├── 菠萝3.png               # 主体图案（97KB）
    ├── 托盘.png                # 托盘底图（11KB）
    ├── 手.png                  # 手型引导（6KB）
    └── 材质/                   # 43 张 64×64 宝石材质
output/
└── game.html                  # 最终交付：2.3MB 单文件产物
build/                         # 构建中间产物与各渠道目录
doc/
└── README.md                  # 本文
```
