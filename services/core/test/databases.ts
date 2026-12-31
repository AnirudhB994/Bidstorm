import { execSync } from 'node:child_process'
import { PostgreSqlContainer } from '@testcontainers/postgresql'
import { GenericContainer } from 'testcontainers'

/** Starts a throwaway PostgreSQL and Redis, with both databases migrated. */
export async function startDatabases() {
  const [postgres, redis] = await Promise.all([
    new PostgreSqlContainer('postgres:18').withDatabase('core_db').start(),
    new GenericContainer('redis:8').withExposedPorts(6379).start(),
  ])
  const coreDatabaseUrl = postgres.getConnectionUri()
  await postgres.exec(['createdb', '-U', postgres.getUsername(), 'bidding_db'])
  const biddingDatabaseUrl = coreDatabaseUrl.replace(/core_db$/, 'bidding_db')
  execSync('pnpm db:migrate', {
    env: { ...process.env, CORE_DATABASE_URL: coreDatabaseUrl, BIDDING_DATABASE_URL: biddingDatabaseUrl },
  })
  return {
    coreDatabaseUrl,
    biddingDatabaseUrl,
    redisUrl: `redis://${redis.getHost()}:${redis.getMappedPort(6379)}`,
    stop: () => Promise.all([postgres.stop(), redis.stop()]),
  }
}
