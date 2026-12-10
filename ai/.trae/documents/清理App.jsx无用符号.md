# 清理 App.jsx 无用符号，保持简洁

## Summary

对 `c:\Users\20969\Desktop\2026study\ai\stream\demo` 做一次**纯减法**清理：删除项目中确实无用的符号与死代码，并把上一轮加入的 60+ 行逐行注释精简为关键机制说明。

**核心约束：只删不改。** 删除的每一项必须满足「删除后运行行为完全不变」或「该资源无任何引用」。已知的 9 项功能缺陷（401、buffer 拼接丢字、缺 try/catch 等）**本次一律不修**，仅在此文档中留档。

预期结果：`src/App.jsx` 从 128 行降至约 58 行，`src/main.jsx` 规范化，删除 1 个无引用静态资源。

## Current State Analysis

### 探索结果

探索了 `src/`（App.jsx / main.jsx / app.css）、`index.html`、`vite.config.js`、`package.json`、`.oxlintrc.json`、`README.md`、`public/`，并全量 grep 了 `import` / `url(` / `icons.svg` / `favicon.svg`。

### 确认可删的项

| # | 位置 | 符号/内容 | 删除依据 | 行为影响 |
|---|---|---|---|---|
| 1 | App.jsx L58 | `let buffer = ''` | **恒为空字符串的死符号**：L58 初始化 `''` → L71 读取 → L75 立即重置 `''`。每次循环读到的必然是 `''`，`buffer + decoder.decode(value)` 等价于 `decoder.decode(value)` | 无。删除后逐字节等价 |
| 2 | App.jsx L75 | `buffer = ''` | 同上，随 #1 一并删除 | 无 |
| 3 | App.jsx L71 | `buffer + ` 拼接 | 同上，改为 `decoder.decode(value)` | 无 |
| 4 | App.jsx L50-52 | 注释掉的非流式旧代码 `const data = await response.json()` 等 3 行 | 死代码，且其中的 `data` 变量名与 L91 的 `data` 混淆 | 无 |
| 5 | App.jsx 全文 | ①–㊺ 编号流水账注释 + 全部 ⚠️ 缺陷段落 | 用户已选择「精简为关键注释」：每个核心机制保留 1–2 行，删除逐行流水账与 ⚠️ 清单 | 无 |
| 6 | App.jsx L104-106、L66-67 等 | send 函数尾部 5 个连续空行 | 冗余空行 | 无 |
| 7 | main.jsx L4-7 | `render(` 后的空行 + `<App ></App>` 的多余空格 | 格式冗余，改为 `<App />` | 无 |
| 8 | public/icons.svg | 5,031 字节的社交平台图标集 | grep 全项目（排除 node_modules）**无任何引用**；`index.html` 只引用了 `favicon.svg`。属 Vite 模板遗留，与 stream 教学 demo 无关 | 无（纯静态资源） |

### 确认保留的项（看似无用但实为在用）

- `inputRef` / `output` / `setOutput` / `reader` / `decoder` / `done` / `endPoint` / `headers` / `response` / `line` / `incoming` / `data` / `delta` / `chunkValue` / `lines` —— 全部有实际引用。
- `import './app.css'` —— app.css 的 `.output` 规则被 JSX 的 `className="output"` 使用。
- JSX 的 `className="input"` —— CSS 中无对应规则，这是**缺失样式**而非无用符号，不属于本次范围。
- `public/favicon.svg` —— 被 `index.html:5` 引用。
- `package.json` 全部依赖 —— `oxlint` 被 `npm run lint` 使用，其余为 react/react-dom/vite 运行必需。

### 本次不修的 9 项缺陷（留档备查）

代码精简后以下问题**依然存在**，页面仍跑不通。此处记录以便后续单独立项：

1. `Authorization: Bearer ` 后缀为空 → 实测 401 `Authentication Fails`
2. API Key 硬编码在前端源码，会打进 bundle 泄露
3. `setOutput('')` 执行过早，模型思考阶段界面全空白
4. `decoder.decode(value)` 缺 `{ stream: true }`，中文跨 chunk 会乱码
5. `buffer` 每次清空导致 SSE 行被切断时丢字（本次仅删除该死符号，**不实现正确拼接**）
6. 过滤前缀写死 `'data: '`（含空格），协议上应只匹配 `'data:'`
7. `JSON.parse` 无 try/catch，抛错即静默中断
8. 缺 `response.ok` 判断，401 会静默失败
9. `delta.reasoning_content`（思考链，实测 113 字符）完全未渲染；另缺自动滚动、多轮历史、AbortController

### ⚠️ 关于删除 ⚠️ 注释的取舍

用户明确选择删除 ⚠️ 缺陷清单。但本文件第 1–9 条是当前代码**已知不可用**的完整证据，一旦从代码中移除，源码将不再自带任何缺陷提示。因此：缺陷清单**完整保留在本计划文档**中，执行阶段不写入代码文件。若后续需要长期留档，建议在修复任一缺陷时同步更新本节或补回代码注释。

## Proposed Changes

### 变更 1：src/App.jsx — 删除死符号与死代码

**文件**：`c:\Users\20969\Desktop\2026study\ai\stream\demo\src\App.jsx`

**动作**：
- 删除 `let buffer = ''`（L58）
- 删除 `buffer = ''`（L75）
- L71 改为 `const chunkValue = decoder.decode(value)`
- 删除 L50-52 的注释掉旧代码块
- 删除全部 ①–㊺ 编号注释与 ⚠️ 缺陷段落，替换为约 10 条关键机制注释
- 删除 send 函数尾部多余空行
- 保留 `messages` 数组的内联写法与 `setOutput((prev) => prev + delta)` 单行形式（仅格式收敛，行为不变）

