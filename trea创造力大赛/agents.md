# AGENTS.md

本文件是 AI 编码代理进入本仓库时的统一约定。改动任何代码前，先读本文件，再按需查阅 `docs/` 下的权威文档。

## 一、项目概览

- 产品：**《这一班｜校园环保志愿活动现场执行卡》**
- 赛事：TRAE AI 全国大学生创造力大赛 · **社会公益**赛道
- 用户：校园环保活动的岗位负责人、临时到岗志愿者、下一班接手者
- 核心闭环：选择岗位 → 一次执行一个动作 → 记录未结事项 → 结束这一班 → 生成交接卡 → 下一班在同一设备接手
- 核心叙事：**让下一班，接住这一班。** 只交接未结异常和下一班首个动作，不交接完整流水账。

## 二、当前阶段

- 仓库已有单文件实现 `index.html`、零依赖后端 `server/index.mjs` 与两套自动化测试，后续改动直接修改现有文件。
- 页面不再保留写死的预置演示数据；活动信息、班次表与岗位位置统一走 `CONFIG`（后端下发，本地缓存，离线回退默认值）。
- 正式参赛版本必须在比赛期间（2026-11-18 至 2026-12-25）通过 TRAE 从空白项目创建，并保留真实截图与 Session ID；当前实现仅作为开发输入与人工参考。
- 当前工作区内若出现其他工具生成的原型，只能人工参考，**不得复制或改造后冒充 TRAE 作品**。

## 三、目录结构约定

目标结构：

```text
index.html
readme.md
agents.md
docs/01-competition-plan.md
docs/02-product-requirements.md
docs/03-development-guide.md
docs/04-open-design-ui-brief.md
docs/demo-script.md
docs/test-record.md
docs/trae-evidence.md      # 仅在真实 TRAE Session 产生后补写
tests/smoke.mjs
tests/responsive.mjs
server/index.mjs           # 零依赖轻量后端
server/data/config.json    # 活动配置、班次表、岗位位置
server/data/shifts.json    # 班次记录
```

- 不新增与该结构无关的顶层文件、README 变体或配置文件。
- 不删除、不重写 `docs/` 中已有的四份文档。

## 四、技术栈与架构边界

### 4.1 v1 参赛版必选栈（唯一可提交形态）

| 层 | 选择 | 说明 |
| --- | --- | --- |
| 交付形态 | 单个 `index.html` | 内嵌全部 CSS / JavaScript / SVG |
| 语言 | 原生 HTML5 + CSS + ES2020 JavaScript | 不使用 TypeScript、JSX、SFC |
| 样式 | 原生 CSS（自定义属性 + `@media` + `@media print`） | 不用 Tailwind、Sass、CSS-in-JS |
| 依赖 | 零第三方依赖 | 禁用 React、Vue、构建工具、CDN、外部字体、外部图片、图标库 |
| 数据 | `localStorage` + 同源 `/api` | 键 `this-shift:v1`、`this-shift:settings:v1`、`this-shift:config:v1`、`this-shift:device:v1` |
| 网络 | 仅同源 `/api` | 不调用 `XMLHttpRequest` / `WebSocket` / `sendBeacon`，不访问第三方域名，无统计脚本；离线时静默降级 |
| 运行 | `file://` 直开或 `node server/index.mjs` | 无构建、无 `npm install`；前端不依赖后端也能完整使用 |

### 4.2 已启用的轻量后端

- 技术选型：Node.js 20 LTS 原生 `http` 模块；不引入 Express、数据库、ORM、鉴权中间件，零 npm 依赖。
- 位置：`server/index.mjs`，数据文件在 `server/data/config.json` 与 `server/data/shifts.json`。
- 端点：`GET /`、`GET /api/healthz`、`GET /api/config`、`GET /api/shifts`、`GET /api/shifts/:id`、`POST /api/shifts`、`POST /api/llm`。
- 模型代理：`POST /api/llm` 由服务端持密钥调用模型；凭据只读环境变量 `LLM_API_KEY`，地址用 `LLM_BASE_URL`（默认 `https://api.deepseek.com/v1`），模型用 `LLM_MODEL`（默认 `deepseek-chat`）。密钥禁止写入任何文件、禁止内嵌进 `index.html`、禁止出现在接口响应中。未配置密钥时返回 503 `llm_not_configured`，上游异常统一转 502，超时 504。该接口当前无前端入口。
- 职责边界：只做静态托管、配置下发与班次记录写入；不做业务判断、不做鉴权、不做跨设备同步。
- 前端约定：配置优先取本地缓存再由后端覆盖；班次记录以本地为准，上报失败不打断现场流程。
- 启动方式：`node server/index.mjs`，默认端口 `3000`，仅读取环境变量 `PORT`。

