import Profile from './Profile'
import MobileNav from './MobileNav'
import { native, sendNative, reloadPlanner } from './native'
import WorkspacePanel, { Credentials, joining } from './WorkspacePanel'
import { useEffect, useRef, useState } from 'react'
import { Smartphone, Cloud, CalendarHeart, Store, ArrowRight, Flower2, CheckSquare, History, LayoutDashboard, Settings, Users, Wallet, Armchair, X } from 'lucide-react'
import { useStore } from './store'
import Dashboard from './views/Dashboard'
import Tasks, { type TaskFocus } from './views/Tasks'
import Payments from './views/Payments'
import Guests from './views/Guests'
import Seating from './views/Seating'
import Activity from './views/Activity'
import { BackupControls } from './BackupControls'
import { currencies } from './money'
import WeddingDay from './views/WeddingDay'
import Vendors from './views/Vendors'
import './wedding.css'
import ThemePicker from './ThemePicker'
import { demo, demoEnabled, demoTeam } from './demo'
import LimitedTasks from './views/LimitedTasks'

const icons = { dashboard: LayoutDashboard, tasks: CheckSquare, payments: Wallet, vendors: Store, guests: Users, seating: Armchair, timeline: CalendarHeart, activity: History }
export type Tab = keyof typeof icons
export type { Lang } from './i18n'

