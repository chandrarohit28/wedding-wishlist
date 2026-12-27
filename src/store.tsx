import { native, reloadPlanner } from './native'
import { uid, partySizes, reconcileSeats } from './seating'
import { buildSeedData } from './seed'
import { projectPlan } from './projectPlan'
import { demo, demoPlan, demoTeam, translateDemo } from './demo'
import { adminAccess, helperLimit, type Access } from './access'
import { ApiError, request, type Person, type Snapshot } from './workspace'
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
} from 'react'
import type {
  ActivityItem,
  ActivityKind,
  AppData,
  Category,
  Guest,
  Payment,
  SeatingTable,
  Vendor,
  Settings,
  Task,
  TaskStatus,
} from './types'
import { DATA_KEY, NAME_KEY, downloadPlan, loadPlan, savePlan, type StorageIssue } from './persistence'
import type { Lang, T } from './i18n'
import { STRINGS } from './i18n'

function labelFor(lang: Lang, key: keyof T): string {
  if (native && key === 'payments') return 'Budget'
  if (native && key === 'category') return lang === 'de' ? 'Kategorie' : 'Category'
  return STRINGS[lang][key]
}

type State = {
  data: AppData
  lang: Lang
  userName: string | null
}

export type Action =
  | { type:'bulkDelete'; section:'guests'|'tasks'|'vendors'|'payments'; ids:Set<string> }
  | { type: 'setSections'; sections: Category[]; tasks: Task[]; user: string }
  | { type: 'setTaskStatus'; id: string; status: TaskStatus; user: string }
  | { type: 'addTask'; task: Task; user: string }
  | { type: 'updateTask'; task: Task; user: string }
  | { type: 'deleteTask'; id: string; user: string }
  | { type:'saveVendor'; vendor:Vendor }
  | { type:'deleteVendor'; id:string }
  | { type: 'addPayment'; payment: Payment; user: string }
  | { type: 'updatePayment'; payment: Payment; user: string }
  | { type: 'deletePayment'; id: string; user: string }
  | { type: 'addGuest'; guest: Guest; user: string }
  | { type: 'updateGuest'; guest: Guest; user: string }
  | { type: 'deleteGuest'; id: string; user: string }
  | { type: 'setSeatingTables'; tables: SeatingTable[]; user: string; message: string }
  | { type: 'updateSettings'; settings: Partial<Settings>; user: string }
  | { type: 'setLang'; lang: Lang }
  | { type: 'setName'; name: string | null }

function log(data: AppData, user: string, message: string, kind: ActivityKind): AppData {
  const item: ActivityItem = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ts: Date.now(),
    user,
    message,
    kind,
  }
  return { ...data, activity: [item, ...data.activity].slice(0, 200) }
}

