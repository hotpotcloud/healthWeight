# 轻减 · C 端设计规范 v1.0

本文档是小程序端三个并行开发任务的**唯一视觉依据**。目标：从「后台工具」升级为有品牌感、有情感陪伴、信息层次清晰的消费者产品。

## 0. 硬性约束（所有页面 Agent 必须遵守）

1. **只写自己负责页面的四件套**（`.wxml` / `.js` / `.json` / `.wxss`）。**禁止修改** `app.json`、`app.wxss`、`app.js`、`project.config.json`、`utils/*`、`images/*`、`docs/*`、根目录文件。
2. 全局类由 `app.wxss` 统一提供（见第 4 节清单）。页面私有类名必须加页面前缀避免冲突：`idx-`（首页）、`wgt-`（体重）、`rpt-`（周报）、`chk-`（打卡）、`ach-`（成就）、`prf-`（我的）、`goal-`（目标）、`rcp-`（食谱）、`rdt-`（食谱详情）、`ext-`（运动详情）、`diet-`（饮食记录）、`exl-`（运动记录）。
3. 只用小程序原生组件：`<view>` / `<text>` / `<image>` / `<input>` / `<textarea>` / `<button>` / `<scroll-view>` / `<picker>` / `<canvas type="2d">` / `<swiper>`。禁止 HTML 标签、浏览器 API、npm。
4. WXML 表达式**禁止** `?.`、`??`、箭头函数、函数调用、复杂对象字面量。所有复杂计算（日期格式化、百分比、样式字符串、枚举中文、数组拆分）一律在页面 JS 里算好放进 `data`，WXML 只做简单取值与 `wx:if` / `wx:for`。
5. **样式字符串**（如环形进度角度、柱状图高度）必须在 JS 中拼成完整字符串放入 data，WXML 用 `style="{{xxxStyle}}"`，不要在 WXML 里做字符串拼接或算术。
6. 图片只引用 `images/` 下已存在的 PNG；其余视觉一律用 **emoji + CSS 渐变容器**实现，不引用不存在的本地图片，不用 WXSS `background-image: url(...)`。
7. 所有列表页保留 loading / empty / error 三态；提交类操作有禁用态与 toast；删除有 `wx.showModal` 二次确认；页面 `.json` 开启 `enablePullDownRefresh` 并实现 `onPullDownRefresh`。
8. 用 Promise 链，**不用 async/await**（规避 regeneratorRuntime 兼容问题）。请求错误由 `utils/request.js` 统一 toast，页面只负责成功 toast。

## 1. 品牌与色板

定位：**温和、有陪伴感、克制的高级健康产品**。避免高饱和大色块堆砌、避免纯工具化的白卡片罗列。

| 用途 | 色值 | 说明 |
| --- | --- | --- |
| 页面背景 | `#F5F8F6` | 顶部可叠 `#E9F6EF → #F5F8F6` 柔和渐变 |
| 品牌主色 | `#0E9F6E` | 文字、图标选中态 |
| 品牌浅 / 渐变终点 | `#34D399` / `#3ED6A4` | 渐变、进度填充 |
| 品牌深 / 渐变起点 | `#0B7A55` | Hero 渐变起点 |
| 主文字 | `#14261F` | 近黑墨绿 |
| 次文字 | `#3D534A` | 正文 |
| 弱化文字 | `#7C8F86` | 说明、标签 |
| 分割线 | `#E7EFEA` | 极淡 |
| 卡片 | `#FFFFFF` | 圆角 28rpx |
| 暖色（摄入 / 热量） | `#FF8A5B` → `#F97346` | 饮食、热量相关 |
| 紫（成就） | `#8B7CF6` → `#A78BFA` | 徽章、里程碑 |
| 蓝（运动） | `#4EA8DE` → `#7CC6EE` | 运动、消耗 |
| 危险 | `#EF6461` | 删除 |

**WXSS 不支持可靠的 CSS 变量回退**：请在页面 wxss 中直接写上述色值，不要依赖 `var(--x)`。

## 2. 字体与间距

| 层级 | 字号 / 字重 | 用途 |
| --- | --- | --- |
| 巨型数字 | `88rpx` / 700 | Hero 当前体重、周报变化量 |
| 大数字 | `64rpx` / 700 | 卡片核心指标 |
| H1 | `44rpx` / 700 | 页面主标题 |
| H2 | `34rpx` / 700 | 区块标题 |
| H3 | `30rpx` / 600 | 卡片标题 |
| 正文 | `28rpx` / 400 | 常规内容 |
| 说明 | `24rpx` / 400 | 次要信息 |
| 微型 | `22rpx` / 400 | 标签、脚注 |

间距基准 `8rpx`：`16 / 24 / 32 / 40 / 48rpx`。页面左右留白 `32rpx`，卡片内边距 `32rpx`，卡片间距 `24rpx`，页面底部留白 `160rpx`（tabBar 遮挡）。

## 3. 核心视觉组件

