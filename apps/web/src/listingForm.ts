import { createListingSchema } from '@bidstorm/shared/schemas'
import { z } from 'zod'
import { rupeesToPaise } from './money.ts'

const formSchema = z.record(z.string(), z.string())

/** The API's own rules, applied to a flat form that has text values and prices in rupees. */
export const listingFormSchema = z.preprocess((form) => {
  const { brand, storageGb, artist, author, ...fields } = formSchema.parse(form)
  return {
    ...fields,
    // The schema keeps only the attributes of the chosen category
    attributes: { brand, storageGb: Number(storageGb), artist, author },
    startPrice: rupeesToPaise(fields.startPrice ?? ''),
    minIncrement: rupeesToPaise(fields.minIncrement ?? ''),
    durationMinutes: Number(fields.durationMinutes),
  }
}, createListingSchema)
