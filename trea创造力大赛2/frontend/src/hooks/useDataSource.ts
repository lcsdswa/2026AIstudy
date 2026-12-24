import { createContext, createElement, useContext, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { DataSource } from '@/lib/dataSource'
import { localDataSource } from '@/lib/localDataSource'
import { isSupabaseEnabled, supabaseDataSource } from '@/lib/supabaseDataSource'
import type {
  Activity,
  ActivityBundle,
  ActivitySummary,
  AddTaskAttachmentInput,
  AiChatMessage,
  AiChatReply,
  AppMessage,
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
} from '@/lib/dataTypes'
import { readSessionToken } from '@/lib/session'

const OWNER_KEY_PREFIX = 'paihuo:owner:'

/** 配置了 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 时走后端，否则保持本地演示 */
const defaultSource: DataSource = isSupabaseEnabled ? supabaseDataSource : localDataSource

const DataContext = createContext<DataSource>(defaultSource)

interface DataSourceProviderProps {
  children: ReactNode
  source?: DataSource
}

/** 页面只从 context 取数据源；换真后端时只替换这里的默认实现 */
export function DataSourceProvider({ children, source = defaultSource }: DataSourceProviderProps) {
  return createElement(DataContext.Provider, { value: source }, children)
}

export function useDataSource(): DataSource {
  return useContext(DataContext)
}

export function readOwnerToken(activityId: string): string {
  try {
    return window.localStorage.getItem(`${OWNER_KEY_PREFIX}${activityId}`) ?? ''
  } catch {
    return ''
  }
}

export function saveOwnerToken(activityId: string, token: string): void {
  try {
    window.localStorage.setItem(`${OWNER_KEY_PREFIX}${activityId}`, token)
  } catch {
    // 静默失败：本机存储不可用时，本地数据源仍允许空 token 访问
  }
}

const keys = {
  activities: ['paihuo', 'activities'] as const,
  activity: (activityId: string) => ['paihuo', 'activity', activityId] as const,
  task: (taskToken: string) => ['paihuo', 'task', taskToken] as const,
  myTask: (taskId: string) => ['paihuo', 'my-task', taskId] as const,
  myTasks: ['paihuo', 'my-tasks'] as const,
  messages: ['paihuo', 'messages'] as const,
  ownerMessages: ['paihuo', 'owner-messages'] as const,
}

function invalidateActivities(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: keys.activities })
  void queryClient.invalidateQueries({ queryKey: keys.messages })
  void queryClient.invalidateQueries({ queryKey: keys.ownerMessages })
}

function invalidateMyWork(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: keys.myTasks })
  void queryClient.invalidateQueries({ queryKey: ['paihuo', 'my-task'] })
  void queryClient.invalidateQueries({ queryKey: keys.messages })
}

function invalidateActivity(queryClient: QueryClient, activityId: string): void {
  void queryClient.invalidateQueries({ queryKey: keys.activity(activityId) })
  invalidateActivities(queryClient)
}

function invalidateAllBundles(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: ['paihuo', 'activity'] })
  invalidateActivities(queryClient)
}

export function useActivities() {
  const source = useDataSource()
  return useQuery<ActivitySummary[]>({
    queryKey: keys.activities,
    queryFn: () => source.listMyActivities(),
  })
}

export function useOwnerMessages() {
  const source = useDataSource()
  return useQuery<OwnerMessage[]>({
    queryKey: keys.ownerMessages,
    queryFn: () => source.listOwnerMessages(),
    refetchInterval: 5000,
  })
}

/** 当前账号收到的消息：负责人收到上传提醒，参与者收到退回/通过通知 */
export function useMessages() {
  const source = useDataSource()
  return useQuery<AppMessage[]>({
    queryKey: keys.messages,
    queryFn: () => source.listMessages(),
    enabled: readSessionToken() !== '',
    refetchInterval: 5000,
  })
}

