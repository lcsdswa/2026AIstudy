/**
 * 放心派 · 零依赖本地后端
 *
 * 启动：node backend/server.mjs
 * 然后打开 http://localhost:8787 （手机用同一 Wi-Fi 访问电脑局域网 IP:8787）
 *
 * 数据：backend/data/db.json
 * 附件：backend/data/uploads/
 *
 * 为了让前端完全复用 Supabase 数据源，这里实现了同一套 RPC 协议：
 * POST /rest/v1/rpc/<函数名>
 */

import { createServer } from 'node:http'
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { randomBytes, randomUUID } from 'node:crypto'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, 'data')
const DB_FILE = path.join(DATA_DIR, 'db.json')
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads')
/** 可登录名单：默认读仓库根目录的「可登录名单.csv」，一行一个「姓名,学号」 */
const USERS_FILE = process.env.USERS_FILE
  ? path.resolve(process.env.USERS_FILE)
  : path.join(ROOT, '可登录名单.csv')
/** 可选名单文件夹：放多个 .csv / .txt / .json；仅在没有 USERS_FILE 时使用 */
const USERS_DIR = process.env.USERS_DIR
  ? path.resolve(process.env.USERS_DIR)
  : path.join(DATA_DIR, 'allowed-users')
const INDEX_FILE = path.join(ROOT, 'frontend', 'index.html')
const PORT = Number(process.env.PORT || 8787)

const MAX_FILE_BYTES = 1.5 * 1024 * 1024
const MAX_FILES = 3
const MAX_BODY_BYTES = 8 * 1024 * 1024
/** 登录有效期：30 天 */
const SESSION_DAYS = 30

/** AI 小助手：OpenAI 兼容接口；未配置 Key 时退回本地任务分析 */
const AI_API_KEY = String(process.env.AI_API_KEY || '').trim()
const AI_BASE_URL = String(process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '')
const AI_MODEL = String(process.env.AI_MODEL || 'gpt-4o-mini').trim()
const AI_TIMEOUT_MS = 30_000

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.zip': 'application/zip',
}

const EXT_BY_MIME = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'application/zip': '.zip',
}

/* ---------------------------------------------------------------- 存储 */

function emptyDb() {
  return {
    activities: [],
    departments: [],
    tasks: [],
    fields: [],
    submissions: [],
    attachments: [],
    appUsers: [],
    sessions: [],
    messages: [],
  }
}

function loadDb() {
  try {
    if (!existsSync(DB_FILE)) return emptyDb()
    const parsed = JSON.parse(readFileSync(DB_FILE, 'utf8'))
    return { ...emptyDb(), ...parsed }
  } catch {
    return emptyDb()
  }
}

let db = loadDb()

function saveDb() {
  mkdirSync(DATA_DIR, { recursive: true })
  const tmp = `${DB_FILE}.tmp`
  writeFileSync(tmp, JSON.stringify(db, null, 2))
  renameSync(tmp, DB_FILE)
}

/**
 * 一个文件里的名单：
 *   .json → [{ name, studentId }] 或 ["姓名,学号"]
 *   .csv / .txt → 每行「姓名,学号」，第一行可以是「姓名,学号」表头
 */
function parseAllowlistFile(file) {
  const ext = path.extname(file).toLowerCase()
  const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
  if (text.trim() === '') return []

  if (ext === '.json') {
    const parsed = JSON.parse(text)
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.users) ? parsed.users : []
    return list
      .map((item) =>
        typeof item === 'string'
          ? { name: item.split(/[,，\t]/)[0], studentId: item.split(/[,，\t]/)[1] }
          : { name: item?.name, studentId: item?.studentId ?? item?.student_id },
      )
      .map((item) => ({
        name: String(item.name ?? '').trim(),
        studentId: String(item.studentId ?? '').trim(),
      }))
      .filter((item) => item.name !== '' && item.studentId !== '')
  }

  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !/^(姓名|学号|name|student)/i.test(line))
    .map((line) => line.split(/[,，;；\t ]+/).filter(Boolean))
    .map((parts) => ({
      name: String(parts[0] ?? '').trim(),
      studentId: String(parts[1] ?? '').trim(),
    }))
    .filter((item) => item.name !== '' && item.studentId !== '')
}

/** 读取「可登录名单.csv」（优先）或名单文件夹；found 用于避免名单缺失时误删账号 */
function readAllowlistEntries() {
  const entries = []
  let found = false
  try {
    if (existsSync(USERS_FILE)) {
      found = true
      entries.push(...parseAllowlistFile(USERS_FILE))
      return { entries, found }
    }
    if (existsSync(USERS_DIR) && statSync(USERS_DIR).isDirectory()) {
      found = true
      for (const file of readdirSync(USERS_DIR)) {
        const ext = path.extname(file).toLowerCase()
        if (!['.json', '.csv', '.txt'].includes(ext)) continue
        entries.push(...parseAllowlistFile(path.join(USERS_DIR, file)))
      }
    }
  } catch (error) {
    console.warn(`名单读取失败：${USERS_FILE}`, error)
  }
  return { entries, found }
}

