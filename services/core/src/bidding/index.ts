import { pool } from './db.ts'

export { openAuction } from './openAuction.ts'
export { createBiddingRouter } from './routes.ts'

export const checkBiddingDb = () => pool.query('SELECT 1')
