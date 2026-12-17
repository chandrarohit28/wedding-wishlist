import type { Guest, SeatingTable } from './types'

/** A fresh, collision-safe id for a seating table. */
export function uid(prefix: string): string {
  return `${prefix}-${crypto.getRandomValues(new Uint32Array(4)).join('-')}`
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
  const sizes = partySizes(guests)
  const seated = assignMap(tables)
  return seatable.every((g) => seated.has(g.id))
    && tables.every(t => occupiedSeats(t, sizes) <= t.capacity)
    && tables.reduce((n, t) => n + t.guestIds.length, 0) === seatable.length
}

export function partySize(g: Guest) {
  return 1 + (g.plusOne ?? 0)
}

export function partySizes(guests: Guest[]) {
  return new Map(guests.map(g => [g.id, partySize(g)]))
}

export function occupiedSeats(table: SeatingTable, sizes: Map<string, number>) {
  return table.guestIds.reduce((n, id) => n + (sizes.get(id) ?? 1), 0)
}

export function freeSeats(table: SeatingTable, sizes: Map<string, number>) {
  return Math.max(0, table.capacity - occupiedSeats(table, sizes))
}

/** A pleasant round table size that fits N people. */
export function suggestCapacity(count: number): number {
  const sizes = [4, 6, 8, 10, 12, 14, 16, 18, 20]
  for (const s of sizes) if (count <= s) return s
  return Math.ceil(count / 2) * 2
}

/** The smallest k ≥ 1 so that `${prefix}k` is not among the names. */
export function nextTableNumber(names: string[], prefix: string): number {
  const used = new Set(names.map(n => n.trim().toLowerCase()))
  let k = 1
  while (used.has(`${prefix.toLowerCase()}${k}`)) k++
  return k
}

/** Seat larger parties first, preserving assignments. Never split a party. */
export function placeGuests(
  tables: SeatingTable[],
  candidates: Guest[],
  tablePrefix: string,
  user: string,
  now = Date.now(),
  roster = candidates,
  allowGrowth = false,
) {
  const ts = tables.map(t => ({ ...t, guestIds: [...t.guestIds] }))
  const sizes = partySizes(roster)
  const seated = assignMap(ts)
  const used = new Map(ts.map(t => [t.id, occupiedSeats(t, sizes)]))
  const waiting = seatableGuests(candidates).sort((a, b) =>
    partySize(b) - partySize(a) || a.name.localeCompare(b.name))
  let placed = 0
  let grew = false
  for (const guest of waiting) {
    if (seated.has(guest.id)) continue
    const size = partySize(guest)
    let target: SeatingTable | undefined
    let bestFree = -Infinity
    for (const table of ts) {
      const room = table.capacity - (used.get(table.id) ?? 0)
      if (room > bestFree) {
        bestFree = room
        target = table
      }
    }
    if (target && bestFree < size) {
      const needed = (used.get(target.id) ?? 0) + size
      if (allowGrowth && needed <= 24) {
        target.capacity = Math.ceil(needed / 2) * 2
        grew = true
      } else {
        target = undefined
      }
    }
    if (!target) {
      target = {
        id: uid('seat'),
        name: tablePrefix + nextTableNumber(ts.map(t => t.name), tablePrefix),
        capacity: Math.max(8, suggestCapacity(size)),
        guestIds: [],
        updatedAt: now,
        updatedBy: user,
      }
      ts.push(target)
    }
    target.guestIds.push(guest.id)
    target.updatedAt = now
    target.updatedBy = user
    used.set(target.id, (used.get(target.id) ?? 0) + size)
    seated.set(guest.id, target.id)
    placed++
  }
  return { tables: ts, placed, newTables: ts.length - tables.length, grew }
}

export function autoArrange(
  tables: SeatingTable[],
  guests: Guest[],
  tablePrefix: string,
  user: string,
  now = Date.now(),
  allowGrowth = true,
) {
  const result = placeGuests(tables, guests, tablePrefix, user, now, guests, allowGrowth && tables.length > 0)
  return { ...result, created: result.newTables > 0, seated: result.placed }
}

/** Replace a single table's roster atomically. Removed parties return to the
 * waiting list, transferred parties leave their previous table. */
export function assignTable(
  tables: SeatingTable[],
  guests: Guest[],
  tableId: string,
  selected: ReadonlySet<string>,
  user: string,
  now = Date.now(),
): SeatingTable[] | null {
  const target = tables.find(t => t.id === tableId)
  if (!target) return null
  const sizes = partySizes(seatableGuests(guests))
  let count = 0
  for (const id of selected) {
    const size = sizes.get(id)
    if (!size) return null
    count += size
  }
  if (count > target.capacity) return null
  return tables.map(t => {
    const guestIds = t.id === tableId ? [...selected] : t.guestIds.filter(id => !selected.has(id))
    if (t.guestIds.length === guestIds.length && guestIds.every((id, i) => t.guestIds[i] === id)) return t
    return { ...t, guestIds, updatedAt: now, updatedBy: user }
  })
}

/** Move one guest to another table (or to no table at all). */
export function moveGuest(
  tables: SeatingTable[],
  guestId: string,
  toTableId: string | null,
  user: string,
  now: number = Date.now(),
): SeatingTable[] {
  if (toTableId !== null) {
    const target = tables.find(t => t.id === toTableId)
    if (!target || target.guestIds.includes(guestId)) return tables
  }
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
export function parseGuestNames(text: string, guests: Guest[]) {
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

  const normalize = (name: string) => name.trim().replace(/\s+/g, ' ').normalize().toLowerCase()
  const lookup = new Map<string, Guest | null>()
  for (const g of guests) {
    const key = normalize(g.name)
    lookup.set(key, lookup.has(key) ? null : g)
  }

  const known = new Map<string, Guest>()
  const unknown = new Map<string, string>()
  const ambiguous = new Map<string, string>()
  for (const line of lines) {
    const key = normalize(line)
    const g = lookup.get(key)
    if (g) known.set(g.id, g)
    else if (g === null) ambiguous.set(key, line)
    else if (!unknown.has(key)) unknown.set(key, line)
  }
  return { known: [...known.values()], unknown: [...unknown.values()], ambiguous: [...ambiguous.values()] }
}

/** "Anna Müller" → "AM", for the little seat avatars. */
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
}
