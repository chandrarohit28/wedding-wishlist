import { native } from '../native'
import { useState, useEffect } from 'react'
import { Pencil, Unlink, CalendarHeart, Check, Clock3 } from 'lucide-react'
import { useStore } from '../store'
import type { Task } from '../types'
import { categoriesFor } from '../seed'
import { fmtDate } from '../time'
import { dayDates, dayFor, nextMoment, schedule, type Day } from '../dayPlan'
import { TaskEditor, TaskForm } from './Tasks'
import Templates from './Templates'
import { VendorLinks } from './Vendors'

function localDay(now:Date) {
  return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
}

export default function WeddingDay() {
  const {data,access,lang,t,userName,dispatch}=useStore()
  const de=lang==='de'
  const edit=access.tasks==='edit'
  const dates=dayDates(data.settings.weddingDate)
  const [now,setNow]=useState(()=>new Date())
  const [day,setDay]=useState<Day>(()=>dates.eve===localDay(now)?'eve':'am-tag')
  const [focus,setFocus]=useState(false)
  const [onlyOpen,setOnlyOpen]=useState(false)
  const [editing,setEditing]=useState('')
  const [adding,setAdding]=useState(false)
  useEffect(()=>{
    const timer=window.setInterval(()=>setNow(new Date()),15000)
    return ()=>window.clearInterval(timer)
  },[])
  const labels={eve:de?'Vortag':'Day before','am-tag':de?'Hochzeitstag':'Wedding day'}
  const today=localDay(now)===dates[day]
  const clock=today ? now.toTimeString().slice(0,5) : undefined
  const events=schedule(data.tasks,data.vendors ?? [],day,dates)
  const done=events.filter(e=>e.done).length
  const {next,late}=nextMoment(events,clock)
  const visible=events.filter(e=>!onlyOpen || !e.done)
  const user=userName ?? '?'
  const chapters=categoriesFor(data.tasks,data.sections)
  const taskDay=(task:Task)=>dayFor(task,dates)
  function link(task:Task,timelineDay:Task['timelineDay']){
    dispatch({type:'updateTask',user,task:{...task,timelineDay}})
    setEditing('')
  }
  return <div className="view run-sheet">
    <div className="view-head">
      <h2 className="view-title">{t('timeline')}</h2>
      <button className="btn" aria-pressed={focus} disabled={!!editing || adding} onClick={()=>setFocus(!focus)}>
        {focus?(de?'Übersicht':'Exit focus'):(de?'Fokusmodus':'Focus mode')}
      </button>
      {native && edit && !focus && !adding && <Templates key={day} day={day}/>}
    </div>
    <div className="day-switch">
      {(['eve','am-tag'] as const).map(key=><button key={key} aria-pressed={key===day}
        onClick={()=>{setDay(key);setAdding(false);setEditing('');setOnlyOpen(false)}}>
        <strong>{labels[key]}</strong>
        {dates[key] && <small>{fmtDate(dates[key],lang)}</small>}
      </button>)}
    </div>
    <div className="day-highlight">
      <div className="day-caption">
        <span><CalendarHeart size={17}/>{data.settings.venue || labels[day]}</span>
        {clock && <span><Clock3 size={15}/>{clock}</span>}
      </div>
      <div className="upcoming" aria-live="polite">
        <small>{!next ? (events.length ? (de?'Alles erledigt':'All done') : (de?'Ablauf':'Schedule')) :
          late.includes(next) ? (de?'Überfällig':'Past due') : (de?'Als Nächstes':'Up next')}</small>
        <h3>{next ? [next.time,next.title].filter(Boolean).join(' · ') :
          events.length ? (de?'Zeit zum Feiern':'Time to celebrate') : (de?'Noch nichts geplant':'Nothing scheduled yet')}</h3>
        {next && <span>{next.task?.assignee ?? next.vendor?.service}</span>}
      </div>
      <div className="day-caption">
        <span>{done} / {events.length} {t('done')}</span>
        {!!late.length && <span>{late.length} {de?'überfällig':'past due'}</span>}
      </div>
      <progress value={done} max={events.length || 1}/>
    </div>
    <div className="run-controls">
      <label><input type="checkbox" checked={onlyOpen} onChange={e=>setOnlyOpen(e.target.checked)}/> {de?'Nur offene':'Hide completed'}</label>
      {edit && !focus && <>
        <label className="link-task">
          <select value="" aria-label={de?'Vorhandene Aufgabe verknüpfen':'Link existing task'} onChange={e=>{
            const item=data.tasks.find(task=>task.id===e.target.value)
            if(item) link(item,day)
          }}>
            <option value="" disabled>{de?'Aufgabe verknüpfen':'Link existing task'}</option>
            {chapters.map(c=>{
              const options=data.tasks.filter(task=>task.category===c.id && taskDay(task)!==day)
              return !!options.length && <optgroup key={c.id} label={c[lang]}>
                {options.map(task=>{
                  const previous=taskDay(task)
                  return <option key={task.id} value={task.id}>{task.title}
                    {previous && previous!=='hidden' && (de?' · verschieben von ':' · move from ')+labels[previous]}
                  </option>
                })}
              </optgroup>
            })}
          </select>
        </label>
        <button className="btn primary" onClick={()=>{setEditing('');setAdding(true)}}>+ {t('addTask')}</button>
      </>}
    </div>
    <div className={'days'+(focus?' focused':'')}>
      <section className="card" key={day}>
        {adding && <TaskForm fixed defaultCategory={day} onDone={()=>{setAdding(false);setOnlyOpen(false)}}/>}
        {!visible.length && <p className="view-sub">{events.length?(de?'Alles erledigt':'All done'):t('noItems')}</p>}
        {visible.map(item=>{
          const {task,vendor}=item
          if(task && editing===task.id) return <TaskEditor key={item.key} task={task} onClose={()=>setEditing('')}/>
          return <div key={item.key} className={'moment'+(item.done?' complete':item===next?' next':'')}>
            <time>{item.time || '—'}</time>
            <div className="moment-body">
              <strong>{item.title}</strong>
              {task && <><small>{task.assignee}</small><div>{task.notes}</div></>}
              {vendor && <>
                <small>{item.done?(de?'Angekommen':'Arrived'):(de?'Ankunft':'Arrival')} · {vendor.service} {vendor.contact}</small>
                <VendorLinks vendor={vendor}/>
              </>}
            </div>
            <div className="moment-tools">
              {task && edit && !focus && <>
                <button className="btn sm" aria-label={t('edit')+' · '+task.title} onClick={()=>{setAdding(false);setEditing(task.id)}}><Pencil size={15}/></button>
                <button className="btn sm" title={de?'Nur aus dem Ablauf entfernen':'Remove from schedule only'}
                  aria-label={(de?'Verknüpfung lösen':'Unlink')+' · '+task.title} onClick={()=>link(task,'hidden')}><Unlink size={15}/></button>
              </>}
              <label className="day-check">
                <input type="checkbox" aria-label={(vendor?(de?'Angekommen':'Arrived'):t('done'))+' · '+item.title}
                  checked={item.done} disabled={vendor ? access.vendors!=='edit' : !edit}
                  onChange={e=>{
                    if(vendor) dispatch({type:'saveVendor',vendor:{...vendor,arrived:e.target.checked}})
                    else dispatch({type:'setTaskStatus',id:task.id,user,status:e.target.checked?'done':'not-started'})
                  }}/>
                <Check size={18} aria-hidden/>
              </label>
            </div>
          </div>
        })}
        {!native && edit && !focus && !adding && <Templates key={day} day={day}/>}
      </section>
    </div>
  </div>
}
