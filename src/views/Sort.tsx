import { useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { useStore } from '../store'
import { TASK_STATUSES, type Task } from '../types'
import { taskOrder } from '../planning'

type Field<T> = [string, (item:T) => string | number | undefined]

export function useSort<T>(fields: Record<string, Field<T>>, initial: string, defaultOrder?: (a:T,b:T)=>number) {
  const { lang } = useStore()
  const [key, setKey] = useState(initial)
  const [reverse, setReverse] = useState(false)
  const label = lang === 'de' ? 'Sortieren nach' : 'Sort by'
  const collator = new Intl.Collator(lang, {numeric:true, sensitivity:'base'})
  function compare(a:T, b:T) {
    const sign = reverse ? -1 : 1
    if (key === initial && defaultOrder) return sign * defaultOrder(a,b)
    const value = (fields[key] ?? fields[initial])[1]
    const av = value(a), bv = value(b)
    if (av == null || av === '') return bv == null || bv === '' ? 0 : 1
    if (bv == null || bv === '') return -1
    return sign * (typeof av === 'number' && typeof bv === 'number' ? av-bv : collator.compare(String(av),String(bv)))
  }
  const control = <div className="sort-bar">
    <label>{label}
      <select aria-label={label} value={key} onChange={e=>{setKey(e.target.value); setReverse(false)}}>
        {Object.entries(fields).map(([k,[name]])=><option key={k} value={k}>{name}</option>)}
      </select>
    </label>
    <button className="btn sm" aria-label={lang==='de'?'Reihenfolge umkehren':'Reverse order'}
      aria-pressed={reverse} onClick={()=>setReverse(!reverse)}>{reverse ? <ArrowDown size={16}/> : <ArrowUp size={16}/>}</button>
  </div>
  return {control,compare,key}
}

export function useTaskSort(timeline=false) {
  const {lang,t}=useStore()
  return useSort<Task>({
    ...(!timeline ? {smart: [lang==='de'?'Empfohlen':'Suggested', (x:Task)=>x.title] as Field<Task>} : {}),
    time:[lang==='de'?'Uhrzeit':'Time',x=>x.time],
    due:[t('dueDate'),x=>x.dueDate],
    status:[t('status'),x=>TASK_STATUSES.indexOf(x.status)],
    assignee:[t('assignee'),x=>x.assignee],
    title:[t('title'),x=>x.title],
    important:[t('important'),x=>x.important?0:1],
    updated:[t('lastChanged'),x=>-x.updatedAt],
  },timeline?'time':'smart', timeline?undefined:taskOrder)
}
