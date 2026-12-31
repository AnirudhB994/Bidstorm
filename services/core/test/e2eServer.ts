import { randomBytes } from 'node:crypto'
import { startDatabases } from './databases.ts'

// The real server on throwaway databases, for the browser tests in apps/web/e2e.
// Testcontainers removes the containers when this process ends
const { coreDatabaseUrl, biddingDatabaseUrl, redisUrl } = await startDatabases()
Object.assign(process.env, {
  NODE_ENV: 'test',
  PORT: '4001',
  WEB_ORIGIN: 'http://localhost:5173',
  CORE_DATABASE_URL: coreDatabaseUrl,
  BIDDING_DATABASE_URL: biddingDatabaseUrl,
  REDIS_URL: redisUrl,
  JWT_SECRET: randomBytes(32).toString('hex'),
  ANTI_SNIPE_SECONDS: '30',
})
// Imported last, because the server reads these variables as it loads
await import('../src/server.ts')