export function useMarkMessagesRead() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<{ ok: boolean }, Error, string[] | undefined>({
    mutationFn: (ids) => source.markMessagesRead(ids),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.messages })
    },
  })
}

/** AI 小助手：后端自动附带当前用户的任务上下文 */
export function useAiChat() {
  const source = useDataSource()
  return useMutation<AiChatReply, Error, { message: string; history: AiChatMessage[] }>({
    mutationFn: (input) => source.aiChat(input.message, input.history),
  })
}

/** 参与者：分配到自己名下的分工 */
export function useMyTasks() {
  const source = useDataSource()
  return useQuery<MyTask[]>({
    queryKey: keys.myTasks,
    queryFn: () => source.listMyTasks(),
    enabled: readSessionToken() !== '',
    refetchInterval: 5000,
  })
}

export function useMyTaskDetail(taskId: string | undefined) {
  const source = useDataSource()
  return useQuery<TaskDetail>({
    queryKey: keys.myTask(taskId ?? ''),
    queryFn: () => {
      if (!taskId) throw new Error('缺少分工编号')
      return source.getMyTask(taskId)
    },
    enabled: Boolean(taskId) && readSessionToken() !== '',
    retry: 0,
    refetchInterval: 5000,
  })
}

export function useSubmitMyField() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<
    Submission,
    Error,
    { taskId: string; fieldId: string; valueText: string | null; fileUrl: string | null }
  >({
    mutationFn: (input) =>
      source.submitMyField(input.taskId, input.fieldId, input.valueText, input.fileUrl),
    onSuccess: (_submission, input) => {
      void queryClient.invalidateQueries({ queryKey: keys.myTask(input.taskId) })
      invalidateMyWork(queryClient)
    },
  })
}

export function useAddMyTaskAttachment() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<
    TaskAttachment,
    Error,
    { taskId: string; name: string; mime: string; size: number; dataUrl: string }
  >({
    mutationFn: (input) =>
      source.addMyTaskAttachment(input.taskId, {
        name: input.name,
        mime: input.mime,
        size: input.size,
        dataUrl: input.dataUrl,
      }),
    onSuccess: (_attachment, input) => {
      void queryClient.invalidateQueries({ queryKey: keys.myTask(input.taskId) })
      invalidateMyWork(queryClient)
    },
  })
}

export function useRemoveMyTaskAttachment() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<{ ok: boolean }, Error, { taskId: string; attachmentId: string }>({
    mutationFn: (input) => source.removeMyTaskAttachment(input.taskId, input.attachmentId),
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({ queryKey: keys.myTask(input.taskId) })
      invalidateMyWork(queryClient)
    },
  })
}

export function useUpdateMyTaskNote() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<{ submitNote: string | null }, Error, { taskId: string; note: string }>({
    mutationFn: (input) => source.updateMyTaskNote(input.taskId, input.note),
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({ queryKey: keys.myTask(input.taskId) })
      invalidateMyWork(queryClient)
    },
  })
}

export function useActivityBundle(activityId: string | undefined, options?: { poll?: boolean }) {
  const source = useDataSource()
  return useQuery<ActivityBundle>({
    queryKey: keys.activity(activityId ?? ''),
    queryFn: () => {
      if (!activityId) throw new Error('缺少活动编号')
      return source.getActivity(activityId, readOwnerToken(activityId))
    },
    enabled: Boolean(activityId),
    refetchInterval: options?.poll === true ? 5000 : false,
  })
}

export function useTaskDetail(taskToken: string | undefined) {
  const source = useDataSource()
  return useQuery<TaskDetail>({
    queryKey: keys.task(taskToken ?? ''),
    queryFn: () => {
      if (!taskToken) throw new Error('缺少提交链接')
      return source.getTaskByToken(taskToken)
    },
    enabled: Boolean(taskToken),
    retry: 0,
    refetchInterval: 5000,
  })
}

