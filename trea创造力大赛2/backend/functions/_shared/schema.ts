import { z } from 'npm:zod@3'

export const briefSchema = z
  .object({
    kind: z.enum(['gala', 'contest', 'recruit', 'lecture', 'practice']),
    scale: z.string().min(1),
    days: z.number().int().positive().max(365),
    departments: z.array(z.string().min(1)).min(1),
    note: z.string().optional(),
  })
  .strict()

export const splitFieldSchema = z
  .object({
    label: z.string().min(1),
    type: z.enum(['text', 'longtext', 'file', 'link']),
    required: z.boolean(),
  })
  .strict()

export const splitTaskSchema = z
  .object({
    department: z.string().min(1),
    title: z.string().min(1),
    role: z.string().min(1),
    due_offset_days: z.number().int().min(0),
    fields: z.array(splitFieldSchema).min(1).max(3),
  })
  .strict()

export const splitResultSchema = z
  .object({
    tasks: z.array(splitTaskSchema),
  })
  .strict()

export type Brief = z.infer<typeof briefSchema>
export type SplitTask = z.infer<typeof splitTaskSchema>

export const NUDGE_TIMEOUT_MS = 8_000
