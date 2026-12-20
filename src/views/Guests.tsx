import { useState, type ReactNode } from 'react'
import { familyGroups, familyKey, householdName } from '../families'
import { useSort } from './Sort'
import { Trash2 } from 'lucide-react'
import { assignMap, freeSeats, initialsOf, moveGuest, partySize, partySizes, uid } from '../seating'
import './guests.css'
import { useStore } from '../store'
import type { Guest, GuestStatus } from '../types'
import { timeAgo } from '../time'

const STATUS_ORDER: GuestStatus[] = ['confirmed', 'pending', 'invited', 'declined']

export default function Guests() {
  const { data, t, lang, dispatch, userName, access } = useStore()
  const editable = access.guests === 'edit'
  const [editing, setEditing] = useState<Guest | 'new' | null>(null)
  const [addingFamily,setAddingFamily] = useState(false)
  const [filter, setFilter] = useState<GuestStatus | 'all'>('all')
  const [query, setQuery] = useState('')
  const search = query.trim().toLowerCase()
  const assignments = new Map<string, string>()
  for (const table of access.seating === 'none' ? [] : data.seatingTables ?? []) {
    for (const id of table.guestIds) assignments.set(id, table.name)
  }
  const people = (status?: GuestStatus) => data.guests.reduce((n, g) =>
    n + (!status || g.status === status ? partySize(g) : 0), 0)
  const statusLabel: Record<GuestStatus, string> = {
    confirmed: t('confirmed'),
    pending: t('pending'),
    invited: t('invited'),
    declined: t('declined'),
  }

  const de = lang === 'de'
  const familyLabel = de ? 'Familie' : 'Family'
  const sort = useSort<Guest>({
    family:[familyLabel,g=>g.family || g.name], name:['Name',g=>g.name],
    status:[t('status'),g=>STATUS_ORDER.indexOf(g.status)],
  },'family')
  if (access.guests === 'none') return null
  const filtered = data.guests
    .filter((g) => (filter === 'all' ? true : g.status === filter))
    .filter(g => !search || [g.name, g.family, g.meal, g.notes, assignments.get(g.id)]
      .some(value => value?.toLowerCase().includes(search)))
    .sort(sort.compare)
  const families = familyGroups(data.guests).filter(group=>group[0].family)
  const totals = new Map(families.map(group=>[familyKey(group[0].family!),group]))

  return (
    <div className="view">
      <div className="view-head">
        <h2 className="view-title">{t('guests')}</h2>
        {editable && <div className="choices">
        <button className="btn primary" onClick={()=>{setAddingFamily(true);setEditing(null)}}>
          + {de?'Familie hinzufügen':'Add family'}
        </button>
        <button className="btn" onClick={() => {setAddingFamily(false);setEditing('new')}}>
          + {t('addGuest')}
        </button></div>}
      </div>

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
          <div className="ps-value">{people('pending') + people('invited')}</div>
        </div>
      </div>

      <label className="field">
        <input type="search" aria-label={t('search')} value={query} onChange={e => setQuery(e.target.value)}
          placeholder={access.seating === 'none' ? t('search') : lang === 'de' ? 'Name, Essen, Tisch oder Notizen suchen' : 'Search by name, meal, table or notes'} />
      </label>
      <div className="chips">
        <Chip active={filter === 'all'} onClick={() => setFilter('all')}>
          {lang === 'de' ? 'Alle Einträge' : 'All entries'} · {data.guests.length}
        </Chip>
        {STATUS_ORDER.map((s) => (
          <Chip key={s} active={filter === s} onClick={() => setFilter(s)}>
            {statusLabel[s]} · {data.guests.filter(g => g.status === s).length}
          </Chip>
        ))}
      </div>

      <datalist id="families">{families.map(([g])=><option key={g.id} value={g.family} />)}</datalist>
      {editable && addingFamily && <FamilyForm onDone={()=>{setAddingFamily(false);setFilter('all');setQuery('')}} />}
      {editable && editing && <GuestForm
        key={editing === 'new' ? 'new' : editing.id}
        original={editing === 'new' ? undefined : editing}
        onDone={saved => {
          setEditing(null)
          if (saved) {
            setFilter('all')
            setQuery('')
          }
        }}
      />}

      {!!data.guests.length && sort.control}
      <div className="card list">
        {filtered.length === 0 && <div className="empty">
          {data.guests.length ? (lang === 'de' ? 'Keine passenden Gäste' : 'No matching guests') : t('noItems')}
        </div>}
        {(sort.key==='family' ? familyGroups(filtered) : filtered.map(g=>[g])).map(group=>{
          const first = group[0]
          const family = sort.key==='family' && first.family && totals.get(familyKey(first.family))
          function member(g:Guest) {
          const lastUser = g.updatedBy === userName ? t('you') : g.updatedBy
          const seatTable = assignments.get(g.id)
          const initials = initialsOf(g.name)
          return (
            <div className="guest" key={g.id}>
              <div className={`avatar ${g.status}`}>{initials}</div>
              <div className="guest-info">
                <div className="guest-name">{g.name}{!family && g.child && <small> · {de?'Kind':'Child'}</small>}</div>
                <div className="guest-meta">
                  {!family && g.family && <>{g.family} · </>}
                  {seatTable && <>🪑 {t('guestSeatedMsg')} {seatTable} · </>}
                  {(g.plusOne ?? 0) > 0 && <>+{g.plusOne} · </>}
                  {g.meal && <>🍽 {g.meal} · </>}
                  {g.notes && <>{g.notes} · </>}
                  {t('lastChanged')} {lastUser}
                  {g.updatedAt ? ` · ${timeAgo(g.updatedAt, lang)}` : ''}
                </div>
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
                      guest: { ...g, status: e.target.value as GuestStatus },
                    })
                  }
                >
                  {STATUS_ORDER.map((s) => (
                    <option key={s} value={s}>
                      {statusLabel[s]}
                    </option>
                  ))}
                </select>
                <button className="btn sm" onClick={() => {setAddingFamily(false);setEditing(g);window.scrollTo(0,0)}}>{t('edit')}</button>
                <button
                  className="btn sm danger"
                  aria-label={`${t('delete')} · ${g.name}`}
                  title={t('delete')}
                  onClick={() => window.confirm(`${g.name} · ${t('reallyDelete')}`) && dispatch({ type: 'deleteGuest', id: g.id, user: userName ?? '?' })}
                >
                  <Trash2 size={16} aria-hidden />
                </button>
              </div> : <span className="status-select">{statusLabel[g.status]}</span>}
            </div>
          )
          }
          if(!family) return member(first)
          const count=(status?:GuestStatus)=>family.reduce((n,g)=>n+(!status || g.status===status?partySize(g):0),0)
          const adults=group.filter(g=>!g.child)
          const children=group.filter(g=>g.child)
          return <details className="household" key={familyKey(first.family!)} open={!!search || filter!=='all'}>
            <summary>
              <strong>{householdName(first.family!,de)}</strong>
              <span className="rsvp-counts">
                <b>{count('confirmed')}/{count()} {t('confirmed')}</b>
                <span>{count('pending')+count('invited')} {de?'offen':'awaiting'}</span>
                <span>{count('declined')} {t('declined')}</span>
              </span>
            </summary>
            <div className="family-tree">
              {adults.map(member)}
              {!!children.length && <div className="children">
                <strong>{de?'Kinder':'Children'}</strong>
                {children.map(member)}
              </div>}
            </div>
          </details>
        })}
      </div>
    </div>
  )
}

