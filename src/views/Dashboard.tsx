import { useStore, paymentPaid, paymentRemaining } from '../store'
import { CATEGORIES } from '../seed'
import { fmtDate, isOverdue, timeAgo } from '../time'
import Countdown from '../Countdown'
import { STATUS_PROGRESS, type CategoryId } from '../types'

export default function Dashboard({ onOpenCategory }: { onOpenCategory: (c: CategoryId) => void }) {
  const { data, t, lang, userName } = useStore()
  const tasks = data.tasks
  const done = tasks.filter((x) => x.status === 'done').length
  const progress = tasks.reduce((s, x) => s + STATUS_PROGRESS[x.status], 0)
  const pct = tasks.length ? Math.round((progress / tasks.length) * 100) : 0

  const totalDue = data.payments.reduce((s, p) => s + (p.amount || 0), 0)
  const totalPaid = data.payments.reduce((s, p) => s + paymentPaid(p), 0)
  const totalRemaining = data.payments.reduce((s, p) => s + paymentRemaining(p), 0)
  const budget = data.settings.totalBudget
  const overBudget = budget != null && totalDue > budget

  const confirmedSeats = data.guests
    .filter((g) => g.status === 'confirmed')
    .reduce((s, g) => s + 1 + (g.plusOne ?? 0), 0)

  const last = data.activity.find((a) => a.kind !== 'system') ?? data.activity[0]

  const overdue = tasks.filter((x) => x.status !== 'done' && isOverdue(x.dueDate))
  const upcoming = tasks
    .filter((x) => x.status !== 'done' && x.dueDate && !isOverdue(x.dueDate))
    .sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1))
    .slice(0, 5)

  return (
    <div className="view">
      <Countdown />

      <div className="card">
        <div className="hero-row">
          <div>
            <div className="hero-label">{t('progress')}</div>
            <div className="hero-big">
              {done} {t('of')} {tasks.length} {t('done')}
            </div>
          </div>
          <div className="ring" style={{ ['--pct' as string]: `${pct}%` }}>
            <div className="ring-pct">{pct}%</div>
          </div>
        </div>
        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="row-grid" style={{ marginBottom: 12 }}>
        <div className="stat">
          <div className="stat-label">{t('budgetCard')}</div>
          <div className={`stat-value ${overBudget ? 'negative' : ''}`}>
            {budget != null ? `${fmtMoney(budget, '€')} – ${fmtMoney(totalDue, '€')}` : fmtMoney(totalDue, '€')}
          </div>
          <div className="budget-breakdown">
            <div className="bd-row paid">
              <span className="bd-label">{t('advancePaid')}</span>
              <span className="bd-value">{fmtMoney(totalPaid, '€')}</span>
            </div>
            <div className="bd-row remaining">
              <span className="bd-label">{t('remaining')}</span>
              <span className="bd-value">{fmtMoney(totalRemaining, '€')}</span>
            </div>
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">{t('guests')}</div>
          <div className="stat-value">{confirmedSeats}</div>
          <div className="stat-sub">{t('confirmedSeats')}</div>
        </div>
      </div>

      {overdue.length > 0 && (
        <>
          <h3 className="section-title">⚠️ {t('overdueTasks')}</h3>
          <div className="card list">
            {overdue.slice(0, 4).map((x) => (
              <div className="list-item" key={x.id}>
                <span className="dot overdue" />
                <span className="list-title">{x.title}</span>
                <span className="list-meta overdue-text">
                  {t('overdue')} · {fmtDate(x.dueDate, lang)}
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      <h3 className="section-title">{t('tasks')}</h3>
      <div className="cat-list">
        {CATEGORIES.map((c) => {
          const cs = tasks.filter((x) => x.category === c.id)
          if (cs.length === 0) return null
          const cd = cs.filter((x) => x.status === 'done').length
          const catPct = Math.round((cs.reduce((s, x) => s + STATUS_PROGRESS[x.status], 0) / cs.length) * 100)
          return (
            <button
              className="cat-row"
              key={c.id}
              style={{ ['--sec' as string]: c.color }}
              onClick={() => onOpenCategory(c.id)}
            >
              <span className="cat-icon">{c.icon}</span>
              <span className="cat-name">{lang === 'de' ? c.de : c.en}</span>
              <span className="cat-count">
                {cd}/{cs.length}
              </span>
              <div className="cat-bar">
                <div
                  className="cat-bar-fill"
                  style={{ width: `${catPct}%`, background: c.color }}
                />
              </div>
              <span className="cat-jump">›</span>
            </button>
          )
        })}
      </div>

      {upcoming.length > 0 && (
        <>
          <h3 className="section-title">⏰ {t('upcomingDeadlines')}</h3>
          <div className="card list">
            {upcoming.map((x) => (
              <div className="list-item" key={x.id}>
                <span className="dot" />
                <span className="list-title">{x.title}</span>
                <span className="list-meta">{fmtDate(x.dueDate, lang)}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {last && last.kind !== 'system' && (
        <div className="card last-change">
          <span className="lc-label">{t('lastChange')}</span>
          <span className="lc-msg">{last.message}</span>
          <span className="lc-meta">
            {last.user === userName ? t('you') : last.user} · {timeAgo(last.ts, lang)}
          </span>
        </div>
      )}
    </div>
  )
}

function fmtMoney(n: number, cur: string): string {
  return `${cur} ${n.toLocaleString('de-DE', { maximumFractionDigits: 0 })}`
}
