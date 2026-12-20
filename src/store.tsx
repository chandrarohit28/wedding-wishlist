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
  Guest,
  Payment,
  SeatingTable,
  Settings,
  Task,
  TaskStatus,
} from './types'
import { DATA_KEY, NAME_KEY, downloadPlan, loadPlan, savePlan, type StorageIssue } from './persistence'
import type { Lang, T } from './i18n'
import { STRINGS } from './i18n'

type State = {
  data: AppData
  lang: Lang
  userName: string | null
}

type Action =
  | { type: 'setTaskStatus'; id: string; status: TaskStatus; user: string }
  | { type: 'addTask'; task: Task; user: string }
  | { type: 'updateTask'; task: Task; user: string }
  | { type: 'deleteTask'; id: string; user: string }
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
      return { ...state, data: log(data, user, `${en ? 'Edited payment' : 'bearbeitet Zahlung'} „${action.payment.name}“`, 'payment') }
    }
    case 'deletePayment': {
      const p = state.data.payments.find((x) => x.id === action.id)
      const data = { ...state.data, payments: state.data.payments.filter((x) => x.id !== action.id) }
      return p
        ? { ...state, data: log(data, user, `${en ? 'Deleted payment' : 'gelöscht Zahlung'} „${p.name}“`, 'payment') }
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
          ? withoutGuest(state.data, action.guest.id, user)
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
      const seatingTables = withoutGuest(state.data, action.id, user)
      const data = { ...state.data, guests, seatingTables }
      return g
        ? { ...state, data: log(data, user, `${en ? 'Deleted guest' : 'gelöscht Gast'} „${g.name}“`, 'guest') }
        : { ...state, data }
    }
    case 'setSeatingTables': {
      const previous = new Map(state.data.seatingTables?.map(t => [t.id, t.capacity]))
      if (action.tables.some(t => !Number.isInteger(t.capacity) || t.capacity < 1 ||
          t.capacity > Math.max(60, previous.get(t.id) ?? 0))) return state
      const data = { ...state.data, seatingTables: action.tables }
      return { ...state, data: log(data, user, action.message, 'seating') }
    }
    case 'updateSettings': {
      const data = { ...state.data, settings: { ...state.data.settings, ...action.settings } }
      if (!state.userName) return { ...state, data }
      return { ...state, data: log(data, user, en ? 'Updated settings' : 'Einstellungen aktualisiert', 'system') }
    }
    case 'setLang':
      return { ...state, lang: action.lang }
    case 'setName':
      return { ...state, userName: action.name }
    default:
      return state
  }
}

function withoutGuest(data: AppData, id: string, user: string) {
  return (data.seatingTables ?? []).map(t => t.guestIds.includes(id)
    ? { ...t, guestIds: t.guestIds.filter(g => g !== id), updatedAt: Date.now(), updatedBy: user }
    : t)
}

function loadInitial(data: AppData): State {
  let lang: Lang
  let userName: string | null = null
  try {
    lang = localStorage.getItem('wedding-lang') === 'en' ? 'en' : 'de'
    userName = localStorage.getItem(NAME_KEY)
  } catch {
    lang = 'de'
  }
  return { data, lang, userName }
}

export interface Store {
  data: AppData
  lang: Lang
  userName: string | null
  t: (k: keyof T) => string
  t2: (k: keyof T, fallback: string) => string
  dispatch: Dispatch<Action>
  restore: (plan: AppData) => StorageIssue
}

const StoreContext = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(loadPlan)
  const [state, dispatch] = useReducer(reducer, initial.data, loadInitial)
  const [issue, setIssue] = useState(initial.issue)
  const previous = useRef(initial.raw)

  useEffect(() => {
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
    if (initial.issue === 'corrupt' || initial.data === state.data) return
    const raw = JSON.stringify(state.data)
    const failure = savePlan(previous.current, raw)
    if (!failure) previous.current = raw
    setIssue(failure)
  }, [initial, state.data])

  useEffect(() => {
    try {
      localStorage.setItem('wedding-lang', state.lang)
      if (state.userName !== null) localStorage.setItem(NAME_KEY, state.userName)
      else localStorage.removeItem(NAME_KEY)
    } catch {
      /* preferences are optional */
    }
  }, [state.lang, state.userName])

  const t = useMemo(
    () => (k: keyof T) => STRINGS[state.lang][k] ?? STRINGS.de[k],
    [state.lang],
  )

  const store: Store = {
    data: state.data,
    lang: state.lang,
    userName: state.userName,
    t,
    t2: (k, fb) => t(k) || fb,
    dispatch,
    restore: plan => savePlan(previous.current, JSON.stringify(plan)),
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