/** 注册成功后把账号追加到名单文件，保证重启后仍能登录 */
function appendAllowlistEntry(name, studentId) {
  const target = existsSync(USERS_FILE)
    ? USERS_FILE
    : existsSync(USERS_DIR) && statSync(USERS_DIR).isDirectory()
      ? path.join(USERS_DIR, '可登录名单.csv')
      : USERS_FILE
  mkdirSync(path.dirname(target), { recursive: true })

  if (path.extname(target).toLowerCase() === '.json') {
    let list = []
    let wrapped = false
    if (existsSync(target)) {
      const parsed = JSON.parse(readFileSync(target, 'utf8').replace(/^\uFEFF/, '') || '[]')
      if (Array.isArray(parsed)) {
        list = parsed
      } else if (Array.isArray(parsed?.users)) {
        list = parsed.users
        wrapped = true
      }
    }
    list.push({ name, studentId })
    const payload = wrapped ? { users: list } : list
    writeFileSync(target, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
    return
  }

  if (!existsSync(target)) {
    appendFileSync(target, '\uFEFF姓名,学号\n', 'utf8')
  } else if (!readFileSync(target, 'utf8').endsWith('\n')) {
    appendFileSync(target, '\n', 'utf8')
  }
  appendFileSync(target, `${name},${studentId}\n`, 'utf8')
}

function syncAllowlist() {  const { entries, found } = readAllowlistEntries()
  if (!found) return

  let changed = false

  // 名单文件是唯一依据：删掉文件里的账号，重启后该账号也不能再登录
  const allowed = new Set(entries.map((entry) => entry.studentId))
  const removedIds = new Set(
    db.appUsers.filter((user) => !allowed.has(user.studentId)).map((user) => user.id),
  )
  if (removedIds.size > 0) {
    db.appUsers = db.appUsers.filter((user) => !removedIds.has(user.id))
    db.sessions = db.sessions.filter((session) => !removedIds.has(session.userId))
    db.messages = db.messages.filter((message) => !removedIds.has(message.userId))
    changed = true
  }

  for (const entry of entries) {
    const existing = db.appUsers.find((user) => user.studentId === entry.studentId)
    if (existing) {
      if (existing.name !== entry.name) {
        existing.name = entry.name
        changed = true
      }
      continue
    }
    db.appUsers.push({
      id: randomUUID(),
      name: entry.name,
      studentId: entry.studentId,
      createdAt: new Date().toISOString(),
    })
    changed = true
  }
  if (changed) saveDb()
}

syncAllowlist()

/* ---------------------------------------------------------------- 工具 */

class ApiError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

function assert(condition, message) {
  if (!condition) throw new ApiError(message)
}

const now = () => new Date().toISOString()

function findActivity(id) {
  return db.activities.find((item) => item.id === id)
}

/** 姓名比对：忽略空白和零宽字符，兼容“张三、李四”这类历史合并文本 */
function normName(value) {
  return String(value ?? '').replace(/[\s\u200B-\u200D\uFEFF]/g, '')
}

/** 学号比对：忽略所有空白 */
function normStudentId(value) {
  return String(value ?? '').replace(/\s+/g, '')
}

function publicUser(user) {
  return { id: user.id, name: user.name, studentId: user.studentId }
}

/** 取出登录用户；p_session 无效时抛 unauthorized */
function requireUser(sessionToken) {
  const token = String(sessionToken ?? '')
  assert(token !== '', 'unauthorized')
  const session = db.sessions.find((item) => item.token === token)
  assert(session !== undefined, 'unauthorized')
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    db.sessions = db.sessions.filter((item) => item.token !== token)
    saveDb()
    throw new ApiError('unauthorized', 401)
  }
  const user = db.appUsers.find((item) => item.id === session.userId)
  assert(user !== undefined, 'unauthorized')
  return user
}

function optionalUser(args) {
  if (typeof args.p_session !== 'string' || args.p_session === '') return null
  return requireUser(args.p_session)
}

function ownedByUser(activity, user) {
  return Boolean(user && activity.ownerUserId != null && activity.ownerUserId === user.id)
}

function taskNames(task) {
  if (Array.isArray(task.assigneeNames) && task.assigneeNames.length > 0) {
    return task.assigneeNames.map(normName).filter((name) => name !== '')
  }
  return String(task.assigneeName ?? '')
    .split(/[、,，]/)
    .map(normName)
    .filter((name) => name !== '')
}

function isTaskAssignee(task, user) {
  if (!user) return false
  return taskNames(task).includes(normName(user.name))
}

function isActivityParticipant(activityId, user) {
  if (!user) return false
  return db.tasks.some(
    (task) => task.activityId === activityId && task.status !== 'cancelled' && isTaskAssignee(task, user),
  )
}

function requireOwner(activityId, ownerToken, sessionToken) {
  const activity = findActivity(activityId)
  assert(activity !== undefined, 'forbidden')
  let owner = null
  if (typeof sessionToken === 'string' && sessionToken !== '') {
    owner = requireUser(sessionToken)
  }
  const byToken = activity.ownerToken === ownerToken
  const byUser = ownedByUser(activity, owner)
  assert(byToken || byUser, 'forbidden')
  return activity
}

function addMessage(userId, activity, task, type, title, body) {
  const message = {
    id: randomUUID(),
    userId,
    activityId: activity.id,
    activityTitle: activity.title,
    taskId: task.id,
    taskTitle: task.title,
    type,
    title,
    body: body ?? null,
    createdAt: now(),
    readAt: null,
  }
  db.messages.push(message)
  return message
}

/** 退回/验收消息写进每位负责人自己的账号数据里 */
function notifyAssignees(task, type, title, body) {
  const activity = findActivity(task.activityId)
  if (!activity) return
  const seen = new Set()
  for (const name of taskNames(task)) {
    for (const user of db.appUsers) {
      if (normName(user.name) !== name || seen.has(user.id)) continue
      seen.add(user.id)
      addMessage(user.id, activity, task, type, title, body)
    }
  }
}

/** 参与者上传材料后通知活动创建者；同一条分工未读时只保留一条 */
function notifyOwnerUpload(task) {
  const activity = findActivity(task.activityId)
  if (!activity || activity.ownerUserId == null) return
  const existing = db.messages.find(
    (message) =>
      message.userId === activity.ownerUserId &&
      message.taskId === task.id &&
      message.type === 'upload' &&
      message.readAt === null,
  )
  const title = `${task.assigneeName ?? '参与者'} 提交了材料`
  const body = `活动「${activity.title}」· 分工「${task.title}」`
  if (existing) {
    existing.createdAt = now()
    existing.title = title
    existing.body = body
    return
  }
  addMessage(activity.ownerUserId, activity, task, 'upload', title, body)
}

