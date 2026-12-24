import { native, sendNative } from './native'
import { validOutline } from './floor'
import { CATEGORIES, buildSeedData } from './seed'
import { TASK_STATUSES, VENDOR_STAGES, type AppData, type Footprint, type SeatingTable, type Task } from './types'

export const defaultSpace='wedding-data-v1'
export const spacePrefix=defaultSpace+':'
export const activeSpace='wishlist-current-space'
// Capture once per document so switching spaces never redirects a different tab's pending writes.
function currentSpace(){
  if(typeof window==='undefined') return defaultSpace
  try {
    const key=localStorage.getItem(activeSpace)
    if(key?.startsWith(spacePrefix) && localStorage.getItem(key)!==null) return key
  } catch { /* loadPlan handles unavailable storage */ }
  return defaultSpace
}
export const DATA_KEY = currentSpace()
export const NAME_KEY = 'wedding-user-name'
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
    const groups = new Map<string, { tag: string; ids: string[]; seats: number }>()
    for (const g of guests) {
      const tag = g.table?.trim()
      if (!tag || g.status === 'declined') continue
      const key = tag.toLowerCase()
      let grp = groups.get(key)
      if (!grp) {
        grp = { tag, ids: [], seats: 0 }
        groups.set(key, grp)
      }
      grp.ids.push(g.id)
      grp.seats += 1 + (g.plusOne ?? 0)
    }
    if (groups.size > 0) {
      tables = [...groups.entries()].map(([key, { tag, ids, seats }]) => ({
        id: `legacy-table-${key}`,
        name: tag,
        capacity: Math.max(8, seats),
        guestIds: ids,
        updatedAt: 0,
        updatedBy: 'Import',
      }))
    }
  }

  // Drop stale guest ids and de-duplicate: a guest can sit at only one table.
  const known = new Set(guests.filter(g => g.status !== 'declined').map(g => g.id))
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

  // Earliest local saves lacked edit metadata. Normalize it before a plan
  // is shared so future submissions can require complete records.
  for (const row of [...tasks, ...data.payments, ...(data.vendors ?? []), ...guests, ...tables]) {
    row.updatedAt ??= 0
    row.updatedBy ??= 'Import'
  }
  return {
    ...data,
    tasks,
    guests,
    seatingTables: tables,
    settings: data.settings ?? { currency: '€', coupleNames: '' },
  }
}


function check(value: unknown): asserts value {
  if (!value) throw new Error('Invalid planner data')
}

function strings(...values: unknown[]) {
  return values.every(v => v === undefined || typeof v === 'string')
}

function money(n?: number) {
  return n === undefined || (Number.isSafeInteger(Math.round(n * 100)) && Number.isFinite(n) && n >= 0)
}

function date(value?: string) {
  return value === undefined || value === '' ||
    (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      new Date(value).toISOString().slice(0, 10) === value)
}

function checkFootprint(f: Footprint) {
  fields(f, 'width depth shape angle')
  check(['round', 'oval', 'rectangle', 'square'].includes(f.shape))
  check([f.width, f.depth].every(n => Number.isFinite(n) && n >= .2 && n <= 100))
  check(Number.isFinite(f.angle) && f.angle >= 0 && f.angle <= 360)
  if (f.shape === 'round' || f.shape === 'square') check(f.width === f.depth)
}

function records(rows: { id: string }[]) {
  check(Array.isArray(rows))
  const ids = new Set<string>()
  for (const row of rows) {
    check(typeof row.id === 'string' && row.id.trim() && !ids.has(row.id))
    ids.add(row.id)
  }
}

function validCategory(id: string) {
  return typeof id === 'string' && (CATEGORIES.some(c => c.id === id) ||
    (/^custom:.{1,40}$/.test(id) && id.slice(7).trim()) ||
    /^section:[a-zA-Z0-9_-]{1,128}$/.test(id))
}

function fields(row: object, allowed: string) {
  const keys = allowed.split(' ')
  check(Object.keys(row).every(key => keys.includes(key)))
}

