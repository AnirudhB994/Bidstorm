import { randomUUID } from 'node:crypto'
import request, { type Response } from 'supertest'
import { expect, test } from 'vitest'
import { db, redis } from '../../test/deps.ts'
import { createApp } from '../app.ts'
import { signAccessToken } from '../auth/tokens.ts'
import { openAuction } from '../bidding/index.ts'
import { createListingRepository } from './listingRepository.ts'
import { createListingService } from './service.ts'

const app = createApp({ db, redis, readyChecks: {} })
const listings = createListingRepository(db)

const phone = {
  title: 'Pixel 9',
  description: 'Boxed, one owner',
  category: 'phones',
  attributes: { brand: 'Google', storageGb: 256 },
  startPrice: 10_000,
  minIncrement: 100,
  durationMinutes: 60,
} as const

async function newUser(name = 'Asha') {
  const user = await db.user.create({ data: { email: `${randomUUID()}@example.com`, name, passwordHash: 'x' } })
  return { id: user.id, token: signAccessToken({ sub: user.id, name }) }
}
type User = Awaited<ReturnType<typeof newUser>>

function call(method: 'get' | 'post' | 'patch', path: string, user?: User, body?: object) {
  const req = request(app)[method](`/api/v1/listings${path}`)
  if (user) req.set('Authorization', `Bearer ${user.token}`)
  return req.send(body)
}

async function createDraft(seller: User, change = {}) {
  const res = await call('post', '', seller, { ...phone, ...change }).expect(201)
  return res.body.listing
}

async function createLive(seller: User, change = {}) {
  const { id } = await createDraft(seller, change)
  const res = await call('post', `/${id}/publish`, seller).expect(200)
  return res.body.listing
}

test('creating a listing returns a draft with the seller name', async () => {
  const seller = await newUser('Ravi')
  expect(await createDraft(seller)).toEqual({
    ...phone,
    id: expect.any(String),
    sellerId: seller.id,
    sellerName: 'Ravi',
    status: 'draft',
    endsAt: null,
    createdAt: expect.any(String),
  })
})

test('creating needs a login and valid input', async () => {
  await call('post', '', undefined, phone).expect(401)
  const res = await call('post', '', await newUser(), { ...phone, attributes: { brand: 'Google' } }).expect(400)
  expect(res.body.error).toMatchObject({ code: 'VALIDATION_FAILED', message: expect.stringContaining('storageGb') })
})

test('the seller comes from the token, not the body', async () => {
  const seller = await newUser()
  expect(await createDraft(seller, { sellerId: randomUUID(), status: 'live' })).toMatchObject({
    sellerId: seller.id,
    status: 'draft',
  })
})

test('only the owner can see a draft, and everyone can see a live listing', async () => {
  const [seller, other] = [await newUser(), await newUser()]
  const { id } = await createDraft(seller)
  await call('get', `/${id}`, seller).expect(200)
  expect((await call('get', `/${id}`, other).expect(404)).body.error.code).toBe('LISTING_NOT_FOUND')
  await call('get', `/${id}`).expect(404)

  await call('post', `/${id}/publish`, seller).expect(200)
  await call('get', `/${id}`).expect(200)
})

test('an unknown ID returns LISTING_NOT_FOUND, and a malformed one VALIDATION_FAILED', async () => {
  const user = await newUser()
  for (const res of [
    await call('get', `/${randomUUID()}`),
    await call('patch', `/${randomUUID()}`, user, { title: 'x' }),
    await call('post', `/${randomUUID()}/publish`, user),
  ]) {
    expect(res.body.error.code).toBe('LISTING_NOT_FOUND')
  }
  expect((await call('get', '/nope').expect(400)).body.error.code).toBe('VALIDATION_FAILED')
})

test('the owner can edit part of a draft', async () => {
  const seller = await newUser()
  const draft = await createDraft(seller)
  const res = await call('patch', `/${draft.id}`, seller, { title: 'Pixel 9 Pro' }).expect(200)
  expect(res.body.listing).toEqual({ ...draft, title: 'Pixel 9 Pro' })
  expect(await listings.findById(draft.id)).toEqual(res.body.listing)
})

test('changing the category needs the attributes of the new one', async () => {
  const seller = await newUser()
  const { id } = await createDraft(seller)
  await call('patch', `/${id}`, seller, { category: 'art' }).expect(400)
  const res = await call('patch', `/${id}`, seller, { category: 'art', attributes: { artist: 'Asha' } }).expect(200)
  expect(res.body.listing).toMatchObject({ category: 'art', attributes: { artist: 'Asha' } })
})

test("editing or publishing someone else's listing returns FORBIDDEN", async () => {
  const [seller, other] = [await newUser(), await newUser()]
  const { id } = await createDraft(seller)
  for (const res of [
    await call('patch', `/${id}`, other, { title: 'Mine now' }).expect(403),
    await call('post', `/${id}/publish`, other).expect(403),
  ]) {
    expect(res.body.error.code).toBe('FORBIDDEN')
  }
  expect(await listings.findById(id)).toMatchObject({ title: 'Pixel 9', status: 'draft' })
})

test('editing a live listing returns LISTING_NOT_DRAFT', async () => {
  const seller = await newUser()
  const { id } = await createLive(seller)
  const res = await call('patch', `/${id}`, seller, { startPrice: 1 }).expect(409)
  expect(res.body.error.code).toBe('LISTING_NOT_DRAFT')
  expect(await listings.updateDraft(id, { ...phone, startPrice: 1 })).toBeNull()
  expect(await listings.findById(id)).toMatchObject({ startPrice: 10_000 })
})