function messageJson(message) {
  return {
    id: message.id,
    userId: message.userId,
    activityId: message.activityId,
    activityTitle: message.activityTitle,
    taskId: message.taskId,
    taskTitle: message.taskTitle,
    type: message.type,
    title: message.title,
    body: message.body ?? null,
    createdAt: message.createdAt,
    readAt: message.readAt ?? null,
  }
}

function taskDetailJson(task, base) {
  return {
    task: taskJson(task, base),
    fields: db.fields
      .filter((field) => field.taskId === task.id && field.active !== false)
      .sort((a, b) => a.sort - b.sort),
    submissions: db.submissions
      .filter((submission) => submission.taskId === task.id)
      .sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt))),
  }
}

function requireTask(taskId) {
  const task = db.tasks.find((item) => item.id === taskId)
  assert(task !== undefined, 'task_not_found')
  return task
}

function progress(taskId) {
  const fields = db.fields.filter((field) => field.taskId === taskId && field.active !== false)
  let done = 0
  for (const field of fields) {
    const hit = db.submissions.some(
      (submission) =>
        submission.taskId === taskId &&
        submission.fieldId === field.id &&
        (submission.status === 'submitted' || submission.status === 'approved'),
    )
    if (hit) done += 1
  }
  return { done, total: fields.length }
}

function attachmentJson(attachment, base) {
  return {
    id: attachment.id,
    taskId: attachment.taskId,
    name: attachment.name,
    mime: attachment.mime,
    size: attachment.size,
    dataUrl: `${base}${attachment.path}`,
    uploadedAt: attachment.uploadedAt,
  }
}

function taskJson(task, base) {
  const { done, total } = progress(task.id)
  return {
    id: task.id,
    activityId: task.activityId,
    departmentId: task.departmentId ?? null,
    seq: task.seq,
    title: task.title,
    assigneeName: task.assigneeName ?? null,
    assigneeNames: Array.isArray(task.assigneeNames) ? task.assigneeNames : [],
    assigneeContact: task.assigneeContact ?? null,
    dueAt: task.dueAt ?? null,
    status: task.status,
    taskToken: null,
    nudgeCount: task.nudgeCount ?? 0,
    reviewNote: task.reviewNote ?? null,
    reviewedAt: task.reviewedAt ?? null,
    submitNote: task.submitNote ?? null,
    attachments: db.attachments
      .filter((attachment) => attachment.taskId === task.id)
      .map((attachment) => attachmentJson(attachment, base)),
    done,
    total,
  }
}

function activityJson(activity) {
  return {
    id: activity.id,
    title: activity.title,
    kind: activity.kind,
    startsAt: activity.startsAt ?? null,
    endsAt: activity.endsAt ?? null,
    note: activity.note ?? null,
    ownerToken: activity.ownerToken,
    ownerUserId: activity.ownerUserId ?? null,
    ownerName:
      db.appUsers.find((user) => user.id === activity.ownerUserId)?.name ?? null,
    status: activity.status,
    archivedAt: activity.archivedAt ?? null,
    createdAt: activity.createdAt,
  }
}

function stats(activityId) {
  const tasks = db.tasks.filter(
    (task) => task.activityId === activityId && task.status !== 'cancelled',
  )
  let done = 0
  let unassigned = 0
  let late = 0
  const current = Date.now()

  for (const task of tasks) {
    const p = progress(task.id)
    const complete =
      task.status === 'done' || (p.total > 0 && p.done >= p.total)
    if (complete) done += 1
    if (task.assigneeName === null || task.assigneeName === undefined) unassigned += 1
    if (!complete && task.dueAt && new Date(task.dueAt).getTime() < current) late += 1
  }

  return { done, total: tasks.length, unassigned, late }
}

function deleteAttachmentFile(attachment) {
  try {
    unlinkSync(path.join(UPLOAD_DIR, path.basename(attachment.path)))
  } catch {
    // 文件已不存在时忽略
  }
}

function removeTasks(taskIds) {
  const set = new Set(taskIds)
  for (const attachment of db.attachments) {
    if (set.has(attachment.taskId)) deleteAttachmentFile(attachment)
  }
  db.attachments = db.attachments.filter((attachment) => !set.has(attachment.taskId))
  db.submissions = db.submissions.filter((submission) => !set.has(submission.taskId))
  db.fields = db.fields.filter((field) => !set.has(field.taskId))
  db.messages = db.messages.filter((message) => !set.has(message.taskId))
  db.tasks = db.tasks.filter((task) => !set.has(task.id))
}

function extensionFor(mime, name) {
  const byMime = EXT_BY_MIME[mime]
  if (byMime) return byMime
  const ext = path.extname(name || '').toLowerCase()
  return /^\.[a-z0-9]{1,8}$/.test(ext) ? ext : '.bin'
}

function decodeDataUrl(dataUrl) {
  const match = /^data:([^;]+);base64,([\s\S]*)$/.exec(String(dataUrl || ''))
  assert(match !== null, 'file_invalid')
  return { mime: match[1], buffer: Buffer.from(match[2], 'base64') }
}

/* ---------------------------------------------------------------- RPC */

function createActivity(args, base) {
  void base
  const title = String(args.p_title || '').trim()
  assert(title !== '', 'title_required')
  const user = optionalUser(args)

  const activity = {
    id: randomUUID(),
    title,
    kind: args.p_kind || 'gala',
    startsAt: args.p_starts_at ?? null,
    endsAt: args.p_ends_at ?? null,
    note: args.p_note || null,
    ownerToken: randomBytes(24).toString('base64url'),
    ownerUserId: user ? user.id : null,
    status: 'active',
    archivedAt: null,
    createdAt: now(),
  }
  db.activities.push(activity)

  const departments = Array.isArray(args.p_departments) ? args.p_departments : []
  departments.forEach((item, index) => {
    db.departments.push({
      id: randomUUID(),
      activityId: activity.id,
      name: String(item.name || `部门 ${index + 1}`),
      sort: index + 1,
      headcount:
        item.headcount === null || item.headcount === undefined || item.headcount === ''
          ? null
          : Number(item.headcount),
    })
  })

  saveDb()
  return { activity: activityJson(activity), ownerToken: activity.ownerToken }
}

