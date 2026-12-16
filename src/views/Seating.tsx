import { useMemo, useState } from 'react'
import { useStore } from '../store'
import type { SeatingTable } from '../types'
import {
  assignMap,
  autoArrange,
  freeSeats,
  initialsOf,
  isSeatingComplete,
  moveGuest,
  nextTableNumber,
  parseGuestNames,
  placeGuests,
  seatableGuests,
  suggestCapacity,
  uid,
} from '../seating'

const CAPACITY_PRESETS = [2, 4, 6, 8, 10, 12, 16, 20]

export default function Seating() {
  const { data, t, lang, dispatch, userName } = useStore()
  const user = userName ?? '?'
  const tables = data.seatingTables ?? []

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

  const seatedCount = assignMap(tables).size
  const seatableTotal = seatableGuests(data.guests).length
  const freeTotal = tables.reduce((s, x) => s + freeSeats(x), 0)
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
    const next = moveGuest(tables, guestId, toTableId, user)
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
    const res = autoArrange(tables, data.guests, 'T', user)
    save(
      res.tables,
      lang === 'de'
        ? `✦ ${res.seated} ${res.seated === 1 ? 'Gast' : 'Gäste'} auto-platziert`
        : `✦ ${res.seated} guest${res.seated === 1 ? '' : 's'} seated automatically`,
    )
    toastFor(
      lang === 'de'
        ? `✦ ${res.seated} auto-platziert${res.grew ? ', Tische vergrößert' : ''}`
        : `✦ ${res.seated} seated${res.grew ? ', tables grew' : ''}`,
    )
  }

  // ---- import list -------------------------------------------------------

  function doImport(text: string, createUnknown: boolean) {
    const { known, unknown } = parseGuestNames(text, data.guests)
    if (known.length === 0 && unknown.length === 0) return
    let baseTables = tables
    let extraMsg = ''
    if (createUnknown) {
      // Create the unknown names as new (invited) guests first, then seat them.
      const fresh = unknown.map((n) => ({
        id: uid('guest'),
        name: n,
        status: 'invited' as const,
        updatedAt: Date.now(),
        updatedBy: user,
      }))
      fresh.forEach((g) => dispatch({ type: 'addGuest', guest: g, user }))
      const res = placeGuests(baseTables, [...known, ...fresh], 'T', user)
      baseTables = res.tables
      extraMsg = lang === 'de' ? `, ${unknown.length} neu angelegt` : `, ${unknown.length} new guests`
    } else {
      const res = placeGuests(baseTables, known, 'T', user)
      baseTables = res.tables
    }
    save(
      baseTables,
      lang === 'de'
        ? `✦ ${known.length} ${known.length === 1 ? 'Gast' : 'Gäste'} importiert${extraMsg}`
        : `✦ ${known.length} guest${known.length === 1 ? '' : 's'} imported${extraMsg}`,
    )
    setImportOpen(false)
    toastFor(
      lang === 'de' ? `✦ ${known.length + (createUnknown ? unknown.length : 0)} Gäste platziert` : `✦ ${known.length + (createUnknown ? unknown.length : 0)} guests seated`,
    )
  }

  const editingTable = editing && editing !== 'new' ? tables.find((x) => x.id === editing) : null

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h2 className="view-title">{t('seating')}</h2>
          <div className="view-sub">{t('seatingSub')}</div>
        </div>
        <button className="btn primary" onClick={() => setEditing('new')}>
          + {t('addTable')}
        </button>
      </div>

      {/* progress + quick actions */}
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
        <div className="seat-toolbar">
          {!complete && (
            <button className="btn sm" onClick={autoSeat} disabled={seatableTotal === 0}>
              ✦ {t('autoArrange')}
            </button>
          )}
          {/* import stays reachable even when everyone is seated — a new
              list typically brings new guests to seat */}
          <button className="btn sm" onClick={() => setImportOpen((v) => !v)}>
            ⤓ {t('importList')}
          </button>
        </div>
      </div>

      {importOpen && <ImportList onImport={doImport} knownGuests={knownGuests} />}

      {/* the tables */}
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
              guestOf={(id) => knownGuests.get(id)?.name ?? '?'}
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
        {t('unseated')} · {pool.length}
      </h3>
      <div className="card seat-pool">
        {pool.length === 0 ? (
          <div className="empty">🎉 {t('noUnseated')}</div>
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
                  {g.name}
                </button>
              ))}
            </div>
            {activeGuest?.tableId === null && (
              <SeatPicker
                guestName={knownGuests.get(activeGuest.guestId)?.name ?? '?'}
                currentTableId={null}
                tables={tables}
                onPick={(to) => place(activeGuest.guestId, to)}
                onDone={() => setActiveGuest(null)}
              />
            )}
          </>
        )}
      </div>

      {editing === 'new' && <TableEditor prefix={`T${nextTableNumber(tables.map((x) => x.name), 'T')}`} suggested={suggestCapacity(pool.length || 8)} onCreate={createTable} onCancel={() => setEditing(null)} />}
      {editingTable && (
        <TableEditor
          table={editingTable}
          onUpdate={updateTable}
          onCancel={() => setEditing(null)}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Table card: round "seat ring" preview, chip rows, inline move picker
// ---------------------------------------------------------------------------

function TableCard({
  table,
  guestOf,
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
  const seated = table.guestIds.length
  const over = Math.max(0, seated - table.capacity)
  const free = table.capacity - seated

  return (
    <div className={`card seat-table ${over > 0 ? 'overseated' : ''}`}>
      <div className="seat-table-head">
        <SeatRing table={table} />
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
          <button className="btn sm" title={t('edit')} onClick={onEdit}>✎</button>
          <button className="btn sm danger" title={t('deleteTable')} onClick={onDelete}>🗑</button>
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

      {seated === 0 && <div className="seat-table-empty">—</div>}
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
          tables={poolOptions.filter((x) => x.id !== table.id)}
          onPick={(to) => onMove(activeGuest, to)}
          onDone={onClosePicker}
        />
      )}

      {editing && <TableEditForm table={table} onCommit={onCommit} onCancel={onEdit} />}
    </div>
  )
}

/** Inline rename / resize form, shown inside the card while editing. */
function TableEditForm({
  table,
  onCommit,
  onCancel,
}: {
  table: SeatingTable
  onCommit: (t: SeatingTable) => void
  onCancel: () => void
}) {
  const { t } = useStore()
  const [name, setName] = useState(table.name)
  const [capacity, setCapacity] = useState(table.capacity)

  function commit() {
    if (!name.trim()) return
    onCommit({ ...table, name: name.trim(), capacity: Math.max(1, capacity) })
  }

  return (
    <div className="seat-editor">
      <input
        className="seat-name-input"
        value={name}
        maxLength={24}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
      <div className="seat-cap-row">
        <button className="btn sm" onClick={() => setCapacity((c) => Math.max(1, c - 2))}>−</button>
        <span className="seat-cap-num">{capacity}</span>
        <button className="btn sm" onClick={() => setCapacity((c) => Math.min(60, c + 2))}>+</button>
      </div>
      <div className="form-actions">
        <button className="btn sm" onClick={onCancel}>{t('cancel')}</button>
        <button className="btn sm primary" onClick={commit} disabled={!name.trim()}>
          {t('save')}
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Seat picker: "move to …" row shown under the active guest
// ---------------------------------------------------------------------------

function SeatPicker({
  guestName,
  currentTableId,
  tables,
  onPick,
  onDone,
}: {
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
        defaultValue={current ? current.id : ''}
        onChange={(e) => {
          const to = e.target.value || null
          if (to !== currentTableId) {
            onPick(to)
            onDone()
          }
        }}
      >
        {!current && <option value="">{t('unseated')}</option>}
        {tables.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name} · {x.guestIds.length}/{x.capacity}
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

function SeatRing({ table }: { table: SeatingTable }) {
  const n = Math.max(1, table.capacity)
  const cx = 28
  const cy = 28
  const r = 22
  const over = Math.max(0, table.guestIds.length - n)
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
          r={i < table.guestIds.length ? 3.6 : 2.2}
          fill={i < table.guestIds.length ? 'var(--accent)' : 'var(--line)'}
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
  const { t } = useStore()
  const isNew = !table
  const [name, setName] = useState(table?.name ?? prefix ?? 'T')
  const [capacity, setCapacity] = useState(table?.capacity ?? suggested ?? 8)

  function commit() {
    const clean = name.trim()
    if (isNew && onCreate) onCreate(clean, Math.max(1, capacity))
    else if (onUpdate && table) onUpdate({ ...table, name: clean, capacity: Math.max(1, capacity) })
  }

  return (
    <div className="card form seat-editor-card">
      <h3 className="form-title">{isNew ? `+ ${t('addTable')}` : t('tableEditor')}</h3>
      <label className="field">
        <span>{t('tableName')}</span>
        <input
          value={name}
          maxLength={24}
          autoFocus={isNew}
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
            min={1}
            max={60}
            value={capacity}
            onChange={(e) => setCapacity(Number(e.target.value) || 1)}
          />
        </div>
      </div>
      <div className="form-actions">
        <button className="btn" onClick={onCancel}>{t('cancel')}</button>
        <button className="btn primary" onClick={commit} disabled={isNew && !name.trim()}>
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
  knownGuests,
}: {
  onImport: (text: string, createUnknown: boolean) => void
  knownGuests: Map<string, { name: string }>
}) {
  const { t, data } = useStore()
  const [text, setText] = useState('')
  const [createUnknown, setCreateUnknown] = useState(true)

  const preview = useMemo(() => {
    if (!text.trim()) return null
    const { known, unknown } = parseGuestNames(text, data.guests)
    return { known: known.map((g) => g.name), unknown }
  }, [text, data.guests])

  return (
    <div className="card form seat-import">
      <h3 className="form-title">⤓ {t('importList')}</h3>
      <p className="seat-import-hint">{t('importHint')}</p>
      <textarea
        className="seat-import-text"
        rows={4}
        value={text}
        placeholder={t('importPlaceholder')}
        onChange={(e) => setText(e.target.value)}
      />
      {preview && (
        <div className="seat-import-preview">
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
        <button className="btn" onClick={() => onImport(text, false)} disabled={!preview || preview.known.length === 0}>
          {t('knownNames')}
        </button>
        <button
          className="btn primary"
          onClick={() => onImport(text, createUnknown)}
          disabled={!preview || (preview.known.length === 0 && (!createUnknown || preview.unknown.length === 0))}
        >
          {t('seatingPlace')}
        </button>
      </div>
      {knownGuests.size === 0 && <div className="seat-import-hint">{t('seatingNoGuests')}</div>}
    </div>
  )
}