### 4.3 不可协商的边界

单文件前端、无外部资源、无参与者数据上传。后端只解决"配置从哪来、班次记录存哪"，不引入账号、登录、同步或任何新产品功能；前端在无后端时必须保持完整可用。

## 五、兼容性与质量矩阵

### 5.1 浏览器与视口

| 项 | 要求 |
| --- | --- |
| 浏览器 | 最近两个主版本 Edge、Chrome；不承诺 IE、Firefox、Safari |
| 视口 | 360 / 390 / 768 / 1440px，全部无横向滚动 |
| 输入 | 触控 + 键盘双通路；无鼠标依赖 |

### 5.2 性能与体积预算

| 指标 | 预算 |
| --- | --- |
| 单文件体积 | ≤ 250 KB |
| 首屏资源请求 | 0 个外部请求，无字体/图片/脚本加载等待 |
| 交互响应 | 步骤切换 150ms 内完成渲染 |
| 本地写入 | 每次状态变化同步写入，单次 < 10ms |

### 5.3 能力降级矩阵

| 能力 | 正常路径 | 降级要求 |
| --- | --- | --- |
| `localStorage` | 读写状态与设置 | 被禁用或超限时继续可用，提示“当前无法保存，刷新后会丢失进度” |
| `navigator.clipboard` | 复制交接摘要 | 不可用时回退到临时 `textarea` + `execCommand`，仍失败则提示改用打印 |
| `window.print` | 打印 / 保存 PDF | 失败或无预览时保留“复制交接摘要”作为兜底 |
| 原生 `<dialog>` | 未结事项、帮助、设置弹窗 | 不支持时用显隐 + `role="dialog"` + 手动焦点陷阱 |
| `prefers-reduced-motion` | 减少动画 | 未声明时默认播放 150ms 过渡 |

### 5.4 质量门禁（提交前必须全绿）

1. 无运行时错误、无控制台异常。
2. 无第三方网络请求（DevTools Network 中只允许出现同源 `/api`）。
3. 断网 + `file://` 下完整走通三个岗位。
4. 360 / 390 / 768 / 1440px 无横向滚动。
5. 对比度 ≥ 4.5:1，触控区 ≥ 44×44px，焦点环可见。
6. 打印预览只有交接卡。
7. `localStorage` 中无姓名、电话、证件字段。

## 六、代码组织约定

`index.html` 内部按职责分区，保持以下命名与顺序：

| 模块 | 职责 |
| --- | --- |
| `CONFIG` | 运行时配置：活动信息、班次表、岗位位置；后端下发，失败回退内置默认值 |
| `TEMPLATES` | 三个岗位及全部步骤的静态配置 |
| `ISSUE_DEFS` | 未结事项类型、优先级与下一班建议 |
| `INITIAL_STATE` | 初始状态与版本号 |
| `storage` | 读取、校验、保存、迁移、清除 localStorage 与配置缓存 |
| `api` | 同源 `/api` 调用：拉取配置、上报班次；离线时静默降级 |
| `reducer` | 处理选择岗位、前后步骤、异常、交班、接手事件 |
| `render` | 渲染首页、执行页、交接页与弹窗 |
| `actions` | 绑定按钮、键盘与弹窗事件 |
| `a11y` | 焦点转移、屏读提示、减少动画 |
| `bootstrap` | 恢复状态、注册事件、渲染首屏 |

- 单向数据流：`用户事件 → dispatch(action) → reduce(state) → persist(state) → render(state)`。
- 不引入状态管理库；页面切换使用视图显隐，不做路由跳转。
- 岗位正文集中在 `TEMPLATES`，不要散落到各个事件处理器中。

## 七、数据模型与持久化

