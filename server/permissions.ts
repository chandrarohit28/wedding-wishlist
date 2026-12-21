import type { Member } from '../src/access'
import { parsePlan } from '../src/persistence'
import { occupiedSeats, partySizes, reconcileSeats } from '../src/seating'
import type { AppData, Guest, SeatingTable, Task } from '../src/types'

export function projectPlan(data: AppData, { id, access }: Member): AppData {
  if (access.admin) return data
  const assigned = access.tasks === 'assigned-edit' || access.tasks === 'assigned-read'
  const tasks = access.tasks === 'none' ? [] : assigned
    ? data.tasks.filter(t => t.assigneeId === id)
    : data.tasks
  const visible = new Set(tasks.map(t => t.category))
  const { coupleNames, weddingDate, currency, venue, totalBudget } = data.settings
  const seating = access.guests !== 'none' && access.seating !== 'none'
  return {
    settings: { ...(seating ? { hall: data.settings.hall, fixtures: data.settings.fixtures } : {}), coupleNames, weddingDate, currency, venue, ...(access.budget ? { totalBudget } : {}) },
    activity: [],
    tasks,
    sections: access.tasks === 'none' ? [] : assigned
      ? data.sections?.filter(s => visible.has(s.id))
      : data.sections,
    vendors: access.vendors==='read' || access.vendors==='edit' ? data.vendors ?? [] : [],
    payments: access.payments === 'none' ? [] : data.payments,
    guests: access.guests === 'none' ? [] : seating ? data.guests
      : data.guests.map(({ table: _table, ...guest }) => guest),
    seatingTables: seating ? data.seatingTables ?? [] : [],
  }
}

function allow(condition: boolean): asserts condition {
  if (!condition) throw new Error('Forbidden change')
}

// Compare wire values independent of key order and omitted undefined fields.
function canonical(value: unknown) {
  return JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(key => [key, v[key]]))
    : v)
}

function same(a: unknown, b: unknown) {
  return canonical(a) === canonical(b)
}

function assignedEdits(data: Task[], visible: Task[], submitted: Task[]) {
  allow(submitted.length === visible.length)
  const updates = new Map<string, Task>()
  submitted.forEach((task, index) => {
    const original = visible[index]
    const { status, notes, updatedAt, updatedBy, completedAt, completedBy } = task
    const permitted = { ...original, status, notes, updatedAt, updatedBy, completedAt, completedBy }
    allow(same(permitted, task))
    updates.set(original.id, permitted)
  })
  return data.map(t => updates.get(t.id) ?? t)
}

type Edited = { id: string; updatedAt: number; updatedBy: string }

// Client timestamps and authors are never evidence of who made a change.
function stamp<T extends Edited>(before: T[], after: T[], member: Member, now: number): T[] {
  const prior = new Map(before.map(row => [row.id, row]))
  return after.map(row => {
    const original = prior.get(row.id)
    if (same(row, original)) return row
    return { ...row, updatedAt: now, updatedBy: member.name }
  })
}

function removeUnavailable(tables: SeatingTable[], guests: Guest[], before:Guest[]) {
  const eligible = new Set(guests.filter(g => g.status !== 'declined').map(g => g.id))
  const sizes=partySizes(before)
  return tables.map(t=>{
    const guestIds=t.guestIds.filter(id=>eligible.has(id))
    return guestIds.length===t.guestIds.length ? t : reconcileSeats({...t,guestIds},sizes,t)
  })
}

function validateTables(tables: SeatingTable[], guests: Guest[], before: SeatingTable[]) {
  const sizes = partySizes(guests.filter(g => g.status !== 'declined'))
  const capacities = new Map(before.map(t => [t.id, t.capacity]))
  const used = new Set<string>()
  for (const table of tables) {
    allow(table.capacity <= Math.max(60, capacities.get(table.id) ?? 0))
    allow(occupiedSeats(table, sizes) <= table.capacity)
    for (const id of table.guestIds) {
      allow(sizes.has(id) && !used.has(id))
      used.add(id)
    }
  }
}

