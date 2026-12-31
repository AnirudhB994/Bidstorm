import { listingAttributesSchema, type CreateListingInput } from '@bidstorm/shared/schemas'
import type { Category, Listing } from '@bidstorm/shared/types'
import { z } from 'zod'
import { Prisma, type PrismaClient } from '../generated/prisma/client.ts'
import { parseInput } from '../parseInput.ts'

export type ListingSearch = {
  q?: string
  category?: Category
  sellerId?: string
  status?: Listing['status']
  cursor?: string
  limit: number
}

export interface ListingRepository {
  create(input: CreateListingInput & { sellerId: string }): Promise<Listing>
  findById(id: string): Promise<Listing | null>
  /** Returns null if the listing is not a draft. */
  updateDraft(id: string, patch: CreateListingInput): Promise<Listing | null>
  search(search: ListingSearch): Promise<{ items: Listing[]; nextCursor: string | null }>
  markLive(id: string, endsAt: string): Promise<void>
}

const withSeller = { seller: { select: { name: true } } } as const
type ListingRow = Prisma.ListingGetPayload<{ include: typeof withSeller }>

export function createListingRepository(db: PrismaClient): ListingRepository {
  return {
    async create(input) {
      return toListing(await db.listing.create({ data: input, include: withSeller }))
    },

    async findById(id) {
      const row = await db.listing.findUnique({ where: { id }, include: withSeller })
      return row && toListing(row)
    },

    async updateDraft(id, patch) {
      // The status is part of the update, so an edit can't slip in after publishing
      const [row] = await db.listing.updateManyAndReturn({
        where: { id, status: 'draft' },
        data: patch,
        include: withSeller,
      })
      return row ? toListing(row) : null
    },

    async search({ q, category, sellerId, status, cursor, limit }) {
      const conditions = [Prisma.sql`TRUE`]
      // The same expression as the listings_search index
      if (q) {
        conditions.push(
          Prisma.sql`to_tsvector('simple', title || ' ' || description) @@ plainto_tsquery('simple', ${q})`,
        )
      }
      if (category) conditions.push(Prisma.sql`category = ${category}::"Category"`)
      if (sellerId) conditions.push(Prisma.sql`seller_id = ${sellerId}::uuid`)
      if (status) conditions.push(Prisma.sql`status = ${status}::"ListingStatus"`)
      if (cursor) {
        const [createdAt, id] = parseInput(cursorSchema, cursor)
        conditions.push(Prisma.sql`(created_at, id) < (${createdAt}::timestamptz, ${id}::uuid)`)
      }

      // One extra row tells whether there is another page
      const found = await db.$queryRaw<{ id: string }[]>`
        SELECT id FROM listings WHERE ${Prisma.join(conditions, ' AND ')}
        ORDER BY created_at DESC, id DESC LIMIT ${limit + 1}`
      const rows = await db.listing.findMany({
        where: { id: { in: found.slice(0, limit).map((row) => row.id) } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: withSeller,
      })
      const items = rows.map(toListing)
      const last = items.at(-1)
      return { items, nextCursor: found.length > limit && last ? encodeCursor(last) : null }
    },

    async markLive(id, endsAt) {
      await db.listing.updateMany({ where: { id, status: 'draft' }, data: { status: 'live', endsAt } })
    },
  }
}

const encodeCursor = ({ createdAt, id }: Listing) => Buffer.from(`${createdAt}_${id}`).toString('base64url')

const cursorSchema = z
  .string()
  .transform((cursor) => Buffer.from(cursor, 'base64url').toString().split('_'))
  .pipe(z.tuple([z.iso.datetime(), z.uuid()], 'Invalid cursor'))

function toListing({ seller, attributes, endsAt, createdAt, ...row }: ListingRow): Listing {
  return {
    ...row,
    sellerName: seller.name,
    attributes: listingAttributesSchema.parse(attributes),
    endsAt: endsAt?.toISOString() ?? null,
    createdAt: createdAt.toISOString(),
  }
}
