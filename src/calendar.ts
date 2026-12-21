import { native, sendNative } from './native'
import { paymentStatusOf } from './planning'
import type { AppData, CategoryId } from './types'
import type { Lang } from './i18n'

type Deadline = { id: string; date: string; title: string; category?: CategoryId }

export function deadlines(data: AppData) {
  const events: Deadline[] = []
  for (const t of data.tasks) {
    if (t.dueDate && t.status !== 'done')
      events.push({ id: 'task-' + t.id, date: t.dueDate, title: t.title, category: t.category })
  }
  for (const p of data.payments) {
    if (p.dueDate && paymentStatusOf(p) !== 'paid')
      events.push({ id: 'payment-' + p.id, date: p.dueDate, title: p.name })
  }
  return events.sort((a, b) => a.date.localeCompare(b.date))
}

function escapeText(text: string) {
  return text.replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n')
}

// RFC 5545 limits a physical line to 75 octets, including continuation spaces.
function fold(line: string) {
  const encoder = new TextEncoder()
  let result = '', bytes = 0
  for (const char of line) {
    const size = encoder.encode(char).length
    if (bytes + size > 75) {
      result += '\r\n '
      bytes = 1
    }
    result += char
    bytes += size
  }
  return result
}

export function calendar(data: AppData, lang: Lang) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//WishList//Wedding Planner//EN']
  const events = deadlines(data).map(e => ({
    ...e, title: e.category ? e.title : (lang === 'de' ? 'Zahlung: ' : 'Payment: ') + e.title,
  }))
  const { weddingDate, coupleNames } = data.settings
  if (weddingDate) events.push({ id: 'wedding-' + weddingDate + '-' + coupleNames, date: weddingDate,
    title: (lang === 'de' ? 'Hochzeit' : 'Wedding') + (coupleNames ? ' · ' + coupleNames : '') })
  for (const event of events) {
    lines.push('BEGIN:VEVENT', 'UID:' + escapeText(event.id) + '@wishlist.local', 'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + event.date.replace(/-/g, ''), 'SUMMARY:' + escapeText(event.title), 'END:VEVENT')
  }
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n')
}

export function downloadCalendar(data: AppData, lang: Lang) {
  if (native) return sendNative({type:'share',format:'ics',text:calendar(data,lang)})
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([calendar(data, lang)], { type: 'text/calendar;charset=utf-8' }))
  a.download = 'wishlist.ics'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
