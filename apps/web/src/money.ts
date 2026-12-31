const whole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const withPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

export function formatPaise(paise: number): string {
  return (paise % 100 === 0 ? whole : withPaise).format(paise / 100)
}

/** For a form field: plain digits, without the symbol or grouping. */
export function paiseToRupees(paise: number): string {
  const digits = String(paise).padStart(3, '0')
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`.replace('.00', '')
}

/** Returns NaN for anything that isn't an amount in rupees with at most 2 decimals. */
export function rupeesToPaise(rupees: string): number {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(rupees.replaceAll(',', '').trim())
  if (!match) return NaN
  // Joins the digits, so there is no decimal arithmetic on money
  return Number(`${match[1]}${(match[2] ?? '').padEnd(2, '0')}`)
}