### 3.1 Hero 渐变卡（首页 / 我的 / 周报复用）

```text
背景 linear-gradient(135deg, #0B7A55 0%, #10A971 48%, #3ED6A4 100%)
圆角 32rpx，内边距 40rpx，文字纯白
阴影 0 20rpx 48rpx rgba(14,159,110,0.28)
装饰：2 个绝对定位白色半透明圆（rgba(255,255,255,0.10)）做光晕，overflow:hidden
```

Hero 内信息层次：顶部小标签（如「当前体重」）→ 巨型数字 + 单位 → 一行说明（已减 X kg / 距目标 X kg）→ 横向进度条（半透明轨道 + 白色渐变填充 + 端点光点）。

### 3.2 环形进度（今日热量、目标完成度）

用 `conic-gradient` 实现，百分比由 JS 拼成完整 style 字符串：

```js
// 页面 JS
const pct = Math.max(0, Math.min(100, Math.round(intake / goal * 100)));
this.setData({ ringStyle: 'background: conic-gradient(#3ED6A4 0% ' + pct + '%, rgba(255,255,255,0.18) ' + pct + '% 100%);' });
```

```text
.ring     180rpx 圆形，居中，display:flex
.ring-inner 140rpx 圆形，背景 rgba(255,255,255,0.16) 或 #FFFFFF，内部放数字
```

### 3.3 折线 / 柱状图

- 体重趋势用 `<canvas type="2d" id="weightChart">` 绘制：渐变填充面积 + 圆滑折线 + 目标虚线 + 端点圆点。JS 中 `wx.createSelectorQuery().select('#weightChart').fields({node:true,size:true}).exec(...)`，按 `devicePixelRatio` 缩放。
- 周报 7 日柱状图用 `<view>` + JS 算好的 `height` 样式字符串，渐变填充，圆角顶部，不引图表库。
- canvas 尺寸用 rpx 转 px：`px = rpx * windowWidth / 750`。

### 3.4 图标容器

一律用「圆形 / 圆角方形渐变底 + emoji 居中」，替代零散 emoji：

```text
.icon-box     72rpx 圆角 24rpx，背景 linear-gradient(135deg,#E9F6EF,#D6F2E4)
.icon-box-lg  112rpx 圆角 32rpx，字号 56rpx
.icon-round   圆形，白色半透明底（用于 Hero 内）
```

### 3.5 卡片流（食谱 / 运动 / 成就）

```text
卡片：白底、圆角 28rpx、阴影 0 12rpx 40rpx rgba(20,60,45,0.07)、无边框
左：icon-box（emoji）  右：标题 + 一行描述 + 胶囊标签  最右：箭头或收藏心形
首页三餐：scroll-view 横向，卡片宽 300rpx，大 emoji（80rpx）+ 餐次标签 + 标题 + 热量
成就：3 列网格，解锁态为紫/绿渐变卡，未解锁为灰度 + 🔒
```

### 3.6 按钮与标签

```text
.btn-primary  渐变 90deg #10B981 → #34D399，圆角 999rpx，高 92rpx，白字 600，
              阴影 0 12rpx 28rpx rgba(16,185,129,0.30)
.btn-soft     淡绿底 #E9F6EF + 主色字
.btn-ghost    白底 + 1px #E7EFEA 边框 + 次文字
.btn-hover    transform: scale(0.97); opacity: .9（用 hover-class）
.pill         圆角 999rpx，padding 8rpx 20rpx，22rpx 字号，淡色底
```

### 3.7 状态与动效

```text
@keyframes fadeUp   translateY(24rpx)+opacity 0 → 0+1，0.42s ease-out both
.anim-up / .anim-delay-1..4   依次 0 / .06 / .12 / .18s 延迟
@keyframes shimmer  背景位移，骨架屏 1.4s infinite
.skeleton    渐变灰条，圆角 12rpx
.empty-illustration   120rpx 圆形渐变底 + 大 emoji + 文案，替代纯文字空态
```

页面首屏元素按区块顺序加 `anim-up` + 递延 class，形成轻微入场节奏；不要整页一次性淡入。

## 4. app.wxss 提供的全局类（直接复用，勿重复定义）

