import Invitation from './Invitation'
import Ideas from './Ideas'
import { native } from '../native'
import BulkDelete from './BulkDelete'
import { useState, type ReactNode } from 'react'
import { familyGroups, familyKey, householdName } from '../families'
import { useSort } from './Sort'
import GuestTree from './GuestTree'
import { Trash2, UserRound, UsersRound } from 'lucide-react'
import { assignMap, awaitingReply, freeSeats, partySize, partySizes, uid } from '../seating'
import './guests.css'
import { useStore } from '../store'
import type { Guest, GuestStatus } from '../types'

const STATUS_ORDER: GuestStatus[] = ['confirmed', 'pending', 'invited', 'declined']

export default function Guests() {
  const { data, t, lang, dispatch, userName, access } = useStore()
  const editable = access.guests === 'edit'
  const [invite,setInvite]=useState<Guest>()
  const [editing, setEditing] = useState<Guest | null>(null)
  const [adding,setAdding] = useState<'choose'|'family'|'couple'|'single'|null>(null)
  const [filter, setFilter] = useState<GuestStatus | 'all'>('all')
  const [query, setQuery] = useState('')
  const search = query.trim().toLowerCase()
  const people = (status?: GuestStatus) => data.guests.reduce((n, g) =>
    n + (!status || g.status === status ? partySize(g) : 0), 0)
  const statusLabel: Record<GuestStatus, string> = {
    confirmed: t('confirmed'),
    pending: t('pending'),
    invited: t('invited'),
    declined: t('declined'),
  }

  const de = lang === 'de'
  const families = familyGroups(data.guests).filter(group=>group[0].family)
  const totals = new Map(families.map(group=>[familyKey(group[0].family!),group.reduce((n,g)=>n+partySize(g),0)]))
  const sort = useSort<Guest>({
    name:['Name',g=>g.family ? g.family.replace(/^(family|familie) /i,'')+' · '+g.name : g.name],
    size:[de?'Gruppengröße':'Party size',g=>g.family?totals.get(familyKey(g.family)) ?? 1:partySize(g)],
    status:[t('status'),g=>STATUS_ORDER.indexOf(g.status)],
  },'name')
  if (access.guests === 'none') return null
  const filtered = data.guests
    .filter((g) => (filter === 'all' ? true : g.status === filter))
    .filter(g => !search || [g.name, g.family, g.meal, g.notes]
      .some(value => value?.toLowerCase().includes(search)))
    .sort(sort.compare)

  return (
    <div className="view">
      <div className="view-head">
        <h2 className="view-title">{t('guests')}</h2>
        {editable && <button className="btn primary" onClick={()=>{
          setEditing(null)
          setAdding(adding ? null : 'choose')
        }}>{adding?t('cancel'):'+ '+t('addGuest')}</button>}
        {native && editable && !adding && !editing && <Ideas title={t('guests')}>{close=><div className="idea-actions">
          <button className="btn" onClick={()=>{close();setAdding('family')}}>{de?'Familie mit Kindern':'Family with children'}</button>
          <button className="btn" onClick={()=>{close();setAdding('single')}}>{de?'Einzelperson':'Individual guest'}</button>
          <button className="btn" onClick={()=>{close();setAdding('couple')}}>{de?'Gast mit Begleitung':'Guest with a plus-one'}</button>
        </div>}</Ideas>}
      </div>

      {editable && adding==='choose' && <div className="party-choices">
        <button onClick={()=>setAdding('family')}><UsersRound/>{de?'Familie':'Family'}</button>
        <button onClick={()=>setAdding('single')}><UserRound/>{de?'Einzelperson':'Single person'}</button>
      </div>}
      <datalist id="families">{families.map(([g])=><option key={g.id} value={g.family} />)}</datalist>
      {editable && adding==='family' && <FamilyForm onDone={()=>{setAdding(null);setFilter('all');setQuery('')}} />}
      {editable && (adding==='couple' || adding==='single' || editing) && <GuestForm couple={adding==='couple'}
        key={editing?.id ?? 'new'} original={editing ?? undefined}
        onDone={saved=>{
          setEditing(null)
          setAdding(null)
          if(saved){setFilter('all');setQuery('')}
        }}
      />}
      {access.admin && invite && data.guests.some(g=>g.id===invite.id && g.updatedAt===invite.updatedAt) &&
        <Invitation guest={invite} close={()=>setInvite(undefined)}/>}
      <div className="card guest-summary">
        <div>
          <div className="ps-label">{t('totalGuests')}</div>
          <div className="ps-value">{people()}</div>
        </div>
        <div>
          <div className="ps-label">{t('confirmedSeats')}</div>
          <div className="ps-value positive">{people('confirmed')}</div>
        </div>
        <div>
          <div className="ps-label">{lang === 'de' ? 'Ohne Antwort' : 'Awaiting RSVP'}</div>
          <div className="ps-value">{awaitingReply(data.guests)}</div>
        </div>
      </div>

      <label className="field">
        <input type="search" aria-label={t('search')} value={query} onChange={e => setQuery(e.target.value)}
          placeholder={de?'Name, Familie, Essen oder Notizen':'Search name, family, meal or notes'} />
      </label>
      <div className="chips">
        <Chip active={filter === 'all'} onClick={() => setFilter('all')}>
          {lang === 'de' ? 'Alle Gäste' : 'All guests'} · {people()}
        </Chip>
        {STATUS_ORDER.map((s) => (
          <Chip key={s} active={filter === s} onClick={() => setFilter(s)}>
            {statusLabel[s]} · {people(s)}
          </Chip>
        ))}
      </div>

      {!!data.guests.length && sort.toolbar(editable && !editing && <BulkDelete title={t('guests')}
        rows={filtered.map(g=>({id:g.id,name:g.name+(g.plusOne?' +'+g.plusOne:''),detail:t(g.status),group:g.family?householdName(g.family,de):undefined}))}
        note={de?'Begleitpersonen und Sitzplätze werden mit entfernt.':'Includes companions and clears seat assignments.'}
        remove={ids=>dispatch({type:'bulkDelete',section:'guests',ids})}/>)}
      <div>
        {filtered.length === 0 && <div className="empty">
          {data.guests.length ? (lang === 'de' ? 'Keine passenden Gäste' : 'No matching guests') : t('noItems')}
        </div>}
        <GuestTree guests={filtered} roster={data.guests} expanded={!!search || filter!=='all'} render={g=>(
            <div className="guest">
              <div className="guest-info">
                <div className="guest-name">{g.name}{!!g.plusOne && <b className="companion">+{g.plusOne}</b>}</div>
                {access.admin && <button className="rsvp-action" onClick={()=>setInvite(g)}>{de?'Einladung · RSVP':'Invite · RSVP'}</button>}
                {(g.meal || g.notes) && <div className="guest-meta">{[g.meal,g.notes].filter(Boolean).join(' · ')}</div>}
              </div>
              {editable ? <div className="guest-actions">
                <select
                  aria-label={`${g.name} · ${t('status')}`}
                  className="status-select"
                  value={g.status}
                  onChange={(e) =>
                    dispatch({
                      type: 'updateGuest',
                      user: userName ?? '?',
                      guest: { ...g, rsvpMaybe:undefined, status: e.target.value as GuestStatus },
                    })
                  }
                >
                  {STATUS_ORDER.map((s) => (
                    <option key={s} value={s}>
                      {s==='pending' && g.rsvpMaybe ? (de?'Vielleicht':'Maybe') : statusLabel[s]}
                    </option>
                  ))}
                </select>
                <button className="btn sm" onClick={() => {setAdding(null);setEditing(g);window.scrollTo(0,0)}}>{t('edit')}</button>
                <button
                  className="btn sm danger"
                  aria-label={`${t('delete')} · ${g.name}`}
                  title={t('delete')}
                  onClick={() => window.confirm(`${g.name} · ${t('reallyDelete')}`) && dispatch({ type: 'deleteGuest', id: g.id, user: userName ?? '?' })}
                >
                  <Trash2 size={16} aria-hidden />
                </button>
              </div> : <span className="status-select">{g.rsvpMaybe ? (de?'Vielleicht':'Maybe') : statusLabel[g.status]}</span>}
            </div>
        )}/>
      </div>
    </div>
  )
}

