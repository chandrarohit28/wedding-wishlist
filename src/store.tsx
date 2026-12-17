import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type Dispatch,
  type ReactNode,
} from 'react'
import type {
  ActivityItem,
  ActivityKind,
  AppData,
  Guest,
  Payment,
  PaymentStatus,
  SeatingTable,
  Settings,
  Task,
  TaskStatus,
} from './types'
import { buildSeedData } from './seed'
import type { Lang, T } from './i18n'
import { STRINGS } from './i18n'

const DATA_KEY = 'wedding-data-v1'
const NAME_KEY = 'wedding-user-name'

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

function reducer(state: State, action: Action): State {
  const user = state.userName || 'Unbekannt'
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
      const msg = becameDone ? '✓ erledigt' : '⇄ Status geändert'
      return { ...state, data: log(data, user, `${msg} „${task.title}“`, 'task') }
    }
    case 'addTask': {
      const data = { ...state.data, tasks: [...state.data.tasks, action.task] }
      return { ...state, data: log(data, user, `+ neue Aufgabe „${action.task.title}“`, 'task') }
    }
    case 'updateTask': {
      const data = {
        ...state.data,
        tasks: state.data.tasks.map((t) =>
          t.id === action.task.id ? { ...action.task, updatedAt: Date.now(), updatedBy: user } : t,
        ),
      }
      return { ...state, data: log(data, user, `bearbeitet „${action.task.title}“`, 'task') }
    }
    case 'deleteTask': {
      const task = state.data.tasks.find((t) => t.id === action.id)
      const data = { ...state.data, tasks: state.data.tasks.filter((t) => t.id !== action.id) }
      return task
        ? { ...state, data: log(data, user, `gelöscht „${task.title}“`, 'task') }
        : { ...state, data }
    }
    case 'addPayment': {
      const data = { ...state.data, payments: [...state.data.payments, action.payment] }
      return { ...state, data: log(data, user, `+ neue Zahlung „${action.payment.name}“`, 'payment') }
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
      return { ...state, data: log(data, user, `bearbeitet Zahlung „${action.payment.name}“`, 'payment') }
    }
    case 'deletePayment': {
      const p = state.data.payments.find((x) => x.id === action.id)
      const data = { ...state.data, payments: state.data.payments.filter((x) => x.id !== action.id) }
      return p
        ? { ...state, data: log(data, user, `gelöscht Zahlung „${p.name}“`, 'payment') }
        : { ...state, data }
    }
    case 'addGuest': {
      const data = { ...state.data, guests: [...state.data.guests, action.guest] }
      return { ...state, data: log(data, user, `+ Gast „${action.guest.name}“`, 'guest') }
    }
    case 'updateGuest': {
      const data = {
        ...state.data,
        guests: state.data.guests.map((g) =>
          g.id === action.guest.id
            ? { ...action.guest, updatedAt: Date.now(), updatedBy: user }
            : g,
        ),
      }
      const label: Record<Guest['status'], string> = {
        confirmed: 'bestätigt',
        declined: 'absagen',
        pending: 'ausstehend',
        invited: 'eingeladen',
      }
      return {
        ...state,
        data: log(data, user, `Gast „${action.guest.name}“ → ${label[action.guest.status]}`, 'guest'),
      }
    }
    case 'deleteGuest': {
      const g = state.data.guests.find((x) => x.id === action.id)
      const guests = state.data.guests.filter((x) => x.id !== action.id)
      const seatingTables = (state.data.seatingTables ?? []).map((t) =>
        t.guestIds.includes(action.id)
          ? { ...t, guestIds: t.guestIds.filter((id) => id !== action.id), updatedAt: Date.now(), updatedBy: user }
          : t,
      )
      const data = { ...state.data, guests, seatingTables }
      return g
        ? { ...state, data: log(data, user, `gelöscht Gast „${g.name}“`, 'guest') }
        : { ...state, data }
    }
    case 'setSeatingTables': {
      const data = { ...state.data, seatingTables: action.tables }
      return { ...state, data: log(data, user, action.message, 'seating') }
    }
    case 'updateSettings': {
      const data = { ...state.data, settings: { ...state.data.settings, ...action.settings } }
      return { ...state, data: log(data, user, 'Einstellungen aktualisiert', 'system') }
    }
    case 'setLang':
      return { ...state, lang: action.lang }
    case 'setName':
      return { ...state, userName: action.name }
    default:
      return state
  }
}