export function reducer(state: State, action: Action): State {
  const en = state.lang === 'en'
  const user = state.userName || (en ? 'Unknown' : 'Unbekannt')
  if (action.type === 'addGuest' || action.type === 'updateGuest') {
    const companions = action.guest.plusOne ?? 0
    if (!Number.isInteger(companions) || companions < 0 || companions > 59) return state
  }
  switch (action.type) {
    case 'bulkDelete': {
      const {section,ids}=action
      const rows=state.data[section] ?? []
      const remaining=rows.filter(row=>!ids.has(row.id))
      const count=rows.length-remaining.length
      if(!count) return state
      const data={...state.data,[section]:remaining}
      if(section==='guests') data.seatingTables=withoutGuests(state.data,ids,user)
      const kind={tasks:'task',payments:'payment',vendors:'system',guests:'guest'} as const
      const message=labelFor(state.lang,section)+' · '+count+(en?' deleted':' gelöscht')
      return {...state,data:log(data,user,message,kind[section])}
    }
    case 'setSections': {
      const data = { ...state.data, tasks: action.tasks, sections: action.sections }
      return { ...state, data: log(data, user, en ? 'Updated task sections' : 'Aufgabenbereiche geändert', 'task') }
    }
    case 'setTaskStatus': {
      const task = state.data.tasks.find((t) => t.id === action.id)
      if (!task || task.status === action.status) return state
      const now = Date.now()
      const becameDone = action.status === 'done'
      const wasDone = task.status === 'done'
      const updated: Task = {
        ...task,
        status: action.status,
        updatedAt: now,
        updatedBy: user,
        completedAt: becameDone ? (wasDone ? task.completedAt : now) : undefined,
        completedBy: becameDone ? user : undefined,
      }
      const data = {
        ...state.data,
        tasks: state.data.tasks.map((t) => (t.id === task.id ? updated : t)),
      }
      const msg = en ? (becameDone ? '✓ Completed' : 'Changed status') : (becameDone ? '✓ erledigt' : '⇄ Status geändert')
      return { ...state, data: log(data, user, `${msg} „${task.title}“`, 'task') }
    }
    case 'addTask': {
      if (state.data.tasks.some(t => t.id === action.task.id)) return state
      const data = { ...state.data, tasks: [...state.data.tasks, action.task] }
      return { ...state, data: log(data, user, `${en ? 'Added task' : '+ neue Aufgabe'} „${action.task.title}“`, 'task') }
    }
    case 'updateTask': {
      const now = Date.now()
      const done = action.task.status === 'done'
      const data = {
        ...state.data,
        tasks: state.data.tasks.map((t) =>
          t.id === action.task.id ? {
            ...action.task, updatedAt: now, updatedBy: user,
            completedAt: done ? t.completedAt ?? now : undefined,
            completedBy: done ? t.completedBy ?? user : undefined,
          } : t,
        ),
      }
      return { ...state, data: log(data, user, `${en ? 'Edited task' : 'bearbeitet'} „${action.task.title}“`, 'task') }
    }
    case 'deleteTask': {
      const task = state.data.tasks.find((t) => t.id === action.id)
      const data = { ...state.data, tasks: state.data.tasks.filter((t) => t.id !== action.id) }
      return task
        ? { ...state, data: log(data, user, `${en ? 'Deleted task' : 'gelöscht'} „${task.title}“`, 'task') }
        : { ...state, data }
    }
    case 'saveVendor': {
      const current=state.data.vendors ?? []
      const record={...action.vendor,updatedBy:user,updatedAt:Date.now()}
      const vendors=current.some(v=>v.id===record.id)
        ? current.map(v=>v.id===record.id?record:v) : [...current,record]
      return {...state,data:log({...state.data,vendors},user,(en?'Saved vendor · ':'Anbieter gespeichert · ')+record.name,'system')}
    }
    case 'deleteVendor': {
      const current=state.data.vendors ?? []
      const record=current.find(v=>v.id===action.id)
      if(!record) return state
      const vendors=current.filter(v=>v.id!==action.id)
      return {...state,data:log({...state.data,vendors},user,(en?'Removed vendor · ':'Anbieter entfernt · ')+record.name,'system')}
    }
    case 'addPayment': {
      if (state.data.payments.some(p => p.id === action.payment.id)) return state
      const data = { ...state.data, payments: [...state.data.payments, action.payment] }
      return { ...state, data: log(data, user, `${en ? 'Added payment' : '+ neue Zahlung'} „${action.payment.name}“`, 'payment') }
    }
    case 'updatePayment': {
      const data = {
        ...state.data,
        payments: state.data.payments.map((p) =>
          p.id === action.payment.id
            ? { ...action.payment, updatedAt: Date.now(), updatedBy: user }
            : p,
        ),
      }
      return { ...state, data: log(data, user, `${en ? 'Edited payment' : 'Zahlung bearbeitet'} „${action.payment.name}“`, 'payment') }
    }
    case 'deletePayment': {
      const p = state.data.payments.find((x) => x.id === action.id)
      const data = { ...state.data, payments: state.data.payments.filter((x) => x.id !== action.id) }
      return p
        ? { ...state, data: log(data, user, `${en ? 'Deleted payment' : 'Zahlung gelöscht'} „${p.name}“`, 'payment') }
        : { ...state, data }
    }
    case 'addGuest': {
      if (state.data.guests.some(g => g.id === action.guest.id)) return state
      const data = { ...state.data, guests: [...state.data.guests, action.guest] }
      return { ...state, data: log(data, user, `${en ? 'Added guest' : '+ Gast'} „${action.guest.name}“`, 'guest') }
    }
    case 'updateGuest': {
      const data = {
        ...state.data,
        seatingTables: action.guest.status === 'declined'
          ? withoutGuests(state.data, new Set([action.guest.id]), user)
          : state.data.seatingTables,
        guests: state.data.guests.map((g) =>
          g.id === action.guest.id
            ? { ...action.guest, updatedAt: Date.now(), updatedBy: user }
            : g,
        ),
      }
      const label: Record<Guest['status'], string> = {
        confirmed: 'bestätigt',
        declined: 'abgesagt',
        pending: 'ausstehend',
        invited: 'eingeladen',
      }
      return {
        ...state,
        data: log(data, user, en ? `Guest “${action.guest.name}” → ${action.guest.status}` : `Gast „${action.guest.name}“ → ${label[action.guest.status]}`, 'guest'),
      }
    }
    case 'deleteGuest': {
      const g = state.data.guests.find((x) => x.id === action.id)
      const guests = state.data.guests.filter((x) => x.id !== action.id)
      const seatingTables = withoutGuests(state.data, new Set([action.id]), user)
      const data = { ...state.data, guests, seatingTables }
      return g
        ? { ...state, data: log(data, user, `${en ? 'Deleted guest' : 'Gast gelöscht'} „${g.name}“`, 'guest') }
        : { ...state, data }
    }
    case 'setSeatingTables': {
      const previous = new Map(state.data.seatingTables?.map(t => [t.id, t]))
      if (action.tables.some(t => !Number.isInteger(t.capacity) || t.capacity < 1 ||
          t.capacity > Math.max(60, previous.get(t.id)?.capacity ?? 0))) return state
      const sizes=partySizes(state.data.guests)
      const seatingTables=action.tables.map(table=>{
        const prior=previous.get(table.id)
        return table===prior ? table : reconcileSeats(table,sizes,prior)
      })
      const data = { ...state.data, seatingTables }
      return { ...state, data: log(data, user, action.message, 'seating') }
    }
    case 'updateSettings': {
      const data = { ...state.data, settings: { ...state.data.settings, ...action.settings } }
      if (!state.userName) return { ...state, data }
      return { ...state, data: log(data, user, en ? 'Updated settings' : 'Einstellungen aktualisiert', 'system') }
    }
    case 'setLang':
      return {
        ...state, lang: action.lang,
        data: demo && !native?.data ? translateDemo(state.data,state.lang,action.lang) : state.data,
      }
    case 'setName':
      return { ...state, userName: action.name }
    default:
      return state
  }
}

