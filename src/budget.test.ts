import { describe, expect, it } from 'vitest'
import { budgetItems } from './budget'
import { paymentTotals } from './planning'
import { buildSeedData } from './seed'
import { parsePlan } from './persistence'
import type { Payment } from './types'

const item: Payment = {
  id:'1', name:'Car', amount:100.35, paidAmount:32.21, currency:'€', status:'partial',
  updatedAt:1, updatedBy:'Alex', transactions:[{date:'2027-01-03',amount:32.21}],
}
const car={...item,group:'Flowers',vendor:'Roses',dueDate:'2027-01-01'}
const hall={...item,id:'2',group:'Flowers',name:'Hall',vendor:'Orchids',amount:99.65,dueDate:'2027-03-01'}

describe('budget hierarchy',()=>{
  it('moves an existing item into a parent without adding a second charge',()=>{
    expect(budgetItems([item])).toEqual([item])
    expect(budgetItems([car])).toEqual([{name:'Flowers',items:[car],count:1,totals:paymentTotals([item])}])
  })

  it('preserves independent details in backups and shows full totals while filtered',()=>{
    const plan=parsePlan(JSON.stringify({...buildSeedData(),payments:[car,hall]}))
    const result=budgetItems(plan.payments,[plan.payments[1]])
    expect(result).toEqual([{name:'Flowers',items:[hall],count:2,
      totals:{total:200,paid:64.42,remaining:135.58,unknown:0}}])
    expect(plan.payments).toEqual([car,hall])
  })

  it('keeps standalone names distinct and includes only deposits for unknown amounts',()=>{
    const unpriced={...hall,amount:undefined}
    const single={...item,id:'3',name:'Flowers'}
    expect(budgetItems([car,unpriced,single],[single,car,unpriced])).toEqual([single,{
      name:'Flowers',items:[car,unpriced],count:2,
      totals:{total:132.56,paid:64.42,remaining:68.14,unknown:1},
    }])
  })
})
