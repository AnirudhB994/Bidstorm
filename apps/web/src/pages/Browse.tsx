import { categorySchema } from '@bidstorm/shared/schemas'
import type { Listing } from '@bidstorm/shared/types'
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { useEffect, useRef, type SubmitEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { request } from '../api.ts'
import { useAuth } from '../AuthProvider.tsx'
import { Button } from '../components/Button.tsx'
import { CategoryPicture } from '../components/CategoryPicture.tsx'
import { Field, SelectField } from '../components/Field.tsx'
import { FormError } from '../components/FormError.tsx'
import { categories, categoryName, listingPageSchema, statusText } from '../listings.ts'
import { formatPaise } from '../money.ts'

export function Browse() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const category = categorySchema.safeParse(params.get('category')).data ?? ''
  const mine = params.get('seller') === 'me'

  // Links and the Back button change the address without touching the search box
  const searchBox = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (searchBox.current) searchBox.current.value = q
  }, [q])

  const search = useInfiniteQuery({
    queryKey: ['listings', { q, category, mine }],
    queryFn: ({ pageParam }) => {
      const filters = { q, category, seller: mine ? 'me' : '', cursor: pageParam, limit: '12' }
      const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value))
      return request(`/listings?${query}`, { schema: listingPageSchema })
    },
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
    placeholderData: keepPreviousData,
    enabled: !mine || user !== null,
  })
  const items = search.data?.pages.flatMap((page) => page.items) ?? []

  function applyFilters(form: HTMLFormElement) {
    const next = new URLSearchParams(mine ? { seller: 'me' } : {})
    for (const [name, value] of new FormData(form)) if (String(value).trim()) next.set(name, String(value).trim())
    setParams(next)
  }
  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    applyFilters(event.currentTarget)
  }

  if (mine && !user) return <Navigate to="/login" replace state={{ from: '/?seller=me' }} />

  return (
    <>
      <h1 className="display text-4xl">{mine ? 'My listings' : 'Up for auction'}</h1>

      <form role="search" onSubmit={onSubmit} className="mt-8 flex flex-wrap items-end gap-4">
        <div className="grow basis-64">
          <Field label="Search" name="q" type="search" maxLength={100} defaultValue={q} ref={searchBox} />
        </div>
        <div className="basis-44">
          <SelectField
            label="Category"
            name="category"
            value={category}
            onChange={(event) => event.target.form && applyFilters(event.target.form)}
          >
            <option value="">All categories</option>
            {categories.map((name) => (
              <option key={name} value={name}>
                {categoryName[name]}
              </option>
            ))}
          </SelectField>
        </div>
        <Button type="submit">Search</Button>
      </form>

      <div className="mt-10 grid gap-8">
        <FormError message={search.error?.message} />
        {search.isPending && <p className="text-slate">Loading listings…</p>}
        {search.isSuccess && items.length === 0 && <Empty filtered={Boolean(q || category)} mine={mine} />}
        <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((listing) => (
            <li key={listing.id}>
              <Card listing={listing} />
            </li>
          ))}
        </ul>
        {(search.hasNextPage || search.isError) && (
          <div className="justify-self-center">
            <Button
              onClick={() => void (search.data ? search.fetchNextPage() : search.refetch())}
              disabled={search.isFetching}
            >
              {search.isFetching ? 'Loading…' : search.isError ? 'Try again' : 'Show more'}
            </Button>
          </div>
        )}
      </div>
    </>
  )
}

function Card({ listing }: { listing: Listing }) {
  return (
    <Link to={`/listings/${listing.id}`} className="group block rounded-lg">
      <div className="overflow-hidden rounded-lg">
        <CategoryPicture category={listing.category} />
      </div>
      <h2 className="mt-3 line-clamp-2 text-lg font-semibold wrap-anywhere underline-offset-4 group-hover:underline">
        {listing.title}
      </h2>
      <p className="display mt-1 text-xl">
        <span className="font-sans text-base font-normal tracking-normal text-slate">Starts at </span>
        {formatPaise(listing.startPrice)}
      </p>
      <p className="mt-1 text-sm text-slate">{statusText(listing)}</p>
    </Link>
  )
}

function Empty({ filtered, mine }: { filtered: boolean; mine: boolean }) {
  if (filtered) return <p className="text-slate">No listings match. Search uses whole words, so try a different one.</p>
  return (
    <p className="text-slate">
      {mine ? "You haven't listed anything yet." : 'Nothing is up for auction yet.'}{' '}
      <Link to="/sell" className="font-semibold text-petrol underline underline-offset-4">
        List an item
      </Link>
    </p>
  )
}
