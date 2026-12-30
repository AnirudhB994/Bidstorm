import type { ComponentProps } from 'react'

export function Button({ type = 'button', ...props }: ComponentProps<'button'>) {
  return (
    <button
      type={type}
      className="h-12 rounded-lg bg-petrol px-5 font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.14)] transition-[background-color,scale] duration-150 hover:bg-petrol-deep active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
      {...props}
    />
  )
}
