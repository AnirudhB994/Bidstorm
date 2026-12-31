import { logger } from '@bidstorm/shared/logger'
import pg from 'pg'

// parseEnv() checks the variable at startup, and the pool connects only on its first query
export const pool = new pg.Pool({
  connectionString: process.env.BIDDING_DATABASE_URL,
  connectionTimeoutMillis: 2000,
})

// Without this listener, a dropped connection would crash the process
pool.on('error', (err) => logger.error({ err }, 'bidding_db connection error'))
