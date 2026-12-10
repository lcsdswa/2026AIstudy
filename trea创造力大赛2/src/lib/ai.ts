export interface NudgeText {
  assignee_name: string
  text: string
}

/** 催办文本：按人聚合未交任务与链接，纯本地拼接 */
export function buildLocalNudge(
  items: { assignee_name: string; task_titles: string[]; links: string[] }[],
): NudgeText[] {
  return items.map((item) => ({
    assignee_name: item.assignee_name,
    text: `@${item.assignee_name} 你的「${item.task_titles.join('、')}」还没交，链接：${item.links.join(' ')}`,
  }))
}
