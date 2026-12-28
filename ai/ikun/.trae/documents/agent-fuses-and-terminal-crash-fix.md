# 修复终端崩溃并为 Agent 装上保险丝

## Summary

当前终端存在两个明确问题：

1. **崩溃**：stdin 结束（EOF / Ctrl+D）或输入 `exit` 后，`src/index.ts` 的 `ask()` 递归仍在调用 `rl.question()`，抛出 `Error [ERR_USE_AFTER_CLOSE]: readline was closed`，进程以非 0 退出。
2. **保险丝缺失**：`src/agent/loop-detecyion.ts` 只有类型与空函数（`getNoProgressStraek` / `getPingpangCount` / `detect` 均未实现），`src/agent/loop.ts` 也没有死循环检测、Token 预算、API 容错。readme「给 Agent 装保险丝」章节的三项内容全部待做。

本次按已确认的策略实施：**死循环检测一旦命中阈值立即终止本轮循环**（不区分警告/临界两级，不向模型注入提醒消息）。

## Current State Analysis

### 复现的终端输出

```
----step 1 ----
 [调用：get_weather({"city":"北京"})]
 [结果："晴,15~25℃,东南风 2级"]
模型还在工作，继续下一步
----step 2 ----
北京今天：**晴**，15~25℃，东南风 2级。
node:internal/readline/interface:453
Error [ERR_USE_AFTER_CLOSE]: readline was closed
    at ask (file:///.../src/index.ts:33:8)
    at file:///.../src/index.ts:43:9
```

根因：`src/index.ts:32-45` 的 `ask()` 用 `rl.question(prompt, cb)` 回调式提问，EOF 后 `readline` 自动 `close`，但 `agentLoop` 结束后 `ask()` 仍无条件递归（第 43 行），在已关闭的 interface 上调用 `question` 立即抛错。`exit` 分支虽然 `rl.close()` 后 `return`，但 EOF 路径没有任何关闭感知。

### 关键文件与现状