function GuestForm({ original, onDone, couple }: { couple?:boolean; original?: Guest; onDone: (saved: boolean) => void }) {
  const { t, lang, data, dispatch, userName, access } = useStore()
  const tables = data.seatingTables ?? []
  const current = original && data.guests.find(g => g.id === original.id)
  const currentTable = original && assignMap(tables).get(original.id)
  const [initialTable] = useState(currentTable)
  const [name, setName] = useState(original?.name ?? '')
  const [family,setFamily]=useState(original?.family ?? '')
  const [child,setChild]=useState(original?.child ?? false)
  const [phone,setPhone]=useState(original?.phone ?? '')
  const validPhone=!phone.trim() || /^\+?\d{5,15}$/.test(phone.replace(/[ ()-]/g,''))
  const [meal, setMeal] = useState(original?.meal ?? '')
  const [notes, setNotes] = useState(original?.notes ?? '')
  const [status, setStatus] = useState<GuestStatus>(original?.status ?? 'invited')
  const [extra, setExtra] = useState(String(original?.plusOne ?? (couple?1:0)))
  const plusOne = Number(extra)
  const sizes = partySizes(data.guests)
  if (original) sizes.set(original.id, 0)
  const target = status === 'declined' ? '' : currentTable
  const validName=!!name.trim() && (!!family.trim() || name===original?.name || /\S\s+\S/.test(name.trim()))
  const fits = !target || tables.some(x => x.id === target && freeSeats(x, sizes) >= plusOne + 1)
  const stale = original && (!current || current.updatedAt !== original.updatedAt || currentTable !== initialTable)
  const fullName=householdName(family,lang==='de')
  const duplicate = data.guests.some(g => g.id !== original?.id && g.name.toLowerCase() === name.trim().toLowerCase())

  function save() {
    if (!validPhone) return
    if (!validName || !fits || stale || fullName.length>80) return
    const user = userName ?? '?'
    const guest: Guest = {
      id: original?.id ?? uid('guest'),
      family: data.guests.find(g=>g.family && familyKey(householdName(g.family,lang==='de'))===familyKey(fullName))?.family || fullName || undefined,
      child:child || undefined,
      rsvpMaybe:status==='pending'?original?.rsvpMaybe:undefined,
      phone:access.admin?phone.trim() || undefined:undefined,
      name: name.trim(), meal: meal.trim() || undefined, notes: notes.trim() || undefined,
      plusOne, status, updatedAt: Date.now(), updatedBy: user,
    }
    dispatch({ type: original ? 'updateGuest' : 'addGuest', user, guest })
    onDone(true)
  }

  return (
    <form className="card form guest-form" onSubmit={e => { e.preventDefault(); save() }}>
      <h3 className="form-title">{original ? t('edit') + ' · ' + original.name : t('addGuest')}</h3>
      <label className="field">
        <span>{lang==='de'?'Vollständiger Name':'Full name'}</span>
        <input placeholder="Sandra Lopez" value={name} onChange={e => setName(e.target.value)} autoFocus required />
      </label>
      {name && !validName && <small>{lang==='de'?'Vor- und Nachnamen eingeben':'Enter first and last name'}</small>}
      {access.admin && <label className="field">
        <span>{lang==='de'?'Telefon mit Landesvorwahl (optional)':'Phone with country code (optional)'}</span>
        <input type="tel" autoComplete="off" maxLength={32} placeholder="+49 151 12345678" value={phone} onChange={e=>setPhone(e.target.value)} />
      </label>}
      {!validPhone && <small role="alert">{lang==='de'?'Bitte 5 bis 15 Ziffern eingeben.':'Enter 5 to 15 digits.'}</small>}
      {original && <label className="field"><span>{lang==='de'?'Familie (optional)':'Family (optional)'}</span>
        <input list="families" maxLength={80} value={family} onChange={e=>setFamily(e.target.value)} />
      </label>}
      <label><input type="checkbox" checked={child} onChange={e=>setChild(e.target.checked)} /> {lang==='de'?'Kind':'Child'}</label>
      {fullName.length>80 && <small role="alert">{lang==='de'?'Familienname zu lang':'Family name too long'}</small>}
      {duplicate && <small>{lang === 'de' ? 'Dieser Name ist bereits auf der Liste.' : 'This name is already on the list.'}</small>}
      <div className="field-row">
        <label className="field">
          <span>{t('status')}</span>
          <select value={status} onChange={e => setStatus(e.target.value as GuestStatus)}>
            {STATUS_ORDER.map(s => <option value={s} key={s}>{t(s)}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{lang === 'de' ? 'Begleitpersonen' : 'Additional guests'}</span>
          <input type="number" min={0} max={59} required value={extra} onChange={e => setExtra(e.target.value)} />
        </label>
      </div>
      <div className="field-row">
        <label className="field">
          <span>{t('meal')}</span>
          <input value={meal} onChange={e => setMeal(e.target.value)} />
        </label>
      </div>
      {!fits && <small role="alert">{lang === 'de' ? 'Gruppengröße bitte mit dem Veranstalter abstimmen.' : 'Contact the organizer to change the party size.'}</small>}
      {access.seating === 'none' && original && status !== 'declined' && plusOne > (original.plusOne ?? 0) &&
        <small>{lang === 'de'
          ? 'Falls sich die Änderung nicht speichern lässt, bitte zusätzliche Plätze mit dem Veranstalter abstimmen.'
          : 'If this change cannot be saved, ask the organizer to check seating capacity.'}</small>}
      <label className="field">
        <span>{t('notes')}</span>
        <input value={notes} onChange={e => setNotes(e.target.value)} />
      </label>
      {stale && <small role="alert">{lang === 'de' ? 'Eintrag geändert. Bitte erneut öffnen.' : 'Guest changed. Reopen to edit.'}</small>}
      <div className="form-actions">
        <button type="button" className="btn" onClick={() => onDone(false)}>{t('cancel')}</button>
        <button className="btn primary" disabled={!validPhone || !validName || !fits || stale || fullName.length>80}>{original ? t('save') : t('add')}</button>
      </div>
    </form>
  )
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button aria-pressed={active} className={`chip ${active ? 'active' : ''}`} onClick={onClick}>
      {children}
    </button>
  )
}
function FamilyForm({onDone}:{onDone:()=>void}) {
  const {lang,t,userName,dispatch,data}=useStore()
  const de=lang==='de'
  const blank=()=>({id:uid('guest'),name:'',meal:'',child:false,status:'invited' as GuestStatus})
  const [rows,setRows]=useState(()=>[blank(),blank()])
  const [family,setFamily]=useState('')
  const fullName=householdName(family,de)
  const existing=data.guests.find(g=>g.family && familyKey(householdName(g.family,de))===familyKey(fullName))?.family
  const ready=!!family.trim() && fullName.length<=80 && rows.every(g=>g.name.trim())
  return <form className="card family-form" onSubmit={e=>{
    e.preventDefault()
    if(!ready) return
    const user=userName ?? '?'
    for(const row of rows) dispatch({type:'addGuest',user,guest:{
      ...row,family:existing ?? fullName,name:row.name.trim(),meal:row.meal.trim()||undefined,
      updatedAt:Date.now(),updatedBy:user,
    }})
    onDone()
  }}>
    <label className="field"><span>{de?'Familienname':'Family name'}</span>
      <input autoFocus required maxLength={80} list="families" placeholder={de?'Familie Sandra Lopez':'Family Sandra Lopez'}
        value={family} onChange={e=>setFamily(e.target.value)} />
    </label>
    <small>{de?'Vollständigen Namen angeben, z. B. Familie Sandra Lopez.':'Use a full name, e.g. Family Sandra Lopez.'}</small>
    {fullName.length>80 && <small role="alert">{de?'Familienname zu lang':'Family name too long'}</small>}
    {existing && <p>{de?'Mitglieder hinzufügen zu':'Adding members to'} {existing}</p>}
    {rows.map((row,i)=>{
      const change=(patch:Partial<typeof row>)=>setRows(rows.map(g=>g.id===row.id?{...g,...patch}:g))
      return <div key={row.id} className="family-member">
        <label className="field"><span>{de?'Person':'Member'} {i+1}</span>
          <input required value={row.name} onChange={e=>change({name:e.target.value})} />
        </label>
        <label className="field"><span>{t('status')}</span>
          <select value={row.status} onChange={e=>change({status:e.target.value as GuestStatus})}>
            {STATUS_ORDER.map(s=><option key={s} value={s}>{t(s)}</option>)}
          </select>
        </label>
        <label className="field"><span>{t('meal')}</span>
          <input value={row.meal} onChange={e=>change({meal:e.target.value})} />
        </label>
        <label className="is-child"><input type="checkbox" checked={row.child} onChange={e=>change({child:e.target.checked})}/> {de?'Kind':'Child'}</label>
        <button type="button" className="btn sm" disabled={rows.length===1} aria-label={t('delete')+' '+(i+1)}
          onClick={()=>setRows(rows.filter(g=>g.id!==row.id))}><Trash2 size={16}/></button>
      </div>
    })}
    <button className="btn" type="button" onClick={()=>setRows([...rows,blank()])}>+ {de?'Person hinzufügen':'Add member'}</button>
    <div className="form-actions"><button type="button" className="btn" onClick={onDone}>{t('cancel')}</button>
      <button className="btn primary" disabled={!ready}>{de?'Familie speichern':'Save family'}</button></div>
  </form>
}
