# 修复：第一个页面跳转到第二个页面时全白

## 结论摘要（诊断已完成）

跳转链路本身是通的，**白屏的根因在第二页自己**：

1. [frontend/question.html](file:///c:/Users/20969/Desktop/2026study/questional/frontend/question.html) **没有引入任何 JS**（对比 [index.html#L119](file:///c:/Users/20969/Desktop/2026study/questional/frontend/index.html#L119) 引入了 `./index.js`）。
2. 第二页唯一的内容块是 `<section class="screen quiz" id="screen-quiz" hidden>`（[question.html#L33](file:///c:/Users/20969/Desktop/2026study/questional/frontend/question.html#L33)），带原生 `hidden` 属性。
3. [frontend/style.css#L5-L7](file:///c:/Users/20969/Desktop/2026study/questional/frontend/style.css#L5-L7) 在 `@layer od-layout` 中声明 `[hidden]:not([hidden="until-found" i]) { display: none !important; }`，所以该 section 永久不可见。
4. `#questionText` 与 `#options` 是空容器，即使显示出来也没有内容；`#nextBtn` 初始 `disabled`。

即：**没有任何 JS 去做「移除 hidden + 填充题目 + 渲染选项 + 绑定交互」这件事**，页面只剩 header 与一片空 `<main>`。

### 已排除的假设

| 假设 | 验证结果 |
| --- | --- |
| 跳转路径 404 | 排除。`http://localhost:5500/frontend/question.html` 返回 200（静态服务器根目录是项目根，`/frontend/...` 可达） |
| 后端没起 / 接口挂了 | 排除。`http://localhost:3000/home` 返回 `{"total":20,"question_list_count":5}`，首页题数正常渲染为 5 |
| 后端未托管静态页 | 不是白屏原因。Koa 只挂了 `homeRouter`，`/frontend/question.html` 在 3000 端口确实 404，但前端走的是 5500 静态服务器，不影响 |
| CSS 语法错误导致整体失效 | 排除。`:root [hidden]` 规则在 [style.css#L194](file:///c:/Users/20969/Desktop/2026study/questional/frontend/style.css#L194) 再次出现且生效，属设计内行为 |
| `startLabel` 事件绑定错误 | 非主因。监听绑在 `#startLabel`（按钮内 span）上，但事件冒泡仍会触发导航，跳转确实发生了 |

### 顺带发现的存量隐患（本次可不处理）

- [frontend/index.js#L2](file:///c:/Users/20969/Desktop/2026study/questional/frontend/index.js#L2) API 地址硬编码 `http://localhost:3000/home`，换端口即失效。
- [frontend/index.js#L12](file:///c:/Users/20969/Desktop/2026study/questional/frontend/index.js#L12) 跳转用绝对路径 `/frontend/question.html`，只有在「项目根目录被设为站点根」时才成立；若把 `frontend/` 单独作为站点根部署，会直接 404。这是白屏的**潜在**第二成因，建议改为相对路径 `./question.html`。
- 后端 [backend/routes/question.js](file:///c:/Users/20969/Desktop/2026study/questional/backend/routes/question.js) 目前只有注释（3 步接口的设想），没有任何实现，也**没有在 [backend/index.js](file:///c:/Users/20969/Desktop/2026study/questional/backend/index.js) 中挂载**。
- [result.html](file:///c:/Users/20969/Desktop/2026study/questional/frontend/result.html) 同样没有 JS，`#screen-result` 也是 `hidden`，成绩页必然同样白屏。
- `docs/requirements.md` 定义的 `attempts` / `attempt_questions` 表与 `survey_init.sql` 实际建的 `responses` / `response_answers` 表**结构不一致**，且 `questions` 表用的是 `title` 字段而非 `stem`。两套方案需要先对齐。
- `survey_init.sql` 初始化的是 20 道题，而需求文档要求 30 道。

---

## 修复方案（待用户确认后执行）

### 待决策项（用户已选择「暂时不执行」）

- **修复范围**：
  - (A) 最小可用：只让第二页显示一道题和 4 个选项。
  - (B) 完整答题页：随机 5 题 + 无刷新切题 + 选项交互 + 进度条 + 下一题/提交按钮联动。
  - (C) 全链路：答题页 + 后端判分落库 + 成绩页 + 再测一次。
- **数据方案**：
  - (1) 沿用现有 `survey_init.sql` 表结构（`questions.title`、`options`、`responses`、`response_answers`），不动数据库。
  - (2) 按 `requirements.md` 重建表结构（新建 `attempts`、`attempt_questions`，`questions` 改 `stem`），接口用 `POST /api/attempts` 契约，需写迁移脚本并重建库。

### 无论选哪种都必须做的部分

1. **[frontend/question.html](file:///c:/Users/20969/Desktop/2026study/questional/frontend/question.html)** — 在 `</body>` 前引入 `<script src="./question.js"></script>`。
2. **[frontend/question.js](file:///c:/Users/20969/Desktop/2026study/questional/frontend/question.js)（新建）** — 页面加载后：
   - 请求题目数据；
   - 成功则移除 `#screen-quiz` 的 `hidden` 属性，并填充 `#questionText`、`#options`（按 [style.css#L814-L917](file:///c:/Users/20969/Desktop/2026study/questional/frontend/style.css#L814-L917) 已有的 `.options` / `.option` / `.option__badge` / `.option__text` / `.option__radio` 结构渲染，含一个隐藏的 `input[type=radio]` 以启用 `:has(input:checked)` 选中样式）；
   - 失败则显示 `#submitError` 的错误态，不伪造题目。
3. **[frontend/index.js#L12](file:///c:/Users/20969/Desktop/2026study/questional/frontend/index.js#L12)** — 跳转路径改为相对路径 `./question.html`，兼容「项目根」和「frontend 目录」两种站点根部署方式。
4. **[backend/routes/question.js](file:///c:/Users/20969/Desktop/2026study/questional/backend/routes/question.js)** — 实现取题接口，并在 [backend/index.js](file:///c:/Users/20969/Desktop/2026study/questional/backend/index.js) 中 `app.use(questionRouter.routes())` 挂载。

### 选 (B)/(C) 时的增量

- `frontend/question.js` 内维护 `currentIndex`、`answers[]`，切题时只改 DOM 内容与 `#progressLabel` / `#progressPercent` / `#progressFill`（`.progress__fill` 已有 `transform: scaleX()` 动画），**不得整页刷新**。
- 第 5 题时把 `#nextLabel` 文案改为「提交」，并调整 `aria-valuemax`。
- 选项未选中时 `#nextBtn` 保持 `disabled`（HTML 已如此）。
- 判分与落库放在后端，前端不传 `is_correct` / `score`。

---

## 验证步骤

1. 启动后端 `node backend/index.js`，确认 `http://localhost:3000/home` 返回 200。
2. 打开 `http://localhost:5500/frontend/index.html`，确认首页题数显示 5、按钮可点。
3. 点击「开始答题」，确认 URL 变为 `.../frontend/question.html`，且 **header 下方出现题目卡片**（不再是白屏）。
4. 打开 DevTools Console，确认无 JS 报错；Network 中取题接口返回 200。
5. 选中一个选项 → `#nextBtn` 由 `disabled` 变为可用；点击后题目内容切换，URL 不变（无刷新），进度条与 `#progressLabel` 同步更新。
6. 走完第 5 题 → 按钮文案变为「提交」；提交后进入成绩页并显示得分。
7. 断网或改坏接口地址，确认第二页显示错误提示而非白屏。

---

**状态：诊断完成，等待用户确认修复范围与数据方案后再实施。**