test('publishing starts the auction, and publishing again changes nothing', async () => {
  const seller = await newUser()
  const draft = await createDraft(seller)
  const res = await call('post', `/${draft.id}/publish`, seller).expect(200)
  expect(res.body.listing).toEqual({ ...draft, status: 'live', endsAt: expect.any(String) })

  const again = await call('post', `/${draft.id}/publish`, seller).expect(409)
  expect(again.body.error.code).toBe('LISTING_NOT_DRAFT')
  expect(await listings.findById(draft.id)).toEqual(res.body.listing)

  // openAuction() returns the stored auction, so this reads its real end time
  const auction = await openAuction({ ...phone, auctionId: draft.id, sellerId: seller.id })
  expect(auction.endsAt).toBe(res.body.listing.endsAt)
})

test('if saving the live status fails, the listing stays a draft and publishing again fixes it', async () => {
  const seller = await newUser()
  const { id } = await createDraft(seller)
  const broken = createListingService({ ...listings, markLive: () => Promise.reject(new Error('core_db is down')) })
  await expect(broken.publish(id, seller.id)).rejects.toThrow('core_db is down')
  expect(await listings.findById(id)).toMatchObject({ status: 'draft', endsAt: null })
  const { endsAt } = await openAuction({ ...phone, auctionId: id, sellerId: seller.id })

  const res = await call('post', `/${id}/publish`, seller).expect(200)
  expect(res.body.listing).toMatchObject({ status: 'live', endsAt })
})

test('a price edited after a half-failed publish goes back to the price of the open auction', async () => {
  const seller = await newUser()
  const { id } = await createDraft(seller)
  const broken = createListingService({ ...listings, markLive: () => Promise.reject(new Error('core_db is down')) })
  await expect(broken.publish(id, seller.id)).rejects.toThrow('core_db is down')
  await call('patch', `/${id}`, seller, { title: 'Better title', startPrice: 1, minIncrement: 1 }).expect(200)

  const res = await call('post', `/${id}/publish`, seller).expect(200)
  expect(res.body.listing).toMatchObject({ title: 'Better title', startPrice: 10_000, minIncrement: 100, status: 'live' })
  expect(await listings.findById(id)).toEqual(res.body.listing)
})

test('search finds a live listing by a whole word of its title or description', async () => {
  const seller = await newUser()
  const [inTitle, inDescription] = [`w${randomUUID().slice(0, 8)}`, `w${randomUUID().slice(0, 8)}`]
  const change = { title: `The ${inTitle} phone`, description: `Has a ${inDescription} case` }
  const { id } = await createLive(seller, change)
  await createDraft(seller, change)

  for (const q of [inTitle, inTitle.toUpperCase(), `the ${inTitle}`, inDescription]) {
    const res = await call('get', `?q=${encodeURIComponent(q)}`).expect(200)
    expect(res.body.items.map((l: { id: string }) => l.id)).toEqual([id])
  }
  expect((await call('get', `?q=${inTitle}zzz`).expect(200)).body).toEqual({ items: [], nextCursor: null })
  await call('get', `?q=${encodeURIComponent("it's & (odd | !")}`).expect(200)
})

test('search filters by category', async () => {
  const word = `w${randomUUID().slice(0, 8)}`
  const seller = await newUser()
  await createLive(seller, { title: word })
  const art = await createLive(seller, { title: word, category: 'art', attributes: { artist: 'Asha' } })
  expect((await call('get', `?q=${word}&category=art`).expect(200)).body.items).toEqual([art])
})

test('seller=me lists your own drafts and live listings, and needs a login', async () => {
  const [seller, other] = [await newUser(), await newUser()]
  const draft = await createDraft(seller)
  const live = await createLive(seller)
  await createDraft(other)
  expect((await call('get', '?seller=me', seller).expect(200)).body.items).toEqual([live, draft])
  expect((await call('get', '?seller=me&status=draft', seller).expect(200)).body.items).toEqual([draft])
  await call('get', '?seller=me').expect(401)
  await call('get', '?status=draft', seller).expect(400)
})

test('25 listings page as 10, 10 and 5 without repeats, newest first, even at the same instant', async () => {
  const seller = await newUser()
  const createdAt = new Date()
  await db.listing.createMany({
    data: Array.from({ length: 25 }, (_, i) => ({
      ...phone,
      sellerId: seller.id,
      createdAt: new Date(createdAt.getTime() - Math.floor(i / 5)), // groups of 5 share a time
    })),
  })

  const pages: { id: string; createdAt: string }[][] = []
  let cursor: string | null = ''
  while (cursor !== null) {
    const res: Response = await call('get', `?seller=me&limit=10${cursor && `&cursor=${cursor}`}`, seller).expect(200)
    pages.push(res.body.items)
    cursor = res.body.nextCursor
  }
  const all = pages.flat()
  expect(pages.map((p) => p.length)).toEqual([10, 10, 5])
  expect(new Set(all.map((l) => l.id)).size).toBe(25)
  expect(all).toEqual(all.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)))
})

test('a broken cursor returns VALIDATION_FAILED', async () => {
  expect((await call('get', '?cursor=nope').expect(400)).body.error.code).toBe('VALIDATION_FAILED')
})
