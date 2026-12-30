import { loginSchema } from '@bidstorm/shared/schemas'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../AuthProvider.tsx'
import { AuthLayout } from '../components/AuthLayout.tsx'
import { Button } from '../components/Button.tsx'
import { Field } from '../components/Field.tsx'
import { FormError } from '../components/FormError.tsx'
import { useValidatedForm } from '../useValidatedForm.ts'

export function Login() {
  const { login } = useAuth()
  const location = useLocation()
  const { formProps, fieldErrors, formError, isPending } = useValidatedForm(loginSchema, login)

  return (
    <AuthLayout paddleName="Ready?">
      <h1 className="display text-4xl lg:text-[2.75rem]">Log in</h1>
      <p className="mt-3 text-slate">
        New here?{' '}
        <Link to="/register" state={location.state} className="font-semibold text-petrol underline underline-offset-4">
          Create an account
        </Link>
      </p>
      <form {...formProps} className="mt-8 grid gap-5">
        <FormError message={formError} />
        <Field label="Email" name="email" type="email" autoComplete="email" error={fieldErrors.email} />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          error={fieldErrors.password}
        />
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Logging in…' : 'Log in'}
        </Button>
      </form>
    </AuthLayout>
  )
}
