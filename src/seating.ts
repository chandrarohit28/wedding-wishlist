import type { Guest, SeatingTable } from './types'

/** A fresh, collision-safe id for a seating table. */
export function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

/** Guests that may be seated — everyone except hard declinations. */
export function seatableGuests(guests: Guest[]): Guest[] {
  return guests.filter((g) => g.status !== 'declined')
}

/** Map of guestId → tableId, built from every table's guest list. */
export function assignMap(tables: SeatingTable[]): Map<string, string> {
  const m = new Map<string, string>()
  for (const t of tables) for (const id of t.guestIds) m.set(id, t.id)
  return m
}

export function seatedGuestIds(tables: SeatingTable[]): string[] {
  return [...assignMap(tables).keys()]
}

/** True when every seatable guest sits at some table. */
export function isSeatingComplete(tables: SeatingTable[], guests: Guest[]): boolean {
  const seatable = seatableGuests(guests)
  if (seatable.length === 0) return false
  const seated = assignMap(tables)
  return seatable.every((g) => seated.has(g.id))
}

export function freeSeats(t: SeatingTable): number {
  return Math.max(0, t.capacity - t.guestIds.length)
}

/** How many guests are squeezed onto the table beyond its capacity. */
export function tableOverseats(t: SeatingTable): number {
  return Math.max(0, t.guestIds.length - t.capacity)
}

/** A pleasant round table size that fits N people. */
export function suggestCapacity(count: number): number {
  const sizes = [4, 6, 8, 10, 12, 14, 16, 18, 20]
  for (const s of sizes) if (count <= s) return s
  return Math.ceil(count / 2) * 2
}

/** The smallest k ≥ 1 so that `${prefix}k` is not among the names. */
export function nextTableNumber(names: string[], prefix: string): number {
  const used = new Set(names)
  let k = 1
  while (used.has(`${prefix}${k}`)) k++
  return k
}

/**
 * The best table for a new guest: most free seats first, then least loaded.
 * Returns null when there are no tables at all.
 */
export function pickTable(ts: SeatingTable[]): SeatingTable | null {
  let best: SeatingTable | null = null
  for (const t of ts) {
    if (best === null) {
      best = t
      continue
    }
    const bestFree = best.capacity - best.guestIds.length
    const tFree = t.capacity - t.guestIds.length
    if (tFree > bestFree || (tFree === bestFree && t.guestIds.length < best.guestIds.length)) best = t
  }
  return best
}

export interface AutoPlanResult {
  tables: SeatingTable[]
  created: boolean
  grew: boolean
  seated: number
}

/**
 * One-tap seating plan: keeps existing placements, then seats everyone who is
 * still missing — growing tables (up to 24 seats each) when space runs out,
 * and creating fresh tables when there is none at all.
 */
export function autoArrange(
  tables: SeatingTable[],
  guests: Guest[],
  tablePrefix: string,
  user: string,
  now: number = Date.now(),
): AutoPlanResult {
  const seated = assignMap(tables)
  const toSeat = seatableGuests(guests)
    .filter((g) => !seated.has(g.id))
    .sort((a, b) => a.name.localeCompare(b.name))

  let ts = tables.map((t) => ({ ...t, guestIds: [...t.guestIds] }))
  let created = false

  if (ts.length === 0 && toSeat.length > 0) {
    const count = Math.max(1, Math.ceil(toSeat.length / 8))
    const cap = suggestCapacity(Math.ceil(toSeat.length / count))
    ts = Array.from({ length: count }, (_, i) => ({
      id: uid('seat'),
      name: `${tablePrefix}${i + 1}`,
      capacity: cap,
      guestIds: [],
      updatedAt: now,
      updatedBy: user,
    }))
    created = true
  }

  let grew = false
  for (let i = 0; i < toSeat.length && ts.length > 0; i++) {
    const free = ts.reduce((s, t) => s + Math.max(0, t.capacity - t.guestIds.length), 0)
    if (free >= toSeat.length - i) break
    let smallest: SeatingTable | null = null
    for (const t of ts) {
      if (t.capacity >= 24) continue
      if (!smallest || t.capacity < smallest.capacity) smallest = t
    }
    if (!smallest) break
    smallest.capacity += 2
    smallest.updatedAt = now
    smallest.updatedBy = user
    grew = true
  }

  let placedCount = 0
  for (const g of toSeat) {
    const best = pickTable(ts)
    if (best && best.capacity - best.guestIds.length > 0) {
      best.guestIds.push(g.id)
      best.updatedAt = now
      best.updatedBy = user
      placedCount++
    }
  }

  return { tables: ts, created, grew, seated: placedCount }
}

