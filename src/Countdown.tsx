import { CalendarDays, Pencil } from 'lucide-react'
import { useStore } from './store'
import { fmtDate } from './time'

export default function Countdown({ edit }: { edit: () => void }) {
  const { data: { settings: s }, t, lang, access } = useStore()
  const de = lang === 'de'
  const now = new Date()
  const days = s.weddingDate ? (Date.parse(s.weddingDate) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000 : null
  return <section className="scene wedding">
    <div className="portrait" aria-hidden="true" />
    <div className="invitation">
    <div className="eyebrow">{days == null ? (de ? 'Unser Hochzeitsplan' : 'Our wedding planner') :
      days === 0 ? (de ? 'Heute ist euer Tag!' : 'Today is your day!') :
      days < 0 ? (de ? 'Verheiratet' : 'Just married') :
      de ? 'Noch ' + days + (days === 1 ? ' Tag' : ' Tage') : days + (days === 1 ? ' day to go' : ' days to go')}</div>
    <h2>{s.coupleNames || (de ? 'Unsere Hochzeit' : 'Our wedding')}</h2>
    <div className="flourish" aria-hidden>✧</div>
    {access.admin ? <button onClick={edit}><CalendarDays size={17} />{s.weddingDate ? fmtDate(s.weddingDate, lang) : t('setWeddingDate')}<Pencil size={14} /></button> : s.weddingDate && fmtDate(s.weddingDate, lang)}
    {s.venue && <div>{s.venue}</div>}
    </div>
  </section>
}
