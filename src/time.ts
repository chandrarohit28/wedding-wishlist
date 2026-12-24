import type { Lang } from './i18n'

export function fmtDate(iso: string | undefined, lang: Lang): string {
  if (!iso) return ''
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function timeAgo(ts: number, lang: Lang): string {
  const s = Math.floor((Date.now() - ts) / 1000)
  const de = lang === 'de'
  if (s < 60) return de ? 'gerade eben' : 'just now'
  const m = Math.floor(s / 60)
  if (m < 60) return de ? `vor ${m} Min.` : `${m} min ago`
  const h = Math.floor(m / 60)
  if (h < 24) return de ? `vor ${h} Std.` : `${h} h ago`
  const d = Math.floor(h / 24)
  if (d < 7) return de ? (d === 1 ? 'vor einem Tag' : `vor ${d} Tagen`) : `${d} d ago`
  return new Date(ts).toLocaleDateString(de ? 'de-DE' : 'en-GB', { day: '2-digit', month: 'short' })
}

export function isOverdue(iso: string | undefined): boolean {
  if (!iso) return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return new Date(iso + 'T00:00:00').getTime() < today.getTime()
}
