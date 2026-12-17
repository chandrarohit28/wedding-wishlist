import { useEffect, useRef, useState } from 'react'
import { assignMap, assignTable, partySize, seatableGuests } from '../seating'
import { useStore } from '../store'
import type { SeatingTable } from '../types'

export function TableRoster({ table, onCancel, onSave }: {
  table: SeatingTable
  onCancel: () => void
  onSave: (tables: SeatingTable[], message: string) => void
}) {
  const { data, userName, lang, t } = useStore()
  const de = lang === 'de'
  const dialog = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')
  const [source, setSource] = useState<'available' | 'other' | 'selected'>('available')
  const [selected, setSelected] = useState(() => new Set(table.guestIds))
  const tables = data.seatingTables ?? []
  const assignments = assignMap(tables)
  const [initial] = useState(() => ({ table, assignments }))
  const names = new Map(tables.map(t => [t.id, t.name]))
  const eligible = seatableGuests(data.guests)
  const chosen = eligible.filter(g => selected.has(g.id))
  const occupied = chosen.reduce((n, g) => n + partySize(g), 0)
  const remaining = table.capacity - occupied
  // The server can restamp a newly created table while this dialog is open.
  // Only actual changes to the seats or table identity invalidate a draft.
  const stale = table.name !== initial.table.name || table.capacity !== initial.table.capacity ||
    table.guestIds.length !== initial.table.guestIds.length ||
    table.guestIds.some(id => initial.assignments.get(id) !== table.id) ||
    chosen.length !== selected.size ||
    chosen.some(g => initial.assignments.get(g.id) !== assignments.get(g.id))
  const removed = table.guestIds.filter(id => !selected.has(id))
  const moves = chosen.filter(g => assignments.has(g.id) && assignments.get(g.id) !== table.id)
  const added = chosen.filter(g => !assignments.has(g.id))
  const changed = removed.length + moves.length + added.length > 0
  const groups = {
    available: eligible.filter(g => !assignments.has(g.id) || assignments.get(g.id) === table.id),
    other: eligible.filter(g => assignments.has(g.id) && assignments.get(g.id) !== table.id),
    selected: chosen,
  }
  const labels = {
    available: de ? 'Hier & frei' : 'Here & unseated',
    other: de ? 'Andere Tische' : 'Other tables',
    selected: de ? 'Auswahl' : 'Selected',
  }
  const search = query.trim().toLowerCase()
  const rows = groups[source]
    .map(g => ({ g, from: names.get(assignments.get(g.id) ?? '') }))
    .filter(({ g, from }) => [g.name, from, g.meal, g.notes].some(v => v?.toLowerCase().includes(search)))
    .sort((a, b) => Number(assignments.has(a.g.id)) - Number(assignments.has(b.g.id))
      || Number(b.g.status === 'confirmed') - Number(a.g.status === 'confirmed')
      || a.g.name.localeCompare(b.g.name, lang))

  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])

  function save() {
    if (stale || !changed) return
    const result = assignTable(tables, data.guests, table.id, selected, userName ?? '?')
    if (result) onSave(result, `${table.name} · ${occupied}/${table.capacity} ${t('seats')}`)
  }

  return (
    <dialog ref={dialog} className="table-roster" aria-labelledby="roster-title" onCancel={onCancel}>
      <header>
        <h3 id="roster-title">{table.name} · {de ? 'Gäste auswählen' : 'Choose guests'}</h3>
        <div className="roster-total" role="status">
          <strong>{occupied}/{table.capacity} {t('seats')}</strong>
          <span>{remaining < 0 ? `${-remaining} ${t('tableOver')}` : `${remaining} ${t('freeSeats')}`}</span>
        </div>
      </header>
      <label className="field">
        <input type="search" aria-label={t('search')} placeholder={t('search')} value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      <div className="roster-filters">
        {(['available', 'other', 'selected'] as const).map(key => (
          <button key={key} className={source === key ? 'chip active' : 'chip'} aria-pressed={source === key}
            onClick={() => setSource(key)}>
            {labels[key]} ({groups[key].length})
          </button>
        ))}
      </div>
      {source === 'other' && <small>{de
        ? 'Ausgewählte Gruppen wechseln beim Speichern an diesen Tisch.'
        : 'Saving moves selected parties from their current table to this one.'}</small>}
      <div className="roster-list">
        {rows.length === 0 && <div className="empty">
          {source === 'available' && !query && groups.other.length
            ? (de ? 'Unter „Andere Tische“ kannst du Gäste umsetzen.' : 'Use “Other tables” to move seated guests here.')
            : t('noItems')}
        </div>}
        {rows.map(({ g, from }) => {
          const checked = selected.has(g.id)
          const tooLarge = !checked && partySize(g) > remaining
          return (
            <label key={g.id} className="roster-row">
              <input type="checkbox" checked={checked} disabled={tooLarge}
                onChange={() => {
                  const next = new Set(selected)
                  if (checked) next.delete(g.id)
                  else next.add(g.id)
                  setSelected(next)
                }} />
              <span>
                <strong>{g.name}{g.plusOne ? ' +' + g.plusOne : ''}</strong>
                <small>{t(g.status)} · {from ?? t('unseated')}{g.meal && ' · ' + g.meal}</small>
                {g.notes && <small>{g.notes}</small>}
                {tooLarge && <small>{de ? 'Zu wenig Platz' : 'Not enough seats'}</small>}
              </span>
              <b>{partySize(g)}</b>
            </label>
          )
        })}
      </div>
      {stale ? <small role="alert">{de ? 'Sitzplan geändert. Bitte erneut öffnen.' : 'Seating changed. Reopen to review.'}</small>
        : changed && <small role="status">
          {de ? `Gruppen · ${added.length} neu, ${moves.length} umgesetzt, ${removed.length} entfernt`
            : `Parties · ${added.length} added, ${moves.length} moved here, ${removed.length} unseated`}
        </small>}
      <div className="form-actions">
        <button className="btn" onClick={onCancel}>{t('cancel')}</button>
        <button className="btn primary" disabled={!changed || stale || remaining < 0} onClick={save}>{t('save')}</button>
      </div>
    </dialog>
  )
}
