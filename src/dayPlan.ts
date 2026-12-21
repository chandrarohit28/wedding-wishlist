import type { Task, Vendor } from './types'

export type Day='eve'|'am-tag'
export function dayDates(wedding?:string) {
  return {
    eve:wedding ? new Date(Date.parse(wedding)-86400000).toISOString().slice(0,10) : undefined,
    'am-tag':wedding || undefined,
  }
}

export function dayFor(task:Task,dates:ReturnType<typeof dayDates>){
  if(task.timelineDay) return task.timelineDay
  if(task.category==='eve' || task.category==='am-tag') return task.category
  if(task.dueDate) return task.dueDate===dates.eve ? 'eve' : task.dueDate===dates['am-tag'] ? 'am-tag' : undefined
}

export type Moment = {key:string;time?:string;title:string;done:boolean} & (
  {task:Task;vendor?:never} | {vendor:Vendor;task?:never}
)
export function schedule(tasks:Task[],vendors:Vendor[],day:Day,dates:ReturnType<typeof dayDates>) {
  const events:Moment[]=tasks.filter(t=>dayFor(t,dates)===day).map(task=>({
    key:'task-'+task.id,time:task.time,title:task.title,done:task.status==='done',task
  }))
  if(day==='am-tag') for(const vendor of vendors) {
    if(vendor.stage==='booked' && vendor.arrival) events.push({
      key:'vendor-'+vendor.id,time:vendor.arrival,title:vendor.name,done:!!vendor.arrived,vendor
    })
  }
  return events.sort((a,b)=>(a.time || '99').localeCompare(b.time || '99'))
}

export function nextMoment(events:Moment[],clock?:string) {
  const pending=events.filter(item=>!item.done)
  const late=clock ? pending.filter(item=>item.time && item.time<clock) : []
  const next=pending.find(item=>!clock || (item.time && item.time>=clock)) ?? pending[0]
  return {next,late}
}
