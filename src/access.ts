export type Permission = 'none' | 'read' | 'edit'
export type Access = {
  admin: boolean
  tasks: Permission | 'assigned-read' | 'assigned-edit'
  payments: Permission
  budget: boolean
  guests: Permission
  seating: Permission
}

export type Member = { id: string; name: string; access: Access }

export const adminAccess: Access = {
  admin: true, tasks: 'edit', payments: 'edit', budget: true, guests: 'edit', seating: 'edit',
}

export const defaultAccess: Access = {
  admin: false, tasks: 'assigned-read', payments: 'none', budget: false, guests: 'none', seating: 'none',
}

function permission(value: unknown): value is Permission {
  return value === 'none' || value === 'read' || value === 'edit'
}

// Admin membership can only be created by the server, never via an invitation or edit.
export function parseAccess(raw: unknown): Access {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid access')
  const { admin, tasks, payments, budget, guests, seating } = raw as Partial<Access>
  if (admin !== false || typeof budget !== 'boolean' ||
      !(permission(tasks) || tasks === 'assigned-read' || tasks === 'assigned-edit') ||
      !permission(payments) || !permission(guests) || !permission(seating) ||
      (seating !== 'none' && guests === 'none')) throw new Error('Invalid access')
  return { admin, tasks, payments, budget, guests, seating }
}
