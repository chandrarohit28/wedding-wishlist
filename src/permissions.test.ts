import { describe, expect, it } from 'vitest'
import { mergePlan, projectPlan } from '../server/permissions'
import { adminAccess, defaultAccess, parseAccess, type Access, type Member } from './access'
import { parsePlan } from './persistence'
import type { AppData, Task } from './types'

const stamp = { updatedAt: 1, updatedBy: 'Owner' }
const mine: Task = {
  ...stamp, id: 'm', category: 'section:flowers', status: 'not-started', title: 'Flowers',
  priority: 'medium', assigneeId: '42',
}
const hidden: Task = { ...mine, assigneeId: '43', assignee: 'Sam', id: 'h', category: 'section:secret' }
const plan: AppData = {
  settings: { currency: '€', coupleNames: 'A & B', totalBudget: 9911 },
  activity: [{ id: 'old', ts: 1, user: 'Owner', kind: 'task', message: 'secret' }],
  tasks: [hidden, mine],
  sections: [
    { id: 'section:flowers', en: 'Flowers', de: 'Blumen', color: '#37614b', icon: '◆' },
    { id: 'section:secret', en: 'Secret', de: 'Geheim', color: '#37614b', icon: '◆' },
  ],
  guests: [{ ...stamp, id: 'g', name: 'Jo', status: 'confirmed', plusOne: 1, table: 'secret' }],
  vendors:[{...stamp,id:'v',name:'Rose Studio',service:'Florist',stage:'booked',phone:'123456789'}],
  payments: [{ ...stamp, id: 'p', name: 'Venue', amount: 15, currency: '€', status: 'open' }],
  seatingTables: [{ ...stamp, id: 't', name: 'secret', capacity: 2, guestIds: ['g'] }],
}

function member(access: Partial<Access> = {}): Member {
  return { id: '42', name: 'Sam', access: { ...defaultAccess, ...access } }
}

function edit(access: Partial<Access>, change: (draft: AppData) => void) {
  const who = member(access)
  const draft = structuredClone(projectPlan(plan, who))
  change(draft)
  return mergePlan(plan, draft, who)
}