```ts
type StationId = "entry" | "sorting" | "storage";
type ShiftLabel = "上午班" | "下午班" | "临时顶班";
type Phase = "idle" | "running" | "handoff";

type IssueCode =
  | "unsafe_item" | "uncertain_item" | "missing_supplies"
  | "route_changed" | "owner_confirmation" | "other";

type AppState = {
  schemaVersion: 1; templateVersion: 1;
  phase: Phase; stationId?: StationId;
  shiftLabel: ShiftLabel; stepIndex: number;
  issues: Issue[];
  startedAt?: string; updatedAt?: string;
  handoffCreatedAt?: string;
  handoffReason?: "completed" | "ended_early";
  previousShiftLabel?: ShiftLabel;
  handoffAcceptedAt?: string;
};
```

规则：

- 状态键 `this-shift:v1`；设置键 `this-shift:settings:v1`；配置缓存键 `this-shift:config:v1`；设备标识键 `this-shift:device:v1`。
- 每次状态变化同步写入 localStorage，并以 best-effort 方式上报 `POST /api/shifts`；上报失败不影响本地记录。
- 同一异常类型不可重复添加；已解决异常保留 `resolvedAt`，但不进入交接卡未结列表。
- 最后一步完成或提前结束时进入 `handoff`；下一班接手后回到 `running` 且 `stepIndex = 0`，未解决异常全部保留。
- 每次状态变化立即写入 localStorage；读取时校验版本、岗位、步骤范围和异常代码。
- 数据损坏或版本不兼容时清除当前状态，显示“上次记录无法恢复，请重新开始”，**不得白屏**。
- localStorage 不可用时允许继续使用，并提示“当前无法保存，刷新后会丢失进度”。
- 状态日期不是当天时，恢复前提示“这不是今天的班次”，但不得自动清除。

## 八、运行与验证

- 无构建步骤、无 `npm install`。直接用浏览器打开 `index.html`（`file://`）。
- 自动化验收：`node tests/smoke.mjs`（功能闭环）与 `node tests/responsive.mjs`（视口、字号、高对比度、打印）。两者均用 Edge 无头 CDP 真实点击，改动页面后必须重跑并全绿。
- 若存在 `tests/smoke.mjs`，使用 Edge 无头模式运行，并对 `file://` 与 `http://localhost:3000` 两种入口都通过。
- 提交前必须自查：
  1. 断网下可完成一条完整流程。
  2. 360 / 390 / 768 / 1440px 无横向滚动。
  3. 刷新后回到原岗位、原步骤。
  4. 三个岗位均能走到交接卡。
  5. 打印预览只显示交接卡，无导航与按钮。
  6. 开发者工具中无外部请求、无运行时错误。
  7. localStorage 中不存在姓名、电话、证件等字段。

后端启用时额外执行：

- `node server/index.mjs` 启动后，用 `curl http://localhost:3000/api/healthz` 校验返回 `{ "status": "ok" }`。
- `curl http://localhost:3000/api/config` 校验配置可下发，`curl http://localhost:3000/api/shifts` 校验班次记录可读。
- 重复执行上面 7 条自查，重点确认直接 `file://` 打开仍然可用，未引入任何隐性依赖。

## 九、设计与文案规范

核心颜色（HEX 为标注值，CSS 优先使用对应 OKLCH）：

| 语义 | HEX |
| --- | --- |
| Paper 页面底色 | `#F2F0E9` |
| Paper Raised 卡片/交接单 | `#F8F6F0` |
| Paper Deep 页脚/禁用底 | `#E6E1D4` |
| Ink 主文字、主按钮底 | `#191A17` |
| Ink 2 次级文字 | `#34352F` |
| Muted 辅助文字 | `#5F6057` |
| Line 分隔线 | `#C9C3B5` |
| Line Strong 结构描边 | `#8E897D` |
| Accent 装饰用强调色 | `#D85A2F` |
| Accent Deep 文字用橙红 | `#9F371E` |
| Risk 未结异常 | `#982D26` |
| Risk Soft 风险浅底 | `#EDD3CF` |
| Success 安全提示 | `#356047` |
| Success Soft 安全提示底 | `#D5E1D6` |
| Info 中性信息 | `#3C5760` |
| Info Soft 信息块底 | `#D7E0E2` |
| Focus 焦点圈 | `#1F4D5A` |

