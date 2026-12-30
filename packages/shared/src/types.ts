export type AccessTokenClaims = { sub: string; name: string } // sub = user id

export type Category = 'phones' | 'art' | 'books' | 'other'

// All money is whole paise
export type Listing = {
  id: string
  sellerId: string
  sellerName: string
  title: string
  description: string
  category: Category
  attributes: Record<string, string | number>
  startPrice: number
  minIncrement: number
  durationMinutes: number
  status: 'draft' | 'live' | 'closed'
  endsAt: string | null
  createdAt: string
}

export type AuctionSnapshot = {
  auctionId: string
  status: 'live' | 'closed'
  startPrice: number
  minIncrement: number
  currentPrice: number | null
  nextMinimumBid: number
  bidCount: number
  highestBidderId: string | null
  highestBidderName: string | null
  endsAt: string
  serverNow: string
}

export type Bid = {
  id: string
  auctionId: string
  bidderId: string
  bidderName: string
  amount: number
  createdAt: string
}
