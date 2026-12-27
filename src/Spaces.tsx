import { useState } from 'react'
import { Check } from 'lucide-react'
import { useStore } from './store'
import { activeSpace, DATA_KEY, defaultSpace, spacePrefix } from './persistence'
import { reloadPlanner } from './native'
import { roles, weddingRole, type WeddingRole } from './access'
function localSpaces() {
  try {
    const ids=[defaultSpace,...Object.keys(localStorage).filter(key=>key.startsWith(spacePrefix))]
    return ids.map(id=>{
      let name=''
      try { name=JSON.parse(localStorage.getItem(id) || '{}').settings?.coupleNames || '' } catch { /* allow recovery */ }
      let role:WeddingRole|undefined
      const value=localStorage.getItem('wishlist-role:'+id)
      if(value) try {role=weddingRole(value)} catch { /* ignore obsolete roles */ }
      return {id,name,owner:1,role}
    })
  } catch {return []}
}

export function WeddingRoleField({initial}:{initial?:WeddingRole}){
  const de=useStore().lang==='de'
  return <label className="field">{de?'Rolle bei der Hochzeit':'Wedding role'}
    <select name="role" defaultValue={initial ?? ''} required={!!initial}>
      {!initial && <option value="">{de?'Optional':'Optional'}</option>}
      {Object.entries(roles).map(([id,labels])=><option key={id} value={id}>{labels[de?0:1]}</option>)}
    </select>
  </label>
}

export default function Spaces(){
  const {memberId,members,busy,lang,data}=useStore()
  const de=lang==='de'
  const [error,setError]=useState('')
  const [deviceSpaces,setDeviceSpaces]=useState(()=>memberId?[]:localSpaces())
  const current=memberId ?? DATA_KEY
  const list=memberId ? [{id:memberId,name:data.settings.coupleNames,owner:members.find(m=>m.id===memberId)?.access?.admin,role:members.find(m=>m.id===memberId)?.role}] : deviceSpaces
  // Keep plans created before the single-wedding release reachable.
  function select(id:string){
    try {
      localStorage.setItem(activeSpace,id)
      reloadPlanner()
    } catch {setError(de?'Raum konnte nicht geöffnet werden.':'Could not open this space.')}
  }
  return <section className="space-picker">
    <h2>{de?'Unsere Hochzeit':'Our wedding'}</h2>
    {list.map((space,i)=><button className="space-row" key={space.id} disabled={busy || current===space.id}
      aria-current={current===space.id?'true':undefined} onClick={()=>select(space.id)}>
      <span>{(current===space.id?data.settings.coupleNames:space.name) || (de?'Hochzeit ':'Wedding ')+(i+1)}
        <small>{space.owner?'Admin':de?'Mitglied':'Member'}{space.role && ' · '+roles[space.role][de?0:1]}</small>
      </span>
      {current===space.id && <Check size={18}/>}
    </button>)}
    {!memberId && <details>
      <summary>{de?'Meine Rolle':'My role'}</summary>
      <form onSubmit={e=>{
        e.preventDefault()
        try {
          const value=String(new FormData(e.currentTarget).get('role') || '')
          localStorage.setItem('wishlist-role:'+current,value)
          setDeviceSpaces(localSpaces())
          e.currentTarget.closest('details')?.removeAttribute('open')
        } catch {setError(de?'Speichern fehlgeschlagen.':'Could not save your role.')}
      }}>
        <WeddingRoleField initial={list.find(x=>x.id===current)?.role}/>
        <button className="btn">{de?'Rolle speichern':'Save role'}</button>
      </form>
    </details>}
    {error && <p role="alert">{error}</p>}
  </section>
}