export function mergePlan(data: AppData, submitted: unknown, member: Member): AppData {
  const { access } = member
  allow(access.admin || access.tasks === 'edit' || access.tasks === 'assigned-edit' ||
    access.vendors === 'edit' || access.payments === 'edit' || access.guests === 'edit' || access.seating === 'edit')
  allow(!!submitted && typeof submitted === 'object' && !Array.isArray(submitted))
  const input = parsePlan(JSON.stringify({ activity: [], ...submitted }), 'submission')
  const tables = data.seatingTables ?? []
  if (access.admin) {
    validateTables(input.seatingTables!, input.guests, tables)
    if (!input.vendors && data.vendors) input.vendors=data.vendors
    return input
  }

  const view = projectPlan(data, member)
  const result = { ...data }
  const settings = { ...view.settings }
  if (access.seating === 'edit') {
    settings.hall = input.settings.hall
    settings.fixtures = input.settings.fixtures
    result.settings = { ...data.settings, hall: settings.hall, fixtures: settings.fixtures }
  }
  allow(same(input.settings, settings) && input.activity.length === 0)
  const now = Date.now()
  if (access.tasks === 'edit') {
    result.sections = input.sections
    result.tasks = input.tasks
  } else {
    allow(same(input.sections, view.sections))
    if (access.tasks === 'assigned-edit') {
      result.tasks = assignedEdits(data.tasks, view.tasks, input.tasks)
    } else allow(same(input.tasks, view.tasks))
  }
  if (result.tasks !== data.tasks) {
    const previous = new Map(data.tasks.map(t => [t.id, t]))
    result.tasks = stamp(data.tasks, result.tasks, member, now).map(task => {
      const old = previous.get(task.id)
      if (same(old, task)) return task
      if (task.status !== 'done') return { ...task, completedAt: undefined, completedBy: undefined }
      if (old?.status === 'done') return { ...task, completedAt: old.completedAt, completedBy: old.completedBy }
      return { ...task, completedAt: now, completedBy: member.name }
    })
  }
  if (access.vendors === 'edit') {
    result.vendors=stamp(data.vendors ?? [],input.vendors ?? data.vendors ?? [],member,now)
  } else allow(same(input.vendors ?? [],view.vendors ?? []))

  if (access.payments === 'edit') {
    allow(input.payments.every(p => p.currency === data.settings.currency &&
      (p.amount === undefined || Math.round((p.paidAmount ?? 0) * 100) <= Math.round(p.amount * 100))))
    result.payments = stamp(data.payments, input.payments, member, now)
  } else allow(same(input.payments, view.payments))

  if (access.guests === 'edit') {
    const previous = new Map(data.guests.map(g => [g.id, g]))
    result.guests = stamp(data.guests, input.guests.map(g => {
      // Old free-form tags are historical data, not a way to assign a table.
      const table = previous.get(g.id)?.table
      allow(g.table === undefined || g.table === table)
      return { ...g, table }
    }), member, now)
  } else allow(same(input.guests, view.guests))

  let nextTables = input.seatingTables!
  if (access.seating !== 'edit') {
    nextTables = removeUnavailable(tables, result.guests, data.guests)
    // The guest reducer can also remove deleted/declined guests in a read-only
    // seating view. Only accept that exact derived change, ignoring its stamps.
    if (!same(input.seatingTables, view.seatingTables)) {
      const strip = (rows: SeatingTable[]) => rows.map(({ updatedBy: _by, updatedAt: _at, ...row }) => row)
      allow(access.guests === 'edit' && access.seating === 'read' &&
        same(strip(input.seatingTables!), strip(nextTables)))
    }
  }
  if (!same(result.guests, data.guests) || !same(nextTables, tables)) {
    validateTables(nextTables, result.guests, tables)
  }
  result.seatingTables = stamp(tables, nextTables, member, now)
  const changes = (['settings', 'sections', 'tasks', 'payments', 'vendors', 'guests', 'seatingTables'] as const)
    .filter(key => !same(data[key], result[key]))
  if (changes.length) {
    result.activity = [{
      id: crypto.randomUUID(), ts: now, user: member.name, kind: 'system' as const,
      message: 'Updated ' + changes.map(key => key === 'seatingTables' ? 'seating' : key).join(', '),
    }, ...data.activity].slice(0, 200)
  }
  return result
}
