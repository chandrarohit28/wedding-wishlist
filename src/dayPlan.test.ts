import { expect,it } from 'vitest'
import { dayDates,dayFor,nextMoment,schedule } from './dayPlan'
import { demoPlan } from './demo'
import { parsePlan } from './persistence'

const demo=demoPlan('en')
const dates=dayDates('2032-03-01')

it('handles the day before, explicit moves, unlinking and missing dates',()=>{
  expect(dates.eve).toBe('2032-02-29')
  const task={...demo.tasks[0],dueDate:'2032-02-29'}
  expect(dayFor(task,dates)).toBe('eve')
  expect(dayFor({...task,timelineDay:'am-tag'},dates)).toBe('am-tag')
  expect(dayFor({...task,timelineDay:'hidden'},dates)).toBe('hidden')
  expect(dayFor({...task,dueDate:undefined},dayDates())).toBeUndefined()
})

it('interleaves booked arrivals with tasks, skips completed items and keeps late work visible',()=>{
  const vendors=demo.vendors!.map((v,i)=>({...v,arrived:i===0}))
  const agenda=schedule(demo.tasks,vendors,'am-tag',dates)
  expect(agenda[0].done).toBe(true)
  expect(agenda.filter(e=>e.vendor)).toHaveLength(5)
  expect(nextMoment(agenda).next?.time).toBe('09:30')
  expect(nextMoment(agenda,'10:00').next?.time).toBe('10:00')
  expect(nextMoment(agenda,'10:00').late).toHaveLength(1)
  expect(nextMoment(agenda,'23:00').next?.time).toBe('09:30')
  expect(schedule(demo.tasks,vendors,'eve',dates).some(e=>e.vendor)).toBe(false)
})

it('rejects invalid contracts, stages and arrival times on restore and shared saves',()=>{
  for(const patch of [{contract:'javascript:alert(1)'},{stage:'other'},{arrival:'25:00'},{arrived:1}]){
    const raw=JSON.stringify({...demo,vendors:[{...demo.vendors![0],...patch}]})
    expect(()=>parsePlan(raw)).toThrow()
    expect(()=>parsePlan(raw,'submission')).toThrow()
  }
})
