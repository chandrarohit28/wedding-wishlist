import { adminAccess, defaultAccess, type Member } from './access'
import { native } from './native'
import { buildSeedData, starterTasks } from './seed'
import type { AppData, Guest } from './types'
import type { Lang } from './i18n'

export const demoEnabled = import.meta.env.VITE_DEMO !== 'false'
export const demo = demoEnabled && (native ? native.demo : typeof location !== 'undefined' && location.hash === '#demo')

export const demoTeam: Member[] = [
  {id:'demo-alex',name:'Alex',access:adminAccess},
  {id:'demo-sam',name:'Sam',access:{...defaultAccess,tasks:'edit',guests:'edit',seating:'edit',vendors:'read'}},
  {id:'demo-mia',name:'Mia',access:{...defaultAccess,tasks:'assigned-edit'}},
]

// Only translate fields that still match the original sample. Dates,
// assignments, replies, manual edits and deletions survive a language change.
export function translateDemo(data: AppData, from: Lang, to: Lang): AppData {
  if (from === to) return data
  const before = demoPlan(from)
  const after = demoPlan(to)
  function translate<T extends { id: string }>(rows: T[], source: T[], target: T[], key: keyof T) {
    const old = new Map(source.map(row => [row.id, row[key]]))
    const next = new Map(target.map(row => [row.id, row[key]]))
    return rows.map(row => old.has(row.id) && row[key] === old.get(row.id) && row[key] !== next.get(row.id)
      ? { ...row, [key]: next.get(row.id) } : row)
  }
  // Keep group labels in sync for newly added members of a sample group.
  function groupLabels(source: (string | undefined)[], target: (string | undefined)[], current: (string | undefined)[]) {
    const labels = new Map<string,string>()
    source.forEach((value,i) => {
      const label = target[i]
      if (value && label && value !== label && !current.includes(label)) labels.set(value,label)
    })
    return labels
  }
  const families = groupLabels(before.guests.map(g=>g.family),after.guests.map(g=>g.family),data.guests.map(g=>g.family))
  const groups = groupLabels(before.payments.map(p=>p.group),after.payments.map(p=>p.group),data.payments.map(p=>p.group))
  return {
    ...data,
    tasks: translate(data.tasks,before.tasks,after.tasks,'title'),
    guests: translate(data.guests,before.guests,after.guests,'meal')
      .map(g=>g.family && families.has(g.family) ? {...g,family:families.get(g.family)} : g),
    payments: translate(data.payments,before.payments,after.payments,'name')
      .map(p=>p.group && groups.has(p.group) ? {...p,group:groups.get(p.group)} : p),
    vendors: translate(data.vendors ?? [],before.vendors ?? [],after.vendors ?? [],'service'),
    settings: {...data.settings, fixtures: translate(data.settings.fixtures ?? [],before.settings.fixtures ?? [],after.settings.fixtures ?? [],'name')},
    activity: translate(data.activity,before.activity,after.activity,'message'),
  }
}

