import { useMutation } from '@tanstack/react-query'
import { saveDraft, submitField } from '@/lib/rpc'

export function useSubmit() {
  const draft = useMutation({
    mutationFn: saveDraft,
  })

  const submit = useMutation({
    mutationFn: submitField,
  })

  return { draft, submit }
}
