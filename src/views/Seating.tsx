import Hall from './Hall'
import { useMemo, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { useStore } from '../store'
import type { SeatingTable } from '../types'
import {
  assignMap,
  autoArrange,
  placeGuests,
  partySizes,
  partySize,
  occupiedSeats,
  freeSeats,
  initialsOf,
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
  const [allowGrowth, setAllowGrowth] = useState(false)
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [activeGuest, setActiveGuest] = useState<{ tableId: string | null; guestId: string } | null>(null)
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
    dispatch({ type: 'setSeatingTables', tables: tablesNext, user, message: logMsg })
  }

  // ---- table actions -----------------------------------------------------

  function createTable(name: string, capacity: number) {
    const nt: SeatingTable = {
      id: uid('seat'),
      name: name.trim() || t('table'),
      capacity,
      guestIds: [],
      updatedAt: Date.now(),
      updatedBy: user,
    }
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
    const res = autoArrange(tables, data.guests, 'T', user, Date.now(), allowGrowth)
    setActiveGuest(null)
    save(
      res.tables,
      lang === 'de'
        ? `✦ ${seatableTotal - seatedCount} Plätze automatisch vergeben`
        : `✦ ${seatableTotal - seatedCount} seats assigned automatically`,
    )
    toastFor(
      lang === 'de'
        ? `✦ ${seatableTotal - seatedCount} platziert · ${res.newTables} neue Tische`
        : `✦ ${seatableTotal - seatedCount} seated · ${res.newTables} new tables`,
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
      </div>

      <div className="choices">
        <button className="chip" aria-pressed={!hall} onClick={() => setHall(false)}>{lang === 'de' ? 'Gäste & Tische' : 'Guests & tables'}</button>
        <button className="chip" aria-pressed={hall} onClick={() => { setEditing(null); setHall(true) }}>{lang === 'de' ? 'Saalplan' : 'Floor plan'}</button>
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
        <div className="seat-toolbar">
          {pool.length > 0 && (
            <button className="btn sm" onClick={autoSeat} disabled={seatableTotal === 0}>
              ✦ {t('autoArrange')}
            </button>
          )}
          {/* import stays reachable even when everyone is seated — a new
              list typically brings new guests to seat */}
          {access.guests === 'edit' && <button className="btn sm" onClick={() => setImportOpen((v) => !v)}>
            ⤓ {t('importList')}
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
      </>} /> : !editable ? tables.map(tb => <div className="card" key={tb.id}><h3>{tb.name} · {occupiedSeats(tb,sizes)}/{tb.capacity}</h3>{tb.guestIds.map(guestLabel).join(', ')}</div>) : <>
      <div className="seat-tables">
        {tables.length === 0 && (
          <div className="card list empty seat-empty">
            🪑 {t('noTables')}
          </div>
        )}
        {[...tables]
          .sort((a, b) => a.name.localeCompare(b.name, lang === 'de' ? 'de' : 'en', { numeric: true }))
          .map((tb) => (
            <TableCard
              key={tb.id}
              table={tb}
              guestOf={guestLabel}
              sizes={sizes}
              poolOptions={tables}
              editing={editing === tb.id}
              activeGuest={activeGuest?.tableId === tb.id ? activeGuest.guestId : null}
              onEdit={() => setEditing((cur) => (cur === tb.id ? null : tb.id))}
              onSelectGuest={(guestId) => setActiveGuest({ tableId: tb.id, guestId })}
              onMove={(guestId, to) => place(guestId, to)}
              onClosePicker={() => setActiveGuest(null)}
              onCommit={updateTable}
              onDelete={() => removeTable(tb.id)}
            />
          ))}
      </div>

      {/* the waiting pool */}
      <h3 className="section-title">
        {t('unseated')} · {seatableTotal - seatedCount}
      </h3>
      <div className="card seat-pool">
        {pool.length === 0 ? (
          <div className="empty">
            {complete ? t('noUnseated') : seatableTotal ? t('tableOver') : t('noItems')}
          </div>
        ) : (
          <>
            <div className="seat-pool-chips">
              {pool.map((g) => (
                <button
                  key={g.id}
                  className={`seat-chip ${activeGuest?.tableId === null && activeGuest?.guestId === g.id ? 'active' : ''}`}
                  onClick={() =>
                    activeGuest?.tableId === null && activeGuest.guestId === g.id
                      ? setActiveGuest(null)
                      : setActiveGuest({ tableId: null, guestId: g.id })
                  }
                >
                  <span className="seat-chip-avatar">{initialsOf(g.name)}</span>
                  {guestLabel(g.id)}
                </button>
              ))}
            </div>
            {activeGuest?.tableId === null && (
              <SeatPicker
                guestName={guestLabel(activeGuest.guestId)}
                sizes={sizes}
                size={sizes.get(activeGuest.guestId) ?? 1}
                currentTableId={null}
                tables={tables}
                onPick={(to) => place(activeGuest.guestId, to)}
                onDone={() => setActiveGuest(null)}
              />
            )}
          </>
        )}
      </div>

      </>}
      {toast && <div role="status" className="toast">{toast}</div>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Table card: round "seat ring" preview, chip rows, inline move picker
// ---------------------------------------------------------------------------

function TableCard({
  table,
  guestOf,
  sizes,
  poolOptions,
  editing,
  activeGuest,
  onEdit,
  onSelectGuest,
  onMove,
  onClosePicker,
  onCommit,
  onDelete,
}: {
  table: SeatingTable
  sizes: Map<string, number>
  guestOf: (id: string) => string
  poolOptions: SeatingTable[]
  editing: boolean
  activeGuest: string | null
  onEdit: () => void
  onSelectGuest: (guestId: string) => void
  onMove: (guestId: string, toTableId: string | null) => void
  onClosePicker: () => void
  onCommit: (t: SeatingTable) => void
  onDelete: () => void
}) {
  const { t } = useStore()
  const seated = occupiedSeats(table, sizes)
  const over = Math.max(0, seated - table.capacity)
  const free = table.capacity - seated

  return (
    <div className={`card seat-table ${over > 0 ? 'overseated' : ''}`}>
      <div className="seat-table-head">
        <SeatRing seated={seated} table={table} />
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
        <div className="seat-table-actions">
          <button className="btn sm" aria-label={t('edit') + ' · ' + table.name} onClick={onEdit}><Pencil size={16} aria-hidden /></button>
          <button className="btn sm danger" aria-label={t('deleteTable') + ' · ' + table.name} onClick={onDelete}><Trash2 size={16} aria-hidden /></button>
        </div>
      </div>

      <div className="seat-progress">
        <div
          className="progress-fill"
          style={{
            width: table.capacity ? `${Math.min(100, (seated / table.capacity) * 100)}%` : '100%',
            background: over > 0 ? 'var(--danger)' : undefined,
          }}
        />
      </div>

      <AssignGuests table={table} tables={poolOptions} free={free} onMove={onMove} />
      {seated > 0 && (
        <div className="seat-chips">
          {table.guestIds.map((id) => (
            <button
              key={id}
              className={`seat-chip ${activeGuest === id ? 'active' : ''}`}
              onClick={() => onSelectGuest(id)}
            >
              <span className="seat-chip-avatar">{initialsOf(guestOf(id))}</span>
              {guestOf(id)}
            </button>
          ))}
        </div>
      )}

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
  const { data, lang, t } = useStore()
  const de = lang === 'de'
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(expanded)
  const [includeSeated, setIncludeSeated] = useState(false)
  const assignments = new Map(tables.flatMap(tb => tb.guestIds.map(id => [id, tb.name] as const)))
  const candidates = open ? seatableGuests(data.guests)
    .filter(g => !table.guestIds.includes(g.id) && (includeSeated || !assignments.has(g.id)) &&
      g.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(partySize(a) > free) - Number(partySize(b) > free) ||
      Number(assignments.has(a.id)) - Number(assignments.has(b.id)) ||
      partySize(b) - partySize(a) || a.name.localeCompare(b.name)) : []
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
      <div className="candidates">
        {!candidates.length && <p>{de ? 'Keine passenden Gäste. Namen unter Gäste hinzufügen.' : 'No matches. Add names in Guests.'}</p>}
        {candidates.map(g => {
          const from = assignments.get(g.id)
          const size = partySize(g)
          return <button key={g.id} disabled={size > free} onClick={() => {
            onMove(g.id, table.id)
            setQuery('')
            if (size === free) setOpen(false)
          }}>
            <span>{g.name}{size > 1 && ' +' + (size - 1)}{from && ' · ' + from}</span>
            <b>{size > free ? (de ? 'Zu wenig Platz' : 'Too large') :
              from ? (de ? 'Verschieben' : 'Move here') : (de ? 'Platzieren' : 'Seat here')}</b>
          </button>
        })}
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
        autoFocus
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
// The little round table: seats placed around the edge
// ---------------------------------------------------------------------------

function SeatRing({ table, seated }: { table: SeatingTable; seated: number }) {
  const n = Math.min(60, Math.max(1, table.capacity))
  const cx = 28
  const cy = 28
  const r = 22
  const over = Math.max(0, seated - table.capacity)
  const seats = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2
    return [cx + r * Math.cos(a), cy + r * Math.sin(a), i] as const
  })
  return (
    <svg className="seat-ring" width={56} height={56} aria-hidden>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="color-mix(in srgb, var(--accent-soft) 45%, transparent)"
        stroke="var(--line)"
        strokeWidth={1}
        strokeDasharray={n > 1 ? '3 4' : undefined}
      />
      {seats.map(([x, y, i]) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r={i < seated ? 3.6 : 2.2}
          fill={i < seated ? 'var(--accent)' : 'var(--line)'}
        />
      ))}
      {over > 0 && (
        <text x={cx} y={cy + 4} textAnchor="middle" fontSize={12} fontWeight={800} fill="var(--danger)">
          +{over}
        </text>
      )}
    </svg>
  )
}

// ---------------------------------------------------------------------------
// Table editor: name + capacity presets
// ---------------------------------------------------------------------------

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
  onCreate?: (name: string, capacity: number) => void
  onUpdate?: (t: SeatingTable) => void
  onCancel: () => void
}) {
  const { t, lang, data, userName } = useStore()
  const isNew = !table
  const [name, setName] = useState(table?.name ?? prefix ?? 'T')
  const [capacity, setCapacity] = useState(table?.capacity ?? suggested ?? 8)

  const duplicate = data.seatingTables?.some(x => x.id !== table?.id && x.name.toLowerCase() === name.trim().toLowerCase())
  const minimum = table ? Math.max(1, occupiedSeats(table, partySizes(data.guests))) : 1
  const maximum = Math.max(60, table?.capacity ?? 0)
  const invalid = !Number.isInteger(capacity) || capacity < minimum || capacity > maximum

  function commit() {
    if (duplicate || invalid || !name.trim()) return
    const clean = name.trim()
    if (isNew && onCreate) onCreate(clean, Math.max(1, capacity))
    else if (onUpdate && table) onUpdate({ ...table, name: clean, capacity, updatedBy: userName ?? '?', updatedAt: Date.now() })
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
      <h3 className="form-title">⤓ {t('importList')}</h3>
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
