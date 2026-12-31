import { logger } from '@bidstorm/shared/logger'
import { PrismaPg } from '@prisma/adapter-pg'
import { Redis } from 'ioredis'
import pg from 'pg'
import { createApp } from './app.ts'
import { checkBiddingDb } from './bidding/index.ts'
import { parseEnv, type Env } from './env.ts'
import { PrismaClient } from './generated/prisma/client.ts'

let env: Env
try {
  env = parseEnv(process.env)
} catch (err) {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
}

const coreDb = new pg.Pool({ connectionString: env.CORE_DATABASE_URL, connectionTimeoutMillis: 2000 })
const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1 }) // fail fast when Redis is down

// Without these listeners, a dropped connection would crash the process
coreDb.on('error', (err) => logger.error({ err }, 'PostgreSQL connection error'))
redis.on('error', (err) => logger.error({ err }, 'Redis connection error'))

const app = createApp({
  db: new PrismaClient({ adapter: new PrismaPg(coreDb) }),
  redis,
  readyChecks: {
    core_db: () => coreDb.query('SELECT 1'),
    bidding_db: checkBiddingDb,
    redis: () => redis.ping(),
  },
})

app.listen(env.PORT, (err) => {
  if (err) throw err
  logger.info(`Core listening on http://localhost:${env.PORT}`)
})