export interface ImportResult {
  tables: SeatingTable[]
  placed: number
  newTables: number
}

/**
 * List import: place the given guests wherever a free seat exists, creating
 * fresh tables when everything is full.
 */
export function placeGuests(
  tables: SeatingTable[],
  known: Guest[],
  tablePrefix: string,
  user: string,
  now: number = Date.now(),
): ImportResult {
  let ts = tables.map((t) => ({ ...t, guestIds: [...t.guestIds] }))
  const alreadySeated = assignMap(ts)
  let placed = 0
  let newTables = 0

  for (const g of known) {
    if (alreadySeated.has(g.id)) continue
    const best = pickTable(ts)
    if (best && best.capacity - best.guestIds.length > 0) {
      best.guestIds.push(g.id)
      best.updatedAt = now
      best.updatedBy = user
      placed++
    } else {
      const nt: SeatingTable = {
        id: uid('seat'),
        name: `${tablePrefix}${nextTableNumber(ts.map((x) => x.name), tablePrefix)}`,
        capacity: 8,
        guestIds: [g.id],
        updatedAt: now,
        updatedBy: user,
      }
      ts = [...ts, nt]
      newTables++
      placed++
    }
  }

  return { tables: ts, placed, newTables }
}

/** Move one guest to another table (or to no table at all). */
export function moveGuest(
  tables: SeatingTable[],
  guestId: string,
  toTableId: string | null,
  user: string,
  now: number = Date.now(),
): SeatingTable[] {
  return tables.map((t) => {
    const has = t.guestIds.includes(guestId)
    const target = t.id === toTableId
    if (!has && !target) return t
    let guestIds: string[]
    if (has) guestIds = t.guestIds.filter((id) => id !== guestId)
    else guestIds = [...t.guestIds, guestId]
    return { ...t, guestIds, updatedAt: now, updatedBy: user }
  })
}

/**
 * Parse a pasted list of names. Splits on line breaks (CRLF / LF), commas,
 * semicolons, or tabs — so it works with plain text lists, CSV, TSV (Excel
 * / Google Sheets copy-paste), and Mac or Windows line endings.
 *
 * Bracketed asides like "Anna (mit Kind)" are stripped before matching, so
 * known guests are found even with annotations.
 */
export function parseGuestNames(text: string, guests: Guest[]): { known: Guest[]; unknown: string[] } {
  const lines = text
    .split(/\r?\n|\r|[,;]\s*|\t/)
    .map((l) =>
      l
        .replace(/\([^)]*\)/g, '')
        .replace(/\[[^\]]*\]/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim(),
    )
    .filter(Boolean)

  const lookup = new Map<string, Guest>()
  for (const g of guests) lookup.set(g.name.trim().toLowerCase(), g)

  const known = new Map<string, Guest>()
  const unknown = new Set<string>()
  for (const line of lines) {
    const g = lookup.get(line.toLowerCase())
    if (g) known.set(g.id, g)
    else unknown.add(line)
  }
  return { known: [...known.values()], unknown: [...unknown] }
}

/** "Anna Müller" → "AM", for the little seat avatars. */
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
}