function GuestForm({ original, onDone }: { original?: Guest; onDone: (saved: boolean) => void }) {
  const { t, lang, data, dispatch, userName, access } = useStore()
  const canSeat = access.seating === 'edit'
  const tables = data.seatingTables ?? []
  const current = original && data.guests.find(g => g.id === original.id)
  const currentTable = original && assignMap(tables).get(original.id)
  const [initialTable] = useState(currentTable)
  const [name, setName] = useState(original?.name ?? '')
  const [table, setTable] = useState(currentTable ?? '')
  const [family,setFamily]=useState(original?.family ?? '')
  const [child,setChild]=useState(original?.child ?? false)
  const [meal, setMeal] = useState(original?.meal ?? '')
  const [notes, setNotes] = useState(original?.notes ?? '')
  const [status, setStatus] = useState<GuestStatus>(original?.status ?? 'invited')
  const [extra, setExtra] = useState(String(original?.plusOne ?? 0))
  const plusOne = Number(extra)
  const sizes = partySizes(data.guests)
  if (original) sizes.set(original.id, 0)
  const target = status === 'declined' ? '' : table
  const fits = !target || tables.some(x => x.id === target && freeSeats(x, sizes) >= plusOne + 1)
  const stale = original && (!current || current.updatedAt !== original.updatedAt || currentTable !== initialTable)
  const fullName=householdName(family,lang==='de')
  const duplicate = data.guests.some(g => g.id !== original?.id && g.name.toLowerCase() === name.trim().toLowerCase())

  function save() {
    if (!name.trim() || !fits || stale || fullName.length>80) return
    const user = userName ?? '?'
    const guest: Guest = {
      id: original?.id ?? uid('guest'),
      family: data.guests.find(g=>g.family && familyKey(householdName(g.family,lang==='de'))===familyKey(fullName))?.family || fullName || undefined,
      child:child || undefined,
      name: name.trim(), meal: meal.trim() || undefined, notes: notes.trim() || undefined,
      plusOne, status, updatedAt: Date.now(), updatedBy: user,
    }
    dispatch({ type: original ? 'updateGuest' : 'addGuest', user, guest })
    if (canSeat && status !== 'declined' && target !== (currentTable ?? '')) {
      dispatch({
        type: 'setSeatingTables', tables: moveGuest(tables, guest.id, target || null, user), user,
        message: guest.name + ' → ' + (tables.find(x => x.id === target)?.name ?? t('unseated')),
      })
    }
    onDone(true)
  }

  return (
    <form className="card form guest-form" onSubmit={e => { e.preventDefault(); save() }}>
      <h3 className="form-title">{original ? t('edit') + ' · ' + original.name : t('addGuest')}</h3>
      <label className="field">
        <span>Name</span>
        <input value={name} onChange={e => setName(e.target.value)} autoFocus required />
      </label>
      <label className="field"><span>{lang==='de'?'Familie (optional)':'Family (optional)'}</span>
        <input list="families" maxLength={80} value={family} onChange={e=>setFamily(e.target.value)} />
      </label>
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
        {canSeat && <label className="field">
          <span>{t('table')}</span>
          <select value={target} disabled={status === 'declined'} onChange={e => setTable(e.target.value)}>
            <option value="">{t('unseated')}</option>
            {tables.map(x => <option key={x.id} value={x.id} disabled={freeSeats(x, sizes) < plusOne + 1}>
              {x.name} · {freeSeats(x, sizes)} {t('freeSeats')}
            </option>)}
          </select>
        </label>}
        <label className="field">
          <span>{t('meal')}</span>
          <input value={meal} onChange={e => setMeal(e.target.value)} />
        </label>
      </div>
      {!fits && !canSeat && <small role="alert">{lang === 'de' ? 'Gruppengröße bitte mit dem Veranstalter abstimmen.' : 'Contact the organizer to change the party size.'}</small>}
      {access.seating === 'none' && original && status !== 'declined' && plusOne > (original.plusOne ?? 0) &&
        <small>{lang === 'de'
          ? 'Falls sich die Änderung nicht speichern lässt, bitte zusätzliche Plätze mit dem Veranstalter abstimmen.'
          : 'If this change cannot be saved, ask the organizer to check seating capacity.'}</small>}
      {!fits && canSeat && <small role="alert">{lang === 'de' ? 'Bitte einen anderen Tisch wählen.' : 'Select another table with enough seats.'}</small>}
      <label className="field">
        <span>{t('notes')}</span>
        <input value={notes} onChange={e => setNotes(e.target.value)} />
      </label>
      {stale && <small role="alert">{lang === 'de' ? 'Eintrag geändert. Bitte erneut öffnen.' : 'Guest changed. Reopen to edit.'}</small>}
      <div className="form-actions">
        <button type="button" className="btn" onClick={() => onDone(false)}>{t('cancel')}</button>
        <button className="btn primary" disabled={!name.trim() || !fits || stale || fullName.length>80}>{original ? t('save') : t('add')}</button>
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