function getActivity(args) {
  const activity = findActivity(args.p_id)
  assert(activity !== undefined, 'forbidden')
  const user = optionalUser(args)
  const allowed =
    activity.ownerToken === args.p_owner ||
    ownedByUser(activity, user) ||
    isActivityParticipant(activity.id, user)
  assert(allowed, 'forbidden')
  return {
    activity: activityJson(activity),
    departments: db.departments
      .filter((department) => department.activityId === activity.id)
      .sort((a, b) => a.sort - b.sort),
    tasks: db.tasks
      .filter((task) => task.activityId === activity.id && task.status !== 'cancelled')
      .sort((a, b) => a.seq - b.seq)
      .map((task) => taskJson(task, args.__base)),
  }
}

function listOwnerActivities(args) {
  const tokens = new Set(Array.isArray(args.p_tokens) ? args.p_tokens : [])
  return db.activities
    .filter((activity) => tokens.has(activity.ownerToken))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .map((activity) => ({
      id: activity.id,
      title: activity.title,
      status: activity.status,
      startsAt: activity.startsAt ?? null,
      endsAt: activity.endsAt ?? null,
      archivedAt: activity.archivedAt ?? null,
      stats: stats(activity.id),
    }))
}

function listMyActivities(args) {
  const user = requireUser(args.p_session)
  const activities = db.activities.filter(
    (activity) => ownedByUser(activity, user) || isActivityParticipant(activity.id, user),
  )
  return activities
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .map((activity) => ({
      id: activity.id,
      title: activity.title,
      status: activity.status,
      startsAt: activity.startsAt ?? null,
      endsAt: activity.endsAt ?? null,
      archivedAt: activity.archivedAt ?? null,
      ownerUserId: activity.ownerUserId ?? null,
      stats: stats(activity.id),
    }))
}

function updateActivity(args) {
  const activity = requireOwner(args.p_activity, args.p_owner, args.p_session)
  const patch = args.p_patch || {}

  if (typeof patch.title === 'string' && patch.title.trim() !== '') {
    activity.title = patch.title.trim()
  }
  if (typeof patch.kind === 'string' && patch.kind !== '') activity.kind = patch.kind
  if (Object.prototype.hasOwnProperty.call(patch, 'startsAt')) {
    activity.startsAt = patch.startsAt || null
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'endsAt')) {
    activity.endsAt = patch.endsAt || null
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'note')) {
    activity.note = patch.note || null
  }

  if (Array.isArray(patch.departments)) {
    const keptIds = new Set(
      patch.departments.map((item) => item.id).filter((id) => typeof id === 'string' && id !== ''),
    )
    const removedDepartmentIds = db.departments
      .filter((department) => department.activityId === activity.id && !keptIds.has(department.id))
      .map((department) => department.id)
    const removedTaskIds = db.tasks
      .filter((task) => removedDepartmentIds.includes(task.departmentId))
      .map((task) => task.id)

    removeTasks(removedTaskIds)
    db.departments = db.departments.filter(
      (department) =>
        !(department.activityId === activity.id && !keptIds.has(department.id)),
    )

    patch.departments.forEach((item, index) => {
      const headcount =
        item.headcount === null || item.headcount === undefined || item.headcount === ''
          ? null
          : Number(item.headcount)

      if (typeof item.id === 'string' && item.id !== '') {
        const department = db.departments.find(
          (entry) => entry.id === item.id && entry.activityId === activity.id,
        )
        if (department) {
          if (item.name) department.name = String(item.name)
          department.headcount = headcount
          department.sort = index + 1
        }
      } else {
        db.departments.push({
          id: randomUUID(),
          activityId: activity.id,
          name: String(item.name || `部门 ${index + 1}`),
          sort: index + 1,
          headcount,
        })
      }
    })
  }

  saveDb()
  return activityJson(activity)
}

function deleteActivity(args) {
  const activity = requireOwner(args.p_activity, args.p_owner, args.p_session)
  const taskIds = db.tasks
    .filter((task) => task.activityId === activity.id)
    .map((task) => task.id)
  removeTasks(taskIds)
  db.departments = db.departments.filter(
    (department) => department.activityId !== activity.id,
  )
  db.messages = db.messages.filter((message) => message.activityId !== activity.id)
  db.activities = db.activities.filter((entry) => entry.id !== activity.id)
  saveDb()
  return { ok: true }
}

function upsertTask(args) {
  const input = args.p_task || {}
  const activity = requireOwner(input.activityId, args.p_owner, args.p_session)
  const names = Array.isArray(input.assigneeNames)
    ? input.assigneeNames.map((name) => String(name).trim()).filter(Boolean)
    : []
  const assigneeName = names.length > 0 ? names.join('、') : null
  const departmentId = input.departmentId || null
  const contact =
    typeof input.assigneeContact === 'string' && input.assigneeContact.trim() !== ''
      ? input.assigneeContact.trim()
      : null
  let task

  if (input.id) {
    task = db.tasks.find((entry) => entry.id === input.id && entry.activityId === activity.id)
    assert(task !== undefined, 'task_not_found')
    task.departmentId = departmentId
    task.title = String(input.title || '')
    task.assigneeName = assigneeName
    task.assigneeNames = names
    task.assigneeContact = contact
    task.dueAt = input.dueAt || null
  } else {
    const maxSeq = db.tasks
      .filter((entry) => entry.activityId === activity.id)
      .reduce((max, entry) => Math.max(max, entry.seq || 0), 0)
    task = {
      id: randomUUID(),
      activityId: activity.id,
      departmentId,
      seq: maxSeq + 1,
      title: String(input.title || ''),
      assigneeName,
      assigneeNames: names,
      assigneeContact: contact,
      dueAt: input.dueAt || null,
      status: 'open',
      taskToken: null,
      nudgeCount: 0,
      reviewNote: null,
      reviewedAt: null,
    }
    db.tasks.push(task)
  }

  if (Array.isArray(input.fields)) {
    input.fields.forEach((field, index) => {
      db.fields.push({
        id: randomUUID(),
        taskId: task.id,
        label: String(field.label || ''),
        type: field.type || 'text',
        required: field.required !== false,
        active: true,
        sort: index + 1,
      })
    })
  }

  saveDb()
  return taskJson(task, args.__base)
}