export function useCreateActivity() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<{ activity: Activity; ownerToken: string }, Error, CreateActivityInput>({
    mutationFn: (input) => source.createActivity(input),
    onSuccess: () => invalidateActivities(queryClient),
  })
}

export function useUpdateActivity() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<Activity, Error, UpdateActivityInput>({
    mutationFn: (input) => source.updateActivity(input, readOwnerToken(input.activityId)),
    onSuccess: (_activity, input) => {
      invalidateActivities(queryClient)
      void queryClient.invalidateQueries({ queryKey: keys.activity(input.activityId) })
    },
  })
}

export function useAcceptTask() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<Task, Error, { taskId: string; activityId: string }>({
    mutationFn: (input) =>
      source.acceptTask(input.taskId, input.activityId, readOwnerToken(input.activityId)),
    onSuccess: (_task, input) => {
      invalidateActivity(queryClient, input.activityId)
      invalidateMyWork(queryClient)
    },
  })
}

export function useRejectTask() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<Task, Error, { taskId: string; activityId: string; note: string }>({
    mutationFn: (input) =>
      source.rejectTask(input.taskId, input.activityId, readOwnerToken(input.activityId), input.note),
    onSuccess: (_task, input) => {
      invalidateActivity(queryClient, input.activityId)
      invalidateMyWork(queryClient)
    },
  })
}

export function useIssueTaskToken() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<{ taskToken: string }, Error, { taskId: string; activityId: string }>({
    mutationFn: (input) =>
      source.issueTaskToken(input.taskId, input.activityId, readOwnerToken(input.activityId)),
    onSuccess: (_task, input) => invalidateActivity(queryClient, input.activityId),
  })
}

export function useAddTaskAttachment() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<TaskAttachment, Error, AddTaskAttachmentInput>({
    mutationFn: (input) => source.addTaskAttachment(input),
    onSuccess: (_attachment, input) => {
      void queryClient.invalidateQueries({ queryKey: keys.task(input.taskToken) })
      invalidateAllBundles(queryClient)
    },
  })
}

export function useRemoveTaskAttachment() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<{ ok: boolean }, Error, { taskToken: string; attachmentId: string }>({
    mutationFn: (input) => source.removeTaskAttachment(input.taskToken, input.attachmentId),
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({ queryKey: keys.task(input.taskToken) })
      invalidateAllBundles(queryClient)
    },
  })
}

export function useDeleteActivity() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<{ ok: boolean }, Error, string>({
    mutationFn: (activityId) => source.deleteActivity(activityId, readOwnerToken(activityId)),
    onSuccess: (_result, activityId) => {
      invalidateActivities(queryClient)
      queryClient.removeQueries({ queryKey: keys.activity(activityId) })
    },
  })
}

export function useUpsertTask() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<Task, Error, TaskDraftInput>({
    mutationFn: (input) => source.upsertTask(input, readOwnerToken(input.activityId)),
    onSuccess: (_task, input) => invalidateActivity(queryClient, input.activityId),
  })
}

export function useDeleteTask() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<{ ok: boolean }, Error, { taskId: string; activityId: string }>({
    mutationFn: ({ taskId, activityId }) => source.deleteTask(taskId, readOwnerToken(activityId)),
    onSuccess: (_result, variables) => invalidateActivity(queryClient, variables.activityId),
  })
}

export function useSubmitField() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<Submission, Error, SubmitFieldInput>({
    mutationFn: (input) => source.submitField(input),
    onSuccess: (_submission, input) => {
      void queryClient.invalidateQueries({ queryKey: keys.task(input.taskToken) })
      invalidateAllBundles(queryClient)
    },
  })
}

export function useImportActivity() {
  const source = useDataSource()
  const queryClient = useQueryClient()
  return useMutation<{ activityId: string }, Error, ImportActivityInput>({
    mutationFn: (input) => source.importActivity(input),
    onSuccess: () => invalidateActivities(queryClient),
  })
}