export default function App() {
  const { userName, lang, t, dispatch, memberId, access, busy } = useStore()
  const [tab, setTab] = useState<Tab>(() => {
    const target=native?.view ?? new URLSearchParams(location.search).get('view')
    return target && Object.keys(icons).includes(target) ? target as Tab : 'dashboard'
  })
  const [taskFocus, setTaskFocus] = useState<TaskFocus | null>(native?.category ? {category:native.category,token:Date.now()} : null)
  const [vendorId,setVendorId] = useState<string>()
  const header = useRef<HTMLElement>(null)
  const [editing, setEditing] = useState(false)
  const [panel, setPanel] = useState<'plan' | 'team' | 'login' | 'profile'>('plan')
  const [showActivity, setShowActivity] = useState(() => {
    if (native && demo) return true
    try { return (localStorage.getItem('wishlist-activity') ?? (native?'yes':'no')) === 'yes' } catch { return false }
  })
  const de = lang === 'de'
  const team = 'Team'
  const testApp = demoEnabled && !demo && !memberId && <button className="btn demo-start" onClick={() => {
    if (native) return sendNative({type:'restart',demo:true})
    location.hash = 'demo'
    location.reload()
  }}>{native ? (de?'Beispielhochzeit ansehen':'Explore a sample wedding') : (de ? 'App testen' : 'Test the app')}{native && <ArrowRight size={16} aria-hidden />}</button>
  const visible = (id: Tab) => id === 'timeline' ? (access.tasks === 'edit' || access.tasks === 'read') : id === 'dashboard' || (id === 'activity'
    ? access.admin && showActivity : access[id] !== 'none')
  useEffect(()=>{
    if(!visible(tab)) setTab('dashboard')
  },[tab,access,showActivity])
  useEffect(() => {
    if (!native) return
    const root = document.documentElement
    let activeDialog: Element | null = null
    function sync() {
      activeDialog = document.querySelector('dialog[open]')
      const css = getComputedStyle(root)
      sendNative({type:'chrome', lang, ready:!!userName && !joining,
        accent:css.getPropertyValue('--accent').trim(), bg:css.getPropertyValue('--bg').trim(),
        detail:tab !== 'dashboard', modal:!!activeDialog})
    }
    // A dialog can unmount while still open (e.g. dismissing Settings).
    const observer = new MutationObserver(records=>{
      if ((activeDialog && !activeDialog.isConnected) || records.some(r=>
        r.type==='attributes' && (r.target===root || r.target instanceof HTMLDialogElement))) sync()
    })
    observer.observe(root, {attributes:true,childList:true,subtree:true,attributeFilter:['data-theme','open']})
    function back() {
      const dialog = document.querySelector<HTMLDialogElement>('dialog[open]')
      if (dialog) {
        if (dialog.dispatchEvent(new Event('cancel', {cancelable:true}))) dialog.close()
      }
      else navigate('dashboard')
    }
    sync()
    window.addEventListener('planner-back',back)
    window.addEventListener('focus',sync)
    return () => { observer.disconnect(); window.removeEventListener('focus',sync); window.removeEventListener('planner-back',back) }
  }, [lang,userName,access,showActivity,tab])

  function open(which: typeof panel) {
    setPanel(which)
    setEditing(true)
  }
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    document.documentElement.lang = lang
    document.title = 'WishList · ' + (lang === 'de' ? 'Hochzeitsplaner' : 'Wedding planner')
  }, [lang])
  useEffect(() => {
    const el = header.current!
    const obs = new ResizeObserver(() => document.documentElement.style.setProperty('--app-header-h', el.offsetHeight + 'px'))
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  useEffect(() => { if (editing) dialog.current?.showModal() }, [editing])

  function navigate(next: Tab, category?: TaskFocus["category"]) {
    if (native) sendNative({type:'navigate',view:next})
    setVendorId(undefined)
    setTaskFocus(category ? {category,token:Date.now()} : null)
    setTab(next)
    window.scrollTo(0, 0)
  }

  return <div className={userName ? 'app' : 'app welcome'}>
    <header className="app-header" ref={header}>
      <h1 className="wordmark"><Flower2 aria-hidden /> WishList</h1>
      <div className="header-right">
        {!native && !joining && window.self===window.top && <button className="lang-switch phone-preview" disabled={busy}
          onClick={()=>{
            if(demo && !confirm(de?'Die Vorschau startet mit neuen Testdaten. Fortfahren?':'Preview starts a fresh demo. Continue?')) return
            location.assign('?preview=mobile&view='+tab+(demo?'#demo':''))
          }}><Smartphone size={16}/> {de?'Handyansicht':'Mobile preview'}</button>}
        <ThemePicker />
        <button className="lang-switch" aria-label={lang === 'de' ? 'English' : 'Deutsch'}
          onClick={() => dispatch({ type: 'setLang', lang: lang === 'de' ? 'en' : 'de' })}>
          {lang === 'de' ? 'EN' : 'DE'}
        </button>
        {busy && <span role="status" className="saving">…</span>}
        {!joining && !(native && demo) && (!native || native.online || (userName && !demo)) && (userName
          ? <button className="lang-switch team" onClick={() => open('team')} title={memberId ? (de ? 'Geteilter Plan' : 'Shared workspace') : (de ? 'Lokaler Plan' : 'Local plan')}>
            {memberId && <Cloud size={15} aria-hidden />}{team}</button>
          : <button className="lang-switch" onClick={() => open('login')}>{de ? 'Anmelden' : 'Sign in'}</button>)}
        {!joining && userName && (!native || !demo || access.admin) && <button className="profile" aria-label={t('settings')} onClick={() => open(access.admin ? 'plan' : 'team')}>
          <span>{userName}</span><Settings size={18} />
        </button>}
      </div>
    </header>
    {joining ? <main className="join card"><Credentials mode="join" /></main> : !userName ? <main className="welcome-panel">
      <section className="scene intro">
        <div className="eyebrow">{lang === 'de' ? 'Hochzeitsplaner' : 'Wedding planner'}</div>
        <h2>{lang === 'de' ? 'Euer Tag, euer Plan.' : 'Your day, your way.'}</h2>
        <p>{lang === 'de' ? 'Von der ersten Gästeliste bis zum letzten Platz am Tisch.' : 'From your first guest list to the last seat at the table.'}</p>
      </section>
      <div>{native && testApp}<PlanForm />
      {!native && testApp}</div>
    </main> : <>
      {demo && <div className="demo-banner">{native ? <label>
        <span>{de?'Demo · Ansicht wechseln':'Demo · Switch view'}</span>
        <select value={userName} onChange={event=>{
          dispatch({type:'setName',name:event.target.value})
          navigate('dashboard')
        }}>
          {demoTeam.map((person,i)=><option key={person.id} value={person.name}>
            {person.name} · {(de?['Admin','Partner','Freundin']:['Owner','Partner','Friend'])[i]}
          </option>)}
        </select>
      </label> : de ? 'Testplan' : 'Demo wedding'} <button className="btn sm" onClick={() => { if (!native) history.replaceState(null, '', location.pathname); reloadPlanner() }}>{de ? 'Test beenden' : 'Exit demo'}</button></div>}
      {native && demo && tab==='dashboard' && <p className="demo-hint">
        {access.admin ? (de?'Wechsle zu Mia, erledige eine Aufgabe und sieh dir als Alex die Aktivität an.':'Switch to Mia, complete a task, then check Activity as Alex.')
          : access.tasks==='edit' ? (de?'Sam plant Aufgaben, Gäste und Sitzplätze. Das Budget bleibt privat.':'Sam manages tasks, guests and seating. The budget stays private.')
          : (de?'Mia kann nur ihre eigenen Aufgaben sehen und aktualisieren.':'Mia can only see and update her assigned tasks.')}
      </p>}
      {!native && <nav className="tabbar">
        {(Object.keys(icons) as Tab[]).filter(visible).map(id => {
          const Icon = icons[id]
          return <button key={id} className={tab === id ? 'tab active' : 'tab'}
            aria-current={tab === id ? 'page' : undefined} onClick={() => navigate(id)}>
            <Icon size={20} aria-hidden />{t(id)}
          </button>
        })}
      </nav>}
      {native && <MobileNav spaces={demo?undefined:()=>open('team')} profile={()=>open('profile')} icons={icons} current={tab} visible={visible} navigate={navigate}/>}
      <main className="content" key={tab}>
        {tab === 'dashboard' && <Dashboard navigate={navigate} edit={() => open('plan')}
          onOpenCategory={category => navigate('tasks',category)} />}
        {tab === 'tasks' && visible('tasks') && (access.tasks === 'edit' ? <Tasks focus={taskFocus} /> : <LimitedTasks />)}
        {tab === 'payments' && visible('payments') && <Payments openVendor={id=>{navigate('vendors');setVendorId(id)}} />}
        {tab === 'vendors' && visible('vendors') && <Vendors focusId={vendorId} />}
        {tab === 'guests' && visible('guests') && <Guests />}
        {tab === 'seating' && visible('seating') && <Seating />}
        {tab === 'timeline' && visible('timeline') && <WeddingDay />}
        {tab === 'activity' && visible('activity') && <Activity />}
      </main>
    </>}
      {editing && <dialog ref={dialog} aria-label={t('settings')} onCancel={() => setEditing(false)}>
        <button className="dismiss" aria-label={t('cancel')} onClick={() => setEditing(false)}><X /></button>
        {panel === 'profile' ? <Profile settings={()=>setPanel(access.admin?'plan':'team')}/> : panel === 'login' ? <Credentials mode="login" /> : panel === 'team' || !access.admin
          ? <WorkspacePanel /> : <>
            <PlanForm close={() => setEditing(false)} />
            <label className="starter">
              <input type="checkbox" checked={showActivity} onChange={event => {
                const enabled = event.target.checked
                setShowActivity(enabled)
                if (!enabled && tab === 'activity') navigate('dashboard')
                try { if(!demo) localStorage.setItem('wishlist-activity', enabled ? 'yes' : 'no') } catch { /* optional */ }
              }} />
              {de ? 'Aktivität im Menü anzeigen' : 'Show Activity in navigation'}
            </label>
            {!memberId && !demo && <BackupControls />}
            {testApp}
          </>}
      </dialog>}
  </div>
}

function PlanForm({ close }: { close?: () => void }) {
  const { data, userName, t, lang, dispatch, memberId } = useStore()
  const de = lang === 'de'
  const s = data.settings
  const [name, setName] = useState(userName ?? '')
  const [currency, setCurrency] = useState(s.currency)
  const locked = data.payments.length > 0 || s.totalBudget != null

  return <form className="setup" onSubmit={event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const field = (key: string) => String(form.get(key) ?? '').trim()
    const user = name.trim()
    if (!user) return
    const weddingDate = field('date') || undefined
    dispatch({ type: 'updateSettings', user, settings: {
      coupleNames: field('couple'), weddingDate, currency, venue: field('venue') || undefined,
      totalBudget: field('budget') ? Number(field('budget')) : undefined,
    } })
    dispatch({ type: 'setName', name: user })
    close?.()
  }}>
    <h2>{close ? t('settings') : de ? 'Startet eure Planung' : 'Start planning'}</h2>
    {!close && <p>{native ? (de ? 'Nur dein Name ist erforderlich. Der Plan bleibt auf diesem Gerät.' : 'Only your name is required. Your plan stays on this device.') : de ? 'Nur dein Name ist erforderlich. Der Plan bleibt in diesem Browser.' : 'Only your name is required. Your plan stays in this browser.'}</p>}
    <label className="field"><span>{t('setYourName')}</span>
      <input required readOnly={!!memberId || !!(native && demo)} value={name} onChange={e => setName(e.target.value)} maxLength={30} placeholder={t('namePlaceholder')} />
    </label>
    <label className="field"><span>{t('coupleNames')}</span>
      <input name="couple" defaultValue={s.coupleNames} maxLength={60} placeholder="Alex & Sam" />
    </label>
    <div className="field-row">
      <label className="field"><span>{de ? 'Hochzeitsdatum' : 'Wedding date'}</span>
        <input type="date" name="date" min="0001-01-01" max="9999-12-31" defaultValue={s.weddingDate} />
      </label>
      <label className="field"><span>{t('venue')}</span>
        <input name="venue" defaultValue={s.venue} maxLength={100} placeholder={t('venuePlaceholder')} />
      </label>
    </div>
    <div className="field-row">
      <label className="field"><span>{t('totalBudget')}</span>
        <input type="number" name="budget" defaultValue={s.totalBudget} step="0.01" min="0" max="999999999999" placeholder="0.00" />
      </label>
      <label className="field"><span>{t('currency')}</span>
        <select disabled={locked} value={currency} onChange={e => setCurrency(e.target.value)}>
          {!Object.keys(currencies).includes(currency) && <option>{currency}</option>}
          {Object.entries(currencies).map(([symbol, code]) => <option key={code} value={symbol}>{code} {symbol === code ? '' : symbol}</option>)}
        </select>
      </label>
    </div>
    {locked && <p>{de ? 'Bei vorhandenem Budget oder Zahlungen ist die Währung festgelegt.' : 'Currency is fixed while a budget or payments exist.'}</p>}

    <button className="btn primary" disabled={!name.trim()}>{close ? t('save') : t('start')} <ArrowRight size={17} /></button>
  </form>
}
