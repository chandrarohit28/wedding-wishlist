import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useStore } from './store'
import type { Lang, Translation } from './i18n'
import Dashboard from './views/Dashboard'
import Tasks, { type TaskFocus } from './views/Tasks'
import Payments from './views/Payments'
import Guests from './views/Guests'
import Seating from './views/Seating'
import Activity from './views/Activity'
import type { CategoryId } from './types'

export type Tab = 'dashboard' | 'tasks' | 'payments' | 'guests' | 'seating' | 'activity'

export default function App() {
  const { userName, t, dispatch, data } = useStore()
  const [tab, setTab] = useState<Tab>('dashboard')
  const [taskFocus, setTaskFocus] = useState<TaskFocus | null>(null)
  const headerRef = useRef<HTMLElement>(null)

  // Measure the sticky header so section headers can pin just beneath it.
  useEffect(() => {
    const el = headerRef.current
    if (!el) return
    const set = () => {
      document.documentElement.style.setProperty('--app-header-h', `${el.offsetHeight}px`)
    }
    set()
    const obs = new ResizeObserver(set)
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  // Jump from the dashboard straight to a category on the Tasks page.
  function openCategory(c: CategoryId) {
    setTaskFocus({ category: c, token: Date.now() })
    setTab('tasks')
  }

  // Choosing a tab directly starts a fresh view (no leftover focus target).
  function switchTab(next: Tab) {
    setTaskFocus(null)
    setTab(next)
  }

  const couple = data.settings.coupleNames.trim()

  const tabs: { id: Tab; label: string; icon: string }[] = [
    { id: 'dashboard', label: t('dashboard'), icon: '🏠' },
    { id: 'tasks', label: t('tasks'), icon: '✅' },
    { id: 'payments', label: t('payments'), icon: '💶' },
    { id: 'guests', label: t('guests'), icon: '👥' },
    { id: 'seating', label: t('seating'), icon: '🪑' },
    { id: 'activity', label: t('activity'), icon: '🕑' },
  ]

  return (
    <div className="app">
      <header className="app-header" ref={headerRef}>
        <div className="app-title">
          <h1>💍 {t('appTitle')}</h1>
          <span className="app-sub">
            {couple ? `${couple} · ` : ''}
            {t('giftNote')}
          </span>
        </div>
        <div className="header-right">
          <LangSwitch />
          <button
            className="name-chip"
            onClick={() => dispatch({ type: 'setName', name: null })}
            title={t('setYourName')}
          >
            {userName ?? '👤 ?'}
          </button>
        </div>
      </header>

      {!userName ? <NameGate /> : <main className="content">{renderTab(tab)}</main>}

      <nav className="tabbar">
        {tabs.map((tb) => (
          <button
            key={tb.id}
            className={`tab ${tab === tb.id ? 'active' : ''}`}
            onClick={() => switchTab(tb.id)}
            aria-label={tb.label}
          >
            <span className="tab-icon">{tb.icon}</span>
            <span className="tab-label">{tb.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )

  function renderTab(tb: Tab) {
    switch (tb) {
      case 'dashboard':
        return <Dashboard onOpenCategory={openCategory} />
      case 'tasks':
        return <Tasks focus={taskFocus} />
      case 'payments':
        return <Payments />
      case 'guests':
        return <Guests />
      case 'seating':
        return <Seating />
      case 'activity':
        return <Activity />
    }
  }
}

function NameGate() {
  const { t, dispatch } = useStore()
  const [name, setName] = useState('')
  const [settings, onSettings] = useSettingsForm(t)

  function submit() {
    if (!name.trim()) return
    dispatch({ type: 'setName', name: name.trim() })
    onSettings()
  }

  return (
    <div className="content name-gate">
      <div className="gate-card">
        <div className="gate-emoji">💗</div>
        <h2>{t('setYourName')}</h2>
        <p className="gate-hint">{t('nameHint')}</p>
        <input
          className="gate-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('namePlaceholder')}
          maxLength={30}
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit()
          }}
        />
        {settings}
        <button
          className="btn primary gate-btn"
          disabled={!name.trim()}
          onClick={submit}
        >
          {t('start')}
        </button>
      </div>
    </div>
  )
}

// Couple names + date + venue, captured once at first launch (and re-openable later)
function useSettingsForm(t: Translation): [ReactNode, () => void] {
  const { data, dispatch } = useStore()
  const [open, setOpen] = useState(!data.settings.coupleNames)
  const [couple, setCouple] = useState(data.settings.coupleNames)
  const [date, setDate] = useState(data.settings.weddingDate ?? '')
  const [venue, setVenue] = useState(data.settings.venue ?? '')
  const [budget, setBudget] = useState(data.settings.totalBudget != null ? String(data.settings.totalBudget) : '')

  const save = () => {
    dispatch({
      type: 'updateSettings',
      user: 'System',
      settings: {
        coupleNames: couple,
        weddingDate: date || undefined,
        venue: venue || undefined,
        totalBudget: budget ? Number(budget) : undefined,
      },
    })
    setOpen(false)
  }

  const node = open ? (
    <div className="gate-settings">
      <div className="gate-settings-label">{t('settings')}</div>
      <input
        placeholder={t('coupleNamesPlaceholder')}
        value={couple}
        onChange={(e) => setCouple(e.target.value)}
        maxLength={40}
      />
      <div className="gate-settings-row">
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <input
          placeholder={t('venuePlaceholder')}
          value={venue}
          onChange={(e) => setVenue(e.target.value)}
          maxLength={60}
        />
      </div>
      <input
        type="number"
        min="0"
        placeholder={`${t('totalBudget')} (€)`}
        value={budget}
        onChange={(e) => setBudget(e.target.value)}
      />
      <button className="btn sm" onClick={save}>
        {t('save')}
      </button>
    </div>
  ) : null

  return [node, save]
}

function LangSwitch() {
  const { lang, dispatch } = useStore()
  return (
    <button
      className="lang-switch"
      onClick={() => dispatch({ type: 'setLang', lang: (lang === 'de' ? 'en' : 'de') as Lang })}
    >
      {lang === 'de' ? 'DE → EN' : 'EN → DE'}
    </button>
  )
}

export type { Lang }
