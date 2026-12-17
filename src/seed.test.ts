import { describe, expect, it } from 'vitest'
import { buildSeedData, CATEGORY_IDS, starterTasks } from './seed'
import { calendar, deadlines } from './calendar'
import { formatMoney } from './money'

describe('Wedding setup', () => {
  it('starts private and empty with independent plans', () => {
    const plan = buildSeedData()
    expect(plan.guests).toEqual([])
    expect(plan.payments).toEqual([])
    expect(plan.tasks).toEqual([])
    expect(plan.tasks).not.toBe(buildSeedData().tasks)
  })
  it('fits a shorter engagement across leap day and clock changes', () => {
    const tasks = starterTasks('en', 'Sam', '2028-04-04', new Date(2028, 1, 21, 23))
    expect(tasks).toHaveLength(16)
    expect(new Set(tasks.map(t => t.id)).size).toBe(tasks.length)
    expect(tasks[0].dueDate).toBe('2028-02-21')
    expect(tasks[tasks.length - 1].dueDate).toBe('2028-04-04')
    expect(tasks.every(t => CATEGORY_IDS.includes(t.category))).toBe(true)
    expect(starterTasks('de', 'Sam')[0].title).not.toBe(tasks[0].title)
    expect(starterTasks('de', 'Sam').every(t => !t.dueDate)).toBe(true)
  })
  it('shows cents in the selected locale', () => {
    expect(formatMoney(125.1, '€', 'de')).toContain('125,10')
    expect(formatMoney(125.1, '£', 'en')).toBe('£125.10')
  })
  it('exports only open deadlines plus the wedding, escaping and folding text', () => {
    const plan = buildSeedData()
    plan.settings.weddingDate = '2030-10-10'
    plan.tasks = starterTasks('en', 'Sam', plan.settings.weddingDate, new Date(2029, 0, 1)).slice(0, 2)
    plan.tasks[0].status = 'done'
    plan.tasks[1].title = 'Dinner, drinks\nEND:VEVENT' + '🌸'.repeat(60)
    plan.payments = [{ id: '1', name: 'Band', currency: '€', dueDate: '2029-01-05', status: 'open', updatedBy: 'Sam', updatedAt: 1 }]
    expect(deadlines(plan)[0].title).toBe('Band')
    const file = calendar(plan, 'en')
    expect(file.match(/\r\nBEGIN:VEVENT/g)).toHaveLength(3)
    expect(file).toContain('Dinner\\, drinks\\nEND:VEVENT')
    expect(file.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)).toBe(true)
  })
})
