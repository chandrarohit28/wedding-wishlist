export type CategoryId =
  | `section:${string}`
  | `custom:${string}`
  | 'organisieren'
  | 'kuchen'
  | 'basteln'
  | 'kaufen'
  | 'deko'
  | 'kurz-davor'
  | 'mitbringen'
  | 'eve'
  | 'am-tag'
  | 'sonstiges'

export interface Category {
  id: CategoryId
  de: string
  en: string
  color: string
  icon: string
}

/** How far along a task is. Half-done counts as half progress everywhere. */
export type TaskStatus = 'not-started' | 'in-progress' | 'half-done' | 'done'

export const TASK_STATUSES: TaskStatus[] = ['not-started', 'in-progress', 'half-done', 'done']

/** Fraction of a task that counts toward overall progress. */
export const STATUS_PROGRESS: Record<TaskStatus, number> = {
  'not-started': 0,
  'in-progress': 0.25,
  'half-done': 0.5,
  done: 1,
}

export interface Task {
  id: string
  title: string
  notes?: string
  status: TaskStatus
  category: CategoryId
  timelineDay?: 'eve' | 'am-tag' | 'hidden'
  time?: string
  assigneeId?: string
  priority?: 'low' | 'medium' | 'high'
  assignee?: string
  dueDate?: string // ISO yyyy-mm-dd
  important?: boolean
  updatedAt: number
  updatedBy: string
  completedAt?: number
  completedBy?: string
}

export type PaymentStatus = 'open' | 'partial' | 'paid'

export const VENDOR_STAGES = ['shortlist','contacted','booked','cancelled'] as const
export interface Vendor {
  id:string
  name:string
  service:string
  stage:typeof VENDOR_STAGES[number]
  contact?:string
  phone?:string
  email?:string
  contract?:string
  followUp?:string
  arrival?:string
  arrived?:boolean
  notes?:string
  updatedAt:number
  updatedBy:string
}

export interface Payment {
  group?: string
  transactions?: {date:string; amount:number}[]
  id: string
  name: string
  vendor?: string
  vendorId?: string
  amount?: number // total cost (Gesamtbetrag)
  paidAmount?: number // paid so far / down payment (Anzahlung)
  currency: string
  dueDate?: string
  status: PaymentStatus
  notes?: string
  updatedAt: number
  updatedBy: string
}

export type GuestStatus = 'invited' | 'confirmed' | 'declined' | 'pending'

export interface Guest {
  rsvpMaybe?: boolean
  phone?: string
  family?: string
  child?: boolean
  id: string
  name: string
  plusOne?: number // 0/1/2
  status: GuestStatus
  meal?: string
  table?: string
  notes?: string
  updatedAt: number
  updatedBy: string
}

export type Point = { x: number; y: number }

export interface Footprint {
  shape: 'round' | 'oval' | 'rectangle' | 'square'
  width: number
  depth: number
  angle: number
}

export interface Fixture {
  id: string
  name: string
  position: Point
  footprint: Footprint
}

export interface Settings {
  coupleNames: string
  weddingDate?: string // ISO
  fixtures?: Fixture[]
  hall?: { width: number; depth: number; outline?: Point[] }
  venue?: string
  totalBudget?: number
  currency: string
}

export interface SeatingTable {
  id: string
  name: string
  footprint?: Footprint
  position?: Point // relative to the available floor
  capacity: number // number of seats (people)
  guestIds: string[] // parties assigned to this table
  seats?: (string | null)[] // clockwise place keys, including deliberate gaps
  updatedAt: number
  updatedBy: string
}

export type ActivityKind = 'task' | 'payment' | 'guest' | 'seating' | 'system'

export interface ActivityItem {
  id: string
  ts: number
  user: string
  message: string
  kind: ActivityKind
}

export interface AppData {
  sections?: Category[]
  tasks: Task[]
  payments: Payment[]
  vendors?: Vendor[]
  guests: Guest[]
  activity: ActivityItem[]
  settings: Settings
  seatingTables?: SeatingTable[] // optional: older saves have no seating plan yet
}