function withoutGuests(data: AppData, ids: Set<string>, user: string) {
  const sizes=partySizes(data.guests)
  return (data.seatingTables ?? []).map(t => t.guestIds.some(id=>ids.has(id))
    ? reconcileSeats({ ...t, guestIds: t.guestIds.filter(g => !ids.has(g)), updatedAt: Date.now(), updatedBy: user },sizes,t)
    : t)
}

function loadInitial(data: AppData): State {
  let lang: Lang
  let userName: string | null = null
  try {
    lang = localStorage.getItem('wedding-lang') === 'en' ? 'en' : 'de'
    userName = demo ? 'Alex' : localStorage.getItem(NAME_KEY)
  } catch {
    lang = 'de'
  }
  return { data, lang, userName }
}

export interface Store extends Pick<Snapshot,'rsvpGuests'|'rsvpOrigin'> {
  access: Access
  memberId: string | null
  members: Person[]
  manage: (route: string, args: object) => Promise<string | undefined>
  busy: boolean
  data: AppData
  lang: Lang
  userName: string | null
  t: (k: keyof T) => string
  t2: (k: keyof T, fallback: string) => string
  dispatch: Dispatch<Action>
  restore: (plan: AppData) => StorageIssue
}

const StoreContext = createContext<Store | null>(null)

