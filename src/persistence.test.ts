import { awaitingReply } from './seating'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildSeedData, starterTasks } from './seed'
import { loadPlan, parsePlan, savePlan } from './persistence'
import { reducer } from './store'
import type { Guest } from './types'

const guest: Guest = { id: 'a', name: 'Ada', table: 'T1', status: 'confirmed', updatedAt: 0, updatedBy: 'Sam' }
const task = starterTasks('en', 'Sam')[0]
const plan = {
  ...buildSeedData(), tasks: [task], guests: [guest],
  seatingTables: [{ id: 't', name: 'T1', capacity: 8, guestIds: ['a'], updatedAt: 0, updatedBy: 'Sam' }],
}
const state = { data: plan, lang: 'en' as const, userName: 'Sam' }

describe('Planner storage', () => {
  it('keeps tentative replies distinct from unanswered invitations and validates contact data',()=>{
    const maybe:Guest={...guest,status:'pending',rsvpMaybe:true,phone:'+49 (151) 234-5678',plusOne:1}
    const guests=[maybe,{...guest,id:'b',status:'invited' as const,plusOne:2}]
    for(const mode of ['backup','submission'] as const){
      const restored=parsePlan(JSON.stringify({...plan,guests}),mode)
      expect(restored.guests[0]).toMatchObject(maybe)
      expect(awaitingReply(restored.guests)).toBe(3)
      for(const invalid of [{phone:'not a phone'},{phone:'1'.repeat(16)},{rsvpMaybe:'yes'},{status:'declined'}]){
        expect(()=>parsePlan(JSON.stringify({...plan,guests:[{...maybe,...invalid}]}),mode)).toThrow()
      }
    }
  })

  it('keeps household names in backups and shared submissions', () => {
    const saved={...plan,guests:[{...guest,family:'Family Müller'}]}
    for(const mode of ['backup','submission'] as const){
      expect(parsePlan(JSON.stringify(saved), mode).guests[0].family).toBe('Family Müller')
      expect(()=>parsePlan(JSON.stringify({...plan,guests:[{...guest,family:'  '}]}),mode)).toThrow()
    }
  })

  it('validates timeline times, room dimensions and table positions', () => {
    const saved = {
      ...plan, tasks: [{ ...task, time: '19:30' }],
      settings: { ...plan.settings, hall: { width: 15, depth: 12 } },
      seatingTables: [{ ...plan.seatingTables[0], position: { x: 0, y: 1 } }],
    }
    expect(parsePlan(JSON.stringify(saved))).toEqual(saved)
    for (const change of [
      { tasks: [{ ...task, time: '25:30' }] },
      { settings: { ...plan.settings, hall: { width: -1, depth: 10 } } },
      { seatingTables: [{ ...plan.seatingTables[0], position: { x: 2, y: 0 } }] },
    ]) expect(() => parsePlan(JSON.stringify({ ...saved, ...change }))).toThrow()
  })

  it('round trips scaled furniture and rejects invalid geometry', () => {
    const footprint = { shape: 'rectangle', width: 3, depth: 1.2, angle: 45 }
    const fixture = { id: 'stage', name: 'Stage', position: { x: .2, y: .5 }, footprint }
    const saved = {
      ...plan, settings: { ...plan.settings, fixtures: [fixture] },
      seatingTables: [{ ...plan.seatingTables[0], footprint }],
    }
    expect(parsePlan(JSON.stringify(saved))).toEqual(saved)
    for (const change of [{ width: 0 }, { shape: 'round' }, { angle: 361 }, { shape: 'unknown' }]) {
      expect(() => parsePlan(JSON.stringify({
        ...saved, settings: { ...plan.settings, fixtures: [{ ...fixture, footprint: { ...footprint, ...change } }] },
      }))).toThrow()
    }
  })

  afterEach(() => vi.unstubAllGlobals())

  it('round trips the whole plan and respects intentionally removed tables', () => {
    expect(parsePlan(JSON.stringify(plan))).toEqual(plan)
    expect(parsePlan(JSON.stringify({ ...plan, seatingTables: [] })).seatingTables).toEqual([])
  })

  it('upgrades old task flags and table tags, counting companions', () => {
    const data = parsePlan(JSON.stringify({
      tasks: [{ ...task, status: undefined, done: true }], activity: [], payments: [],
      guests: [{ ...guest, plusOne: 9 }],
    }))
    expect(data.tasks[0].status).toBe('done')
    expect(data.seatingTables?.[0]).toMatchObject({ name: 'T1', capacity: 10, guestIds: ['a'] })
  })

  it('removes duplicate, missing and declined assignments', () => {
    const data = parsePlan(JSON.stringify({
      ...plan, guests: [guest, { ...guest, id: 'b', status: 'declined' }],
      seatingTables: [{ ...plan.seatingTables[0], guestIds: ['a', 'b', 'c', 'a'] }],
    }))
    expect(data.seatingTables?.[0].guestIds).toEqual(['a'])
  })

  it.each([
    { tasks: undefined }, { guests: [guest, guest] }, { tasks: [{ ...task, status: 'other' }] },
    { guests: [{ ...guest, plusOne: -1 }] }, { settings: { ...plan.settings, weddingDate: '2027-02-29' } },
    { payments: [{ id: 'p', name: 'Cake', status: 'open', currency: '€', amount: '100' }] },
  ])('rejects malformed or incomplete backups %#', fields => {
    expect(() => parsePlan(JSON.stringify({ ...plan, ...fields }))).toThrow()
  })

  it('preserves unreadable originals and rejects stale writes from another tab', () => {
    const setItem = vi.fn()
    vi.stubGlobal('localStorage', { getItem: () => '{broken', setItem })
    expect(loadPlan()).toMatchObject({ raw: '{broken', issue: 'corrupt' })
    expect(savePlan(null, JSON.stringify(plan))).toBe('conflict')
    expect(setItem).not.toHaveBeenCalled()
  })

  it('reports blocked storage and exhausted quota', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(loadPlan().issue).toBe('unavailable')
    vi.stubGlobal('localStorage', { getItem: () => null, setItem() { throw Error('QuotaExceededError') } })
    expect(savePlan(null, JSON.stringify(plan))).toBe('unavailable')
  })

  it('keeps neighbouring seats fixed when a guest declines',()=>{
    const second={...guest,id:'b',name:'Bea'}
    const data={...plan,guests:[guest,second],seatingTables:[{...plan.seatingTables[0],guestIds:['a','b']}]}
    const next=reducer({...state,data},{type:'updateGuest',guest:{...guest,status:'declined'},user:'Alex'})
    expect(next.data.seatingTables![0].seats?.slice(0,2)).toEqual([null,'0:b'])
    expect(parsePlan(JSON.stringify(next.data),'submission').seatingTables).toEqual(next.data.seatingTables)
  })

  it('unseats a declined guest immediately', () => {
    const next = reducer(state, { type: 'updateGuest', guest: { ...guest, status: 'declined' }, user: 'Sam' })
    expect(next.data.seatingTables?.[0].guestIds).toEqual([])
  })

  it('tracks completion from the edit form, then clears it when reopened', () => {
    const done = reducer(state, { type: 'updateTask', user: 'Sam', task: { ...task, status: 'done' } })
    expect(done.data.tasks[0].completedBy).toBe('Sam')
    expect(done.data.tasks[0].completedAt).toBeGreaterThan(0)
    const open = reducer(done, { type: 'updateTask', user: 'Sam', task })
    expect(open.data.tasks[0].completedAt).toBeUndefined()
    expect(open.data.tasks[0].completedBy).toBeUndefined()
  })
})

it('preserves budget groups and dated transactions across backup and team submissions',()=>{
  const item={id:'p',currency:'€',status:'partial',name:'Bouquet',group:'Flowers',amount:150,paidAmount:35,
    updatedAt:1,updatedBy:'Sam',transactions:[{date:'2026-10-12',amount:35}]}
  for(const mode of ['backup','submission'] as const){
    const parse=(payment:unknown)=>parsePlan(JSON.stringify({...plan,payments:[payment]}),mode)
    expect(parse(item).payments[0]).toEqual(item)
    expect(()=>parse({...item,transactions:[{date:'2026-02-30',amount:1}]})).toThrow()
  }
})
