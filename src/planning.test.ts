import { categoriesFor } from './seed'
import { expect, test } from 'vitest'
import type { Payment, Task } from './types'
import { parseMoney, paymentTotals, paymentStatusOf, recordAdvance, isAssigned, sortedTasks } from './planning'

const bill: Payment = { id: 'a', name: 'Flowers', amount: 0.3, paidAmount: 0.1, status: 'open', updatedBy: 'A', updatedAt: 0, currency: '€' }

test('recognizes localized decimal inputs and rejects malformed or unsafe amounts', () => {
  expect(parseMoney(' 10,05 ')).toBe(10.05)
  expect(parseMoney('.5')).toBe(0.5)
  for (const raw of ['', '-2', '3.001', '1e6', '1,000.00', 'Infinity', '99999999999999999']) {
    expect(parseMoney(raw)).toBeUndefined()
  }
})

test('old settled invoices count as fully paid, reopening preserves deposits', () => {
  const settled: Payment = { ...bill, status: 'paid' }
  expect(paymentTotals([settled])).toEqual({ total: 0.3, paid: 0.3, remaining: 0, unknown: 0 })
  expect(recordAdvance(settled, '1')).toBeUndefined()
  expect(paymentTotals([bill])).toEqual({ total: 0.3, paid: 0.1, remaining: 0.2, unknown: 0 })
  expect(paymentStatusOf(bill)).toBe('partial')
})

test('advances reconcile exactly and cannot exceed the remaining balance', () => {
  expect(recordAdvance(bill, '0,20')).toMatchObject({ paidAmount: 0.3, status: 'paid' })
  for (const raw of ['0', '0.21', '-1', '0.001']) expect(recordAdvance(bill, raw)).toBeUndefined()
})

test('unknown quotes count only the deposit and stay distinct from zero-cost items', () => {
  expect(paymentTotals([{ ...bill, amount: undefined }])).toEqual({ total: 0.1, paid: 0.1, remaining: 0, unknown: 1 })
  expect(paymentStatusOf({ ...bill, amount: 0, paidAmount: 0 })).toBe('paid')
})

const task: Task = { id: 't', title: 'Book', status: 'not-started', category: 'kaufen', updatedAt: 0, updatedBy: 'A' }

test('changing status keeps the original position unless status sorting is selected', () => {
  const done: Task = { ...task, id: 'd', status: 'done' }
  const dated: Task = { ...task, id: 'a', title: 'Ask', dueDate: '2027-01-01', status: 'in-progress' }
  const tasks = [done, dated, task]
  expect(sortedTasks(tasks, 'original', 'en')).toEqual([done, dated, task])
  expect(sortedTasks(tasks, 'status', 'en')).toEqual([task, dated, done])
  expect(sortedTasks(tasks, 'deadline', 'en')).toEqual([dated, done, task])
  expect(sortedTasks(tasks, 'title', 'en')).toEqual([dated, done, task])
  expect(tasks).toEqual([done, dated, task])
})

test('priorities are stable and retain legacy important flags as high priority', () => {
  const high = { ...task, important: true }
  const low = { ...high, priority: 'low' as const }
  const medium = { ...task, priority: 'medium' as const }
  expect(sortedTasks([low, medium, task, high], 'priority', 'de')).toEqual([high, medium, task, low])
})

test('empty sections remain configurable and old custom categories survive migration', () => {
  expect(categoriesFor([], [])).toEqual([])
  expect(categoriesFor([]).find(c => c.id === 'deko')).toBeDefined()
  const custom: Task = { ...task, category: 'custom:Banquet' }
  const sections = categoriesFor([custom, custom], [])
  expect(sections.map(c => c.en)).toEqual(['Banquet'])
  expect(categoriesFor([], sections)).toEqual(sections)
  const renamed = [{ ...sections[0], en: 'Dinner' }]
  expect(categoriesFor([custom], renamed)).toEqual(renamed)
})

test('member assignment never falls back to display name for a shared plan', () => {
  const assigned = { ...task, assignee: 'Sam', assigneeId: '1' }
  expect(isAssigned(assigned, '1', 'Chris')).toBe(true)
  expect(isAssigned(assigned, '2', 'Sam')).toBe(false)
  expect(isAssigned({ ...task, assignee: 'Sam' }, '1', 'Sam')).toBe(false)
  expect(isAssigned({ ...task, assignee: 'Sam' }, null, 'SAM')).toBe(true)
})