// JSON enters the app both through file uploads and storage left by older versions.
// Check the shape before migrating so missing arrays cannot silently erase records.
export function parsePlan(raw: string, mode: 'backup' | 'submission' = 'backup'): AppData {
  const data = JSON.parse(raw) as AppData
  const strict = mode === 'submission'
  fields(data, 'tasks payments vendors guests seatingTables settings activity sections')
  if (strict) check(data.guests && data.seatingTables && data.settings)
  records(data.tasks)
  records(data.payments)
  if(data.vendors!==undefined) records(data.vendors)
  records(data.activity)
  if (data.guests !== undefined) records(data.guests)
  if (data.seatingTables !== undefined) records(data.seatingTables)
  if (data.sections !== undefined) records(data.sections)
  const sections = new Set(data.sections?.map(c => c.id))
  for (const section of data.sections ?? []) {
    fields(section, 'id de en color icon')
    check(validCategory(section.id))
    for (const label of [section.de, section.en, section.icon]) {
      check(typeof label === 'string' && label.trim() && label.length <= 80)
    }
    check(typeof section.color === 'string' && /^#[0-9a-f]{6}$/i.test(section.color))
  }

  for (const row of [...data.tasks, ...data.payments, ...(data.vendors ?? []), ...(data.guests ?? []), ...(data.seatingTables ?? [])]) {
    check(strings(row.updatedBy) && (row.updatedAt === undefined || Number.isFinite(row.updatedAt)))
    if (strict) check(typeof row.updatedBy === 'string' && Number.isFinite(row.updatedAt))
  }
  for (const t of data.tasks) {
    fields(t, 'id title notes category status done time timelineDay assignee assigneeId priority dueDate important updatedAt updatedBy completedAt completedBy')
    check(typeof t.title === 'string' && t.title.trim() && validCategory(t.category))
    if (t.category.startsWith('section:')) check(sections.has(t.category))
    check(t.priority === undefined || ['low', 'medium', 'high'].includes(t.priority))
    check(t.assigneeId === undefined || (typeof t.assigneeId === 'string' && t.assigneeId.trim()))
    if ('done' in t) check(typeof t.done === 'boolean')
    check(TASK_STATUSES.includes(t.status) || (t.status == null && 'done' in t && typeof t.done === 'boolean'))
    check(strings(t.assignee, t.notes, t.completedBy) && date(t.dueDate))
    check(t.timelineDay === undefined || ['eve', 'am-tag', 'hidden'].includes(t.timelineDay))
    check(t.time === undefined || (typeof t.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)))
    check(t.completedAt === undefined || Number.isFinite(t.completedAt))
    check(t.important === undefined || typeof t.important === 'boolean')
  }
  for (const v of data.vendors ?? []) {
    fields(v,'id name service stage contact phone email contract followUp arrival arrived notes updatedAt updatedBy')
    check(typeof v.name==='string' && v.name.trim() && typeof v.service==='string' && v.service.trim())
    check(VENDOR_STAGES.includes(v.stage) && strings(v.contact,v.phone,v.email,v.contract,v.notes,v.arrival))
    check(v.arrived===undefined || typeof v.arrived==='boolean')
    check(date(v.followUp) && (!v.arrival || /^([01]\d|2[0-3]):[0-5]\d$/.test(v.arrival)))
    check(!v.contract || new URL(v.contract).protocol==='https:')
  }
  for (const p of data.payments) {
    fields(p, 'id name group transactions vendor vendorId amount paidAmount currency dueDate status notes updatedAt updatedBy')
    check(typeof p.name === 'string' && p.name.trim() && typeof p.currency === 'string' && p.currency.trim())
    check(['paid', 'partial', 'open'].includes(p.status) && money(p.amount) && money(p.paidAmount))
    check(strings(p.group) && (p.transactions === undefined || Array.isArray(p.transactions)))
    for (const entry of p.transactions ?? []) {
      fields(entry,'amount date')
      check(typeof entry.date === 'string' && !!entry.date && date(entry.date) &&
        Number.isFinite(entry.amount) && money(Math.abs(entry.amount)))
    }
    check(strings(p.vendor, p.vendorId, p.notes) && date(p.dueDate))
  }
  for (const g of data.guests ?? []) {
    check(g.family === undefined || (typeof g.family === 'string' && g.family.trim() && g.family.length <= 80))
    check(g.child === undefined || typeof g.child === 'boolean')
    check(g.phone === undefined || (typeof g.phone === 'string' && g.phone.length<=32 &&
      /^\+?\d{5,15}$/.test(g.phone.replace(/[ ()-]/g,''))))
    check(g.rsvpMaybe === undefined || (g.rsvpMaybe === true && g.status==='pending'))
    fields(g, 'id rsvpMaybe phone child family name plusOne status meal table notes updatedAt updatedBy')
    check(typeof g.name === 'string' && g.name.trim() && strings(g.meal, g.table, g.notes))
    check(['declined', 'confirmed', 'invited', 'pending'].includes(g.status))
    check(g.plusOne === undefined || (Number.isInteger(g.plusOne) && g.plusOne >= 0 && g.plusOne <= 59))
  }
  for (const t of data.seatingTables ?? []) {
    if (t.seats !== undefined) check(Array.isArray(t.seats) && t.seats.every(s=>s===null || typeof s==='string'))
    fields(t, 'id name capacity seats guestIds position footprint updatedAt updatedBy')
    check(typeof t.name === 'string' && t.name.trim() && Number.isSafeInteger(t.capacity) && t.capacity >= 1)
    if (t.footprint !== undefined) checkFootprint(t.footprint)
    if (t.position) fields(t.position, 'x y')
    if (t.position !== undefined) {
      check([t.position.x, t.position.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1))
    }
    check(Array.isArray(t.guestIds) && t.guestIds.every(id => typeof id === 'string'))
  }
  for (const a of data.activity) {
    fields(a, 'id ts user message kind')
    check(['guest', 'payment', 'task', 'system', 'seating'].includes(a.kind))
    check(typeof a.user === 'string' && typeof a.message === 'string' && Number.isFinite(a.ts))
  }
  const s = data.settings
  if (s !== undefined) {
    fields(s, 'coupleNames weddingDate venue totalBudget currency hall fixtures')
    check(typeof s.coupleNames === 'string' && typeof s.currency === 'string' && s.currency.trim())
    if (s.fixtures !== undefined) {
      records(s.fixtures)
      for (const f of s.fixtures) {
        fields(f, 'id name position footprint')
        fields(f.position, 'x y')
        check(!('guestIds' in f) && typeof f.name === 'string' && f.name.trim() && !data.seatingTables?.some(tb => tb.id === f.id))
        check([f.position.x, f.position.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1))
        checkFootprint(f.footprint)
      }
    }
    if (s.hall !== undefined) {
      fields(s.hall, 'width depth outline')
      check(s.hall.outline === undefined || validOutline(s.hall.outline))
      s.hall.outline?.forEach(p => fields(p, 'x y'))
      check([s.hall.width, s.hall.depth].every(n => Number.isFinite(n) && n >= 3 && n <= 100))
    }
    check(date(s.weddingDate) && strings(s.venue) && money(s.totalBudget))
  }
  // The server checks seat references against the full roster before accepting edits.
  if (strict) {
    check(data.tasks.every(t => TASK_STATUSES.includes(t.status)))
    return data
  }
  return migrate(data)
}

export type StorageIssue = 'corrupt' | 'unavailable' | 'conflict' | null

export function loadPlan(): { data: AppData; raw: string | null; issue: StorageIssue } {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(DATA_KEY)
    return { data: raw === null ? buildSeedData() : parsePlan(raw), raw, issue: null }
  } catch {
    return { data: buildSeedData(), raw, issue: raw === null ? 'unavailable' : 'corrupt' }
  }
}

export function savePlan(expected: string | null, raw: string): StorageIssue {
  try {
    if (localStorage.getItem(DATA_KEY) !== expected) return 'conflict'
    localStorage.setItem(DATA_KEY, raw)
    return null
  } catch {
    return 'unavailable'
  }
}

export function downloadPlan(raw: string) {
  if (native) return sendNative({type:'share',format:'json',text:raw})
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }))
  a.download = 'wedding-' + new Date().toISOString().slice(0, 10) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
