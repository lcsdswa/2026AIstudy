# 初始化 AGENTS.md 计划

## 一、目标

在项目根目录创建 [agents.md](file:///c:/Users/20969/Desktop/2026study/trea创造力大赛/agents.md)，作为后续所有 AI 编码代理（包含 TRAE）进入本仓库时的统一约定文件。

该文件只承载"代理工作须知"，不重复 PRD、开发文档或 UI 文档的完整正文，而是把散落在 [readme.md](file:///c:/Users/20969/Desktop/2026study/trea创造力大赛/readme.md) 和 `docs/` 四份文档中的**硬约束、技术选择、目录约定、验证方式、禁止事项**压缩成一份可快速执行的清单。

## 二、当前状态分析

- 仓库根目录只有 `readme.md` 与 `docs/`，**没有任何产品代码**。
- 现有文档：
  - [readme.md](file:///c:/Users/20969/Desktop/2026study/trea创造力大赛/readme.md)：项目定位、核心流程、赛事信息。
  - [01-competition-plan.md](file:///c:/Users/20969/Desktop/2026study/trea创造力大赛/docs/01-competition-plan.md)：赛事规则、赛道、提交材料、风险。
  - [02-product-requirements.md](file:///c:/Users/20969/Desktop/2026study/trea创造力大赛/docs/02-product-requirements.md)：用户流程、功能需求 FR-01~FR-15、数据结构。
  - [03-development-guide.md](file:///c:/Users/20969/Desktop/2026study/trea创造力大赛/docs/03-development-guide.md)：单文件技术架构、岗位配置、状态机、测试方案、交付结构。
  - [04-open-design-ui-brief.md](file:///c:/Users/20969/Desktop/2026study/trea创造力大赛/docs/04-open-design-ui-brief.md)：设计 token、组件规范、文案禁用项、无障碍与打印。
- 关键约束（将成为 AGENTS.md 的核心内容）：
  1. 交付形态为**单文件 `index.html`**，内嵌全部 CSS / JS / SVG。
  2. 禁用 React、Vue、构建工具、CDN、外部字体、外部图片、第三方库。
  3. 不调用 `fetch`、不上传数据、无统计；断网与 `file://` 下核心功能可用。
  4. 状态仅存 `localStorage`，键名 `this-shift:v1` 与 `this-shift:settings:v1`。
  5. 不记录姓名、电话、证件、健康信息；异常只能是固定枚举，无自由文本。
  6. 不得复制或改造已有的 Codex 原型；参赛版本必须比赛期间由 TRAE 从空白项目生成。
  7. 每个岗位必须显示"以现场负责人核定为准"。
  8. 文案与视觉禁止项明确（禁用"AI 赋能""智能调度""一键闭环"、表情符号、感叹号、紫蓝渐变、玻璃拟态等）。

## 三、拟变更内容

### 3.1 新增文件：`agents.md`（仓库根目录）

采用中文撰写，与现有文档一致。按以下小节组织，控制在约 150–200 行，保持可执行性：

1. **项目概览**：一句话定位（《这一班》校园环保志愿活动现场执行卡）、赛道、核心闭环。
2. **当前阶段**：文档已完成、代码未开始，下一步是 `index.html`；提醒必须先确认在 TRAE 空白项目内开发。
3. **目录结构约定**：列出 `index.html`、`docs/`、`tests/smoke.mjs`、`docs/demo-script.md`、`docs/test-record.md`、`docs/trae-evidence.md` 的目标位置，并声明不新增无关顶层文件。
4. **技术硬约束**：单文件、纯原生、无网络请求、离线可用、兼容最新 Edge/Chrome、支持 360/390/768/1440px。
5. **代码组织约定**：`TEMPLATES` / `ISSUE_DEFS` / `INITIAL_STATE` / `storage` / `reducer` / `render` / `actions` / `a11y` / `bootstrap` 分区，单向数据流 `dispatch → reduce → persist → render`；页面切换用显隐视图而非路由。
6. **数据模型与持久化**：`AppState` 字段与枚举（`StationId` / `ShiftLabel` / `Phase` / `IssueCode`）、同一异常不可重复、`stepIndex` 接手后归零、版本校验与损坏回退。
7. **运行与验证**：无构建命令，直接用浏览器打开 `file://`；验证清单为断网打开、四个断点无横向滚动、刷新续办、打印只出交接卡、无外部请求、无运行时错误；若有 `tests/smoke.mjs` 用 Edge 无头模式运行。
8. **设计 token 与文案规范**：核心颜色（Canvas `#F4F0E7`、Paper `#FFFDF8`、Ink `#173A2C`、Primary `#174B3A`、Border `#D8D3C7`、Risk `#A63A2B`、Risk Soft `#FFF4EC`）、圆角 2/6/12px、4pt 间距、系统字体栈、必须使用与禁止使用的文案列表。
9. **无障碍与打印**：对比度 ≥ 4.5:1、触控区 ≥ 44px、3px 焦点环、焦点转移、`prefers-reduced-motion`、A4 打印隐藏控件。
10. **边界与禁止事项**：不做登录/账号/排班/多设备同步/AI 识别；不写真实环保政策结论；不编造用户数量、成功率、测试原话或开发记录；不复制 Codex 原型；保留至少 3 张截图与 3 个真实 Session ID。
11. **文档索引**：指向四份 `docs/` 文档并说明各文档的权威范围（需求以 02 为准、技术以 03 为准、视觉以 04 为准）。

### 3.2 不修改

- 不修改 `readme.md` 和 `docs/` 下任何文件。
- 不创建 `index.html` 或任何代码骨架（本任务只做约定文件初始化）。
- 不新增 `.gitignore`、README 变体或其他文档。

## 四、假设与决策

- **文件名小写 `agents.md`**：遵循用户原话与 AGENTS.md 约定；在大小写不敏感的 Windows 上等价于 `AGENTS.md`。
- **单一语言中文**：与现有全部文档保持一致，避免中英混排增加阅读成本。
- **只做约定、不复制正文**：避免与 `docs/` 产生重复内容和版本冲突，AGENTS.md 中以链接指向权威文档。
- **包含"赛事合规"小节**：这是本仓库区别于普通项目的关键约束（必须 TRAE 从 0 到 1、不得复用 Codex 原型），必须让代理在写代码前就知道。
- **不含时间计划**：迭代节奏已在 01/03 中给出，AGENTS.md 只保留会直接影响代码决策的内容。

## 五、验证步骤

1. 确认 `agents.md` 位于仓库根目录，`docs/` 与 `readme.md` 未被改动。
2. 逐项核对硬约束是否齐全：单文件、无外部依赖、`localStorage` 键名、异常枚举、禁用文案、隐私边界、赛事证据要求。
3. 核对文中引用的路径与文档名真实存在（`docs/01`–`docs/04`、`readme.md`）。
4. 用 Read 复查最终文件，确认无乱码、无 Markdown 结构错误、链接为可点击相对路径。