function LocalStore({ children }: { children: ReactNode }) {
  const [initial] = useState(() => demo ? { data: native?.data ?? demoPlan(loadInitial(buildSeedData()).lang), raw: null, issue: null } : loadPlan())
  const [state, dispatch] = useReducer(reducer, initial.data, loadInitial)
  const [issue, setIssue] = useState(initial.issue)
  const previous = useRef(initial.raw)
  const rosterKey='wishlist-team:'+DATA_KEY
  const [roster,setRoster]=useState<Person[]>(()=>{
    if(demo) return []
    try {
      const value=JSON.parse(localStorage.getItem(rosterKey) || '[]')
      return Array.isArray(value)?value:[]
    } catch {return []}
  })

  useEffect(() => {
    if (demo) return
    function checkStorage(e: StorageEvent) {
      if ((e.key === DATA_KEY || e.key === null) && e.newValue !== previous.current) {
        setIssue('conflict')
      }
    }
    window.addEventListener('storage', checkStorage)
    return () => window.removeEventListener('storage', checkStorage)
  }, [])

  useEffect(() => {
    // Never overwrite unreadable saves or rewrite a plan on mount.
    if (demo || initial.issue === 'corrupt' || initial.data === state.data) return
    const raw = JSON.stringify(state.data)
    const failure = savePlan(previous.current, raw)
    if (!failure) {
      previous.current = raw
    }
    setIssue(failure)
  }, [initial, state.data])

  useEffect(() => {
    try {
      localStorage.setItem('wedding-lang', state.lang)
      if (demo) return
      if (state.userName !== null) localStorage.setItem(NAME_KEY, state.userName)
      else localStorage.removeItem(NAME_KEY)
    } catch {
      /* preferences are optional */
    }
  }, [state.lang, state.userName])

  const t = useMemo(
    () => (k: keyof T) => labelFor(state.lang,k),
    [state.lang],
  )

  const preview = native && demo ? demoTeam.find(person=>person.name===state.userName) : undefined
  const store: Store = {
    access: preview?.access ?? adminAccess, memberId: null, members: preview ? demoTeam : roster, busy: false,
    manage: async (route,args) => {
      if(demo) throw new Error('Local team unavailable')
      if(localStorage.getItem(DATA_KEY)!==previous.current) throw new ApiError(409)
      if(route==='invite' && roster.length>=helperLimit) throw new ApiError(422)
      const person=args as Person
      const next=route==='invite' ? [...roster,{...person,id:uid('member')}]
        : route==='remove' ? roster.filter(m=>m.id!==person.id)
        : roster.map(m=>m.id===person.id?{...m,...person}:m)
      localStorage.setItem(rosterKey,JSON.stringify(next))
      setRoster(next)
      if(route==='remove') for(const task of state.data.tasks){
        if(task.assigneeId===person.id) dispatch({type:'updateTask',task:{...task,assignee:undefined,assigneeId:undefined},user:state.userName ?? ''})
      }
      return undefined
    },
    data: preview ? projectPlan(state.data,preview) : state.data,
    lang: state.lang,
    userName: state.userName,
    t,
    t2: (k, fb) => t(k) || fb,
    dispatch,
    restore: plan => {
      const tasks=plan.tasks.map(({assigneeId: _oldId,...task})=>task)
      const issue=savePlan(previous.current, JSON.stringify({...plan,tasks}))
      if(!issue) localStorage.removeItem(rosterKey)
      return issue
    },
  }

  const en = state.lang === 'en'
  const messages = {
    corrupt: en ? 'Saved plan unreadable. Saving paused. Download the original before restoring a backup.' : 'Plan unlesbar. Speichern pausiert. Original vor der Wiederherstellung herunterladen.',
    conflict: en ? 'Plan changed in another tab. Export any unsaved changes here, then reload.' : 'Plan in anderem Tab geändert. Ungespeicherte Änderungen exportieren, dann neu laden.',
    unavailable: en ? 'Storage full or unavailable. Changes are unsaved. Download a backup before leaving.' : 'Speicher voll oder gesperrt. Änderungen ungespeichert. Vor dem Verlassen Sicherung herunterladen.',
  }
  return <StoreContext.Provider value={store}>
    {issue && <div role="alert" style={{ background: '#fff2ca', color: '#592c09', padding: 12, textAlign: 'center' }}>
      {messages[issue]}{' '}
      {initial.issue === 'corrupt' && initial.raw !== null &&
        <button className="btn sm" onClick={() => downloadPlan(initial.raw!)}>Original</button>}
      <button className="btn sm" onClick={() => downloadPlan(JSON.stringify(state.data))}>
        {en ? 'Export this tab' : 'Diesen Tab exportieren'}
      </button>
    </div>}
    {children}
  </StoreContext.Provider>
}

