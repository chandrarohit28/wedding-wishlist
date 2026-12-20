import { buildSeedData, starterTasks } from './seed'
import type { AppData } from './types'

export const demoEnabled = import.meta.env.VITE_DEMO !== 'false'
export const demo = demoEnabled && typeof location !== 'undefined' && location.hash === '#demo'

export function demoPlan(lang: 'en' | 'de'): AppData {
  const de = lang === 'de'
  const weddingDate = new Date(Date.now() + 120 * 86400000).toISOString().slice(0,10)
  const stamp = { updatedAt: Date.now(), updatedBy: 'Alex' }
  const guests = ['Robin Müller','Jules Müller','Mina Müller','Leo Müller','Ada Rao','Max Rao','Mia Rao','Ravi Rao','Hana','Tom','Ella','Ali','Nora','Noah','Sam','Cleo','Sandra Lopez','Iris Lopez','Luca Lopez','Emil Lopez']
  return {
    ...buildSeedData(),
    settings: { coupleNames: 'Alex & Sam', currency: '€', totalBudget: 18000, weddingDate, venue: 'Villa Rosa',
      hall: { width: 18, depth: 12 }, fixtures: [
        { id:'dance', name: de ? 'Tanzfläche' : 'Dance floor', position:{x:.5,y:.55}, footprint:{width:4,depth:4,angle:0,shape:'square'} },
        { id:'bar', name:'Bar', position:{x:.5,y:.12}, footprint:{width:4,depth:1,angle:0,shape:'rectangle'} },
      ] },
    tasks: starterTasks(lang,'Alex',weddingDate).map((t,i) => ({...t, assignee:i%2?'Alex':'Sam',
      status:i<5?'done':i<7?'in-progress':'not-started', time:i===14?'18:00':i===15?'09:30':undefined})),
    guests: guests.map((name,i) => ({...stamp,id:'g'+i,name,child:[2,3,6,18,19].includes(i),family:i<4?'Family Robin Müller':i<8?'Family Ada Rao':i>=16?'Family Sandra Lopez':undefined,status:i<17?'confirmed':i===19?'declined':'invited',plusOne:i%7===0?1:0})),
    seatingTables: Array.from({length:4},(_,i)=>({...stamp,id:'t'+i,name:'T'+(i+1),capacity:6,
      guestIds:guests.slice(i*4,i*4+4).map((_,j)=>'g'+(4*i+j)),position:{x:i%2 ? .8 : .2,y:i<2?.28:.74},
      footprint:{shape:i%2?'rectangle':'round',width:i%2?2.6:1.9,depth:i%2?1.2:1.9,angle:i===3?25:0}})),
    payments: ['Villa Rosa','Catering','DJ',de?'Blumen':'Flowers'].map((name,i)=>({...stamp,id:'p'+i,name,
      currency:'€',amount:[5200,3900,950,800][i],paidAmount:[5200,900,0,0][i],status:i===0?'paid':i===1?'partial':'open',dueDate:weddingDate})),
    activity:[{id:'sample',ts:Date.now(),user:'Alex',kind:'system',message:de?'Testplan erstellt':'Created demo wedding'}],
  }
}
