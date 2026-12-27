import type { Payment } from './types'
import { paymentTotals } from './planning'

export type ParentItem = {
  name: string
  items: Payment[]
  count: number
  totals: ReturnType<typeof paymentTotals>
}

// Only leaves store money. Filtering changes visible children, never the parent's total.
export function budgetItems(payments: Payment[], visible: Payment[] = payments) {
  const members = new Map<string, Payment[]>()
  for (const payment of payments) {
    const name = payment.group?.trim()
    if (!name) continue
    if (!members.has(name)) members.set(name, [])
    members.get(name)!.push(payment)
  }
  const parents = new Map<string, ParentItem>()
  const rows: (ParentItem | Payment)[] = []
  for (const payment of visible) {
    const name = payment.group?.trim()
    if (!name) {
      rows.push(payment)
      continue
    }
    let parent = parents.get(name)
    if (!parent) {
      const all = members.get(name)!
      parent = { name, items: [], count: all.length, totals: paymentTotals(all) }
      parents.set(name, parent)
      rows.push(parent)
    }
    parent.items.push(payment)
  }
  return rows
}
