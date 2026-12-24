import { familyGroups } from './families'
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

export function awaitingReply(guests:Guest[]) {
  return guests.reduce((n,g)=>n+(!g.rsvpMaybe && (g.status==='pending'||g.status==='invited') ? partySize(g) : 0),0)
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

export type SeatAddress = {tableId:string; index:number}

// Keep existing place numbers after edits, then fill vacancies with new arrivals.
// A companion has a distinct place but shares the lead guest's table assignment.
export function seatLayout(table: SeatingTable, sizes: Map<string,number>) {
  const people = new Map<string,{id:string;i:number}>()
  for (const id of table.guestIds) {
    for(let i=0;i<(sizes.get(id) ?? 1);i++) people.set(i+':'+id,{id,i})
  }
  const remaining = new Set(people.keys())
  const n = Math.max(people.size,Math.min(60,table.capacity))
  const slots = Array.from({length:n},(_,i)=>{
    const key=table.seats?.[i]
    return key && remaining.delete(key) ? key : null
  })
  const waiting=remaining.values()
  return slots.map(key=>people.get(key ?? waiting.next().value ?? '') ?? null)
}

type Layout = ReturnType<typeof seatLayout>
function withSeats(table:SeatingTable, layout:Layout) {
  return {...table,seats:layout.map(p=>p ? p.i+':'+p.id : null)}
}

// Preserve gaps when someone leaves a table, including plans saved before numbered seats.
export function reconcileSeats(table:SeatingTable, sizes:Map<string,number>, previous?:SeatingTable) {
  if(!table.guestIds.length) {
    const {seats: _unused,...empty}=table
    return empty
  }
  const base=table.seats || !previous ? table : withSeats(table,seatLayout(previous,sizes))
  return withSeats(table,seatLayout(base,sizes))
}

export function changeSeats(tables:SeatingTable[], sizes:Map<string,number>, from:SeatAddress, to:SeatAddress, user:string) {
  const source=tables.find(t=>t.id===from.tableId)
  const target=tables.find(t=>t.id===to.tableId)
  if(!source || !target) return tables
  const a=seatLayout(source,sizes)
  const b=source===target ? a : seatLayout(target,sizes)
  const guest=a[from.index], other=b[to.index]
  if(!guest || other===undefined || guest===other) return tables
  const now=Date.now()
  if(source===target) {
    a[from.index]=other
    a[to.index]=guest
    return tables.map(t=>t===source ? withSeats({...t,updatedBy:user,updatedAt:now},a) : t)
  }
  // Exchange entire parties across tables. Keep everyone else in place.
  function exchange(table:SeatingTable, seats:Layout, index:number, incoming:Layout[number]) {
    const leaving=seats[index]
    const ids=table.guestIds.filter(id=>id!==leaving?.id)
    const next=seats.map(p=>p?.id===leaving?.id ? null : p)
    if(incoming) ids.push(incoming.id)
    next[index]=incoming
    const updated=withSeats({...table,guestIds:ids,updatedBy:user,updatedAt:now},next)
    if(occupiedSeats(updated,sizes)>updated.capacity) return null
    return withSeats(updated,seatLayout(updated,sizes))
  }
  const left=exchange(source,a,from.index,other)
  const right=exchange(target,b,to.index,guest)
  if(!left || !right) return tables
  return tables.map(t=>t===source ? left : t===target ? right : t)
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
  const unique = new Map(seatableGuests(candidates).map(g=>[g.id,g]))
  const groups = familyGroups([...unique.values()].filter(g=>!seated.has(g.id)))
  const count = (group:Guest[]) => group.reduce((sum,g)=>sum+partySize(g),0)
  const waiting = groups.flatMap(group=> count(group)<=60 ? [group] : group.map(g=>[g]))
    .sort((a,b)=>count(b)-count(a) || a[0].name.localeCompare(b[0].name))
  let placed = 0
  let grew = false
  for (const group of waiting) {
    const size = count(group)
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
    target.guestIds.push(...group.map(g=>g.id))
    target.updatedAt = now
    target.updatedBy = user
    used.set(target.id, (used.get(target.id) ?? 0) + size)
    placed += group.length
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