- 布局：`page-wrap`、`row`、`row-between`、`row-top`、`flex-1`、`col`、`center`、`divider`
- 卡片：`card`、`card-soft`、`card-flat`、`hero-card`、`hero-glow`、`hero-glow-2`、`glass-card`
- 文本：`t-xxl`、`t-xl`、`h1`、`h2`、`h3`、`t-body`、`t-sm`、`t-xs`、`muted`、`ink-2`、`white`、`brand-text`、`warm-text`、`purple-text`、`bold`、`center`、`section-head`、`section-title`、`section-sub`
- 按钮：`btn`、`btn-primary`、`btn-soft`、`btn-ghost`、`btn-danger`、`btn-block`、`btn-sm`、`btn-hover`、`btn-dim`
- 图标/标签：`icon-box`、`icon-box-lg`、`icon-round`、`emoji`、`pill`、`pill-brand`、`pill-warm`、`pill-purple`、`badge`
- 进度/图表：`progress-track`、`progress-fill`、`ring`、`ring-inner`、`chart-wrap`、`chart-canvas`、`bar-track`、`bar-fill`
- 状态：`state-card`、`state-emoji`、`state-title`、`state-desc`、`spinner`、`skeleton`、`skeleton-line`、`empty-illustration`、`anim-up`、`anim-delay-1`…`anim-delay-4`
- 表单：`form-item`、`form-label`、`form-input`、`form-input-multi`、`picker-value`、`form-hint`
- 列表：`list-item`、`list-main`、`list-title`、`list-desc`、`list-side`、`stat-grid`、`stat-cell`、`stat-value`、`stat-label`
- 分段：`segment`、`segment-item`、`segment-item.active`、`cat-row`、`cat-item`、`cat-item.active`

## 5. tabBar 图标（已生成，勿自行改名）

`images/` 下 5 组共 10 个 81×81 PNG，选中态为品牌绿 `#0E9F6E`，未选中态为 `#9AA9A2`：

```text
tab-home.png / tab-home-active.png          首页
tab-chart.png / tab-chart-active.png         数据（体重趋势）
tab-checkin.png / tab-checkin-active.png     打卡
tab-book.png / tab-book-active.png           食谱
tab-me.png / tab-me-active.png               我的
```

`app.json` 已由 lead 配置好 `iconPath` / `selectedIconPath`，页面 Agent 不要改。

## 6. 页面级布局要求

| 页面 | 关键结构 |
| --- | --- |
| 首页 `index` | 品牌头（问候 + 日期 + emoji 头像圆）→ Hero 渐变卡（巨型体重数 + 已减/目标 + 目标进度条）→ 今日能量卡（环形进度：摄入 / 目标 / 运动消耗）→ 今日任务 3 个胶囊入口（打卡 / 记饮食 / 记运动，带完成态勾）→ 三餐推荐横滑卡 → 运动建议卡 → 每日鼓励语卡 → 成就与收藏角标 |
| 体重 `weight` | 顶部大数字 + 变化量 pill → 时间范围切换 7/30/90 → canvas 折线图（含目标虚线）→ 目标进度卡 → 记录列表（趋势箭头）→ 底部悬浮「记体重」按钮 |
| 周报 `report` | 周区间切换 → Hero 变化量大数字 → 7 日柱状图 → 4 宫格指标（打卡天数 / 总摄入 / 总消耗 / 记录数）→ 每日明细列表 |
| 打卡 `checkin` | 连续天数火焰 Hero → 月历 7 列网格（已打卡日期渐变圆点 + 今日高亮）→ 心情 4 选 1 大圆按钮 → 体重/备注输入 → 渐变大打卡按钮 → 成就墙入口 |
| 成就 `achievements` | 解锁进度 Hero（3/10 + 进度条）→ 3 列徽章网格（渐变卡 / 灰度锁）→ 解锁条件说明 |
| 我的 `profile` | 渐变头像卡（emoji 头像 + 昵称 + 加入天数）→ 数据 4 宫格 → 功能列表（目标设定 / 我的收藏 / 成就徽章 / 数据周报 / 编辑资料 / 退出登录） |
| 目标 `goal` | 目标预览卡（进度环）→ 表单（起始体重 / 目标体重 / 目标日期 picker / 每日热量目标）→ 说明文案 → 保存按钮 |
| 食谱 `recipe` | 搜索框 → 分段（食谱 / 运动）→ 分类胶囊 → 收藏筛选 → 卡片流（emoji 容器 + 标题 + 描述 + 标签 + 心形收藏）→ 详情跳转 |
| 食谱详情 `recipe-detail` | 大 emoji Hero → 标题 + 热量 → 营养三条（蛋白/碳水/脂肪进度）→ 食材清单 → 步骤 → 小贴士 → 底部收藏按钮 |
| 运动详情 `exercise-detail` | 大 emoji Hero → 强度/时长/消耗 3 宫格 → 描述 → 要点清单 → 「记一次运动」按钮 |
| 饮食记录 `diet` | 今日摄入环（摄入 / 剩余 / 目标）→ 四餐分组汇总 → 快捷食物 chips → 添加表单 → 当日记录列表 |
| 运动记录 `exercise-log` | 今日消耗 Hero → 推荐运动快捷填入 → 添加表单 → 当日记录列表 |

## 7. 文案调性

- 陪伴而非说教：用「今天也要好好吃饭 🌿」「慢慢来，比较快」「已经很棒了，再走一步」这类语气。
- 数字要有单位与上下文，不裸奔：`62.5` 旁必须有 `kg`、`当前体重` 或变化说明。
- 空态给行动引导，不只说「暂无数据」。
- 禁用「操作成功」「请求失败」等系统腔提示，改为「记好啦 ✨」「再试一次吧」。