describe('member permissions', () => {
  const contacts: AppData = {
    ...plan,
    guests: [
      { ...plan.guests[0], phone: '+12025550123' },
      { ...plan.guests[0], id: 'duplicate-name', phone: '+12025550124' },
    ],
  }
  it('only exposes phone numbers to the owner, regardless of seating permissions', () => {
    expect(projectPlan(contacts,member(adminAccess)).guests).toEqual(contacts.guests)
    for (const guests of ['read','edit'] as const) {
      for (const seating of ['none','read','edit'] as const) {
        const who = member({ guests,seating })
        const view = projectPlan(contacts,who)
        expect(view.guests).toHaveLength(2)
        expect(JSON.stringify(view)).not.toContain('1202555012')
        expect(view.guests[0].table).toBe(seating === 'none' ? undefined : 'secret')
      }
    }
  })

  it('keeps hidden contacts with the correct person after reordering and attendance edits', () => {
    const who = member({ guests:'edit' })
    const view = structuredClone(projectPlan(contacts,who))
    view.guests.reverse()
    view.guests[0].status = 'declined'
    const saved = mergePlan(contacts,view,who)
    expect(saved.guests[0]).toMatchObject({id:'duplicate-name', phone:'+12025550124',status:'declined'})
    expect(saved.guests[1]).toEqual(contacts.guests[0])
    expect(JSON.stringify(projectPlan(saved,who))).not.toContain('1202555012')
  })

  it('never applies a hidden contact to a different guest or lets helpers supply a number', () => {
    const who = member({ guests:'edit',seating:'edit' })
    const view = structuredClone(projectPlan(contacts,who))
    view.guests[0].name='Replacement'
    view.guests[1].id='new-person'
    delete view.guests[1].table
    expect(mergePlan(contacts,view,who).guests.every(g=>g.phone===undefined)).toBe(true)
    view.guests[0].phone='+12025550111'
    expect(()=>mergePlan(contacts,view,who)).toThrow()
    expect(contacts.guests[0].phone).toBe('+12025550123')
  })

  it('only accepts well-formed non-admin grants with the roster required by seating', () => {
    expect(parseAccess(defaultAccess)).toEqual(defaultAccess)
    for (const raw of [adminAccess, null, {}, { ...defaultAccess, budget: 'true' },
      { ...defaultAccess, tasks: 'all' }, { ...defaultAccess, seating: 'read' }]) {
      expect(() => parseAccess(raw)).toThrow()
    }
  })

  it('restricts assignments by ID, including sections, legacy table tags and activity', () => {
    const view = projectPlan(plan, member({ guests: 'read' }))
    expect(view.tasks).toEqual([mine])
    expect(view.guests[0].table).toBeUndefined()
    expect(view.sections).toHaveLength(1)
    expect(JSON.stringify(view)).not.toContain('secret')
    expect(view.settings.totalBudget).toBeUndefined()
    expect(view.payments).toEqual([])
    expect(projectPlan(plan, member({ tasks: 'none' })).sections).toEqual([])
  })

  it('keeps vendor records private by default, including older grants',()=>{
    const old={...defaultAccess}
    Reflect.deleteProperty(old,'vendors')
    expect(parseAccess(old).vendors).toBe('none')
    expect(projectPlan(plan,member({payments:'edit'})).vendors).toEqual([])
    const view=projectPlan(plan,member({vendors:'read'}))
    expect(view.vendors).toEqual(plan.vendors)
    expect(view.payments).toEqual([])
    expect(()=>edit({vendors:'read',tasks:'edit'},d=>{d.vendors=[]})).toThrow()
    expect(()=>edit({vendors:'edit'},d=>{d.payments=plan.payments})).toThrow()
    const saved=edit({vendors:'edit'},d=>{d.vendors![0].arrived=true})
    expect(saved.vendors![0]).toMatchObject({arrived:true,updatedBy:'Sam'})
    expect(saved.payments).toEqual(plan.payments)
  })

  it('grants budget separately from payments', () => {
    const onlyBudget = projectPlan(plan, member({ budget: true }))
    expect(onlyBudget.settings.totalBudget).toBe(9911)
    expect(onlyBudget.payments).toEqual([])
    const onlyBills = projectPlan(plan, member({ payments: 'read' }))
    expect(onlyBills.settings.totalBudget).toBeUndefined()
    expect(onlyBills.payments).toEqual(plan.payments)
  })

  it('allows admins to change settings and retain logs', () => {
    const saved = edit(adminAccess, d => { d.settings.totalBudget = 5000 })
    expect(saved.settings.totalBudget).toBe(5000)
    expect(saved.activity).toEqual(plan.activity)
  })

  it('blocks changes to hidden or read-only data', () => {
    expect(() => edit({}, () => {})).toThrow()
    expect(() => edit({}, d => { d.tasks[0].status = 'done' })).toThrow()
    expect(() => edit({ tasks: 'edit' }, d => { d.settings.totalBudget = 100 })).toThrow()
    expect(() => edit({ payments: 'read' }, d => { d.payments = [] })).toThrow()
    expect(() => edit({ payments: 'edit' }, d => { d.guests = plan.guests })).toThrow()
    expect(() => edit({ guests: 'edit' }, d => { d.activity = plan.activity })).toThrow()
    expect(() => edit({ guests: 'edit' }, d => { d.seatingTables = plan.seatingTables })).toThrow()
    expect(() => edit({ tasks: 'read' }, d => { d.sections = [] })).toThrow()
  })

  it('updates payments without exposing or erasing a hidden budget', () => {
    const saved = edit({ payments: 'edit' }, d => {
      d.payments[0].paidAmount = 10
      d.payments[0].status = 'partial'
    })
    expect(saved.settings).toEqual(plan.settings)
    expect(saved.payments[0]).toMatchObject({ paidAmount: 10, updatedBy: 'Sam' })
    expect(() => edit({ payments: 'edit' }, d => { d.payments[0].currency = '$' })).toThrow()
    expect(() => edit({ payments: 'edit' }, d => { d.payments[0].paidAmount = 16 })).toThrow()
  })

  it('keeps venue details separate from guest and budget permissions', () => {
    const hall = {width:15, depth:10}
    const saved = edit({guests:'read',seating:'edit'}, d => { d.settings.hall = hall })
    expect(saved.settings.totalBudget).toBe(9911)
    expect(projectPlan(saved,member({guests:'read'})).settings.hall).toBeUndefined()
    expect(projectPlan(saved,member({guests:'read',seating:'read'})).settings.hall).toEqual(hall)
    expect(() => edit({guests:'read',seating:'read',tasks:'edit'},d => { d.settings.hall = hall })).toThrow()
    expect(() => edit({guests:'read',seating:'edit'},d => { d.settings.totalBudget = 10 })).toThrow()
  })

  it('reserves numbered seat changes for seating editors',()=>{
    const swap=(d:AppData)=>{d.seatingTables![0].seats=['1:g','0:g']}
    const saved=edit({guests:'read',seating:'edit'},swap)
    expect(saved.seatingTables![0].seats).toEqual(['1:g','0:g'])
    expect(()=>edit({guests:'edit',seating:'read'},swap)).toThrow()
  })

  it('accepts seat edits independently of roster edits', () => {
    const saved = edit({ guests: 'read', seating: 'edit' }, d => { d.seatingTables![0].guestIds = [] })
    expect(saved.seatingTables![0]).toMatchObject({ guestIds: [], updatedBy: 'Sam' })
    expect(saved.guests).toEqual(plan.guests)
  })

  it('limits assigned-edit to existing assigned tasks and mutable fields', () => {
    const access = { tasks: 'assigned-edit' as const }
    expect(() => edit(access, d => { d.tasks = [] })).toThrow()
    expect(() => edit(access, d => { d.tasks.push(hidden) })).toThrow()
    expect(() => edit(access, d => { d.tasks[0].title = 'New' })).toThrow()
    expect(() => edit(access, d => { d.tasks[0].assigneeId = '43' })).toThrow()
    expect(() => edit(access, d => { d.sections![0].en = 'New' })).toThrow()
    const saved = edit(access, d => {
      Object.assign(d.tasks[0], { notes: 'Ordered', status: 'done', updatedBy: 'Fake', completedBy: 'Fake' })
    })
    expect(saved.tasks[0]).toEqual(hidden)
    expect(saved.tasks[1]).toMatchObject({ status: 'done', notes: 'Ordered', updatedBy: 'Sam', completedBy: 'Sam' })
    expect(saved.activity[0]).toMatchObject({ user: 'Sam', message: 'Updated tasks' })
    expect(saved.activity[1]).toEqual(plan.activity[0])
    expect(saved.settings).toEqual(plan.settings)
    expect(saved.payments).toEqual(plan.payments)
  })

  it('allows full task editors to edit sections', () => {
    const saved = edit({ tasks: 'edit' }, d => { d.sections![0].en = 'Roses' })
    expect(saved.sections![0].en).toBe('Roses')
  })

  it('removes declined or deleted guests from inaccessible seating', () => {
    const declined = edit({ guests: 'edit' }, d => { d.guests[0].status = 'declined' })
    expect(declined.seatingTables![0].guestIds).toEqual([])
    const removed = edit({ guests: 'edit', seating: 'read' }, d => {
      d.guests = []
      d.seatingTables![0].guestIds = []
    })
    expect(removed.seatingTables![0].guestIds).toEqual([])
  })

  it('rejects unknown, overbooked and duplicate assignments before migration', () => {
    const access = { guests: 'read' as const, seating: 'edit' as const }
    expect(() => edit(access, d => { d.seatingTables![0].guestIds = ['missing'] })).toThrow()
    expect(() => edit(access, d => { d.seatingTables![0].capacity = 1 })).toThrow()
    expect(() => edit(access, d => { d.seatingTables!.push({ ...d.seatingTables![0], id: 't2' }) })).toThrow()
    expect(() => edit({ guests: 'edit' }, d => { d.guests[0].plusOne = 4 })).toThrow()
    expect(() => edit(access, d => { d.guests[0].name = 'Renamed' })).toThrow()
  })

  it('rejects malformed custom sections, priorities, and incomplete updates', () => {
    expect(parsePlan(JSON.stringify(plan))).toEqual(plan)
    for (const tasks of [[{ ...mine, priority: 'urgent' }], [{ ...mine, assigneeId: {} }],
      [{ ...mine, category: 'section:nonexistent' }]]) {
      expect(() => parsePlan(JSON.stringify({ ...plan, tasks }))).toThrow()
    }
    expect(() => edit(adminAccess, d => { d.sections![0].color = 'url(example)' })).toThrow()
    expect(() => edit({ guests: 'edit' }, d => { Reflect.deleteProperty(d, 'guests') })).toThrow()
  })
})
