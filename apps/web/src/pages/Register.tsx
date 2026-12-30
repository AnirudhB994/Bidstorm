import { registerSchema } from '@bidstorm/shared/schemas'
import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../AuthProvider.tsx'
import { AuthLayout } from '../components/AuthLayout.tsx'
import { Button } from '../components/Button.tsx'
import { Field } from '../components/Field.tsx'
import { FormError } from '../components/FormError.tsx'
import { useValidatedForm } from '../useValidatedForm.ts'

export function Register() {
  const { register } = useAuth()
  const location = useLocation()
  const [name, setName] = useState('')
  const { formProps, fieldErrors, formError, isPending } = useValidatedForm(registerSchema, register)

  return (
    <AuthLayout paddleName={name.trim()}>
      <h1 className="display text-4xl lg:text-[2.75rem]">Get your paddle</h1>
      <p className="mt-3 text-slate">
        Already have an account?{' '}
        <Link to="/login" state={location.state} className="font-semibold text-petrol underline underline-offset-4">
          Log in
        </Link>
      </p>
      <form {...formProps} className="mt-8 grid gap-5">
        <FormError message={formError} />
        <Field
          label="Name"
          name="name"
          autoComplete="name"
          maxLength={50}
          hint="Everyone sees this next to your bids"
          error={fieldErrors.name}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Field label="Email" name="email" type="email" autoComplete="email" error={fieldErrors.email} />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters"
          error={fieldErrors.password}
        />
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  )
}
