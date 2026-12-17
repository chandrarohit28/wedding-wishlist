import { useState, type ReactNode } from 'react'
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
  const [filter, setFilter] = useState<GuestStatus | 'all'>('all')
  const [query, setQuery] = useState('')
  if (access.guests === 'none') return null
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

  const filtered = data.guests
    .filter((g) => (filter === 'all' ? true : g.status === filter))
    .filter(g => !search || [g.name, g.meal, g.notes, assignments.get(g.id)]
      .some(value => value?.toLowerCase().includes(search)))
    .sort((a, b) => {
      const rank = (s: GuestStatus) => STATUS_ORDER.indexOf(s)
      return rank(a.status) - rank(b.status) || a.name.localeCompare(b.name)
    })

  return (
    <div className="view">
      <div className="view-head">
        <h2 className="view-title">{t('guests')}</h2>
        {editable && <button className="btn primary" onClick={() => setEditing('new')}>
          + {t('addGuest')}
        </button>}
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
          {lang === 'de' ? 'Alle Gruppen' : 'All parties'} · {data.guests.length}
        </Chip>
        {STATUS_ORDER.map((s) => (
          <Chip key={s} active={filter === s} onClick={() => setFilter(s)}>
            {statusLabel[s]} · {data.guests.filter(g => g.status === s).length}
          </Chip>
        ))}
      </div>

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

      <div className="card list">
        {filtered.length === 0 && <div className="empty">
          {data.guests.length ? (lang === 'de' ? 'Keine passenden Gäste' : 'No matching guests') : t('noItems')}
        </div>}
        {filtered.map(g => {
          const lastUser = g.updatedBy === userName ? t('you') : g.updatedBy
          const seatTable = assignments.get(g.id)
          const initials = initialsOf(g.name)
          return (
            <div className="guest" key={g.id}>
              <div className={`avatar ${g.status}`}>{initials}</div>
              <div className="guest-info">
                <div className="guest-name">{g.name}</div>
                <div className="guest-meta">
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
                <button className="btn sm" onClick={() => setEditing(g)}>{t('edit')}</button>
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
  const duplicate = data.guests.some(g => g.id !== original?.id && g.name.toLowerCase() === name.trim().toLowerCase())

  function save() {
    if (!name.trim() || !fits || stale) return
    const user = userName ?? '?'
    const guest: Guest = {
      id: original?.id ?? uid('guest'),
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
        <button className="btn primary" disabled={!name.trim() || !fits || stale}>{original ? t('save') : t('add')}</button>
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