| 文件 | 现状 |
|---|---|
| [src/index.ts](file:///c:/Users/20969/Desktop/2026study/ai/ikun/src/index.ts) | readline 递归提问；无 EOF/关闭处理；`messages` 跨轮累积 |
| [src/agent/loop.ts](file:///c:/Users/20969/Desktop/2026study/ai/ikun/src/agent/loop.ts) | 手写 while 循环（MAX_STEPS=10），消费 `result.fullStream`，处理 `text-delta` / `tool-call` / `tool-result`；无错误处理、无重试、无 Token 统计、无死循环检测 |
| [src/agent/loop-detecyion.ts](file:///c:/Users/20969/Desktop/2026study/ai/ikun/src/agent/loop-detecyion.ts) | 仅类型定义 + 三个空函数；常量 `HISTORY_SIZE=30`、`WARNING_THRESHOLD=5`、`CRITICAL_THRESHOLD=8`、`BREAKER_THRESHOLD=10` 已写但未使用 |
| [src/tools/utility-tools.ts](file:///c:/Users/20969/Desktop/2026study/ai/ikun/src/tools/utility-tools.ts) | `get_weather` 工具，`execute` 返回字符串 |
| [src/mock-model.ts](file:///c:/Users/20969/Desktop/2026study/ai/ikun/src/mock-model.ts) | 声明 `specificationVersion: 'v2'`，但 usage 用的是 v4 形状（`inputTokens: {total:10}`）；v2 规范要求 `inputTokens: number`，导致 SDK 侧算出 `0[object Object]`，**离线 Token 统计不可用** |
| [readme.md](file:///c:/Users/20969/Desktop/2026study/ai/ikun/readme.md) | 「给 Agent 装保险丝」列出 1. 死循环检测（通用重复 / 乒乓循环 / 工具指纹 / 滑动窗口 / 5-8-10 三档）2. Token 预算 3. API 容错，均未实现 |

### 已核实的 SDK 事实（`ai@7.1.20`）

- `streamText` 默认 `stopWhen = isStepCount(1)`：每次调用 = 1 步（1 次模型调用 + 工具执行），因此 `src/agent/loop.ts` 的手写 while 循环与 SDK 内部循环不冲突。
- `fullStream` 中 `tool-call` 事件字段为 `toolName` / `input` / `toolCallId`；`tool-result` 事件字段为 `toolCallId` / `output`；另有 `tool-error`、`error` 事件（当前代码未处理 `error`）。
- `await result.usage` → `LanguageModelUsage { inputTokens: number, outputTokens: number, totalTokens: number }`。
- `result.response.messages` 在单步场景下包含 assistant 工具调用消息 + tool 结果消息，可直接 push 回 `messages`（当前代码已如此，行为正确）。
- `streamText` 支持 `maxRetries`（默认 2，仅覆盖传输层错误）、`abortSignal`、`timeout`。

## Proposed Changes

### 1. [src/agent/loop-detecyion.ts](file:///c:/Users/20969/Desktop/2026study/ai/ikun/src/agent/loop-detecyion.ts) — 实现检测器（重写该文件）

保持文件名不变（避免额外改名噪音）。改为**有状态模块**（滑动窗口 + 单轮计数器），导出：

```ts
export type DetectorKind = 'generic_repeat' | 'ping_pang' | 'global_critical_breaker'

export type DetectionResult =
    | { stuck: false }
    | { stuck: true; detector: DetectorKind; count: number; message: string }
```

（移除原 `level` 字段：已确认不再区分警告/临界两级。）

常量（替换原三个未使用的阈值常量）：

| 常量 | 值 | 含义 |
|---|---|---|
| `HISTORY_SIZE` | 30 | 滑动窗口大小（保留原值） |
| `REPEAT_THRESHOLD` | 5 | 同一工具 + 同一参数 + 同一结果 在窗口内出现 5 次 → 终止 |
| `PINGPANG_THRESHOLD` | 4 | A-B-A-B 交替 4 轮且结果无进展 → 终止 |
| `GLOBAL_BREAKER_THRESHOLD` | 15 | 单轮内工具调用总数达 15 → 熔断终止 |

> 全局熔断取 15 而非 readme 的 10：`MAX_STEPS=10` 且每步可含多个工具调用，取 10 容易误杀正常的多工具任务；15 仍能在 runaway 时兜底。

内部实现要点：

- `canonicalize(value)`：递归排序对象 key（数组保序、`undefined`→`null`）得到确定性 JSON。
- `fingerprint(toolName, params)`：`sha256(canonical({toolName, params}))` 取前 16 位十六进制。
- `resultFingerprint(output)`：`sha256(canonical(output))` 前 16 位。
- 窗口元素：`{ fingerprint, resultFingerprint, toolName }`；入窗口后裁剪至 `HISTORY_SIZE`。
- `totalToolCalls` 单轮累计。

`detect(toolName, params, output?)` 判定顺序（顺序很重要，决定归因）：

1. **乒乓循环 `ping_pang`**：从窗口尾部向前找最长交替后缀 `e[i].fingerprint === e[i+2].fingerprint`，且交替中的两个 fingerprint 互不相同、各自的 `resultFingerprint` 前后一致；交替轮数 `= floor(L/2)` ≥ `PINGPANG_THRESHOLD` → 命中。
2. **通用重复 `generic_repeat`**：窗口内 `fingerprint` 与 `resultFingerprint` 同时等于当前条目的条目数 ≥ `REPEAT_THRESHOLD` → 命中。（乒乓归因优先，避免被它吞掉。）
3. **全局熔断 `global_critical_breaker`**：`totalToolCalls` ≥ `GLOBAL_BREAKER_THRESHOLD` → 命中。

未命中返回 `{ stuck: false }`；命中返回 `{ stuck: true, detector, count, message }`，`message` 为中文可读说明（包含检测器、次数、涉及的工具名）。

同时导出：

- `resetDetection()`：清空窗口与计数，供每轮用户输入前调用。
- `toolFingerprint(toolName, params)`、`resultFingerprint(output)`：便于测试与日志。

### 2. [src/agent/loop.ts](file:///c:/Users/20969/Desktop/2026study/ai/ikun/src/agent/loop.ts) — 接入保险丝

新增常量：

```ts
const MAX_STEPS = 10
const MAX_TOTAL_TOKENS = 50_000   // 单轮 Token 预算，可用环境变量 MAX_TOTAL_TOKENS 覆盖
const STEP_TIMEOUT_MS = 60_000
const MAX_STEP_RETRIES = 2        // 首次失败后最多重试 2 次
const RETRY_BASE_DELAY_MS = 1_000 // 退避 1s / 2s
```

`agentLoop` 行为：

- 进入时调用 `resetDetection()`（每轮独立计数）。
- 每一步：
  - 用 `AbortSignal.timeout(STEP_TIMEOUT_MS)` 调 `streamText`。
  - 消费 `fullStream`：`text-delta` 原样输出；`tool-call` 记录 `{ toolCallId, toolName, input }`；`tool-result` 按 `toolCallId` 回填 `output`；`tool-error` 记为该次调用的失败结果（`output = undefined`）；`error` 事件捕获为 `stepError`。
  - 步骤结束（无 `error` 事件）时按 `tool-call` 顺序调用 `detect(toolName, input, output)`；任一命中 `stuck` → 打印中文提示（含 detector 与次数）并**立即 break 终止本轮**，不再进入下一步。
  - 统计 `const usage = await result.usage`，累加 `inputTokens + outputTokens`；累计超过 `MAX_TOTAL_TOKENS` → 打印提示并 break。
  - 保留现有 `messages.push(...stepMessages.messages)` 行为（放在成功之后）。
- 错误与重试：
  - 整步用 try/catch 包裹（`streamText` 抛错 / 流中断）。
  - 可重试条件：**该步尚未发生任何工具调用**（工具已执行后再重试会让模型重复触发副作用），且失败原因属于超时、429、5xx 或网络错误。
  - 退避 `RETRY_BASE_DELAY_MS * 2^attempt` 后重试同一轮；超过 `MAX_STEP_RETRIES` → 打印错误并结束本轮（不崩溃）。
  - 不可重试错误（4xx 参数错误、鉴权失败）直接结束本轮并提示。
- 返回值：`agentLoop` 改为返回汇总对象，供 index.ts 打印：

```ts
export type LoopSummary = {
    steps: number
    toolCalls: number
    totalTokens: number
    stopReason: 'completed' | 'max_steps' | 'loop_detected' | 'token_budget' | 'error' | 'timeout'
}
```

`stopReason` 在各终止分支正确赋值。

### 3. [src/index.ts](file:///c:/Users/20969/Desktop/2026study/ai/ikun/src/index.ts) — 修复 readline 崩溃

- 增加 `let closed = false`，监听 `rl.on('close', () => { closed = true })`。
- `ask()` 改为 Promise 封装提问：

```ts
function question(prompt: string): Promise<string | null> {
    return new Promise((resolve) => {
        if (closed) return resolve(null)
        const onClose = () => { rl.off('close', onClose); resolve(null) }
        rl.once('close', onClose)
        rl.question(prompt, (answer) => { rl.off('close', onClose); resolve(answer) })
    })
}
```

- `ask()` 开头 `if (closed) return`；拿到 `null`（EOF 关闭）→ 打印换行并直接结束进程（不再递归）。
- 输入为 `exit` → `rl.close()` 并结束；输入为空 → 同样视为退出（保持当前行为）。
- 每轮开始前 `resetDetection()`（由 `agentLoop` 内部调用即可，index 侧不再重复调用，避免双份责任）。
- `agentLoop` 返回后打印本轮汇总，例如 `[本轮结束] steps=2 tools=1 tokens=1234 reason=completed`，然后再 `ask()` 下一轮。

### 4. [src/mock-model.ts](file:///c:/Users/20969/Desktop/2026study/ai/ikun/src/mock-model.ts) — 修正 usage 形状

`specificationVersion: 'v2'` 要求 v2 usage（`{ inputTokens: number, outputTokens: number, totalTokens: number }`），当前 mock 返回 v4 形状，导致 SDK 计算出 `0[object Object]`，离线 Token 预算无法验证。

改动：`USAGE` 改为 `{ inputTokens: 10, outputTokens: 20, totalTokens: 30 }`，`doGenerate` 与 `doStream` 的 finish 事件均使用该形状。其余行为不变。

### 5. [readme.md](file:///c:/Users/20969/Desktop/2026study/ai/ikun/readme.md) — 补记保险丝实现

在「给 Agent 装保险丝」章节下补一小段：说明已实现的三个检测器（通用重复 / 乒乓循环 / 全局熔断）、指纹算法（规范化 JSON + sha256）、滑动窗口 30、实际阈值（5 / 4 轮 / 15）、Token 预算 50k、API 重试 2 次 + 60s 超时，并注明「命中阈值立即终止本轮循环」这一策略选择。

## Assumptions & Decisions

- **策略**（已确认）：死循环检测命中阈值 → 立即终止本轮循环；不做「5 次提醒模型 / 8 次阻断 / 10 次熔断」的分级，也不再向模型注入提醒消息。因此 `DetectionResult` 去掉 `level` 字段。
- 阈值取值为实现决策（readme 的 5/8/10 未指定哪种检测器对应哪档）：通用重复 5、乒乓 4 轮、全局 15。
- 工具指纹用 Node 内置 `node:crypto` 的 sha256，不引入新依赖；项目目前无测试框架，验证以脚本方式在终端执行，不新增测试目录。
- 保留 `loop-detecyion.ts` 的现有（拼写错误的）文件名，避免牵动无关改名；新增引用时全部使用该文件名。
- `messages` 跨轮累积的行为不变；Token 预算按**单轮**统计，跨轮不累计。
- 不改动 `src/tools/utility-tools.ts` 的工具实现，也不新增工具。

## Verification

1. 崩溃修复（正常退出，无异常栈）：

```bash
cd c:/Users/20969/Desktop/2026study/ai/ikun
printf '北京天气\n' | node src/index.ts   # 期望：天气回答 + 本轮汇总 + 无 ERR_USE_AFTER_CLOSE，exit code 0
printf 'exit\n' | node src/index.ts       # 期望：立即退出，无异常
printf '' | node src/index.ts             # 期望：EOF 直接退出，无异常、无递归提问
```

2. 检测器单元验证（不新建文件，用 `node -e` 内联调用）：

```bash
# 连续 5 次同样的工具+参数+同样结果 → 期望 stuck, detector='generic_repeat'
# 交替 A,B,A,B,...（各自结果固定）8 次 → 期望 stuck, detector='ping_pang'
# 正常两次不同工具调用 → 期望 { stuck: false }
node -e "import('./src/agent/loop-detecyion.ts').then(m=>{/* 依次调用 detect 打印结果 */})"
```

3. Token 预算生效（用环境变量把预算压到 1，期望提前终止并打印 `reason=token_budget`）：

```bash
MAX_TOTAL_TOKENS=1 printf '北京天气\n' | MAX_TOTAL_TOKENS=1 node src/index.ts
```

4. 类型检查与依赖完整性：`npx tsc --noEmit`（tsconfig 已开启 `noEmit`）应无报错；确认未新增依赖（`package.json` 不变）。

5. 离线 mock 路径：临时以空 `DASHSCOPE_API_KEY` 运行，确认 mock 输出正常且汇总里的 `tokens` 为有限数字（不再是 `0[object Object]` 对应的异常值）。
