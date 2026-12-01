# 这一班

**校园环保志愿活动现场执行卡**

《这一班》面向校园环保活动的志愿者、岗位负责人和临时换班人员。它把岗位任务拆成一次只看一个动作的卡片，并在换班时只交接未结异常和下一班首个动作。

核心流程：

1. 选择活动岗位。
2. 一次执行一个动作。
3. 记录危险物品、路线变化、物资不足等未结事项。
4. 结束这一班并生成交接卡。
5. 下一班在同一设备接手。

## 项目文档

- [参赛方案](docs/01-competition-plan.md)
- [产品需求文档](docs/02-product-requirements.md)
- [开发文档](docs/03-development-guide.md)
- [OpenDesign UI 设计执行文档](docs/04-open-design-ui-brief.md)
- [演示脚本](docs/demo-script.md)
- [测试记录](docs/test-record.md)

## 当前状态

已完成单文件实现 `index.html`（含三个岗位、异常记录、交接卡、本地续办、打印与阅读设置），并接入零依赖轻量后端 `server/index.mjs`（配置下发与班次记录上报，离线时自动回退本地）。自动化验收见 `tests/smoke.mjs` 与 `tests/responsive.mjs`。

启动方式：直接双击 `index.html` 即可使用；需要后端时运行 `node server/index.mjs`，再访问 `http://localhost:3000`。

模型代理是可选能力，密钥只从环境变量读取，不写入任何文件：

```powershell
$env:LLM_API_KEY="你的密钥"; $env:LLM_BASE_URL="https://api.deepseek.com/v1"; $env:LLM_MODEL="deepseek-chat"; node server/index.mjs
```

未设置 `LLM_API_KEY` 时，`POST /api/llm` 返回 503，其余功能不受影响。

注意：正式参赛版本必须在比赛期间通过 TRAE 从空白项目重新创建，并保留真实开发截图和 Session ID。当前实现只作为开发输入与人工参考，不得直接复制为参赛作品。

## 赛事信息

- 赛事：TRAE AI 全国大学生创造力大赛
- 赛道：社会公益
- 作品提交截止：2026-12-25
- 建议内部提交截止：2026-12-23 18:00

赛事规则以[官网](https://www.trae.cn/ai-creativity)、官方社区和官方飞书群的最新通知为准。
