import { native } from '../native'
import { useEffect, useState } from 'react'
import { ArrowUpRight, CalendarPlus, CheckSquare, Users, Wallet } from 'lucide-react'
import { useStore } from '../store'
import { categoriesFor } from '../seed'
import { fmtDate, isOverdue } from '../time'
import Countdown from '../Countdown'
import { STATUS_PROGRESS, type CategoryId } from '../types'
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
  const pct = tasks.length ? Math.round(tasks.reduce((s, x) => s + STATUS_PROGRESS[x.status], 0) * 100 / tasks.length) : 0
  const { total, remaining, paid, unknown } = paymentTotals(data.payments)
  const money = (n: number) => formatMoney(n, settings.currency, lang)
  const budget = settings.totalBudget
  const confirmed = guests.filter(g => g.status === 'confirmed')
  const seats = confirmed.reduce((n, g) => n + partySize(g), 0)
  const seated = new Set(seatedGuestIds(data.seatingTables ?? []))
  const unseated = confirmed.filter(g => !seated.has(g.id)).reduce((n, g) => n + partySize(g), 0)
  const pending = guests.filter(g => g.status === 'pending' || g.status === 'invited').reduce((n, g) => n + partySize(g), 0)
  const agenda = deadlines(data)
  const limit = 6
  return <div className="view overview">
    <Countdown edit={edit} />
    <div className="metrics ledger">
      {access.tasks !== 'none' && <button onClick={() => navigate('tasks')}>
        <span><CheckSquare />{t('progress')}<ArrowUpRight /></span>
        <strong><i className="ring" style={{ background: 'conic-gradient(var(--pink) ' + pct + '%, var(--accent-soft) 0)' }} />{pct}%</strong>
        <progress value={pct} max={100} aria-label={t('progress')} />
        {done} {t('of')} {tasks.length} {t('done')}
      </button>}
      {access.payments !== 'none' ? <button onClick={() => navigate('payments')}>
        <span><Wallet />{native ? 'Budget' : de ? 'Geplante Kosten' : 'Planned costs'}<ArrowUpRight /></span>
        <strong>{money(native ? budget ?? total : total)}</strong>
        {native && <div>{t('paidAmount')} · {money(paid)}</div>}
        {budget != null && <div className={total > budget ? 'overdue-text' : ''}>
          {money(Math.abs(budget - total))} {total > budget ? (de ? 'über Budget' : 'over budget') : (de ? 'im Budget übrig' : 'left in budget')}
        </div>}
        {money(remaining)} {t('open')}
        {!!unknown && <div>{unknown} {de ? 'ohne Preis' : 'unpriced'}</div>}
      </button> : access.budget && budget != null && <div>{t('totalBudget')} · {money(budget)}</div>}
      {access.guests !== 'none' && <button onClick={() => navigate('guests')}>
        <span><Users />{t('guests')}<ArrowUpRight /></span>
        <strong>{seats}</strong>{t('confirmedSeats')}
        <div>{pending} {de ? 'Antworten offen' : 'awaiting RSVP'}</div>
      </button>}
    </div>
    {access.seating !== 'none' && !!unseated && <button className="seat-link" onClick={() => navigate('seating')}>
      {unseated} {de ? 'bestätigte Plätze noch zuweisen' : 'confirmed seats to assign'} <ArrowUpRight size={17} />
    </button>}
    {native && (agenda.length>0 || settings.weddingDate) && <button className="export-calendar" onClick={()=>downloadCalendar(data,lang)}>
      <CalendarPlus size={18}/>{de?'Kalender exportieren':'Export calendar'}
    </button>}
    {!native && <div className="overview-lists">
      <section>
        <h3>{(de ? 'Nächste Fristen' : 'Deadlines')}</h3>
        <div className="card">
          {!agenda.length && <p>{de ? 'Hier erscheinen offene Aufgaben und Zahlungen mit Datum.' : 'Add due dates to tasks and payments to see them here.'}</p>}
          {agenda.slice(0, expanded ? agenda.length : limit).map(e =>
            <button key={e.id} className="deadline" onClick={() => e.category ? onOpenCategory(e.category) : navigate('payments')}>
              {e.category ? <CheckSquare size={17} /> : <Wallet size={17} />}
              <span>{e.title}</span>
              <small className={isOverdue(e.date) ? 'overdue-text' : ''}>
                {isOverdue(e.date) && <>{t('overdue')}<br /></>}{fmtDate(e.date, lang)}
              </small>
            </button>)}
          {agenda.length > limit && <button className="btn sm" onClick={() => setExpanded(!expanded)}>
            {expanded ? (de ? 'Weniger' : 'Show less') : (de ? 'Alle anzeigen' : 'Show all') + ' (' + agenda.length + ')'}
          </button>}
          {(agenda.length > 0 || settings.weddingDate) && <button className="export-calendar" onClick={() => downloadCalendar(data, lang)}>
            <CalendarPlus size={18} /> {de ? 'Kalender exportieren (.ics)' : 'Export calendar (.ics)'}
          </button>}
        </div>
      </section>
      {access.tasks !== 'none' && <section>
        <h3>{(de ? 'Kapitel' : 'Chapters')}</h3>
        {access.tasks === 'edit' && !tasks.length && <div className="card">
          <p>{de ? 'Beginnt mit einer Checkliste oder eigenen Aufgaben.' : 'Start with a checklist or add your own tasks.'}</p>
          <button className="btn sm primary" onClick={() => navigate('tasks')}>{de ? 'Kapitel wählen' : 'Choose a chapter'}</button>
        </div>}
        <div className="cat-list">
          {categoriesFor(tasks,data.sections).map(c => {
            const cs = tasks.filter(x => x.category === c.id)
            if (!cs.length) return null
            return <button className="cat-row" key={c.id} onClick={() => onOpenCategory(c.id)}>
              <span className="cat-name">{c[lang]}</span>
              <span className="cat-count">{cs.filter(x => x.status === 'done').length}/{cs.length}</span>
              <ArrowUpRight size={17} />
            </button>
          })}
        </div>
      </section>}
    </div>}
  </div>
}
