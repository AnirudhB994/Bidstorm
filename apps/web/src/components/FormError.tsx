export function FormError({ message }: { message: string | undefined }) {
  // The element is always there, because screen readers announce changes inside it
  return (
    <div role="alert" className="empty:hidden">
      {message && <p className="rounded-lg bg-alert/8 px-3.5 py-3 font-medium text-alert">{message}</p>}
    </div>
  )
}
