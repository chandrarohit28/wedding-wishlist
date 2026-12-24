import { describe, expect, it } from 'vitest'
import { demoPlan, translateDemo } from './demo'
import { reducer } from './store'

describe('Sample wedding language switch', () => {
  it('switches all seeded text in both directions without resetting dates or IDs', () => {
    const data = demoPlan('de')
    const en = translateDemo(data,'de','en')
    expect(en.tasks[0].title).toBe('Agree on a budget and guest count')
    expect(en.tasks[en.tasks.length-1].title).toBe('First dance')
    expect(en.payments[3].name).toBe('Flowers')
    expect(en.vendors?.[3].service).toBe('Flowers')
    expect(en.settings.fixtures?.[0].name).toBe('Dance floor')
    expect(en.guests[0].family).toBe('Family Robin Müller')
    expect(en.guests[2].meal).toBe('Kids menu')
    expect(en.activity[0].message).toContain('Completed')
    expect(translateDemo(en,'en','de')).toEqual(data)
  })

  it('retains user data and does not restore deleted rows', () => {
    const data = demoPlan('en')
    data.guests[0].meal = 'No eggs'
    data.guests.push({...data.guests[0],id:'added',name:'Jo Miller'})
    data.tasks[0].title = 'My custom task'
    data.tasks[1].status = 'in-progress'
    data.tasks.pop()
    data.payments[3].amount = 2077
    const de = translateDemo(data,'en','de')
    expect(de.guests[0].meal).toBe('No eggs')
    expect(de.guests[de.guests.length-1].family).toBe(de.guests[0].family)
    expect(de.tasks).toHaveLength(data.tasks.length)
    expect(de.tasks[0].title).toBe('My custom task')
    expect(de.tasks[1].status).toBe('in-progress')
    expect(de.payments[3].amount).toBe(2077)
  })

  it('never translates persisted non-demo content, even with identical IDs and names', () => {
    const data = demoPlan('en')
    const changed = reducer({data,lang:'en',userName:'Alex'},{type:'setLang',lang:'de'})
    expect(changed.data).toBe(data)
    expect(changed.lang).toBe('de')
  })
})
