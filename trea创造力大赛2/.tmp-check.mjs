const store = new Map()
const localStorage = {
  getItem(key) {
    return store.has(key) ? store.get(key) : null
  },
  setItem(key, value) {
    store.set(key, String(value))
  },
  removeItem(key) {
    store.delete(key)
  },
}

globalThis.window = {
  localStorage,
  location: { href: 'http://localhost/' },
}

const { createServer } = await import('vite')
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
const { localDataSource } = await server.ssrLoadModule('/src/lib/localDataSource.ts')

const list = await localDataSource.listMyActivities()
const a1 = list.find((item) => item.id === 'a1')
const a2 = list.find((item) => item.id === 'a2')
console.log('a1 stats', a1.stats, 'a2 stats', a2.stats)

const bundle = await localDataSource.getActivity('a1', 'local-owner-a1')
console.log('a1 bundle', bundle.departments.length, bundle.tasks.length, bundle.tasks.filter((t) => t.done === t.total && t.total > 0).length)
console.log('a1 unassigned', bundle.tasks.filter((t) => t.assigneeName === null).length)
console.log('a1 tokens', bundle.tasks.map((t) => t.taskToken).join(','))

const nudge = await localDataSource.nudgeList('a1', 'local-owner-a1')
console.log('nudge', nudge)
const rows = await localDataSource.exportRows('a1', 'local-owner-a1')
console.log('export rows', rows.length, rows[0])

const created = await localDataSource.createActivity({ title: '闭环测试', kind: 'gala' })
console.log('created', created.activity.id, created.ownerToken)
const depts = await localDataSource.listDepartments(created.activity.id, created.ownerToken)
console.log('created depts', depts.map((d) => d.name).join(','))
const task = await localDataSource.upsertTask(
  {
    activityId: created.activity.id,
    departmentId: depts[0].id,
    title: '测试任务',
    dueAt: new Date(Date.now() + 86400000).toISOString(),
    fields: [{ label: '测试材料', type: 'file', required: true }],
  },
  created.ownerToken,
)
console.log('new task', task.seq, task.taskToken)
const issued = await localDataSource.issueTaskToken(task.id, created.ownerToken)
console.log('issued', issued.taskToken)

const detail = await localDataSource.getTaskByToken(issued.taskToken)
await localDataSource.submitField({
  taskToken: issued.taskToken,
  fieldId: detail.fields[0].id,
  fileUrl: 'test.pdf',
})
const after = await localDataSource.getActivity(created.activity.id, created.ownerToken)
console.log('after submit', after.tasks[0].done, after.tasks[0].total, after.tasks[0].status)

const clone = await localDataSource.cloneActivity(created.activity.id, created.ownerToken)
const cloned = await localDataSource.getActivity(clone.activityId, '')
console.log('cloned', cloned.tasks.length, cloned.tasks[0].taskToken)

await server.close()
