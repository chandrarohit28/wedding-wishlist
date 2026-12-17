import { describe, expect, it } from 'vitest'
import {
  autoArrange,
  assignMap,
  isSeatingComplete,
  moveGuest,
  nextTableNumber,
  parseGuestNames,
  placeGuests,
  suggestCapacity,
} from './seating'
import type { Guest, SeatingTable } from './types'

const guests: Guest[] = [
  { id: 'g1', name: 'Anna', status: 'confirmed', updatedAt: 0, updatedBy: 'x' },
  { id: 'g2', name: 'Ben', status: 'invited', updatedAt: 0, updatedBy: 'x' },
  { id: 'g3', name: 'Clara', status: 'declined', updatedAt: 0, updatedBy: 'x' },
  { id: 'g4', name: 'Felix', status: 'pending', updatedAt: 0, updatedBy: 'x' },
]

const mk = (id: string, name: string, capacity: number, guestIds: string[] = []): SeatingTable => ({
  id,
  name,
  capacity,
  guestIds,
  updatedAt: 0,
  updatedBy: 'x',
})

describe('seating plan logic', () => {
  it('pastes names and matches them to known guests', () => {
    const { known, unknown } = parseGuestNames('Anna\nBen, Felix (mit Kind)', guests)
    expect(known.map((g) => g.name)).toEqual(['Anna', 'Ben', 'Felix'])
    expect(unknown).toEqual([])
  })

  it('handles tab-separated (TSV / Excel / Google Sheets copy-paste)', () => {
    const { known, unknown } = parseGuestNames('Anna\tBen\tFelix', guests)
    expect(known.map((g) => g.name)).toEqual(['Anna', 'Ben', 'Felix'])
    expect(unknown).toEqual([])
  })

  it('handles CRLF (Windows) line endings', () => {
    const { known, unknown } = parseGuestNames('Anna\r\nBen\r\nFelix', guests)
    expect(known.map((g) => g.name)).toEqual(['Anna', 'Ben', 'Felix'])
    expect(unknown).toEqual([])
  })

  it('handles CR (classic Mac) line endings', () => {
    const { known, unknown } = parseGuestNames('Anna\rBen\rFelix', guests)
    expect(known.map((g) => g.name)).toEqual(['Anna', 'Ben', 'Felix'])
    expect(unknown).toEqual([])
  })

  it('flags names that are not known guests', () => {
    const { known, unknown } = parseGuestNames('Anna\nGreta', guests)
    expect(known.map((g) => g.name)).toEqual(['Anna'])
    expect(unknown).toEqual(['Greta'])
  })

  it('ignores declined guests when checking completeness', () => {
    const tables = [mk('t1', 'T1', 4, ['g1', 'g2', 'g4'])]
    expect(isSeatingComplete(tables, guests)).toBe(true) // Clara declined, not seatable
    const missing = [mk('t1', 'T1', 2, ['g1', 'g2'])]
    expect(isSeatingComplete(missing, guests)).toBe(false)
  })

  it('moves a guest between tables without duplicates', () => {
    const tables = [mk('t1', 'T1', 4, ['g1']), mk('t2', 'T2', 4, ['g2'])]
    const next = moveGuest(tables, 'g1', 't2', 'x')
    const map = assignMap(next)
    expect(map.get('g1')).toBe('t2')
    expect(next[0].guestIds).toEqual([])
    expect(next[1].guestIds).toEqual(['g2', 'g1'])
  })

  it('unseats a guest when moved to null', () => {
    const next = moveGuest([mk('t1', 'T1', 4, ['g1', 'g2'])], 'g1', null, 'x')
    expect(assignMap(next).size).toBe(1)
    expect(next[0].guestIds).toEqual(['g2'])
  })

  it('auto-arrange seats everyone still missing and grows tables when full', () => {
    const tables = [mk('t1', 'T1', 2, ['g1', 'g2'])] // full, small
    const res = autoArrange(tables, guests, 'T', 'x')
    const map = assignMap(res.tables)
    // Anna & Ben stay put; Felix lands at the grown table
    expect(map.get('g1')).toBe('t1')
    expect(map.get('g2')).toBe('t1')
    expect(map.get('g4')).toBe('t1')
    expect(res.grew).toBe(true)
    expect(res.tables[0].capacity).toBe(4)
  })

  it('auto-arrange creates tables when none exist', () => {
    const res = autoArrange([], guests, 'T', 'x')
    expect(res.created).toBe(true)
    expect(isSeatingComplete(res.tables, guests)).toBe(true)
    // everyone seatable is seated exactly once
    const ids = res.tables.flatMap((t) => t.guestIds)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.sort()).toEqual(['g1', 'g2', 'g4'])
  })

  it('list import fills free seats and creates tables beyond capacity', () => {
    const tables = [mk('t1', 'T1', 2, [])]
    const res = placeGuests(tables, [guests[0], guests[1], guests[3]], 'T', 'x')
    expect(res.placed).toBe(3)
    expect(res.newTables).toBe(1)
    expect(res.tables.length).toBe(2)
    const map = assignMap(res.tables)
    // two guests share the original table, the third rides the new one
    expect(map.get('g1')).toBe('t1')
    expect(map.get('g2')).toBe('t1')
    expect(map.get('g4')).not.toBe('t1')
  })

  it('suggests a round capacity that fits the count', () => {
    expect(suggestCapacity(3)).toBe(4)
    expect(suggestCapacity(8)).toBe(8)
    expect(suggestCapacity(9)).toBe(10)
    expect(suggestCapacity(1)).toBe(4)
  })

  it('computes the next free table number', () => {
    expect(nextTableNumber([], 'T')).toBe(1)
    expect(nextTableNumber(['T1', 'T2', 'T5'], 'T')).toBe(3)
  })
})
