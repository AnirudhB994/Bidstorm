import { jwtSecretSchema } from '@bidstorm/shared/schemas'
import { z } from 'zod'

const postgresUrl = z.url({ protocol: /^postgres(ql)?$/ })

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  PORT: z.coerce.number().int().min(1).max(65535),
  WEB_ORIGIN: z.url({ protocol: /^https?$/ }),
  CORE_DATABASE_URL: postgresUrl,
  BIDDING_DATABASE_URL: postgresUrl,
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  JWT_SECRET: jwtSecretSchema,
  ANTI_SNIPE_SECONDS: z.coerce.number().int().positive(),
})
export type Env = z.infer<typeof envSchema>

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source)
  if (!result.success) {
    throw new Error(`Invalid environment variables (see .env.example):\n${z.prettifyError(result.error)}`)
  }
  return result.data
}
