import type { Member } from './access'
import type { AppData } from './types'

export function projectPlan(data: AppData, { id, access }: Member): AppData {
  if (access.admin) return data
  const assigned = access.tasks === 'assigned-edit' || access.tasks === 'assigned-read'
  const tasks = access.tasks === 'none' ? [] : assigned
    ? data.tasks.filter(t => t.assigneeId === id)
    : data.tasks
  const visible = new Set(tasks.map(t => t.category))
  const { coupleNames, weddingDate, currency, venue, totalBudget } = data.settings
  const seating = access.guests !== 'none' && access.seating !== 'none'
  return {
    settings: { ...(seating ? { hall: data.settings.hall, fixtures: data.settings.fixtures } : {}), coupleNames, weddingDate, currency, venue, ...(access.budget ? { totalBudget } : {}) },
    activity: [],
    tasks,
    sections: access.tasks === 'none' ? [] : assigned
      ? data.sections?.filter(s => visible.has(s.id))
      : data.sections,
    vendors: access.vendors==='read' || access.vendors==='edit' ? data.vendors ?? [] : [],
    payments: access.payments === 'none' ? [] : data.payments,
    // Contact details belong to the owner, even when helpers manage attendance.
    guests: access.guests === 'none' ? [] : data.guests.map(({ phone: _phone, table, ...guest }) =>
      seating && table !== undefined ? { ...guest, table } : guest),
    seatingTables: seating ? data.seatingTables ?? [] : [],
  }
}
