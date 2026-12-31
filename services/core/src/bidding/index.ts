import { pool } from './db.ts'

export { openAuction } from './openAuction.ts'

export const checkBiddingDb = () => pool.query('SELECT 1')
