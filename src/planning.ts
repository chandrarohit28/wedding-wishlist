import { STATUS_PROGRESS } from './types'
import type { Payment, PaymentStatus, Task } from './types'

// Keep arithmetic in minor units. Older saves can contain floating-point noise.
const cents = (value: number) => Math.round(value * 100)

export function parseMoney(input: string): number | undefined {
  const clean = input.trim().replace(',', '.')
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(clean)) return undefined
  const [whole, fraction = ''] = clean.split('.')
  const units = Number(whole + fraction.padEnd(2, '0'))
  return Number.isSafeInteger(units) && cents(units / 100) === units ? units / 100 : undefined
}

export function paymentStatusOf(p: Payment): PaymentStatus {
  if (p.status === 'paid' || (p.amount != null && cents(p.paidAmount ?? 0) >= cents(p.amount))) return 'paid'
  return (p.paidAmount ?? 0) > 0 ? 'partial' : 'open'
}

// The old Paid shortcut only set the status flag, preserving the original deposit.
export function paymentPaid(p: Payment): number {
  const settled = p.status === 'paid' ? p.amount ?? 0 : 0
  return cents(Math.max(p.paidAmount ?? 0, settled)) / 100
}

export function paymentRemaining(p: Payment): number {
  return Math.max(0, cents(p.amount ?? 0) - cents(paymentPaid(p))) / 100
}

export function paymentTotals(payments: Payment[]) {
  let paid = 0, remaining = 0, unknown = 0
  for (const p of payments) {
    paid += cents(paymentPaid(p))
    remaining += cents(paymentRemaining(p))
    if (p.amount == null) unknown++
  }
  return { paid: paid / 100, remaining: remaining / 100, total: (paid + remaining) / 100, unknown }
}

export function recordAdvance(p: Payment, input: string): Payment | undefined {
  const advance = parseMoney(input)
  if (!advance || paymentStatusOf(p) === 'paid') return undefined
  const sum = cents(paymentPaid(p)) + cents(advance)
  if (!Number.isSafeInteger(sum) || (p.amount != null && sum > cents(p.amount))) return undefined
  return { ...p, paidAmount: sum / 100, status: p.amount != null && sum === cents(p.amount) ? 'paid' : 'partial' }
}

export function byDeadline(a: { dueDate?: string }, b: { dueDate?: string }) {
  if (!a.dueDate || !b.dueDate) return Number(!!b.dueDate) - Number(!!a.dueDate)
  return a.dueDate.localeCompare(b.dueDate)
}

export type TaskSort = 'original' | 'deadline' | 'priority' | 'title' | 'assignee' | 'status'
export type Priority = NonNullable<Task['priority']>
const priorityRank = { high: 0, medium: 1, low: 2 }

export function taskPriority(task: Task): Priority {
  return task.priority ?? (task.important ? 'high' : 'medium')
}

export function sortedTasks(tasks: Task[], order: TaskSort, lang: 'de' | 'en') {
  if (order === 'original') return tasks
  const collator = new Intl.Collator(lang, { sensitivity: 'base', numeric: true })
  return [...tasks].sort((a, b) => {
    switch (order) {
      case 'deadline': return byDeadline(a, b)
      case 'priority': return priorityRank[taskPriority(a)] - priorityRank[taskPriority(b)]
      case 'title': return collator.compare(a.title, b.title)
      case 'assignee': return Number(!a.assignee) - Number(!b.assignee) ||
        collator.compare(a.assignee ?? '', b.assignee ?? '')
      case 'status': return STATUS_PROGRESS[a.status] - STATUS_PROGRESS[b.status]
    }
  })
}

export function isAssigned(task: Task, memberId: string | null, name: string | null) {
  if (memberId || task.assigneeId) return !!memberId && task.assigneeId === memberId
  return !!name && task.assignee?.trim().toLowerCase() === name.trim().toLowerCase()
}
