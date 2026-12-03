// Supabase Edge Function: ai-split
// 入参：{ kind, scale, days, departments[], note }
// 出参：{ ok: true, tasks[], filtered } | { ok: false, reason }
// 密钥只从环境变量读取，绝不下发前端

import { briefSchema, splitResultSchema } from '../_shared/schema.ts'

const TIMEOUT_MS = 8_000

const PROMPT = `你是校园活动筹备顾问。给定活动信息，拆出 8-12 个可交付任务。
要求：每个任务属于一个部门；标题是动词开头的具体动作（如「联系场地管理科」）；
每个任务给 1-3 个提交项，类型限定 text/longtext/file/link。
只输出 JSON，不要解释。`

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return json({ ok: false, reason: 'method_not_allowed' }, 405)
  }

  let brief
  try {
    brief = briefSchema.parse(await req.json())
  } catch {
    return json({ ok: false, reason: 'invalid_brief' }, 400)
  }

  const apiKey = Deno.env.get('AI_API_KEY')
  const baseUrl = Deno.env.get('AI_BASE_URL') ?? 'https://api.deepseek.com/v1'
  if (!apiKey) {
    return json({ ok: false, reason: 'ai_not_configured' }, 503)
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: Deno.env.get('AI_MODEL') ?? 'deepseek-chat',
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: PROMPT },
          {
            role: 'user',
            content: JSON.stringify({
              kind: brief.kind,
              scale: brief.scale,
              days: brief.days,
              departments: brief.departments,
              note: brief.note ?? '',
            }),
          },
        ],
      }),
    })

    if (!upstream.ok) {
      return json({ ok: false, reason: 'upstream_error' }, 502)
    }

    const payload = await upstream.json()
    const content: string | undefined = payload?.choices?.[0]?.message?.content
    if (!content) {
      return json({ ok: false, reason: 'empty_response' })
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(content)
    } catch {
      return json({ ok: false, reason: 'invalid_json' })
    }

    const raw = (parsed as { tasks?: unknown })?.tasks
    if (!Array.isArray(raw)) {
      return json({ ok: false, reason: 'invalid_shape' })
    }

    // zod 严格校验：非法条目整条丢弃，并回报被过滤的数量
    const tasks = []
    let filtered = 0
    const result = splitResultSchema.safeParse({ tasks: raw })
    if (result.success) {
      tasks.push(...result.data.tasks)
    } else {
      for (const item of raw) {
        const one = splitResultSchema.safeParse({ tasks: [item] })
        if (one.success) {
          tasks.push(one.data.tasks[0])
        } else {
          filtered += 1
        }
      }
    }

    return json({ ok: true, tasks, filtered })
  } catch (err) {
    const aborted = err instanceof DOMException && err.name === 'AbortError'
    return json({ ok: false, reason: aborted ? 'timeout' : 'upstream_error' })
  } finally {
    clearTimeout(timer)
  }
})
