import { useId, type ComponentProps, type ReactNode } from 'react'

type Labels = { label: string; hint?: string; error?: string }

const control =
  'rounded-lg border border-field bg-white px-3.5 transition-colors duration-150 hover:border-ink focus-visible:border-petrol focus-visible:outline-2 focus-visible:-outline-offset-1 aria-invalid:border-alert aria-invalid:focus-visible:outline-alert'

export function Field({ label, hint, error, ...input }: ComponentProps<'input'> & Labels) {
  return (
    <Labelled {...{ label, hint, error }}>
      {(aria) => <input {...aria} className={`h-12 ${control}`} {...input} />}
    </Labelled>
  )
}

export function SelectField({ label, hint, error, ...select }: ComponentProps<'select'> & Labels) {
  return (
    <Labelled {...{ label, hint, error }}>
      {(aria) => <select {...aria} className={`h-12 ${control}`} {...select} />}
    </Labelled>
  )
}

export function TextAreaField({ label, hint, error, ...textarea }: ComponentProps<'textarea'> & Labels) {
  return (
    <Labelled {...{ label, hint, error }}>
      {(aria) => <textarea {...aria} className={`py-3 ${control}`} {...textarea} />}
    </Labelled>
  )
}

type Aria = { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }

function Labelled({ label, hint, error, children }: Labels & { children: (aria: Aria) => ReactNode }) {
  const id = useId()
  const note = error ?? hint
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      {children({ id, 'aria-invalid': error !== undefined, 'aria-describedby': note ? `${id}-note` : undefined })}
      {note && (
        <p id={`${id}-note`} className={error ? 'text-sm text-alert' : 'text-sm text-slate'}>
          {note}
        </p>
      )}
    </div>
  )
}
