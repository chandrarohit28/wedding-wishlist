import { describe, expect, it } from 'vitest'
import { CATEGORIES, SEED_TASKS, SEED_PAYMENTS } from './seed'

const catIds = new Set(CATEGORIES.map((c) => c.id))

describe('seed data integrity', () => {
  it('has a healthy number of imported tasks', () => {
    expect(SEED_TASKS.length).toBeGreaterThan(100)
  })

  it('has unique task ids', () => {
    const ids = new Set(SEED_TASKS.map((t) => t.id))
    expect(ids.size).toBe(SEED_TASKS.length)
  })

  it('every task references a known category', () => {
    for (const t of SEED_TASKS) {
      expect(catIds.has(t.category)).toBe(true)
    }
  })

  it('task titles are clean (no artifacts, no empty strings)', () => {
    for (const t of SEED_TASKS) {
      expect(t.title.trim().length).toBeGreaterThan(0)
      expect(t.title).not.toContain('.then')
      // no stray Cyrillic characters that sneaked in during import
      expect(t.title).not.toMatch(/[Ѐ-ӿ]/)
    }
  })

  it('payments have a status and currency', () => {
    for (const p of SEED_PAYMENTS) {
      expect(['open', 'partial', 'paid']).toContain(p.status)
      expect(p.currency).toBeTruthy()
    }
  })
})
