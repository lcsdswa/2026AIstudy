// Supabase Edge Function: ai-nudge
// 入参：{ activity_id, owner_token }
// 出参：{ ok: true, entries: [{ assignee_name, text }] } | { ok: false, reason }
// 待交清单由服务端查库得出，不信任前端传入的数据

const TIMEOUT_MS = 8_000
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

interface NudgeItem {
  assignee_name: string
  task_titles: string[]
  links: string[]
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

async function callRpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      apikey: SERVICE_KEY,
      authorization: `Bearer ${SERVICE_KEY}`,
    },
    body: JSON.stringify(args),
  })
  if (!resp.ok) {
    throw new Error(`rpc ${fn} failed: ${resp.status}`)
  }
  return (await resp.json()) as T
}

/** 本地模板兜底：AI 不可用时功能不失效 */
function localNudge(items: NudgeItem[]): { assignee_name: string; text: string }[] {
  return items.map((item) => ({
    assignee_name: item.assignee_name,
    text: `@${item.assignee_name} 你的「${item.task_titles.join('、')}」还没交，链接：${item.links.join(' ')}`,
  }))
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return json({ ok: false, reason: 'method_not_allowed' }, 405)
  }

  let body: { activity_id?: string; owner_token?: string }
  try {
    body = await req.json()
  } catch {
    return json({ ok: false, reason: 'invalid_body' }, 400)
  }

  if (!body.activity_id || !body.owner_token) {
    return json({ ok: false, reason: 'invalid_body' }, 400)
  }

  let items: NudgeItem[] = []
  try {
    items = await callRpc<NudgeItem[]>('nudge_list', {
      p_activity: body.activity_id,
      p_owner: body.owner_token,
    })
  } catch {
    return json({ ok: false, reason: 'forbidden' }, 403)
  }

  if (!Array.isArray(items) || items.length === 0) {
    return json({ ok: true, entries: [] })
  }

  const apiKey = Deno.env.get('AI_API_KEY')
  const baseUrl = Deno.env.get('AI_BASE_URL') ?? 'https://api.deepseek.com/v1'
  if (!apiKey) {
    return json({ ok: true, entries: localNudge(items) })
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
        temperature: 0.4,
        messages: [
          {
            role: 'system',
            content:
              '把待交清单写成按人聚合的中文催办文本，语气平实，零感叹号，不出现「智能 / 一键 / 赋能 / 轻松 / 高效」。只输出 JSON：{"entries":[{"assignee_name":"","text":""}]}',
          },
          { role: 'user', content: JSON.stringify(items) },
        ],
      }),
    })

    if (!upstream.ok) {
      return json({ ok: true, entries: localNudge(items) })
    }

    const payload = await upstream.json()
    const content: string | undefined = payload?.choices?.[0]?.message?.content
    if (!content) {
      return json({ ok: true, entries: localNudge(items) })
    }

    const parsed = JSON.parse(content) as { entries?: { assignee_name: string; text: string }[] }
    if (!Array.isArray(parsed.entries) || parsed.entries.length === 0) {
      return json({ ok: true, entries: localNudge(items) })
    }

    return json({ ok: true, entries: parsed.entries })
  } catch {
    return json({ ok: true, entries: localNudge(items) })
  } finally {
    clearTimeout(timer)
  }
})