export function useStore(): Store {
  const s = useContext(StoreContext)
  if (!s) throw new Error('useStore must be used within StoreProvider')
  return s
}

export { paymentStatusOf, paymentRemaining, paymentPaid } from './planning'

/** The seating-table name a guest is assigned to (or null when unseated). */
export function guestTableName(data: AppData, guestId: string): string | null {
  for (const t of data.seatingTables ?? []) {
    if (t.guestIds.includes(guestId)) return t.name
  }
  return null
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Snapshot | null | undefined>()
  const [unreachable, setUnreachable] = useState(false)
  useEffect(() => {
    let live = true
    if ((native && !native.online) || demo || location.hash.startsWith('#join=')) {
      setSession(null)
      return
    }
    request('workspace').then(s => {
      if (!live) return
      try { localStorage.setItem('wishlist-shared', 'yes') } catch { /* optional */ }
      setSession(s)
    }).catch(error => {
      if (!live) return
      // An offline shared session must never appear to be a writable local plan.
      try {
        if (error instanceof ApiError && error.status === 401) localStorage.removeItem('wishlist-shared')
        else if (localStorage.getItem('wishlist-shared')) setUnreachable(true)
      } catch { /* optional */ }
      setSession(null)
    })
    return () => { live = false }
  }, [])
  if (unreachable) {
    const en = loadInitial(buildSeedData()).lang === 'en'
    return <div role="alert" className="sync-alert">
      {en ? 'Shared workspace unavailable' : 'Geteilter Plan nicht erreichbar'}
      <button className="btn" onClick={() => reloadPlanner()}>{en ? 'Retry' : 'Neu laden'}</button>
    </div>
  }
  if (session === undefined) return <p className="connecting">WishList …</p>
  return session
    ? <SharedStore initial={session}>{children}</SharedStore>
    : <LocalStore>{children}</LocalStore>
}