function migrate(data: AppData): AppData {
  // Older saved versions may lack guests/settings (e.g. pre-v2 schema).
  const guests = data.guests ?? []

  // A saved (or seeded) dataset that predates the seating plan has no
  // seatingTables key at all — in that case only, fold the old free-form
  // guest table tags into real tables. An explicitly empty array means the
  // user deleted all tables and must not be resurrected on the next load.
  const hasSeating = data.seatingTables !== undefined
  let tables: SeatingTable[] = hasSeating ? data.seatingTables! : []

  // One-time migration of legacy guest table tags (e.g. "T3" on the guest).
  if (!hasSeating && tables.length === 0) {
    const groups = new Map<string, { tag: string; ids: string[] }>()
    for (const g of guests) {
      const tag = g.table?.trim()
      if (!tag || g.status === 'declined') continue
      const key = tag.toLowerCase()
      let grp = groups.get(key)
      if (!grp) {
        grp = { tag, ids: [] }
        groups.set(key, grp)
      }
      if (!grp.ids.includes(g.id)) grp.ids.push(g.id)
    }
    if (groups.size > 0) {
      tables = [...groups.entries()].map(([key, { tag, ids }]) => ({
        id: `legacy-table-${key}`,
        name: tag,
        capacity: Math.max(8, ids.length),
        guestIds: ids,
        updatedAt: 0,
        updatedBy: 'Import',
      }))
    }
  }

  // Drop stale guest ids and de-duplicate: a guest can sit at only one table.
  const known = new Set(guests.map((g) => g.id))
  const seatedOnce = new Set<string>()
  tables = tables.map((t) => ({
    ...t,
    guestIds: t.guestIds.filter((gid) => {
      if (!known.has(gid) || seatedOnce.has(gid)) return false
      seatedOnce.add(gid)
      return true
    }),
  }))

  // Even older ones used a boolean `done` on tasks — upgrade to the
  // not-started / in-progress / half-done / done status model.
  const tasks = (data.tasks ?? []).map((task) => {
    const t = task as Task & { done?: boolean }
    if (t.status != null) return t
    return { ...t, status: (t.done ? 'done' : 'not-started') as Task['status'] }
  })

  return {
    ...data,
    tasks,
    guests,
    seatingTables: tables,
    settings: data.settings ?? { currency: '€', coupleNames: '' },
  }
}

function loadInitial(): State {
  let data: AppData
  try {
    const raw = localStorage.getItem(DATA_KEY)
    data = migrate(raw ? (JSON.parse(raw) as AppData) : buildSeedData())
  } catch {
    data = buildSeedData()
  }
  let lang: Lang
  let userName: string | null = null
  try {
    lang = (localStorage.getItem('wedding-lang') as Lang) || 'de'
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
}

const StoreContext = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadInitial)

  useEffect(() => {
    try {
      localStorage.setItem(DATA_KEY, JSON.stringify(state.data))
      localStorage.setItem('wedding-lang', state.lang)
      if (state.userName !== null) localStorage.setItem(NAME_KEY, state.userName)
    } catch {
      /* storage full or unavailable */
    }
  }, [state])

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
  }

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}

export function useStore(): Store {
  const s = useContext(StoreContext)
  if (!s) throw new Error('useStore must be used within StoreProvider')
  return s
}

export function paymentStatusOf(p: Payment): PaymentStatus {
  if (p.status === 'paid') return 'paid'
  if (p.amount && p.paidAmount && p.paidAmount > 0 && p.paidAmount < p.amount) return 'partial'
  return p.status
}

/** What is still owed for a payment (total − paid so far), clamped to ≥ 0. */
export function paymentRemaining(p: Payment): number {
  if (p.amount == null) return 0
  return Math.max(p.amount - (p.paidAmount || 0), 0)
}

/** The down payment recorded so far, defaulting to 0. */
export function paymentPaid(p: Payment): number {
  return p.paidAmount || 0
}

/** The seating-table name a guest is assigned to (or null when unseated). */
export function guestTableName(data: AppData, guestId: string): string | null {
  for (const t of data.seatingTables ?? []) {
    if (t.guestIds.includes(guestId)) return t.name
  }
  return null
}