function deleteTask(args) {
  const task = requireTask(args.p_task)
  requireOwner(task.activityId, args.p_owner, args.p_session)
  removeTasks([task.id])
  saveDb()
  return { ok: true }
}

function issueTaskToken(args) {
  const task = requireTask(args.p_task)
  requireOwner(task.activityId, args.p_owner, args.p_session)
  if (!task.taskToken) {
    task.taskToken = randomBytes(24).toString('base64url')
    saveDb()
  }
  return { taskToken: task.taskToken }
}

function getTaskByToken(args) {
  const task = db.tasks.find((entry) => entry.taskToken === args.p_token)
  assert(task !== undefined, 'forbidden')
  return {
    task: taskJson(task, args.__base),
    fields: db.fields
      .filter((field) => field.taskId === task.id && field.active !== false)
      .sort((a, b) => a.sort - b.sort),
    submissions: db.submissions
      .filter((submission) => submission.taskId === task.id)
      .sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt))),
  }
}

function submitField(args) {
  const task = db.tasks.find((entry) => entry.taskToken === args.task_token)
  assert(task !== undefined, 'forbidden')
  const field = db.fields.find(
    (entry) => entry.id === args.field_id && entry.taskId === task.id && entry.active !== false,
  )
  assert(field !== undefined, 'field_not_found')

  let submission = db.submissions.find(
    (entry) => entry.taskId === task.id && entry.fieldId === args.field_id,
  )
  const next = {
    valueText: args.value_text ?? null,
    fileUrl: args.file_url ?? null,
    status: 'submitted',
    submittedAt: now(),
  }

  if (submission) {
    Object.assign(submission, next)
  } else {
    submission = {
      id: randomUUID(),
      taskId: task.id,
      fieldId: args.field_id,
      ...next,
    }
    db.submissions.push(submission)
  }

  if (task.status === 'open') task.status = 'submitted'
  saveDb()
  return submission
}

function addTaskAttachment(args) {
  const task = db.tasks.find((entry) => entry.taskToken === args.p_token)
  assert(task !== undefined, 'forbidden')
  assert(task.status !== 'done', 'already_reviewed')

  const size = Number(args.p_size) || 0
  assert(size > 0 && size <= MAX_FILE_BYTES, 'file_too_large')
  assert(
    db.attachments.filter((attachment) => attachment.taskId === task.id).length < MAX_FILES,
    'too_many_files',
  )

  const { mime, buffer } = decodeDataUrl(args.p_data_url)
  assert(buffer.length > 0 && buffer.length <= MAX_FILE_BYTES, 'file_too_large')

  const fileName = `${randomUUID()}${extensionFor(args.p_mime || mime, args.p_name)}`
  mkdirSync(UPLOAD_DIR, { recursive: true })
  writeFileSync(path.join(UPLOAD_DIR, fileName), buffer)

  const attachment = {
    id: randomUUID(),
    taskId: task.id,
    name: String(args.p_name || '未命名文件'),
    mime: String(args.p_mime || mime || 'application/octet-stream'),
    size: buffer.length,
    path: `/uploads/${fileName}`,
    uploadedAt: now(),
  }
  db.attachments.push(attachment)

  if (task.status === 'open') task.status = 'submitted'
  task.reviewNote = null
  task.reviewedAt = null
  notifyOwnerUpload(task)

  saveDb()
  return attachmentJson(attachment, args.__base)
}

function removeTaskAttachment(args) {
  const task = db.tasks.find((entry) => entry.taskToken === args.p_token)
  assert(task !== undefined, 'forbidden')
  assert(task.status !== 'done', 'already_reviewed')

  const attachment = db.attachments.find(
    (entry) => entry.id === args.p_attachment && entry.taskId === task.id,
  )
  if (attachment) {
    deleteAttachmentFile(attachment)
    db.attachments = db.attachments.filter((entry) => entry.id !== attachment.id)
    saveDb()
  }
  return { ok: true }
}

function acceptTask(args) {
  const task = requireTask(args.p_task)
  const activity = requireOwner(task.activityId, args.p_owner, args.p_session)
  task.status = 'done'
  task.reviewNote = null
  task.reviewedAt = now()
  notifyAssignees(
    task,
    'accepted',
    `「${task.title}」已通过验收`,
    `活动「${activity.title}」的材料已验收通过。`,
  )
  saveDb()
  return taskJson(task, args.__base)
}

function rejectTask(args) {
  const task = requireTask(args.p_task)
  const activity = requireOwner(task.activityId, args.p_owner, args.p_session)
  const note = String(args.p_note || '').trim()
  assert(note !== '', 'note_required')
  task.status = 'open'
  task.reviewNote = note
  task.reviewedAt = now()
  notifyAssignees(
    task,
    'rejected',
    `「${task.title}」被退回`,
    `活动「${activity.title}」的验收未通过：${note}`,
  )
  saveDb()
  return taskJson(task, args.__base)
}

