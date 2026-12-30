import { AppError } from '@bidstorm/shared/errors'
import type { z } from 'zod'

export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input)
  if (result.success) return result.data
  const message = result.error.issues.map((i) => [i.path.join('.'), i.message].filter(Boolean).join(': ')).join('; ')
  throw new AppError('VALIDATION_FAILED', message)
}
