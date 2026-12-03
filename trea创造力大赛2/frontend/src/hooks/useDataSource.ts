import { createContext, createElement, useContext, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { DataSource } from '@/lib/dataSource'
import { localDataSource } from '@/lib/localDataSource'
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
} from '@/lib/dataTypes'

const OWNER_KEY_PREFIX = 'paihuo:owner:'

const DataContext = createContext<DataSource>(localDataSource)

interface DataSourceProviderProps {
  children: ReactNode
  source?: DataSource
}

/** 页面只从 context 取数据源；换真后端时只替换这里的默认实现 */
export function DataSourceProvider({ children, source = localDataSource }: DataSourceProviderProps) {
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
}

function invalidateActivities(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: keys.activities })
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

export function useActivityBundle(activityId: string | undefined) {
  const source = useDataSource()
  return useQuery<ActivityBundle>({
    queryKey: keys.activity(activityId ?? ''),
    queryFn: () => {
      if (!activityId) throw new Error('缺少活动编号')
      return source.getActivity(activityId, readOwnerToken(activityId))
    },
    enabled: Boolean(activityId),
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
    onSuccess: (_task, input) => invalidateActivity(queryClient, input.activityId),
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