function listOwnerMessages(args) {
  const tokens = new Set(Array.isArray(args.p_tokens) ? args.p_tokens : [])
  const messages = []

  for (const task of db.tasks) {
    if (task.status !== 'submitted') continue
    const activity = findActivity(task.activityId)
    if (!activity || !tokens.has(activity.ownerToken)) continue
    const attachments = db.attachments.filter(
      (attachment) => attachment.taskId === task.id,
    )
    if (attachments.length === 0) continue

    const latestUploadAt = attachments
      .map((attachment) => attachment.uploadedAt)
      .sort()
      .at(-1)

    messages.push({
      id: task.id,
      activityId: activity.id,
      activityTitle: activity.title,
      taskId: task.id,
      taskTitle: task.title,
      assigneeName: task.assigneeName ?? null,
      attachmentCount: attachments.length,
      latestUploadAt,
    })
  }

  return messages.sort(
    (a, b) => new Date(b.latestUploadAt).getTime() - new Date(a.latestUploadAt).getTime(),
  )
}

/* ---------------------------------------------------------------- 账号与消息 */

function login(args) {
  const name = String(args.p_name ?? '').trim()
  const studentId = String(args.p_student_id ?? '').trim()
  assert(name !== '' && studentId !== '', 'credentials_required')

  const user = db.appUsers.find((item) => item.studentId === normStudentId(studentId))
  assert(user !== undefined, 'student_id_not_found')
  assert(normName(user.name) === normName(name), 'name_mismatch')

  db.sessions = db.sessions.filter(
    (session) => new Date(session.expiresAt).getTime() > Date.now(),
  )
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString()
  db.sessions.push({ token, userId: user.id, createdAt: now(), expiresAt })
  saveDb()
  return { token, user: publicUser(user) }
}

function register(args) {
  const name = String(args.p_name ?? '').trim()
  const studentId = normStudentId(String(args.p_student_id ?? ''))
  assert(name !== '' && studentId !== '', 'credentials_required')
  assert(Array.from(name).length <= 20 && !/[,，;；\s]/.test(name), 'invalid_name')
  assert(/^[0-9A-Za-z_-]{4,20}$/.test(studentId), 'invalid_student_id')
  assert(db.appUsers.every((user) => user.studentId !== studentId), 'student_id_exists')

  appendAllowlistEntry(name, studentId)
  db.appUsers.push({
    id: randomUUID(),
    name,
    studentId,
    createdAt: now(),
  })
  saveDb()
  return login({ p_name: name, p_student_id: studentId })
}

function me(args) {
  return publicUser(requireUser(args.p_session))
}

function logout(args) {
  const token = String(args.p_session ?? '')
  db.sessions = db.sessions.filter((session) => session.token !== token)
  saveDb()
  return { ok: true }
}

function listMessages(args) {
  const user = requireUser(args.p_session)
  return db.messages
    .filter((message) => message.userId === user.id)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .map(messageJson)
}

function markMessagesRead(args) {
  const user = requireUser(args.p_session)
  const ids = Array.isArray(args.p_ids) ? new Set(args.p_ids.map(String)) : null
  const readAt = now()
  let changed = false
  for (const message of db.messages) {
    if (message.userId !== user.id || message.readAt !== null) continue
    if (ids !== null && !ids.has(message.id)) continue
    message.readAt = readAt
    changed = true
  }
  if (changed) saveDb()
  return { ok: true }
}

function myTasksFor(user) {
  const current = Date.now()
  return db.tasks
    .filter((task) => task.status !== 'cancelled' && isTaskAssignee(task, user))
    .map((task) => {
      const activity = findActivity(task.activityId)
      const department = db.departments.find((item) => item.id === task.departmentId)
      const p = progress(task.id)
      const ended = Boolean(
        activity &&
          (activity.status === 'archived' ||
            (activity.endsAt !== null && new Date(activity.endsAt).getTime() <= current)),
      )
      return {
        id: task.id,
        activityId: task.activityId,
        activityTitle: activity ? activity.title : '',
        activityEnded: ended,
        departmentName: department ? department.name : null,
        title: task.title,
        dueAt: task.dueAt ?? null,
        status: task.status,
        reviewNote: task.reviewNote ?? null,
        reviewedAt: task.reviewedAt ?? null,
        attachmentCount: db.attachments.filter((attachment) => attachment.taskId === task.id).length,
        done: p.done,
        total: p.total,
      }
    })
    .sort((a, b) => {
      const aRejected = a.reviewNote ? 0 : 1
      const bRejected = b.reviewNote ? 0 : 1
      if (aRejected !== bRejected) return aRejected - bRejected
      return String(a.dueAt ?? '9999').localeCompare(String(b.dueAt ?? '9999'))
    })
}

function listMyTasks(args) {
  return myTasksFor(requireUser(args.p_session))
}

function getMyTask(args) {
  const user = requireUser(args.p_session)
  const task = requireTask(args.p_task)
  assert(isTaskAssignee(task, user), 'forbidden')
  return taskDetailJson(task, args.__base)
}

function submitMyField(args) {
  const user = requireUser(args.p_session)
  const task = requireTask(args.p_task)
  assert(isTaskAssignee(task, user), 'forbidden')
  if (!task.taskToken) {
    task.taskToken = randomBytes(24).toString('base64url')
  }
  return submitField({
    task_token: task.taskToken,
    field_id: args.p_field,
    value_text: args.p_value_text ?? null,
    file_url: args.p_file_url ?? null,
  })
}

function addMyAttachment(args) {
  const user = requireUser(args.p_session)
  const task = requireTask(args.p_task)
  assert(isTaskAssignee(task, user), 'forbidden')
  if (!task.taskToken) {
    task.taskToken = randomBytes(24).toString('base64url')
    saveDb()
  }
  return addTaskAttachment({
    p_token: task.taskToken,
    p_name: args.p_name,
    p_mime: args.p_mime,
    p_size: args.p_size,
    p_data_url: args.p_data_url,
    __base: args.__base,
  })
}

