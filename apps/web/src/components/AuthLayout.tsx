import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Paddle } from './Paddle.tsx'
import { Saleroom, SaleroomFront } from './Saleroom.tsx'

export function AuthLayout({ paddleName, children }: { paddleName: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-rows-[17rem_1fr] lg:grid-cols-[1fr_max(32rem,40%)] lg:grid-rows-1">
      <div className="@container-size relative overflow-hidden bg-petrol">
        <Saleroom />
        <div className="absolute -bottom-[32cqmax] left-[73%] lg:-bottom-[2cqmax] -translate-x-1/2">
          <Paddle name={paddleName} />
        </div>
        <SaleroomFront />
        <Link
          to="/"
          className="display absolute top-5 left-6 text-2xl text-white focus-visible:outline-white lg:top-8 lg:left-10 lg:text-3xl"
        >
          Bidstorm
        </Link>
      </div>
      <main className="px-6 py-10 lg:grid lg:content-center lg:px-16">
        <div className="mx-auto w-full max-w-sm">{children}</div>
      </main>
    </div>
  )
}
