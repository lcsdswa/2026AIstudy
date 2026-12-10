const SERVICE_ID = (import.meta.env.VITE_EMAILJS_SERVICE_ID ?? '').trim()
const TEMPLATE_ID = (import.meta.env.VITE_EMAILJS_TEMPLATE_ID ?? '').trim()
const PUBLIC_KEY = (import.meta.env.VITE_EMAILJS_PUBLIC_KEY ?? '').trim()

export const isEmailConfigured = SERVICE_ID !== '' && TEMPLATE_ID !== '' && PUBLIC_KEY !== ''

export interface ReviewEmailInput {
  to: string
  toName: string
  activityTitle: string
  taskTitle: string
  reason: string
}

/** 通过 EmailJS 发退回通知；未配置或没填邮箱时静默跳过 */
export async function sendReviewEmail(input: ReviewEmailInput): Promise<boolean> {
  if (!isEmailConfigured || input.to.trim() === '') return false

  try {
    const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: SERVICE_ID,
        template_id: TEMPLATE_ID,
        user_id: PUBLIC_KEY,
        template_params: {
          to_email: input.to.trim(),
          to_name: input.toName,
          activity_title: input.activityTitle,
          task_title: input.taskTitle,
          reason: input.reason,
        },
      }),
    })
    return response.ok
  } catch {
    return false
  }
}