function removeMyAttachment(args) {
  const user = requireUser(args.p_session)
  const task = requireTask(args.p_task)
  assert(isTaskAssignee(task, user), 'forbidden')
  assert(typeof task.taskToken === 'string' && task.taskToken !== '', 'forbidden')
  return removeTaskAttachment({ p_token: task.taskToken, p_attachment: args.p_attachment })
}

/** 参与者填写提交说明，供总负责人验收时参考 */
function updateMyTaskNote(args) {
  const user = requireUser(args.p_session)
  const task = requireTask(args.p_task)
  assert(isTaskAssignee(task, user), 'forbidden')
  const note = typeof args.p_note === 'string' ? args.p_note.trim() : ''
  assert(note.length <= 500, 'note_too_long')
  task.submitNote = note === '' ? null : note
  saveDb()
  return { submitNote: task.submitNote }
}

/* ---------------------------------------------------------------- AI 小助手 */

/** 只把当前用户能看到的分工与活动交给模型，避免泄露其他人的数据 */
function aiContextFor(user) {
  const assignedTasks = myTasksFor(user)
    .slice(0, 12)
    .map((task) => {
      const fields = db.fields
        .filter((field) => field.taskId === task.id && field.active)
        .sort((a, b) => a.sort - b.sort)
      const submissions = db.submissions.filter((submission) => submission.taskId === task.id)
      const pendingFields = fields
        .filter(
          (field) =>
            !submissions.some(
              (submission) =>
                submission.fieldId === field.id &&
                (submission.status === 'submitted' || submission.status === 'approved'),
            ),
        )
        .map((field) => field.label)

      return {
        title: task.title,
        activity: task.activityTitle,
        department: task.departmentName,
        status: task.status,
        dueAt: task.dueAt,
        progress: `${task.done}/${task.total}`,
        reviewNote: task.reviewNote,
        attachmentCount: task.attachmentCount,
        requiredFields: fields.map((field) => `${field.label}（${field.type}）`),
        pendingFields,
      }
    })

  const ownedActivities = db.activities
    .filter((activity) => ownedByUser(activity, user))
    .slice(0, 8)
    .map((activity) => ({
      title: activity.title,
      status: activity.status,
      startsAt: activity.startsAt,
      endsAt: activity.endsAt,
      stats: stats(activity.id),
      tasks: db.tasks
        .filter((task) => task.activityId === activity.id && task.status !== 'cancelled')
        .slice(0, 20)
        .map((task) => ({
          title: task.title,
          assignee: task.assigneeName,
          status: task.status,
          dueAt: task.dueAt,
          reviewNote: task.reviewNote ?? null,
        })),
    }))

  return {
    user: { name: user.name, studentId: user.studentId },
    assignedTasks,
    ownedActivities,
  }
}

function aiStatusText(task) {
  if (task.status === 'done') return '已通过'
  if (task.reviewNote) return '已退回'
  if (task.status === 'submitted') return '待验收'
  return '待提交'
}

/** 没有 API Key 时也能给出结构化的任务分析 */
function localAiReply(context, message) {
  const tasks = context.assignedTasks
  const lines = []

  if (tasks.length === 0) {
    lines.push('当前没有分配到你名下的分工。')
    if (context.ownedActivities.length > 0) {
      lines.push('你负责的活动：')
      for (const activity of context.ownedActivities) {
        lines.push(
          `- ${activity.title}：${activity.stats.done}/${activity.stats.total} 已完成，` +
            `${activity.stats.unassigned} 项未认领，${activity.stats.late} 项逾期`,
        )
      }
      lines.push('可以先把未认领的分工分配出去，或提醒逾期负责人。')
    } else {
      lines.push('登录后如果有新的分工，这里会自动读取。')
    }
    return lines.join('\n')
  }

  lines.push(`你当前有 ${tasks.length} 项分工：`)
  for (const task of tasks) {
    let line = `- ${task.title}（${task.activity}）：${aiStatusText(task)}，进度 ${task.progress}`
    if (task.dueAt) {
      line += `，截止 ${String(task.dueAt).slice(0, 16).replace('T', ' ')}`
    }
    lines.push(line)
    if (task.reviewNote) lines.push(`  退回原因：${task.reviewNote}`)
    if (task.pendingFields.length > 0) lines.push(`  还需提交：${task.pendingFields.join('、')}`)
  }

  lines.push('')
  if (/材料|提交|需要|准备/.test(message)) {
    const pending = tasks.filter((task) => task.pendingFields.length > 0)
    lines.push(
      pending.length > 0
        ? '建议先补齐上面列出的提交项。'
        : '当前提交项都已交齐，等待负责人验收即可。',
    )
  } else if (/退回|驳回|原因/.test(message)) {
    const rejected = tasks.filter((task) => task.reviewNote)
    lines.push(rejected.length > 0 ? '先按退回原因修改，再重新提交材料。' : '当前没有退回记录。')
  } else if (/截止|时间|多久/.test(message)) {
    lines.push('优先处理截止时间最近的任务，已退回的任务先改。')
  } else {
    lines.push('建议顺序：先处理已退回的任务，再补齐待提交材料，最后确认截止时间。')
  }

  return lines.join('\n')
}

function normalizeAiHistory(value) {
  if (!Array.isArray(value)) return []
  return value
    .slice(-12)
    .map((item) => ({
      role: item && item.role === 'assistant' ? 'assistant' : 'user',
      content: String(item && item.content ? item.content : '').slice(0, 2000),
    }))
    .filter((item) => item.content.trim() !== '')
}

