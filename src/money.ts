import type { Lang } from './i18n'

export const currencies: Record<string, string> = { '€': 'EUR', '$': 'USD', '£': 'GBP', '₹': 'INR', CHF: 'CHF' }

export function formatMoney(value: number, currency: string, lang: Lang) {
  const locale = lang === 'de' ? 'de-DE' : 'en-GB'
  const code = currencies[currency] ?? currency
  return /^[A-Z]{3}$/.test(code)
    ? value.toLocaleString(locale, { style: 'currency', currency: code, minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : value.toLocaleString(locale) + ' ' + currency
}
