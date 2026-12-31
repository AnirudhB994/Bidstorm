import { useMutation } from '@tanstack/react-query'
import { useState, type ChangeEvent, type SubmitEvent } from 'react'
import { z } from 'zod'

/** Checks a form with the same Zod schema as the backend, then submits it. */
export function useValidatedForm<T>(schema: z.ZodType<T>, submit: (input: T) => Promise<void>) {
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({})
  const mutation = useMutation({ mutationFn: submit })

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const result = schema.safeParse(Object.fromEntries(new FormData(form)))
    if (result.success) {
      setFieldErrors({})
      mutation.mutate(result.data)
      return
    }
    // Reversed, so each field keeps its first message
    const errors = Object.fromEntries(result.error.issues.map((i) => [String(i.path.at(-1)), i.message]).reverse())
    setFieldErrors(errors)
    mutation.reset()
    form.querySelector<HTMLInputElement>(Object.keys(errors).map((name) => `[name="${name}"]`).join())?.focus()
  }

  // Editing a field removes its error; submitting checks it again
  function onChange({ target }: ChangeEvent<HTMLFormElement, HTMLInputElement>) {
    setFieldErrors((errors) => ({ ...errors, [target.name]: undefined }))
  }

  return { formProps: { onSubmit, onChange, noValidate: true }, fieldErrors, formError: mutation.error?.message, isPending: mutation.isPending }
}
