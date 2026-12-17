import { useEffect, useState } from 'react'
import { ArrowUpRight, CalendarPlus, CheckSquare, Users, Wallet } from 'lucide-react'
import { useStore } from '../store'
import { fmtDate, isOverdue } from '../time'
import Countdown from '../Countdown'
import type { CategoryId } from '../types'
import { paymentTotals } from '../planning'
import { formatMoney } from '../money'
import { partySize, seatedGuestIds } from '../seating'
import { deadlines, downloadCalendar } from '../calendar'
import type { Tab } from '../App'

interface Props {
  onOpenCategory: (c: CategoryId) => void
  navigate: (tab: Tab) => void
  edit: () => void
}

export default function Dashboard({ onOpenCategory, navigate, edit }: Props) {
  const { data, t, lang, access } = useStore()
  const [expanded, setExpanded] = useState(false)
  const [, refresh] = useState(0)
  useEffect(() => {
    const id = setInterval(() => refresh(n => n + 1), 60000)
    return () => clearInterval(id)
  }, [])
  const de = lang === 'de'
  const { tasks, settings, guests } = data
  const done = tasks.filter(x => x.status === 'done').length
  const { total, remaining } = paymentTotals(data.payments)
  const money = (n: number) => formatMoney(n, settings.currency, lang)
  const budget = settings.totalBudget
  const confirmed = guests.filter(g => g.status === 'confirmed')
  const seats = confirmed.reduce((n, g) => n + partySize(g), 0)
  const seated = new Set(seatedGuestIds(data.seatingTables ?? []))
  const unseated = confirmed.filter(g => !seated.has(g.id)).reduce((n, g) => n + partySize(g), 0)
  const pending = guests.filter(g => g.status === 'pending' || g.status === 'invited').reduce((n, g) => n + partySize(g), 0)
  const agenda = deadlines(data)


  const showCosts = access.payments !== 'none'
  return <div className="view overview">
    <Countdown edit={edit} />
    <div className="metrics">
      {access.tasks !== 'none' && <button onClick={() => navigate('tasks')}>
        <span><CheckSquare />{access.tasks.startsWith('assigned-') ? (de ? 'Meine Aufgaben' : 'My tasks') : t('tasks')}<ArrowUpRight /></span>
        <strong>{done} {t('of')} {tasks.length}</strong>
        {t('done')}
      </button>}
      {access.guests !== 'none' && <button onClick={() => navigate('guests')}>
        <span><Users />{de ? 'Zusagen' : 'Confirmed'}<ArrowUpRight /></span>
        <strong>{seats}</strong>
        {pending} {de ? 'Antworten offen' : 'awaiting RSVP'}
      </button>}
      {showCosts ? <button onClick={() => navigate('payments')}>
        <span><Wallet />{de ? 'Offene Zahlungen' : 'Left to pay'}<ArrowUpRight /></span>
        <strong>{money(remaining)}</strong>
        {budget == null ? t('payments') : <div className={total > budget ? 'overdue-text' : ''}>
          {money(Math.abs(budget - total))} {total > budget ? (de ? 'über Budget' : 'over budget') : (de ? 'im Budget übrig' : 'left in budget')}
        </div>}
      </button> : access.budget && budget != null && <div className="card budget-only">{t('totalBudget')}<h3>{money(budget)}</h3></div>}
    </div>
    {access.seating !== 'none' && !!unseated && <button className="seat-link" onClick={() => navigate('seating')}>
      {unseated} {de ? 'bestätigte Plätze noch zuweisen' : 'confirmed seats to assign'} <ArrowUpRight size={17} />
    </button>}
    {agenda.length > 0 ? <section className="agenda card">
      <h3>{de ? 'Als Nächstes' : 'Up next'}</h3>
      {agenda.slice(0, expanded ? agenda.length : 3).map(e =>
        <button key={e.id} className="deadline" onClick={() => e.category ? onOpenCategory(e.category) : navigate('payments')}>
          {e.category ? <CheckSquare size={17} /> : <Wallet size={17} />}
          <span>{e.title}</span>
          <small className={isOverdue(e.date) ? 'overdue-text' : ''}>
            {isOverdue(e.date) && <>{t('overdue')} · </>}{fmtDate(e.date, lang)}
          </small>
        </button>)}
      {agenda.length > 3 && <button className="btn sm" onClick={() => setExpanded(!expanded)}>
        {expanded ? (de ? 'Weniger' : 'Show less') : (de ? 'Alle anzeigen' : 'Show all') + ' (' + agenda.length + ')'}
      </button>}
    </section> : access.tasks !== 'none' && <div className="card agenda">
      <h3>{de ? 'Keine offenen Fristen' : 'No pending deadlines'}</h3>
      {access.tasks === 'edit' ? <button className="btn sm" onClick={() => navigate('tasks')}>{t('tasks')} →</button>
        : <p>{de ? 'Aufgaben mit Fälligkeit erscheinen hier.' : 'Tasks with a due date will appear here.'}</p>}
    </div>}
    {(agenda.length > 0 || settings.weddingDate) && <button className="export-calendar" onClick={() => downloadCalendar(data, lang)}>
      <CalendarPlus size={18} /> {de ? 'Kalender exportieren (.ics)' : 'Export calendar (.ics)'}
    </button>}
  </div>
}
