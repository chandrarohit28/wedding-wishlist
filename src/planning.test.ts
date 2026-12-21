import { expect, test } from 'vitest'
import type { Payment, Task } from './types'
import { withTransaction, parseMoney, paymentTotals, paymentStatusOf, recordAdvance, taskOrder } from './planning'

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

test('open tasks with deadlines come first, ties prioritize important tasks', () => {
  const task: Task = { id: 't', title: 'Book', status: 'not-started', category: 'kaufen', updatedAt: 0, updatedBy: 'A' }
  const dated: Task = { ...task, dueDate: '2027-01-01', status: 'in-progress' }
  const important = { ...dated, important: true }
  const done: Task = { ...dated, status: 'done' }
  expect([task, done, dated, important].sort(taskOrder)).toEqual([important, dated, task, done])
})

test('dated advances, settling and undo preserve earlier deposits without rounding drift',()=>{
  const partial=withTransaction(bill,recordAdvance(bill,'0.07')!,'2026-01-10')
  const settled=withTransaction(partial,{...partial,status:'paid'},'2026-02-01')
  const reopened=withTransaction(settled,{...settled,status:'partial'},'2026-02-02')
  expect(reopened.transactions).toEqual([
    {date:'2026-01-10',amount:0.07},{date:'2026-02-01',amount:0.13},{date:'2026-02-02',amount:-0.13}
  ])
  expect(paymentTotals([reopened]).remaining).toBe(0.13)
})
