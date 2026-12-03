import type {
  Activity,
  ActivityBundle,
  ActivitySummary,
  CreateActivityInput,
  ImportActivityInput,
  Submission,
  SubmitFieldInput,
  Task,
  TaskDetail,
  TaskDraftInput,
  UpdateActivityInput,
} from './dataTypes'

/**
 * 数据访问边界：页面只依赖这个接口，后续换 Supabase 实现时不需要改页面。
 */
export interface DataSource {
  createActivity(input: CreateActivityInput): Promise<{ activity: Activity; ownerToken: string }>
  updateActivity(input: UpdateActivityInput, ownerToken: string): Promise<Activity>
  deleteActivity(activityId: string, ownerToken: string): Promise<{ ok: boolean }>
  acceptTask(taskId: string, activityId: string, ownerToken: string): Promise<Task>
  getActivity(activityId: string, ownerToken: string): Promise<ActivityBundle>
  upsertTask(input: TaskDraftInput, ownerToken: string): Promise<Task>
  deleteTask(taskId: string, ownerToken: string): Promise<{ ok: boolean }>
  getTaskByToken(taskToken: string): Promise<TaskDetail>
  submitField(input: SubmitFieldInput): Promise<Submission>
  importActivity(input: ImportActivityInput): Promise<{ activityId: string }>
  listMyActivities(): Promise<ActivitySummary[]>
}
