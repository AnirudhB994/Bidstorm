import { categorySchema } from '@bidstorm/shared/schemas'
import type { Category, Listing } from '@bidstorm/shared/types'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { request } from '../api.ts'
import { Button } from '../components/Button.tsx'
import { CategoryPicture } from '../components/CategoryPicture.tsx'
import { Field, SelectField, TextAreaField } from '../components/Field.tsx'
import { FormError } from '../components/FormError.tsx'
import { listingFormSchema } from '../listingForm.ts'
import { categories, categoryName, listingBodySchema, reloadIfPublished } from '../listings.ts'
import { paiseToRupees } from '../money.ts'
import { useValidatedForm } from '../useValidatedForm.ts'

const durations = [
  [2, '2 minutes'],
  [10, '10 minutes'],
  [60, '1 hour'],
  [24 * 60, '1 day'],
  [3 * 24 * 60, '3 days'],
  [7 * 24 * 60, '7 days'],
] satisfies [number, string][]

export function CreateListing() {
  return <ListingForm />
}

/** Creates a listing, or edits `draft` when there is one. */
export function ListingForm({ draft }: { draft?: Listing }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [category, setCategory] = useState<Category>(draft?.category ?? 'phones')
  const { formProps, fieldErrors, formError, isPending } = useValidatedForm(listingFormSchema, async (input) => {
    const body = await (draft
      ? request(`/listings/${draft.id}`, { method: 'PATCH', body: input, schema: listingBodySchema })
      : request('/listings', { method: 'POST', body: input, schema: listingBodySchema })
    ).catch((err: unknown) => {
      if (draft) reloadIfPublished(queryClient, draft.id, err)
      throw err
    })
    queryClient.setQueryData(['listing', body.listing.id], body)
    void queryClient.invalidateQueries({ queryKey: ['listings'] })
    await navigate(`/listings/${body.listing.id}`)
  })
  const minutes = draft?.durationMinutes ?? 24 * 60
  // The API accepts any length, so a draft may have one that isn't in the list
  const lengths = durations.some(([value]) => value === minutes)
    ? durations
    : [...durations, [minutes, `${minutes} minutes`] as const]

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
      <div>
        <h1 className="display text-4xl">{draft ? 'Edit your listing' : 'List an item'}</h1>
        <p className="mt-3 text-slate">
          {draft ? 'You can change anything until you publish.' : 'This saves a draft. The auction starts when you publish it.'}
        </p>
        <form {...formProps} className="mt-8 grid max-w-xl gap-5">
          <FormError message={formError} />
          <SelectField
            label="Category"
            name="category"
            value={category}
            onChange={(event) => setCategory(categorySchema.parse(event.target.value))}
            error={fieldErrors.category}
          >
            {categories.map((name) => (
              <option key={name} value={name}>
                {categoryName[name]}
              </option>
            ))}
          </SelectField>
          <Field label="Title" name="title" maxLength={100} defaultValue={draft?.title} error={fieldErrors.title} />
          <TextAreaField
            label="Description"
            name="description"
            defaultValue={draft?.description}
            rows={5}
            maxLength={2000}
            hint="Condition, age and what's included"
            error={fieldErrors.description}
          />
          {category === 'phones' && (
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Brand" name="brand" maxLength={100} defaultValue={draft?.attributes.brand} error={fieldErrors.brand} />
              <Field label="Storage (GB)" name="storageGb" inputMode="numeric" defaultValue={draft?.attributes.storageGb} error={fieldErrors.storageGb} />
            </div>
          )}
          {category === 'art' && <Field label="Artist" name="artist" maxLength={100} defaultValue={draft?.attributes.artist} error={fieldErrors.artist} />}
          {category === 'books' && <Field label="Author" name="author" maxLength={100} defaultValue={draft?.attributes.author} error={fieldErrors.author} />}
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Starting price (₹)" name="startPrice" inputMode="decimal" defaultValue={draft && paiseToRupees(draft.startPrice)} error={fieldErrors.startPrice} />
            <Field
              label="Minimum increase (₹)"
              name="minIncrement"
              defaultValue={draft && paiseToRupees(draft.minIncrement)}
              inputMode="decimal"
              hint="Each bid must beat the last by this much"
              error={fieldErrors.minIncrement}
            />
          </div>
          <SelectField
            label="Auction length"
            name="durationMinutes"
            defaultValue={minutes}
            hint="Counted from the moment you publish"
            error={fieldErrors.durationMinutes}
          >
            {lengths.map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </SelectField>
          <Button type="submit" disabled={isPending}>
            {isPending ? 'Saving…' : draft ? 'Save changes' : 'Save draft'}
          </Button>
        </form>
      </div>
      <figure className="hidden lg:block">
        <div className="overflow-hidden rounded-lg">
          <CategoryPicture category={category} />
        </div>
        <figcaption className="mt-3 text-sm text-slate">Buyers see this picture for the category you choose.</figcaption>
      </figure>
    </div>
  )
}
