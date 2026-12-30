import { z } from 'zod'
import type { AccessTokenClaims } from './types.ts'

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address').max(254, 'Use a shorter email address'))

export const registerSchema = z.object({
  email,
  password: z.string().min(8, 'Use at least 8 characters').max(128, 'Use at most 128 characters'),
  name: z.string().trim().min(1, 'Enter your name').max(50, 'Use at most 50 characters'),
})
export type RegisterInput = z.infer<typeof registerSchema>

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(128, 'Use at most 128 characters'),
})
export type LoginInput = z.infer<typeof loginSchema>

export const accessTokenClaimsSchema = z.object({
  sub: z.uuid(),
  name: z.string(),
}) satisfies z.ZodType<AccessTokenClaims>

export const jwtSecretSchema = z.string().min(32)
