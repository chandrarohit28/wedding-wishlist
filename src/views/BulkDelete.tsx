import { useEffect, useRef, useState } from 'react'
import { ListChecks } from 'lucide-react'
import { useStore } from '../store'

type Row = { id:string; name:string; detail?:string; group?:string }

export default function BulkDelete({title, rows, note, remove}:{
  title:string
  rows:Row[]
  note?:string
  remove:(ids:Set<string>)=>void
}) {
  const {lang,t,busy}=useStore()
  const de=lang==='de'
  const dialog=useRef<HTMLDialogElement>(null)
  const [selected,setSelected]=useState(new Set<string>())
  const [open,setOpen]=useState(false)
  const [review,setReview]=useState(false)
  useEffect(()=>{ if(open) dialog.current?.showModal() },[open])
  const chosen=rows.filter(row=>selected.has(row.id))
  const label=de?'Mehrere löschen':'Delete multiple'
  const groups=new Map<string,Row[]>()
  for(const row of !open ? [] : review ? chosen : rows) {
    const key=row.group ?? ''
    if(!groups.has(key)) groups.set(key,[])
    groups.get(key)!.push(row)
  }
  function toggle(items:Row[],checked:boolean) {
    const next=new Set(selected)
    for(const row of items) {
      if(checked) next.add(row.id)
      else next.delete(row.id)
    }
    setSelected(next)
  }
  function check(items:Row[],name:string) {
    const count=items.filter(row=>selected.has(row.id)).length
    return <input type="checkbox" aria-label={name} checked={count===items.length && count>0}
      ref={el=>{if(el) el.indeterminate=count>0 && count<items.length}}
      onChange={event=>toggle(items,event.target.checked)}/>
  }
  const all=de?'Alle Treffer':'All matching'
  return <>
    <button className="btn sm bulk-open" title={label} aria-label={label} disabled={!rows.length}
      onClick={()=>{setOpen(true);setSelected(new Set());setReview(false)}}>
      <ListChecks size={17}/><span>{label}</span>
    </button>
    <dialog ref={dialog} onClose={()=>setOpen(false)} className="bulk-dialog" aria-label={label}>
      {open && <>
      <h3>{title} · {review ? t('reallyDelete') : label}</h3>
      {note && <p>{note}</p>}
      {!review && <label>{check(rows,all)} {all} ({rows.length})</label>}
      <div className="bulk-items" key={String(review)}>
        {[...groups].map(([group,items])=><div key={group}>
          {group && <label className="bulk-group">{!review && check(items,group)}{group} ({items.length})</label>}
          {items.map(row=><label key={row.id}>
            {!review && check([row],row.name)}
            <span>{row.name} {row.detail && <small>{row.detail}</small>}</span>
          </label>)}
        </div>)}
      </div>
      <footer>
        <button className="btn sm" onClick={()=>dialog.current?.close()}>{t('cancel')}</button>
        {review && <button className="btn sm" onClick={()=>setReview(false)}>{de?'Zurück':'Back'}</button>}
        <button className={'btn sm '+(review?'danger':'primary')} disabled={!chosen.length || busy} onClick={()=>{
          if(!review) return setReview(true)
          remove(new Set(chosen.map(row=>row.id)))
          dialog.current?.close()
        }}>{review?t('delete'):de?'Prüfen':'Review'} ({chosen.length})</button>
      </footer>
      </>}
    </dialog>
  </>
}
