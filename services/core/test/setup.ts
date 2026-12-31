import { inject } from 'vitest'

// The bidding pool reads this when it is first imported
process.env.BIDDING_DATABASE_URL = inject('biddingDatabaseUrl')
