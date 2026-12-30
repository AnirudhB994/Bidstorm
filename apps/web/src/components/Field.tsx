import { useId, type ComponentProps } from 'react'

type FieldProps = ComponentProps<'input'> & { label: string; hint?: string; error?: string }

export function Field({ label, hint, error, ...input }: FieldProps) {
  const id = useId()
  const note = error ?? hint
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error !== undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        className="h-12 rounded-lg border border-field bg-white px-3.5 transition-colors duration-150 hover:border-ink focus-visible:border-petrol focus-visible:outline-2 focus-visible:-outline-offset-1 aria-invalid:border-alert aria-invalid:focus-visible:outline-alert"
        {...input}
      />
      {note && (
        <p id={`${id}-note`} className={error ? 'text-sm text-alert' : 'text-sm text-slate'}>
          {note}
        </p>
      )}
    </div>
  )
}