- 圆角只用 2px（小控件）与 4px（卡片/弹窗/纸张），不用胶囊按钮。
- 间距只用 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 / 64 / 80px。
- 阴影一律用硬阴影模拟印刷错位（卡片 5px 5px 0，弹窗 10px 10px 0，按钮 4px 4px 0），不用模糊大投影。
- 标题与正文统一用中文无衬线系统字体，编号数字用 Bahnschrift / Cascadia Mono；不请求外部字体。
- Accent 只作装饰；一旦作为文字必须换成 Accent Deep，且不得用 Accent 做实心按钮底配浅色字（对比度仅 3.40:1）。
- 禁止 AI 产品式视觉：紫蓝渐变、霓虹光晕、玻璃拟态、大面积深色背景、机器人/大脑/星光图标、装饰性英文标签、仪表盘指标卡、庆祝动画。
- 不使用外部图标库，图标为内联 SVG symbol（1.7px 线宽、20 至 24px）。
- 状态不能只靠颜色表达，必须配文字或图标。
- 各类岗位页面必须显示“类别、路线和物资去向以现场负责人核定为准”。

文案：

- 必须使用：当前这一班 / 下一步 / 未结事项 / 下一班先做 / 我接手这一班 / 以现场负责人核定为准。
- 禁止使用：智能调度 / AI 赋能 / 一站式闭环 / 开启高效协作 / “任务已完成，继续加油！” / 表情符号 / 感叹号。
- 按钮文案描述动作结果，不用“确定”“提交”“是/否”；危险操作用“清除本机交接记录”这类明确表述。

## 十、无障碍与打印

- 文字与背景对比度不低于 4.5:1（大标题不低于 3:1）。
- 正文默认不小于 16px，并提供 100% / 112% / 124% 字号档位。
- 所有可操作控件触控区域不小于 44×44px，焦点环至少 3px（Risk 色，外偏移 3px）。
- 弹窗打开后焦点进入弹窗，Tab 不离开，Esc 可关闭；关闭后焦点回到触发按钮。
- 步骤切换后焦点移动到新步骤标题。
- 支持 `prefers-reduced-motion`。
- A4 纵向打印：页边距 16mm，纸张改纯白，隐藏工具栏、按钮、帮助入口和装饰；交接卡需单页可读，异常较多时自然分页不裁切。

## 十一、边界与禁止事项

- 不做：报名、账号、权限、排班日历、消息通知、多设备同步、二维码状态传递、多人实时协作。
- 不做：AI 图片识别、AI 聊天、云端模型、真实垃圾分类/消防/医疗/交通政策结论、减碳量或合规结果计算。
- 不记录任何参与者姓名、电话、证件、人脸或健康信息；异常只能从固定枚举中选择，不提供自由文本输入。
- 不编造用户数量、成功率、测试原话或开发记录；无外部测试者时只能标注为自测与启发式检查。
- 不复制当前工作区中由 Codex 生成的原型代码。
- 正式提交需保留至少 3 张真实开发截图与 3 个可复核的 TRAE Session ID。
- 模型代理只作为服务端能力预留，当前前端没有任何调用入口；启用前需先在 PRD 中写清用途、失败降级与隐私口径。
- 任何密钥、令牌、密码禁止进入 `index.html`、`server/data/` 与 git 仓库；一律走环境变量。

## 十二、文档索引

| 文档 | 权威范围 |
| --- | --- |
| [readme.md](readme.md) | 项目定位、核心流程、赛事基本信息 |
| [01-competition-plan.md](docs/01-competition-plan.md) | 赛事规则、赛道、提交材料、风险与约束 |
| [02-product-requirements.md](docs/02-product-requirements.md) | 用户流程、功能需求 FR-01~FR-15、数据结构 |
| [03-development-guide.md](docs/03-development-guide.md) | 技术架构、岗位配置、状态机、测试方案 |
| [04-open-design-ui-brief.md](docs/04-open-design-ui-brief.md) | 设计 token、组件规范、文案禁用项、打印规范 |
| [demo-script.md](docs/demo-script.md) | 演示视频脚本、备用镜头与答辩口径 |
| [test-record.md](docs/test-record.md) | 测试结果、已修复缺陷与未覆盖项 |

冲突时以更具体的文档为准：需求以 02 为准，技术实现以 03 为准，视觉与文案以 04 为准；赛事规则以官方最新通知为准。
