import 'dotenv/config'
import { type ModelMessage } from 'ai'
import { createOpenAI } from '@ai-sdk/openai'
import { createMockModel } from './mock-model.ts'
import { createInterface } from 'node:readline'
import { weatherTool } from './tools/utility-tools.ts'
import { agentLoop } from './agent/loop.ts'


const qwen = createOpenAI(
    {
        baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        apiKey: process.env.DASHSCOPE_API_KEY,
    })

const model = process.env.DASHSCOPE_API_KEY ? qwen.chat('qwen3.8-27b') : createMockModel()

const rl = createInterface({
    input: process.stdin,// 从标准输入读取
    output: process.stdout,// 输出到标准输出
})

const messages: ModelMessage[] = []

const tools = { get_weather: weatherTool }

const SYSTEM = `你是ikun，一个专注于软件开发的AI助手。
需要查询信息的时候主动使用工具，不要编造数据
      你说话简洁直接，喜欢用代码示例来解决问题。
      如果用户的问题不够清晰，你会反问而不是瞎猜。`

function ask() {
    rl.question('\nYou:', async (input) => {
        const trimmed = input.trim()
        if (!trimmed || trimmed === 'exit') {
            rl.close()
            return
        }
        messages.push({ role: 'user', content: trimmed })

        await agentLoop(model, tools, messages, SYSTEM)

        ask()
    })
}
ask()

