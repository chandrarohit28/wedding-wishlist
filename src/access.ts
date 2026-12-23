export type Permission = 'none' | 'read' | 'edit'
export type Access = {
  admin: boolean
  tasks: Permission | 'assigned-read' | 'assigned-edit'
  payments: Permission
  vendors: Permission
  budget: boolean
  guests: Permission
  seating: Permission
}

export type Member = { id: string; name: string; access: Access }

export const adminAccess: Access = {
  admin: true, tasks: 'edit', payments: 'edit', vendors:'edit', budget: true, guests: 'edit', seating: 'edit',
}

export const defaultAccess: Access = {
  admin: false, tasks: 'assigned-read', payments: 'none', vendors:'none', budget: false, guests: 'none', seating: 'none',
}

function permission(value: unknown): value is Permission {
  return value === 'none' || value === 'read' || value === 'edit'
}

// Admin membership can only be created by the server, never via an invitation or edit.
export function parseAccess(raw: unknown): Access {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid access')
  const { admin, tasks, payments, vendors='none', budget, guests, seating } = raw as Partial<Access>
  if (admin !== false || typeof budget !== 'boolean' ||
      !(permission(tasks) || tasks === 'assigned-read' || tasks === 'assigned-edit') ||
      !permission(vendors) || !permission(payments) || !permission(guests) || !permission(seating) ||
      (seating !== 'none' && guests === 'none')) throw new Error('Invalid access')
  return { admin, tasks, payments, vendors, budget, guests, seating }
}

export const helperLimit = 5
export const roles = {
  bride: ['Braut','Bride'], groom: ['Bräutigam','Groom'],
  witness: ['Trauzeuge / Trauzeugin','Best man / woman'],
  friend: ['Freund / Freundin','Friend'], planner: ['Hochzeitsplanung','Wedding planner'],
} as const
export type WeddingRole = keyof typeof roles
export function weddingRole(raw:unknown):WeddingRole {
  if(typeof raw!=='string' || !Object.prototype.hasOwnProperty.call(roles,raw)) throw Error('Invalid wedding role')
  return raw as WeddingRole
}