async function callAiModel(messages) {
  const url = AI_BASE_URL.endsWith('/chat/completions')
    ? AI_BASE_URL
    : `${AI_BASE_URL}/chat/completions`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS)

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${AI_API_KEY}`,
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages,
        temperature: 0.3,
        max_tokens: 800,
      }),
      signal: controller.signal,
    })

    if (!response.ok) {
      console.warn(`[ai] 模型接口返回 ${response.status}`)
      throw new ApiError('ai_upstream_error', 502)
    }

    const data = await response.json()
    const content = data?.choices?.[0]?.message?.content
    assert(typeof content === 'string' && content.trim() !== '', 'ai_empty_reply')
    return content.trim()
  } finally {
    clearTimeout(timer)
  }
}

async function aiChat(args) {
  const user = requireUser(args.p_session)
  const message = String(args.p_message ?? '').trim()
  assert(message !== '', 'message_required')
  assert(message.length <= 2000, 'message_too_long')

  const context = aiContextFor(user)
  const history = normalizeAiHistory(args.p_history)

  if (AI_API_KEY === '') {
    return { reply: localAiReply(context, message), configured: false, fallback: true }
  }

  const system = [
    '你是「放心派」的校园活动分工助手。',
    '只能依据提供的当前用户任务数据回答，不要编造任务、提交项或负责人。',
    '回答用简体中文，先给结论，再给可执行步骤；涉及材料时列出具体提交项。',
    '控制在 400 字以内。',
  ].join('')
  const userContent =
    `当前用户任务数据（JSON）：\n${JSON.stringify(context, null, 2)}\n\n` +
    `用户问题：${message}`

  try {
    const reply = await callAiModel([
      { role: 'system', content: system },
      ...history,
      { role: 'user', content: userContent },
    ])
    return { reply, configured: true, fallback: false }
  } catch (error) {
    console.warn(`[ai] 调用失败：${error instanceof Error ? error.message : 'unknown'}`)
    return {
      reply: `${localAiReply(context, message)}\n\n模型服务暂时不可用，以上为本地任务分析。`,
      configured: true,
      fallback: true,
    }
  }
}

const handlers = {
  login,
  register,
  me,
  logout,
  ai_chat: aiChat,
  list_messages: listMessages,
  mark_messages_read: markMessagesRead,
  list_my_tasks: listMyTasks,
  get_my_task: getMyTask,
  submit_my_field: submitMyField,
  add_my_attachment: addMyAttachment,
  update_my_task_note: updateMyTaskNote,
  remove_my_attachment: removeMyAttachment,
  list_my_activities: listMyActivities,
  create_activity: createActivity,
  create_activity_as_user: createActivity,
  get_activity: getActivity,
  get_activity_as_user: getActivity,
  list_owner_activities: listOwnerActivities,
  list_owner_messages: listOwnerMessages,
  update_activity: updateActivity,
  update_activity_as_user: updateActivity,
  delete_activity: deleteActivity,
  delete_activity_as_user: deleteActivity,
  upsert_task: upsertTask,
  upsert_task_as_user: upsertTask,
  delete_task: deleteTask,
  delete_task_as_user: deleteTask,
  issue_task_token: issueTaskToken,
  issue_task_token_as_user: issueTaskToken,
  get_task_by_token: getTaskByToken,
  submit_field: submitField,
  add_task_attachment: addTaskAttachment,
  remove_task_attachment: removeTaskAttachment,
  accept_task: acceptTask,
  accept_task_as_user: acceptTask,
  reject_task: rejectTask,
  reject_task_as_user: rejectTask,
}

/* ---------------------------------------------------------------- HTTP */

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new ApiError('body_too_large', 413))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function serveIndex(res) {
  try {
    const html = readFileSync(INDEX_FILE)
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    // 避免浏览器缓存旧版页面，导致登录/名单行为与后端不一致
    res.setHeader('Cache-Control', 'no-store')
    res.end(html)
  } catch {
    res.statusCode = 500
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('还没有构建前端，请先在 frontend 目录执行 npm run build')
  }
}

function serveUpload(pathname, res) {
  const name = path.basename(pathname)
  const file = path.join(UPLOAD_DIR, name)
  if (!existsSync(file)) {
    res.statusCode = 404
    res.end('not found')
    return
  }
  res.setHeader('Content-Type', MIME_BY_EXT[path.extname(name).toLowerCase()] || 'application/octet-stream')
  res.setHeader('Cache-Control', 'public, max-age=3600')
  res.end(readFileSync(file))
}

const server = createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  const host = req.headers.host || `localhost:${PORT}`
  const protocol = req.headers['x-forwarded-proto'] || 'http'
  const base = `${protocol}://${host}`
  const url = new URL(req.url || '/', base)

  if (url.pathname === '/health' || url.pathname === '/api/health') {
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ ok: true }))
    return
  }

  if (url.pathname.startsWith('/uploads/')) {
    serveUpload(url.pathname, res)
    return
  }

  if (url.pathname.startsWith('/rest/v1/rpc/')) {
    if (req.method !== 'POST') {
      res.statusCode = 405
      res.end('method not allowed')
      return
    }

    const fn = url.pathname.slice('/rest/v1/rpc/'.length)
    const handler = handlers[fn]
    if (!handler) {
      res.statusCode = 404
      res.end('unknown rpc')
      return
    }

    try {
      const raw = await readBody(req)
      const args = raw.trim() === '' ? {} : JSON.parse(raw)
      const result = await handler({ ...args, __base: base }, base)
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify(result))
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 500
      const message = error instanceof Error ? error.message : 'error'
      if (status >= 400) console.warn(`[rpc] ${fn} ${status} ${message}`)
      if (status === 500) console.error(error)
      res.statusCode = status
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ message }))
    }
    return
  }

  if (req.method === 'GET') {
    serveIndex(res)
    return
  }

  res.statusCode = 404
  res.end('not found')
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`放心派后端已启动：http://localhost:${PORT}`)
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`  同一 Wi-Fi 访问：http://${net.address}:${PORT}`)
      }
    }
  }
})
