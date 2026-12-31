import type { Listing } from '@bidstorm/shared/types'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useParams } from 'react-router'
import { request } from '../api.ts'
import { useAuth } from '../AuthProvider.tsx'
import { Button } from '../components/Button.tsx'
import { CategoryPicture } from '../components/CategoryPicture.tsx'
import { FormError } from '../components/FormError.tsx'
import { categoryName, listingBodySchema, reloadIfPublished, statusText } from '../listings.ts'
import { formatPaise } from '../money.ts'
import { ListingForm } from './CreateListing.tsx'

export function ListingPage({ editing = false }: { editing?: boolean }) {
  const { user } = useAuth()
  const { id = '' } = useParams()
  const { data, error, isPending } = useQuery({
    queryKey: ['listing', id],
    queryFn: () => request(`/listings/${encodeURIComponent(id)}`, { schema: listingBodySchema }),
    retry: false,
  })

  if (isPending) return <p className="text-slate">Loading listing…</p>
  if (!data) {
    return (
      <>
        <h1 className="display text-4xl">This listing can't be shown</h1>
        <p className="mt-4 text-slate">
          {error.message}.{' '}
          <Link to="/" className="font-semibold text-petrol underline underline-offset-4">
            See what's up for auction
          </Link>
        </p>
      </>
    )
  }
  const { listing } = data
  const ownDraft = listing.status === 'draft' && listing.sellerId === user?.id
  if (!editing) return <Details listing={listing} ownDraft={ownDraft} />
  return ownDraft ? <ListingForm draft={listing} /> : <Navigate to={`/listings/${id}`} replace />
}

function Details({ listing, ownDraft }: { listing: Listing; ownDraft: boolean }) {
  return (
    <article className="grid gap-10 lg:grid-cols-2">
      <div className="self-start overflow-hidden rounded-lg">
        <CategoryPicture category={listing.category} />
      </div>
      <div>
        <h1 className="display text-4xl wrap-anywhere">{listing.title}</h1>
        <p className="mt-3 text-slate">Sold by {listing.sellerName}</p>
        <dl className="mt-8 grid grid-cols-[auto_1fr] gap-x-8 gap-y-3">
          <Row name="Starting price" value={formatPaise(listing.startPrice)} />
          <Row name="Minimum increase" value={formatPaise(listing.minIncrement)} />
          <Row name="Category" value={categoryName[listing.category]} />
          {Object.entries(listing.attributes).map(([key, value]) => (
            <Row key={key} name={attributeName[key] ?? key} value={key === 'storageGb' ? `${value} GB` : value} />
          ))}
          <Row name="Auction" value={statusText(listing)} />
        </dl>
        {ownDraft && <Publish id={listing.id} />}
        <p className="mt-8 whitespace-pre-line wrap-anywhere">{listing.description}</p>
      </div>
    </article>
  )
}

const attributeName: Record<string, string> = {
  brand: 'Brand',
  storageGb: 'Storage',
  artist: 'Artist',
  author: 'Author',
}

function Row({ name, value }: { name: string; value: string | number }) {
  return (
    <>
      <dt className="text-slate">{name}</dt>
      <dd className="font-medium wrap-anywhere">{value}</dd>
    </>
  )
}

function Publish({ id }: { id: string }) {
  const queryClient = useQueryClient()
  const publish = useMutation({
    mutationFn: () => request(`/listings/${id}/publish`, { method: 'POST', schema: listingBodySchema }),
    onSuccess: (body) => {
      queryClient.setQueryData(['listing', id], body)
      void queryClient.invalidateQueries({ queryKey: ['listings'] })
    },
    onError: (err) => reloadIfPublished(queryClient, id, err),
  })
  return (
    <div className="mt-8 grid justify-items-start gap-3">
      <FormError message={publish.error?.message} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button onClick={() => publish.mutate()} disabled={publish.isPending}>
          {publish.isPending ? 'Starting the auction…' : 'Publish and start the auction'}
        </Button>
        <Link to={`/listings/${id}/edit`} className="font-semibold text-petrol underline underline-offset-4">
          Edit
        </Link>
      </div>
      <p className="text-sm text-slate">You can't edit the listing after this.</p>
    </div>
  )
}
