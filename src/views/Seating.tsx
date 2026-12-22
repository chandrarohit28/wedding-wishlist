import Ideas from './Ideas'
import { native } from '../native'
import BulkDelete from './BulkDelete'
import Hall from './Hall'
import GuestTree from './GuestTree'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { useStore } from '../store'
import { familyGroups, familyKey } from '../families'
import { useSort } from './Sort'
import { standard } from './Furniture'
import type { Footprint, SeatingTable } from '../types'
import {
  assignMap, changeSeats, seatLayout, type SeatAddress,
  placeGuests,
  partySizes,
  partySize,
  occupiedSeats,
  freeSeats,
  isSeatingComplete,
  moveGuest,
  nextTableNumber,
  parseGuestNames,
  seatableGuests,
  suggestCapacity,
  uid,
} from '../seating'

const CAPACITY_PRESETS = [2, 4, 6, 8, 10, 12, 16, 20]

export default function Seating() {
  const { data, t, lang, dispatch, userName } = useStore()
  const { access } = useStore()
  const editable = access.seating === 'edit'
  const user = userName ?? '?'
  const tables = data.seatingTables ?? []

  const sizes = useMemo(() => partySizes(data.guests), [data.guests])
  const [hall, setHall] = useState(false)
  const [created,setCreated] = useState('')
  const sort = useSort<SeatingTable>({
    name:[t('tableName'),tb=>tb.name],
    capacity:[t('tableSize'),tb=>tb.capacity],free:[t('freeSeats'),tb=>freeSeats(tb,sizes)],
  },'name')
  const [waitingSearch,setWaitingSearch]=useState('')
  const [includeWaiting,setIncludeWaiting] = useState(false)
  const [allowGrowth, setAllowGrowth] = useState(false)
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [activeGuest, setActiveGuest] = useState<{ tableId: string | null; guestId: string } | null>(null)
  const [picked,setPicked]=useState<SeatAddress|null>(null)
  const dragging=useRef<SeatAddress|null>(null)
  function transfer(from:SeatAddress,to:SeatAddress) {
    setPicked(null)
    setActiveGuest(null)
    if(from.tableId===to.tableId && from.index===to.index) return
    const next=changeSeats(tables,sizes,from,to,user)
    if(next===tables) return toastFor(lang==='de'?'Nicht genug Platz für die Gruppe':'Not enough room for the whole party')
    const label=(s:SeatAddress)=>tables.find(t=>t.id===s.tableId)?.name+' · '+(s.index+1)
    save(next,label(from)+' ↔ '+label(to))
  }
  const seats:SeatActions={
    picked,
    start(from){dragging.current=from},
    drop(to){
      if(dragging.current) transfer(dragging.current,to)
      dragging.current=null
    },
    pick(address,id){
      if(picked) return transfer(picked,address)
      if(!id) return
      setPicked(address)
      setActiveGuest({tableId:address.tableId,guestId:id})
    }
  }
  const [toast, setToast] = useState<string | null>(null)

  const knownGuests = useMemo(
    () => new Map(data.guests.map((g) => [g.id, g] as const)),
    [data.guests],
  )
  const pool = useMemo(() => {
    const seated = assignMap(tables)
    return seatableGuests(data.guests)
      .filter((g) => !seated.has(g.id))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [data.guests, tables])

  const waitingQuery=familyKey(waitingSearch)
  const waiting=pool.filter(g=>familyKey([g.name,g.family].join(' ')).includes(waitingQuery))
  const autoCandidates = pool.filter(g=>includeWaiting || g.status==='confirmed')
  const seatedCount = tables.reduce((n, table) => n + occupiedSeats(table, sizes), 0)
  const seatableTotal = seatableGuests(data.guests).reduce((n, g) => n + partySize(g), 0)
  const guestLabel = (id: string) => {
    const guest = knownGuests.get(id)
    return guest ? guest.name + (guest.plusOne ? ' +' + guest.plusOne : '') : '?'
  }
  const freeTotal = tables.reduce((s, x) => s + freeSeats(x, sizes), 0)
  const complete = isSeatingComplete(tables, data.guests)

  function toastFor(msg: string) {
    setToast(msg)
    window.setTimeout(() => setToast(null), 1800)
  }

  function save(tablesNext: SeatingTable[], logMsg: string) {
    setPicked(null)
    setActiveGuest(null)
    dispatch({ type: 'setSeatingTables', tables: tablesNext, user, message: logMsg })
  }

  // ---- table actions -----------------------------------------------------

  function createTable(name: string, capacity: number, footprint: Footprint) {
    const nt: SeatingTable = {
      id: uid('seat'),
      name: name.trim() || t('table'),
      capacity, footprint,
      guestIds: [],
      updatedAt: Date.now(),
      updatedBy: user,
    }
    if (!hall) setCreated(nt.id)
    save([...tables, nt], lang === 'de' ? `+ Tisch „${nt.name}“` : `+ table "${nt.name}"`)
    setEditing(null)
    toastFor(lang === 'de' ? `Tisch „${nt.name}“ angelegt` : `Table "${nt.name}" created`)
  }

  function updateTable(t: SeatingTable) {
    save(
      tables.map((x) => (x.id === t.id ? t : x)),
      lang === 'de' ? `bearbeitet Tisch „${t.name}“` : `edited table "${t.name}"`,
    )
    setEditing(null)
  }

  function removeTable(id: string) {
    const gone = tables.find((x) => x.id === id)
    if (!gone || !window.confirm(t('confirmDeleteTable'))) return
    save(
      tables.filter((x) => x.id !== id),
      gone ? (lang === 'de' ? `gelöscht Tisch „${gone.name}“` : `deleted table "${gone.name}"`) : '',
    )
    setActiveGuest(null)
    toastFor(
      gone ? (lang === 'de' ? `Tisch „${gone.name}“ gelöscht` : `Table "${gone.name}" deleted`) : '',
    )
  }

  function place(guestId: string, toTableId: string | null) {
    const guest = knownGuests.get(guestId)
    const target = toTableId ? tables.find((x) => x.id === toTableId) : undefined
    if (!guest || guest.status === 'declined' || (target && freeSeats(target, sizes) < partySize(guest))) return
    const next = moveGuest(tables, guestId, toTableId, user)
    if (next === tables) return
    save(
      next,
      target
        ? lang === 'de'
          ? `„${guest?.name ?? '?'}“ → Tisch ${target.name}`
          : `"${guest?.name ?? '?'}" → to table ${target.name}`
        : lang === 'de'
          ? `„${guest?.name ?? '?'}“ unplatziert`
          : `"${guest?.name ?? '?'}" unseated`,
    )
    setActiveGuest(null)
    toastFor(
      target
        ? lang === 'de'
          ? `„${guest?.name}“ sitzt jetzt am Tisch ${target.name}`
          : `"${guest?.name}" now sits at table ${target.name}`
        : lang === 'de'
          ? `„${guest?.name}“ zurück auf die Warteliste`
          : `"${guest?.name}" back on the waiting list`,
    )
  }

  function autoSeat() {
    const res = placeGuests(tables, autoCandidates, 'T', user, Date.now(), data.guests, allowGrowth)
    const count = autoCandidates.reduce((n,g)=>n+partySize(g),0)
    setActiveGuest(null)
    save(
      res.tables,
      lang === 'de'
        ? `✦ ${count} Plätze automatisch vergeben`
        : `✦ ${count} seats assigned automatically`,
    )
    toastFor(
      lang === 'de'
        ? `✦ ${count} platziert · ${res.newTables} neue Tische`
        : `✦ ${count} seated · ${res.newTables} new tables`,
    )
  }

  // ---- import list -------------------------------------------------------

  function doImport(text: string, createUnknown: boolean) {
    const { known, unknown, ambiguous } = parseGuestNames(text, data.guests)
    if (ambiguous.length) return
    if (known.length === 0 && unknown.length === 0) return
    const fresh = createUnknown ? unknown.map(name => ({
      id: uid('guest'), name, status: 'invited' as const, updatedAt: Date.now(), updatedBy: user,
    })) : []
    const result = placeGuests(tables, [...known, ...fresh], 'T', user, Date.now(), [...data.guests, ...fresh])
    if (!result.placed) return
    fresh.forEach(guest => dispatch({ type: 'addGuest', guest, user }))
    const message = lang === 'de'
      ? `${result.placed} platziert · ${result.newTables} neue Tische`
      : `${result.placed} seated · ${result.newTables} new tables`
    save(result.tables, message)
    setActiveGuest(null)
    setImportOpen(false)
    toastFor(message)
  }

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h2 className="view-title">{t('seating')}</h2>
          {!hall && <div className="view-sub">
            {lang === 'de'
              ? 'Alle außer Absagen, inklusive Begleitung. Bei Bedarf werden automatisch Tische ergänzt.'
              : 'Includes companions and everyone except declines. Auto-arrange adds tables as needed.'}
          </div>}
        </div>
        {editable && <button className="btn primary" onClick={() => setEditing('new')}>
          + {t('addTable')}
        </button>}
        {native && editable && !editing && <Ideas title={t('seating')}>{close=><div className="idea-actions">
          {([['round',8,'Runder Tisch','Round table'],['rectangle',10,'Lange Tafel','Banquet table'],['oval',2,'Brauttisch','Sweetheart table']] as const).map(([shape,size,de,en])=>{
            const label=lang==='de'?de:en
            let i=1
            while(tables.some(x=>x.name===label+' '+i)) i++
            return <button key={shape} className="btn" onClick={()=>{close();createTable(label+' '+i,size,
              {...standard,shape,width:shape==='rectangle'?2.4:1.6,depth:shape==='round'?1.6:1.2})}}>+ {label} · {size}</button>
          })}
        </div>}</Ideas>}
      </div>

      <div className="choices">
        <button className="chip" aria-pressed={!hall} onClick={() => setHall(false)}>{lang === 'de' ? 'Gäste & Tische' : 'Guests & tables'}</button>
        <button className="chip" aria-pressed={hall} onClick={() => { setEditing(null); setCreated(''); setPicked(null); setActiveGuest(null); setHall(true) }}>{lang === 'de' ? 'Saalplan' : 'Floor plan'}</button>
      </div>
      {!hall && editable && <>
      <div className="card seat-progress-card">
        <div className="seat-progress-top">
          <div>
            <div className="ps-label">{t('seatingProgress')}</div>
            <div className="ps-value">
              {seatedCount}
              <span className="ps-of"> / {seatableTotal}</span>
            </div>
          </div>
          <div>
            <div className="ps-label">{t('freeSeats')}</div>
            <div className="ps-value">{freeTotal}</div>
          </div>
          <div>
            <div className="ps-label">{t('table')}</div>
            <div className="ps-value">{tables.length}</div>
          </div>
        </div>
        <div className="progress-bar">
          <div
            className="progress-fill"
            style={{ width: seatableTotal ? `${Math.min(100, (seatedCount / seatableTotal) * 100)}%` : '0%' }}
          />
        </div>
        {complete && <div className="seat-complete-note">🥂 {t('allSeated')}</div>}
        {pool.length > 0 && tables.length > 0 && (
          <label className="seat-import-create">
            <input type="checkbox" checked={allowGrowth} onChange={e => setAllowGrowth(e.target.checked)} />
            {lang === 'de' ? 'Bei Bedarf Tische vergrößern (bis 24 Plätze)' : 'Allow tables to expand up to 24 seats'}
          </label>
        )}
        {pool.some(g=>g.status!=='confirmed') && <label className="seat-import-create">
          <input type="checkbox" checked={includeWaiting} onChange={e=>setIncludeWaiting(e.target.checked)} />
          {lang==='de'?'Auch Gäste ohne Zusage automatisch platzieren':'Auto-seat guests awaiting replies too'}
        </label>}
        <div className="seat-toolbar">
          {pool.length > 0 && (
            <button className="btn sm" onClick={autoSeat} disabled={!autoCandidates.length}>
              {t('autoArrange')}
            </button>
          )}
          {/* import stays reachable even when everyone is seated — a new
              list typically brings new guests to seat */}
          {access.guests === 'edit' && <button className="btn sm" onClick={() => setImportOpen((v) => !v)}>
            {t('importList')}
          </button>}
        </div>
      </div>

      {importOpen && <ImportList onImport={doImport} onCancel={() => setImportOpen(false)} />}

      </>}
      {editing === 'new' && (
        <TableEditor
          prefix={`T${nextTableNumber(tables.map(x => x.name), 'T')}`}
          suggested={suggestCapacity(Math.min(8, seatableTotal - seatedCount || 8))}
          onCreate={createTable}
          onCancel={() => setEditing(null)}
        />
      )}

      {hall ? <Hall tables={tables} sizes={sizes} save={save} guests={table => <>
        <div className="seat-chips">
          {table.guestIds.map(id => <button key={id} className="seat-chip"
            aria-label={t('unseated') + ' · ' + guestLabel(id)} onClick={() => place(id, null)}>
            {guestLabel(id)} ×
          </button>)}
        </div>
        <AssignGuests expanded table={table} tables={tables} free={freeSeats(table, sizes)} onMove={place} />
      </>} /> : <>
      {!!pool.length && <details className="waiting-list">
        <summary>{t('unseated')} · {seatableTotal-seatedCount}
          <small>{pool.filter(g=>g.status==='confirmed').reduce((n,g)=>n+partySize(g),0)} {t('confirmed')}</small>
        </summary>
        <input type="search" className="search" value={waitingSearch} aria-label={t('search')+' · '+t('unseated')}
          placeholder={lang==='de'?'Name oder Familie':'Name or family'} onChange={e=>setWaitingSearch(e.target.value)}/>
        {!waiting.length && <p>{t('noItems')}</p>}
        <GuestTree guests={waiting} expanded={!!waitingQuery} render={g=>
          <div className="guest">
            <div className="guest-info">
              <div className="guest-name">{guestLabel(g.id)}</div>
              <small>{t(g.status)}</small>
            </div>
            {editable && <select className="seat-picker-select" value=""
              aria-label={t('table')+' · '+g.name}
              onChange={e=>{if(e.target.value) place(g.id,e.target.value)}}>
              <option value="">{t('table')}…</option>
              {tables.map(tb=><option key={tb.id} value={tb.id} disabled={freeSeats(tb,sizes)<partySize(g)}>
                {tb.name} · {freeSeats(tb,sizes)} {t('freeSeats')}
              </option>)}
            </select>}
          </div>
        }/>
      </details>}
      {!!tables.length && editable && <p className="seat-hint">{lang==='de'
        ? 'Plätze ziehen oder zwei Plätze antippen, um zu tauschen. Begleitungen bleiben am selben Tisch.'
        : 'Drag a guest or tap two seats to move or swap. Companions move between tables together.'}</p>}
      {!!tables.length && sort.toolbar(editable && !editing && <BulkDelete title={t('seating')}
        rows={[...tables].sort(sort.compare).map(tb=>({id:tb.id,name:tb.name,detail:t('tableSize')+' · '+tb.capacity}))}
        note={lang==='de'?'Gäste bleiben auf der Gästeliste.':'Guests will return to the unseated list.'}
        remove={ids=>{
          save(tables.filter(tb=>!ids.has(tb.id)),(lang==='de'?'Tische gelöscht · ':'Deleted tables · ')+ids.size)
          setActiveGuest(null)
          setPicked(null)
        }}/>)}
      <div className="seat-tables">
        {tables.length === 0 && (
          <div className="card list empty seat-empty">
            🪑 {t('noTables')}
          </div>
        )}
        {[...tables]
          .sort(sort.compare)
          .map((tb) => (
            <TableCard
              key={tb.id}
              table={tb}
              created={created === tb.id}
              guestOf={guestLabel}
              sizes={sizes}
              poolOptions={tables}
              editing={editing === tb.id}
              activeGuest={activeGuest?.tableId === tb.id ? activeGuest.guestId : null}
              onEdit={() => setEditing((cur) => (cur === tb.id ? null : tb.id))}
              seats={seats}
              onMove={(guestId, to) => place(guestId, to)}
              onClosePicker={() => {setPicked(null);setActiveGuest(null)}}
              onCommit={updateTable}
              onDelete={() => removeTable(tb.id)}
            />
          ))}
      </div>

      </>}
      {toast && <div role="status" className="toast">{toast}</div>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Table card and inline assignment controls
// ---------------------------------------------------------------------------

type SeatActions = {
  picked: SeatAddress|null
  start: (from:SeatAddress|null)=>void
  drop: (to:SeatAddress)=>void
  pick: (at:SeatAddress,id?:string)=>void
}

function TableCard({
  table,
  created,
  guestOf,
  sizes,
  poolOptions,
  editing,
  activeGuest,
  onEdit,
  seats,
  onMove,
  onClosePicker,
  onCommit,
  onDelete,
}: {
  table: SeatingTable
  sizes: Map<string, number>
  created: boolean
  guestOf: (id: string) => string
  poolOptions: SeatingTable[]
  editing: boolean
  activeGuest: string | null
  onEdit: () => void
  seats: SeatActions
  onMove: (guestId: string, toTableId: string | null) => void
  onClosePicker: () => void
  onCommit: (t: SeatingTable) => void
  onDelete: () => void
}) {
  const { t, access } = useStore()
  const editable = access.seating === 'edit'
  const card = useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if (created) card.current?.scrollIntoView({block:'start'})
  },[created])
  const seated = occupiedSeats(table, sizes)
  const over = Math.max(0, seated - table.capacity)
  const free = table.capacity - seated

  return (
    <div ref={card} className={`card seat-table ${over > 0 ? 'overseated' : ''}`}>
      <div className="seat-table-head">
        <div className="seat-table-id">
          <div className="seat-table-name">{table.name}</div>
          <div className="seat-table-meta">
            {seated}/{table.capacity} {t('seats')}
            {over > 0 && <span className="seat-over-badge">⚠ {over} {t('tableOver')}</span>}
            {free > 0 && seated < table.capacity && (
              <span className="seat-free-badge">{free} {t('freeSeats')}</span>
            )}
          </div>
        </div>
        {editable && <div className="seat-table-actions">
          <button className="btn sm" aria-label={t('edit') + ' · ' + table.name} onClick={onEdit}><Pencil size={16} aria-hidden /></button>
          <button className="btn sm danger" aria-label={t('deleteTable') + ' · ' + table.name} onClick={onDelete}><Trash2 size={16} aria-hidden /></button>
        </div>}
      </div>
      <PlaceSettings table={table} sizes={sizes} actions={editable ? seats : undefined} />
      {editable && <AssignGuests expanded={created} table={table} tables={poolOptions} free={free} onMove={onMove} />}

      {activeGuest && (
        <SeatPicker
          guestName={guestOf(activeGuest)}
          currentTableId={table.id}
          tables={poolOptions}
          size={sizes.get(activeGuest) ?? 1}
          sizes={sizes}
          onPick={(to) => onMove(activeGuest, to)}
          onDone={onClosePicker}
        />
      )}

      {editing && <TableEditor table={table} onUpdate={onCommit} onCancel={onEdit} />}
    </div>
  )
}

function AssignGuests({ table, tables, free, onMove, expanded = false }: {
  expanded?: boolean
  table: SeatingTable
  tables: SeatingTable[]
  free: number
  onMove: (id: string, to: string) => void
}) {
  const { data, lang, t, dispatch, userName } = useStore()
  const de = lang === 'de'
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(expanded)
  const [unconfirmed, setUnconfirmed] = useState(false)
  const [includeSeated, setIncludeSeated] = useState(false)
  const assignments = new Map(tables.flatMap(tb => tb.guestIds.map(id => [id, tb.name] as const)))
  const available = seatableGuests(data.guests).filter(g=>!table.guestIds.includes(g.id) &&
    (includeSeated || !assignments.has(g.id)))
  const search = familyKey(query)
  const groups = open ? familyGroups(available).filter(group =>
    group.some(g=>familyKey([g.family,g.name].join(' ')).includes(search)))
    .map(group=>group.filter(g=>unconfirmed || g.status==='confirmed'))
    .filter(group=>group.length)
    .sort(([a],[b]) => Number(assignments.has(a.id))-Number(assignments.has(b.id)) ||
      (a.family || a.name).localeCompare(b.family || b.name,lang)) : []
  return <div className="assign">
    <button className="btn sm" aria-expanded={open} disabled={free <= 0}
      onClick={() => setOpen(!open)}>
      {free <= 0 ? (de ? 'Tisch voll' : 'Table full') :
        open ? t('cancel') : (de ? '+ Gäste zuweisen' : '+ Assign guests')}
    </button>
    {open && free > 0 && <>
      <input type="search" className="search" aria-label={t('search') + ' · ' + table.name}
        placeholder={t('search')} value={query} onChange={e => setQuery(e.target.value)} />
      <label><input type="checkbox" checked={includeSeated} onChange={e => setIncludeSeated(e.target.checked)} />
        {de ? ' Auch andere Tische anzeigen' : ' Include guests at other tables'}</label>
      <label><input type="checkbox" checked={unconfirmed} onChange={e=>setUnconfirmed(e.target.checked)} />
        {de?' Auch ohne Zusage':' Include awaiting replies'}</label>
      <div className="candidates">
        {!groups.length && <p>{de ? 'Keine passenden Gäste. Bei Bedarf auch Gäste ohne Zusage anzeigen.' : 'No matches. Try including guests awaiting a reply.'}</p>}
        {groups.map(group=>{
          const family = group[0].family
          const confirmed = group.filter(g=>g.status==='confirmed' && !assignments.has(g.id))
          const count = confirmed.reduce((n,g)=>n+partySize(g),0)
          return <section key={group[0].id}>
            {family && <header><strong>{family}</strong>
              {confirmed.length>1 && <button className="btn sm" disabled={count>free} onClick={()=>{
                const user = userName ?? '?'
                const next = confirmed.reduce((all,g)=>moveGuest(all,g.id,table.id,user),tables)
                dispatch({type:'setSeatingTables', tables:next, user, message:family+' → '+table.name})
                setQuery('')
                if(count===free) setOpen(false)
              }}>{count>free ? (de?'Zu wenig Platz':'Too few seats') :
                (de?'Zusagen platzieren':'Seat confirmed')} · {count}</button>}
            </header>}
          {group.map(g => {
          const from = assignments.get(g.id)
          const size = partySize(g)
          return <button key={g.id} disabled={size > free} onClick={() => {
            onMove(g.id, table.id)
            setQuery('')
            if (size === free) setOpen(false)
          }}>
            <span>{g.name}{size > 1 && ' +' + (size - 1)}{from && ' · ' + from}<small>{t(g.status)}</small></span>
            <b>{size > free ? (de ? 'Zu wenig Platz' : 'Too large') :
              from ? (de ? 'Verschieben' : 'Move here') : (de ? 'Platzieren' : 'Seat here')}</b>
          </button>
        })}</section>})}
      </div>
    </>}
  </div>
}

// Seat picker: "move to …" row shown under the active guest
// ---------------------------------------------------------------------------

function SeatPicker({
  guestName,
  sizes,
  size,
  currentTableId,
  tables,
  onPick,
  onDone,
}: {
  sizes: Map<string, number>
  size: number
  guestName: string
  currentTableId: string | null
  tables: SeatingTable[]
  onPick: (toTableId: string | null) => void
  onDone: () => void
}) {
  const { t } = useStore()
  // A guest already seated at a table: the picker defaults to that table, so
  // merely choosing the current value again is a no-op (no stray log entry).
  const current = currentTableId ? tables.find((x) => x.id === currentTableId) : undefined
  const name = guestName
  return (
    <div className="seat-picker">
      <span className="seat-picker-name">{name}</span>
      <select
        className="seat-picker-select"
        aria-label={`${guestName} · ${t('table')}`}
        value={current ? current.id : ''}
        onChange={(e) => {
          const to = e.target.value || null
          if (to !== currentTableId) {
            onPick(to)
            onDone()
          }
        }}
      >
        <option value="">{t('unseated')}</option>
        {tables.map((x) => (
          <option key={x.id} value={x.id} disabled={x.id !== currentTableId && freeSeats(x, sizes) < size}>
            {x.name} · {occupiedSeats(x, sizes)}/{x.capacity}
          </option>
        ))}
      </select>
      {currentTableId !== null && (
        <button className="btn sm" onClick={onDone}>
          {t('cancel')}
        </button>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Number seats clockwise from the head of the table
// ---------------------------------------------------------------------------

function PlaceSettings({table,sizes,actions}:{
  table: SeatingTable; sizes: Map<string,number>; actions?: SeatActions
}) {
  const {data,lang}=useStore()
  const names = new Map(data.guests.map(g=>[g.id,g]))
  const touch=useRef<{x:number;y:number;target:HTMLElement|null;dragged:boolean}|null>(null)
  const places=seatLayout(table,sizes)
  const n=places.length
  const shape = table.footprint?.shape ?? 'round'
  const round = shape === 'round' || shape === 'oval'
  const ends = shape !== 'rectangle' && n >= 4 ? 1 : 0
  const right = Math.ceil((n-2*ends)/2)
  const left = n-2*ends-right
  function place(index:number) {
    const seat = places[index]
    const g = seat && names.get(seat.id)
    const extras = g?.plusOne ?? 0
    const address={tableId:table.id,index}
    const selected=actions?.picked?.tableId===table.id && actions.picked.index===index
    return <button key={index} data-seat={index} data-table={table.id}
      className={'place' + (g?' occupied':'') + (selected?' selected':'')}
      title={g?.family} aria-label={[table.name, (lang==='de'?'Platz ':'Seat ')+(index+1),g?.name ?? (lang==='de'?'Frei':'Free'),g?.family].filter(Boolean).join(' · ')}
      disabled={!actions} aria-pressed={selected} draggable={!!actions && !!g}
      onClick={()=>{
        if(!touch.current?.dragged) actions?.pick(address,g?.id)
        touch.current=null
      }}
      onPointerDown={e=>{
        touch.current=null
        if(!actions || !g || e.pointerType==='mouse' || !e.isPrimary) return
        touch.current={x:e.clientX,y:e.clientY,target:null,dragged:false}
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={e=>{
        const state=touch.current
        if(!state || !e.currentTarget.hasPointerCapture(e.pointerId)) return
        if(!state.dragged && Math.hypot(e.clientX-state.x,e.clientY-state.y)<7) return
        state.dragged=true
        e.currentTarget.classList.add('lifting')
        const next=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('.place') ?? null
        state.target?.classList.remove('landing')
        state.target=next
        next?.classList.add('landing')
        if(e.clientY<105 || e.clientY>window.innerHeight-105)
          window.scrollBy(0,e.clientY<105?-14:14)
      }}
      onPointerUp={e=>{
        const state=touch.current
        if(!state) return
        state.target?.classList.remove('landing')
        e.currentTarget.classList.remove('lifting')
        const dest=state.target?.dataset
        if(state.dragged && dest?.table && dest.seat){
          actions?.start(address)
          actions?.drop({tableId:dest.table,index:Number(dest.seat)})
        }
      }}
      onPointerCancel={e=>{
        touch.current?.target?.classList.remove('landing')
        e.currentTarget.classList.remove('lifting')
        touch.current=null
      }}
      onDragStart={e=>{
        if(!g || !actions || touch.current) return e.preventDefault()
        e.dataTransfer.effectAllowed='move'
        e.dataTransfer.setData('text/plain',g.name)
        actions.start(address)
      }}
      onDragEnd={()=>actions?.start(null)}
      onDragOver={e=>{e.preventDefault(); e.currentTarget.classList.add('landing')}}
      onDragLeave={e=>e.currentTarget.classList.remove('landing')}
      onDrop={e=>{
        e.preventDefault()
        e.currentTarget.classList.remove('landing')
        actions?.drop(address)
      }}>
      <small>{index+1}</small>
      {g ? <span>{seat?.i ? '+'+seat.i+' · '+g.name : g.name+(extras?' +'+extras:'')}
        {g.family && <em>{g.family}</em>}</span> : (lang==='de'?'Frei':'Free')}
    </button>
  }
  return <div className={'place-chart '+shape}>
    {!!ends && <div className="end-place">{place(0)}</div>}
    <div className="side-places">{Array.from({length:left},(_,i)=>place(n-1-i))}</div>
    <div className={'table-surface'+(round?' curved':'')}><strong>{table.name}</strong>
      <small>{occupiedSeats(table,sizes)} / {table.capacity}</small>
    </div>
    <div className="side-places">{Array.from({length:right},(_,i)=>place(ends+i))}</div>
    {!!ends && <div className="end-place">{place(ends+right)}</div>}
  </div>
}

function TableEditor({
  table,
  prefix,
  suggested,
  onCreate,
  onUpdate,
  onCancel,
}: {
  table?: SeatingTable
  prefix?: string
  suggested?: number
  onCreate?: (name: string, capacity: number, footprint: Footprint) => void
  onUpdate?: (t: SeatingTable) => void
  onCancel: () => void
}) {
  const { t, lang, data, userName } = useStore()
  const isNew = !table
  const [name, setName] = useState(table?.name ?? prefix ?? 'T')
  const [shape,setShape]=useState<Footprint['shape']>(table?.footprint?.shape ?? 'round')
  const [capacity, setCapacity] = useState(table?.capacity ?? suggested ?? 8)

  const duplicate = data.seatingTables?.some(x => x.id !== table?.id && x.name.toLowerCase() === name.trim().toLowerCase())
  const minimum = table ? Math.max(1, occupiedSeats(table, partySizes(data.guests))) : 1
  const maximum = Math.max(60, table?.capacity ?? 0)
  const invalid = !Number.isInteger(capacity) || capacity < minimum || capacity > maximum

  function commit() {
    if (duplicate || invalid || !name.trim()) return
    const clean = name.trim()
    const previous = table?.footprint ?? standard
    const footprint = shape===previous.shape ? previous : {
      shape, angle: previous.angle, width: shape==='rectangle'||shape==='oval'?2.4:1.8,
      depth: shape==='rectangle'||shape==='oval'?1.2:1.8,
    }
    if (isNew && onCreate) onCreate(clean, Math.max(1, capacity),footprint)
    else if (onUpdate && table) onUpdate({ ...table, name: clean, capacity, footprint, updatedBy: userName ?? '?', updatedAt: Date.now() })
  }

  return (
    <div className="card form seat-editor-card">
      <h3 className="form-title">{isNew ? `+ ${t('addTable')}` : t('tableEditor')}</h3>
      <label className="field">
        <span>{t('tableName')}</span>
        <input
          value={name}
          maxLength={24}
          autoFocus
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
        />
      </label>
      <label className="field"><span>{lang==='de'?'Tischform':'Table shape'}</span>
        <select value={shape} onChange={e=>setShape(e.target.value as Footprint['shape'])}>
          <option value="round">{lang==='de'?'Rund':'Round'}</option>
          <option value="rectangle">{lang==='de'?'Rechteckig':'Rectangle'}</option>
          <option value="square">{lang==='de'?'Quadratisch':'Square'}</option>
          <option value="oval">Oval</option>
        </select>
      </label>
      <div className="field">
        <span>{t('tableSize')} · {capacity} {t('seats')}</span>
        <div className="seat-cap-row">
          {CAPACITY_PRESETS.map((c) => (
            <button key={c} className={`chip ${capacity === c ? 'active' : ''}`} onClick={() => setCapacity(c)}>
              {c}
            </button>
          ))}
          <input
            type="number"
            className="seat-cap-input"
            aria-label={t('tableSize')}
            min={minimum}
            max={maximum}
            value={capacity || ''}
            onChange={(e) => setCapacity(Number(e.target.value))}
          />
        </div>
      </div>
      <div className="form-actions">
        <button className="btn" onClick={onCancel}>{t('cancel')}</button>
        {duplicate && <span role="alert">{lang === 'de' ? 'Name bereits vergeben' : 'Table name in use'}</span>}
        {invalid && <span role="alert">{minimum}–{maximum} {t('seats')}</span>}
        <button className="btn primary" onClick={commit} disabled={duplicate || invalid || !name.trim()}>
          {t('save')}
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// List import: paste names, preview known/new, one-tap placement
// ---------------------------------------------------------------------------

function ImportList({
  onImport,
  onCancel,
}: {
  onImport: (text: string, createUnknown: boolean) => void
  onCancel: () => void
}) {
  const { t, data, lang } = useStore()
  const [text, setText] = useState('')
  const [createUnknown, setCreateUnknown] = useState(true)

  const preview = useMemo(() => {
    if (!text.trim()) return null
    const { known, unknown, ambiguous } = parseGuestNames(text, data.guests)
    const seated = assignMap(data.seatingTables ?? [])
    const eligible = seatableGuests(known).filter(g => !seated.has(g.id))
    return { known: known.map(g => g.name), unknown, ambiguous, eligible: eligible.length }
  }, [text, data.guests, data.seatingTables])
  const count = preview ? preview.eligible + (createUnknown ? preview.unknown.length : 0) : 0

  return (
    <div className="card form seat-import">
      <h3 className="form-title">{t('importList')}</h3>
      <p className="seat-import-hint">{t('importHint')}</p>
      <textarea
        className="seat-import-text"
        aria-label={t('importList')}
        rows={4}
        value={text}
        placeholder={t('importPlaceholder')}
        onChange={(e) => setText(e.target.value)}
      />
      {preview && (
        <div className="seat-import-preview">
          {preview.ambiguous.length > 0 && (
            <div role="alert">
              {lang === 'de'
                ? 'Mehrere Gäste haben denselben Namen. Bitte aus dem Import entfernen und einzeln platzieren.'
                : 'Multiple guests have these names. Remove them from the import and seat them individually.'}
              {' '}{preview.ambiguous.join(', ')}
            </div>
          )}
          {preview.known.length > 0 && (
            <div>
              <span className="seat-preview-label ok">✓ {t('knownNames')}</span>
              {preview.known.slice(0, 6).map((n) => (
                <span key={n} className="seat-chip">{n}</span>
              ))}
              {preview.known.length > 6 && <span className="seat-more">+{preview.known.length - 6}</span>}
            </div>
          )}
          {preview.unknown.length > 0 && (
            <div>
              <span className="seat-preview-label new">
                {t('unknownNames')} · {preview.unknown.length}
              </span>
              {preview.unknown.slice(0, 6).map((n) => (
                <span key={n} className="seat-chip">{n}</span>
              ))}
            </div>
          )}
        </div>
      )}
      {preview && preview.unknown.length > 0 && (
        <label className="seat-import-create">
          <input
            type="checkbox"
            checked={createUnknown}
            onChange={(e) => setCreateUnknown(e.target.checked)}
          />
          {t('newGuest')} ({preview.unknown.length})
        </label>
      )}
      <div className="form-actions">
        <button className="btn" onClick={onCancel}>
          {t('cancel')}
        </button>
        <button
          className="btn primary"
          onClick={() => onImport(text, createUnknown)}
          disabled={!count || !!preview?.ambiguous.length}
        >
          {t('seatingPlace')} ({count})
        </button>
      </div>
      {preview && !count && !preview.ambiguous.length && <div role="status">{lang === 'de' ? 'Keine neuen Plätze erforderlich.' : 'No new seats needed.'}</div>}
    </div>
  )
}
