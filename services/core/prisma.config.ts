import { existsSync } from 'node:fs'
import { defineConfig } from 'prisma/config'

const envFile = new URL('../../.env', import.meta.url)
if (existsSync(envFile)) process.loadEnvFile(envFile) // keeps variables that are already set

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Optional here, because generating the client needs no database
  datasource: { url: process.env.CORE_DATABASE_URL },
})
