import { execSync } from 'node:child_process'
import { PostgreSqlContainer } from '@testcontainers/postgresql'
import { GenericContainer } from 'testcontainers'
import type { TestProject } from 'vitest/node'

declare module 'vitest' {
  interface ProvidedContext {
    coreDatabaseUrl: string
    redisUrl: string
  }
}

// Starts a throwaway PostgreSQL and Redis once for the whole test run
export default async function setup(project: TestProject) {
  const [postgres, redis] = await Promise.all([
    new PostgreSqlContainer('postgres:18').withDatabase('core_db').start(),
    new GenericContainer('redis:8').withExposedPorts(6379).start(),
  ])
  const coreDatabaseUrl = postgres.getConnectionUri()
  execSync('pnpm db:migrate', { env: { ...process.env, CORE_DATABASE_URL: coreDatabaseUrl } })

  project.provide('coreDatabaseUrl', coreDatabaseUrl)
  project.provide('redisUrl', `redis://${redis.getHost()}:${redis.getMappedPort(6379)}`)

  return () => Promise.all([postgres.stop(), redis.stop()])
}