// Shared data stays in memory. Batch related reducer actions (e.g. moving a
// guest) into one revision and serialize writes against the server's version.
function SharedStore({ initial, children }: { initial: Snapshot; children: ReactNode }) {
  const [snapshot, setSnapshot] = useState(initial)
  const [lang, setLang] = useState(() => loadInitial(initial.data).lang)
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState<'offline' | 'conflict' | 'error' | null>(null)
  const current = useRef(initial)
  const writing = useRef(false)
  const pending = useRef<Action[]>([])
  const [expired, setExpired] = useState(false)
  const en = lang === 'en'
  function show(next: Snapshot) {
    if (next.member.id !== initial.member.id) { setExpired(true); return }
    current.current = next
    setSnapshot(next)
  }

  useEffect(() => {
    let live = true
    async function refresh() {
      if (writing.current || !live) return
      const previous = current.current
      try {
        const next = await request<Snapshot | null>('workspace?member=' + previous.member.id + '&revision=' + previous.revision)
        if (!live || writing.current || current.current !== previous) return
        if (next) show(next)
        setIssue(old => old === 'offline' ? null : old)
      } catch (e) {
        if (!live) return
        if (e instanceof ApiError && e.status === 401) setExpired(true)
        else setIssue(old => old ?? 'offline')
      }
    }
    const timer = setInterval(refresh, 5000)
    window.addEventListener('focus', refresh)
    return () => { live = false; clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [])

  useEffect(() => {
    if (!busy) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])

  async function manage(route: string, args: object) {
    if (writing.current) throw new ApiError(409)
    writing.current = true
    setBusy(true)
    try {
      const { member, revision } = current.current
      const next = await request<Snapshot & {token?: string}>(route, { ...args, member: member.id, revision })
      const { token, ...snapshot } = next
      show(snapshot)
      return token
    } finally {
      writing.current = false
      setBusy(false)
      if (pending.current.length) void flush()
    }
  }

  async function flush() {
    if (writing.current) return
    writing.current = true
    setBusy(true)
    try {
      while (pending.current.length) {
        const { member, revision, data } = current.current
        const batch = pending.current.splice(0)
        const state = batch.reduce<State>(reducer, { data, userName: member.name, lang })
        const payload = member.access.admin ? state.data : { ...state.data, activity: [] }
        const next = await request('save', { member: member.id, revision, data: payload })
        show(next)
        setIssue(null)
      }
    } catch (e) {
      pending.current = []
      if (e instanceof ApiError && e.status === 401) setExpired(true)
      else setIssue(e instanceof ApiError && e.status === 409 ? 'conflict' : 'error')
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  function dispatch(action: Action) {
    if (action.type === 'setLang') {
      setLang(action.lang)
      try { localStorage.setItem('wedding-lang', action.lang) } catch { /* optional */ }
      return
    }
    if (action.type === 'setName') return
    pending.current.push(action)
    queueMicrotask(flush)
  }

  if (expired) return <div className="sync-alert" role="alert">
    {en ? 'Session ended or access removed.' : 'Sitzung beendet oder Zugriff entzogen.'}
    <button className="btn" onClick={() => reloadPlanner()}>{en ? 'Reload' : 'Neu laden'}</button>
  </div>
  const t: Store['t'] = k => labelFor(lang,k)
  const store: Store = {
    ...snapshot, lang, t, t2: (k, fallback) => t(k) || fallback, busy, manage,
    memberId: snapshot.member.id, userName: snapshot.member.name, access: snapshot.member.access,
    restore: () => 'unavailable', dispatch,
  }
  const warnings = {
    offline: en ? 'Disconnected. Wait to edit until reconnected.' : 'Keine Verbindung. Bitte mit Änderungen warten.',
    conflict: en ? 'Another person made a change. Your edit was not saved. Reload and try again.' : 'Zwischenzeitliche Änderung. Nicht gespeichert. Neu laden und erneut bearbeiten.',
    error: en ? 'Save could not be confirmed. Reload and check your changes.' : 'Speichern nicht bestätigt. Bitte neu laden und prüfen.',
  }
  return <StoreContext.Provider value={store}>
    {issue && <div role="alert" className="sync-alert">{warnings[issue]}{' '}
      <button className="btn sm" onClick={() => reloadPlanner()}>{en ? 'Reload' : 'Neu laden'}</button>
    </div>}
    <div key={JSON.stringify(store.access)}>{children}</div>
  </StoreContext.Provider>
}