**目标文件完整内容**（执行时按此逐字写入，不留任何其他差异）：

```jsx
import { useRef, useState } from 'react'
import './app.css'

function App() {
    // useRef 拿到真实 input DOM 节点用于读取输入；它跨渲染保持不变，改它不触发重渲染
    const inputRef = useRef(null)
    // useState 管理流式输出文本；setOutput 会触发组件重渲染
    const [output, setOutput] = useState('')

    const send = async () => {
        if (!inputRef.current.value) return

        setOutput('思考中...')

        const endPoint = 'https://api.deepseek.com/chat/completions'
        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer `,
        }
        // stream: true 表示服务端边生成边下发，而不是等全部生成完再一次性返回
        const response = await fetch(endPoint, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                model: 'deepseek-flash',
                messages: [{ role: 'user', content: inputRef.current.value }],
                stream: true,
            }),
        })

        // 流式响应：response.body 是 ReadableStream，用 getReader() 逐块读取
        const reader = response.body.getReader()
        const decoder = new TextDecoder()   // 字节流 → 字符串
        let done = false
        setOutput('')

        while (!done) {
            const { done: doneFlag, value } = await reader.read()
            done = doneFlag
            // 一块字节就是「一滴水」：可能含多行 SSE，也可能把一行从中间切断
            const chunkValue = decoder.decode(value)

            // SSE 事件行长这样 data: {"..."}，空行是事件分隔符
            const lines = chunkValue.split('\n').filter(line => line.startsWith('data: '))
            for (let i = 0; i < lines.length; i++) {
                const line = lines[i]
                const incoming = line.slice(6)   // 去掉 "data: " 前缀，得到纯 JSON
                if (incoming == '[DONE]') {      // 服务端发出的流结束标记
                    done = true
                    break
                }
                const data = JSON.parse(incoming)
                // delta.content 是本次新增的那几个字（增量，不是全文）
                const delta = data.choices[0].delta.content || ''
                if (delta) {
                    // 函数式更新：基于最新值 prev 追加，避免闭包拿到旧的 output
                    setOutput((prev) => prev + delta)
                }
            }
        }
    }

    return (
        <div>
            <div className="input">
                <input type="text" placeholder='请输入' ref={inputRef} />
                <button onClick={send}>发送</button>
            </div>
            <div className="output">{output}</div>
        </div>
    )
}

export default App
```

**行数**：128 → 58

### 变更 2：src/main.jsx — 格式规范化

**文件**：`c:\Users\20969\Desktop\2026study\ai\stream\demo\src\main.jsx`

**动作**：`render(` 后的空行删除，`<App ></App>` 改为 `<App />`。无符号增删。

**目标内容**：

```jsx
import { createRoot } from 'react-dom/client'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(<App />)
```

### 变更 3：删除 public/icons.svg

**文件**：`c:\Users\20969\Desktop\2026study\ai\stream\demo\public\icons.svg`

**动作**：删除文件（5,031 字节，grep 确认全项目零引用）。

**可恢复性**：文件在 git 中受版本管理，如需找回可执行 `git checkout -- ai/stream/demo/public/icons.svg`。

### 不改动的文件

`src/app.css`、`index.html`、`vite.config.js`、`package.json`、`.oxlintrc.json`、`README.md`、`public/favicon.svg` —— 均无无用符号，或其问题不属于「删除无用符号」范畴（如 `index.html` 的 `lang="en"` 是正确性问题、`app.css` 缺 `.input` 规则是缺失样式问题）。

## Assumptions & Decisions

1. **「删除没用的符号」限定为删除零引用/零效果的符号**，不包含修复已知缺陷。用户已明确选择「不修改代码」。
2. **`buffer` 归入「无用符号」而非「需要修的 bug」**。依据：它恒为 `''`，删除后行为逐字节等价，属于纯粹的死代码移除；而「实现正确的跨 chunk 拼接」是修 bug，不在本次范围。
3. **`icons.svg` 删除**而非保留：全项目零引用，且内容为 Bluesky 等社交图标，与流式输出教学无关。用户审阅计划时可否决此项。
4. **不新增 `.env`、不新增 Vite 代理、不引入任何新依赖** —— 这些属于修 bug 的范畴。
5. **不动 `app.css` 的 `.output` 规则**，虽然它的 `width: 500px` 是固定值而非响应式，但这不是无用符号。

## Verification Steps

1. **Lint**：`cd ai/stream/demo && npx oxlint` → 期望 `Found 0 warnings and 0 errors.`（当前基线已是 0，回归即通过）
2. **构建**：`npm run build` → 期望 vite build 成功，无报错
3. **行为等价性（关键）**：
   - 将一段真实 SSE 响应保存为临时 fixture 文件（放在系统临时目录，不入库）
   - 用「变更前逻辑」与「变更后逻辑」两个独立函数解析同一个 fixture
   - 断言两者输出的字符串**完全一致**，以此证明删除 `buffer` 未改变行为
4. **变更范围核对**：`git diff --stat` → 期望只有 `src/App.jsx`、`src/main.jsx` 被修改，`public/icons.svg` 被删除，无其他文件变动
5. **符号复核**：重读 `src/App.jsx`，确认所有声明的标识符均有引用，无 `buffer` 残留、无注释掉的旧代码残留
6. **开发服务器**：`npm run dev` → `curl http://localhost:5173/` 返回 200，确认页面可加载（注意：受 401 缺陷影响，功能本身仍不可用，属预期）
