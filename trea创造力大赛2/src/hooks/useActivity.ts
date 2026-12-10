import { useQuery } from '@tanstack/react-query'
import { getActivity } from '@/lib/rpc'
import { ownerToken } from '@/lib/tokens'

export function useActivity(activityId: string | undefined) {
  const token = ownerToken.get()

  const query = useQuery({
    queryKey: ['activity', activityId],
    queryFn: () => getActivity(activityId as string, token as string),
    enabled: Boolean(activityId && token),
  })

  return {
    ...query,
    // 无 token 时不请求，页面展示「链接已失效」而非空白
    idle: !activityId || !token,
  }
}
