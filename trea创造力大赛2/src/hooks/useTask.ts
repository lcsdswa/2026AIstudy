import { useQuery } from '@tanstack/react-query'
import { getTaskByToken } from '@/lib/rpc'

export function useTask(taskToken: string | undefined) {
  const query = useQuery({
    queryKey: ['task', taskToken],
    queryFn: () => getTaskByToken(taskToken as string),
    enabled: Boolean(taskToken),
    retry: 0,
  })

  return {
    ...query,
    idle: !taskToken,
  }
}
