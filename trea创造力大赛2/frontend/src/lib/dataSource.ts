import type {
  Activity,
  ActivityBundle,
  ActivitySummary,
  AddTaskAttachmentInput,
  AiChatMessage,
  AiChatReply,
  AppMessage,
  AppUser,
  CreateActivityInput,
  ImportActivityInput,
  MyTask,
  OwnerMessage,
  Submission,
  SubmitFieldInput,
  Task,
  TaskAttachment,
  TaskDetail,
  TaskDraftInput,
  UpdateActivityInput,
} from './dataTypes'

/**
 * 数据访问边界：页面只依赖这个接口，后续换 Supabase 实现时不需要改页面。
 */
export interface DataSource {
  /** 名单内用户才能登录：姓名 + 学号 */
  login(name: string, studentId: string): Promise<{ token: string; user: AppUser }>
  /** 注册：姓名 + 学号写入名单后直接登录 */
  register(name: string, studentId: string): Promise<{ token: string; user: AppUser }>
  me(token: string): Promise<AppUser>
  logout(token: string): Promise<{ ok: boolean }>
  listMessages(): Promise<AppMessage[]>
  markMessagesRead(messageIds?: string[]): Promise<{ ok: boolean }>
  /** AI 小助手：后端会附带当前用户的分工与活动上下文 */
  aiChat(message: string, history: AiChatMessage[]): Promise<AiChatReply>
  listMyTasks(): Promise<MyTask[]>
  getMyTask(taskId: string): Promise<TaskDetail>
  submitMyField(taskId: string, fieldId: string, valueText: string | null, fileUrl: string | null): Promise<Submission>
  addMyTaskAttachment(
    taskId: string,
    input: { name: string; mime: string; size: number; dataUrl: string },
  ): Promise<TaskAttachment>
  removeMyTaskAttachment(taskId: string, attachmentId: string): Promise<{ ok: boolean }>
  updateMyTaskNote(taskId: string, note: string): Promise<{ submitNote: string | null }>
  createActivity(input: CreateActivityInput): Promise<{ activity: Activity; ownerToken: string }>
  updateActivity(input: UpdateActivityInput, ownerToken: string): Promise<Activity>
  deleteActivity(activityId: string, ownerToken: string): Promise<{ ok: boolean }>
  acceptTask(taskId: string, activityId: string, ownerToken: string): Promise<Task>
  rejectTask(taskId: string, activityId: string, ownerToken: string, note: string): Promise<Task>
  issueTaskToken(taskId: string, activityId: string, ownerToken: string): Promise<{ taskToken: string }>
  getActivity(activityId: string, ownerToken: string): Promise<ActivityBundle>
  upsertTask(input: TaskDraftInput, ownerToken: string): Promise<Task>
  deleteTask(taskId: string, ownerToken: string): Promise<{ ok: boolean }>
  getTaskByToken(taskToken: string): Promise<TaskDetail>
  submitField(input: SubmitFieldInput): Promise<Submission>
  addTaskAttachment(input: AddTaskAttachmentInput): Promise<TaskAttachment>
  removeTaskAttachment(taskToken: string, attachmentId: string): Promise<{ ok: boolean }>
  importActivity(input: ImportActivityInput): Promise<{ activityId: string }>
  listMyActivities(): Promise<ActivitySummary[]>
  listOwnerMessages(): Promise<OwnerMessage[]>
}