export function demoPlan(lang: 'en' | 'de'): AppData {
  const de = lang === 'de'
  const weddingDate = new Date(Date.now() + 120 * 86400000).toISOString().slice(0,10)
  const stamp = { updatedAt: Date.now(), updatedBy: 'Alex' }
  const families=[
    'Müller Robin Jules Mina Leo','Rao Ada Max Mia Ravi','Klein Paul Nora Emma Theo',
    'Santos Diego Carla Isabel Bruno','Patel Meera Dev Leela Arjun','Hoffmann Klara Felix Mila Jonas',
    'Weber Oskar Eva Lina Ben','Fischer Amelie Noah Ida Elias','Khan Zara Omar Hana Sami',
    'Chen Mei Jian Lily Lin','Martin Alice Hugo Louise Lucas','Marino Sofia Marco Chiara Luca',
    'Silva Ana Luis Lara Tiago','Park Jin Yuna Noah Mina','Costa Rafael Laura Nico Elisa',
    'Schmidt Hannah Leon Tom Leni','Lopez Sandra Luis Iris Emil','Berger Emma Anton Lara Erik',
    'Thomas Elena Simon Marie Finn','Ali Nadia Karim Lina Adam',
  ]
  const singles=[
    'Anita Roy','Maya Cohen','Sam Becker','Ben Novak','Lucy Bryant','Tom Meyer','Emma White',
    'Zoe Rossi','Felix Lang','Sana Iqbal','Olivia Hall','Jade Lambert','Jonas Beck','Noah Vogel',
    'David Brown','Ava Shaw','Maria Rose','James King','Julia Keller','Ivy Evans','Sophia Shah',
    'Aria Green','Oliver Wolf','Chloe Bell','Alex Kim','Mila Garcia','Daniel Wong','Louis Dubois',
    'Sara Costa','Ella Ward','Liam Wilson','Isla Murphy','Nora Adler','Amina Ahmed','Ethan Hill','Lily West',
  ]
  const guests:Guest[]=[]
  function invite(name:string,status:Guest['status'],family?:string,child=false,plusOne=0) {
    const id=guests.length
    const meals=de?['Vegetarisch','Fisch','Vegan','Hähnchen']:['Vegetarian','Fish','Vegan','Chicken']
    guests.push({...stamp,id:'g'+id,name,status,family,child,plusOne,
      meal:status==='confirmed' ? child?(de?'Kindermenü':'Kids menu'):meals[id%4] : undefined})
  }
  families.forEach((entry,i)=>{
    const [surname,...members]=entry.split(' ')
    const label=(de?'Familie ':'Family ')+members[0]+' '+surname
    const confirmed=i<16 ? 4 : [3,3,2,0][i-16]
    members.forEach((first,j)=>invite(first+' '+surname,j<confirmed?'confirmed':i===19?'declined':'pending',label,j>=2))
  })
  // 72 confirmed family members + 24 individuals + four companions.
  singles.forEach((name,i)=>invite(name,i<24?'confirmed':i<32?'invited':'declined',undefined,false,i<4?1:0))
  const expenses:[string,number,number][]=[
    ['Villa Rosa',5200,5200],['Catering',6400,2400],['DJ',950,0],
    native ? [de?'Autoschmuck':'Car flowers',150,50] : [de?'Blumen':'Flowers',800,200],[de?'Fotografie':'Photography',1700,500],
    [de?'Torte':'Cake',480,0],[de?'Ringe':'Rings',1200,1200],
    [de?'Einladungen':'Invitations',320,320],[de?'Fahrdienst':'Transport',700,0],
    [de?'Dekoration':'Decorations',650,150],
    ...(native ? [[de?'Tischdekoration':'Table decorations',250,50],[de?'Saaldekoration':'Hall decorations',400,100]] as [string,number,number][] : []),
  ]
  const vendors:NonNullable<AppData['vendors']>=[
    ['Villa Rosa','Venue','Location','Elena Vogt','08:00'],
    ['Thyme & Salt','Catering','Catering','Theo Grant','14:00'],
    ['Golden Hour','DJ','DJ','Max Klein','16:30'],
    ['Rose Studio','Flowers','Blumen','Liv Hahn','10:00'],
    ['Lumen Studio','Photography','Fotografie','Mila Stein','11:30'],
    ['Sugar & Fig','Cake','Torte','Jonas Weber',''],
  ].map(([name,en,german,contact,arrival],i)=>({
    ...stamp,id:'v'+i,name,service:de?german:en,contact,arrival:arrival || undefined,stage:arrival?'booked':'contacted',
    phone:'+1 202 555 010'+i,email:'vendor'+i+'@example.com',
    followUp:arrival?undefined:new Date(Date.now()+4*86400000).toISOString().slice(0,10)
  }))
  const tasks=starterTasks(lang,'Alex',weddingDate).map((t,i) => ({...t, assignee:demoTeam[i%3].name, assigneeId:demoTeam[i%3].id,
    status:i<5?'done' as const:i<7?'in-progress' as const:'not-started' as const, time:i===14?'18:00':i===15?'09:30':undefined}))
  return {
    ...buildSeedData(),
    vendors,
    settings: { coupleNames: 'Alex & Sam', currency: '€', totalBudget: 20000, weddingDate, venue: 'Villa Rosa',
      hall: { width: 26, depth: 18 }, fixtures: [
        { id:'dance', name: de ? 'Tanzfläche' : 'Dance floor', position:{x:.5,y:.5}, footprint:{width:4,depth:4,angle:0,shape:'square'} },
        { id:'stage', name:de?'Bühne':'Stage', position:{x:.5,y:.86}, footprint:{width:4,depth:2,angle:0,shape:'rectangle'} },
        { id:'bar', name:'Bar', position:{x:.5,y:.12}, footprint:{width:4,depth:1,angle:0,shape:'rectangle'} },
      ] },
    tasks:[...tasks,...[
      ['13:00','Ceremony','Trauung','Alex'],
      ['15:30','Family photographs','Familienfotos','Sam'],
      ['18:00','Dinner','Abendessen','Sam'],
      ['20:00','First dance','Eröffnungstanz','Alex']
    ].map(([time,en,german,assignee],i)=>({...stamp,id:'day'+i,time,title:de?german:en,
      category:'am-tag' as const,status:'not-started' as const,assignee,assigneeId:demoTeam.find(m=>m.name===assignee)?.id,dueDate:weddingDate}))],
    guests,
    seatingTables: Array.from({length:12},(_,i)=>{
      // Pair households at eight tables, then seat the singles and their companions.
      const start=i*4
      const group=i<8 ? [...guests.slice(start,start+4),...guests.slice(start+32,start+36)]
        : i===8 ? guests.slice(80,86) : i===9 ? guests.slice(86,96) : []
      const rectangular=i%2===1
      return {...stamp,id:'t'+i,name:'T'+(i+1),capacity:i<8?8:10,guestIds:group.map(g=>g.id),
        position:{x:[.115,.3,.7,.885][i%4],y:[.18,.5,.82][Math.floor(i/4)]},
        footprint:{shape:rectangular?'rectangle' as const:'round' as const,width:rectangular?3:2,depth:rectangular?1.3:2,angle:0}}
    }),
    payments: expenses.map(([name,amount,paidAmount],i)=>({...stamp,id:'p'+i,name,currency:'€',vendor:i===10?'Petal House':i===11?'Flora Verde':vendors[i]?.name,vendorId:vendors[i]?.id,
      ...(native ? {
        group:[3,10,11].includes(i) ? (de?'Blumen':'Flowers') : undefined,
        transactions:paidAmount ? [{amount:paidAmount,date:new Date(Date.now()-(i+1)*86400000).toISOString().slice(0,10)}] : [],
      } : {}),
      amount,paidAmount,status:amount===paidAmount?'paid':paidAmount?'partial':'open',
      dueDate:new Date(Date.parse(weddingDate)-(10+i*7)*86400000).toISOString().slice(0,10)})),
    activity:[
      {id:'sample-mia',ts:Date.now()-60000,user:'Mia',kind:'task',message:(de?'Erledigt · ':'Completed · ')+tasks[2].title},
      {id:'sample-sam',ts:Date.now()-300000,user:'Sam',kind:'guest',message:de?'Gästeliste aktualisiert':'Updated the guest list'},
      {id:'sample',ts:Date.now()-600000,user:'Alex',kind:'system',message:de?'Testplan erstellt':'Created demo wedding'}],
  }
}
