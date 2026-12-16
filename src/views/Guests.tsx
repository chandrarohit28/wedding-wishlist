import { useState, type ReactNode } from 'react'
import { guestTableName, useStore } from '../store'
import type { Guest, GuestStatus } from '../types'
import { timeAgo } from '../time'

const STATUS_ORDER: GuestStatus[] = ['confirmed', 'pending', 'invited', 'declined']

export default function Guests() {
  const { data, t, lang, dispatch, userName } = useStore()
  const [showForm, setShowForm] = useState(false)
  const [filter, setFilter] = useState<GuestStatus | 'all'>('all')

  const counts = {
    confirmed: data.guests.filter((g) => g.status === 'confirmed').length,
    declined: data.guests.filter((g) => g.status === 'declined').length,
    pending: data.guests.filter((g) => g.status === 'pending' || g.status === 'invited').length,
  }
  const seats = data.guests
    .filter((g) => g.status === 'confirmed')
    .reduce((s, g) => s + 1 + (g.plusOne ?? 0), 0)

  const statusLabel: Record<GuestStatus, string> = {
    confirmed: t('confirmed'),
    pending: t('pending'),
    invited: t('invited'),
    declined: t('declined'),
  }

  const filtered = data.guests
    .filter((g) => (filter === 'all' ? true : g.status === filter))
    .sort((a, b) => {
      const rank = (s: GuestStatus) => STATUS_ORDER.indexOf(s)
      return rank(a.status) - rank(b.status) || a.name.localeCompare(b.name)
    })

  return (
    <div className="view">
      <div className="view-head">
        <h2 className="view-title">{t('guests')}</h2>
        <button className="btn primary" onClick={() => setShowForm(true)}>
          + {t('addGuest')}
        </button>
      </div>

      <div className="card guest-summary">
        <div>
          <div className="ps-label">{t('totalGuests')}</div>
          <div className="ps-value">{data.guests.length}</div>
        </div>
        <div>
          <div className="ps-label">{t('confirmedSeats')}</div>
          <div className="ps-value positive">{seats}</div>
        </div>
        <div>
          <div className="ps-label">{t('pending')}</div>
          <div className="ps-value">{counts.pending + counts.declined}</div>
        </div>
      </div>

      <div className="chips">
        <Chip active={filter === 'all'} onClick={() => setFilter('all')}>
          {t('all')}
        </Chip>
        {STATUS_ORDER.map((s) => (
          <Chip key={s} active={filter === s} onClick={() => setFilter(s)}>
            {statusLabel[s]}
          </Chip>
        ))}
      </div>

      {showForm && <GuestForm onDone={() => setShowForm(false)} />}

      <div className="card list">
        {filtered.length === 0 && <div className="empty">{t('noItems')}</div>}
        {filtered.map((g) => (
          <GuestRow key={g.id} g={g} statusLabel={statusLabel} />
        ))}
      </div>
    </div>
  )

  function GuestRow({ g, statusLabel }: { g: Guest; statusLabel: Record<GuestStatus, string> }) {
    const lastUser = g.updatedBy === userName ? t('you') : g.updatedBy
    const seatTable = guestTableName(data, g.id)
    const initials = g.name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('')
    return (
      <div className="guest">
        <div className={`avatar ${g.status}`}>{initials}</div>
        <div className="guest-info">
          <div className="guest-name">{g.name}</div>
          <div className="guest-meta">
            {seatTable && <>🪑 {t('guestSeatedMsg')} {seatTable} · </>}
            {!seatTable && g.table && <>Tisch {g.table} · </>}
            {(g.plusOne ?? 0) > 0 && <>{g.plusOne} {t('plusOne')} · </>}
            {g.meal && <>🍽 {g.meal} · </>}
            {t('lastChanged')} {lastUser}
            {g.updatedAt ? ` · ${timeAgo(g.updatedAt, lang)}` : ''}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <select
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
          <button
            className="btn sm danger"
            title={t('delete')}
            onClick={() => dispatch({ type: 'deleteGuest', id: g.id, user: userName ?? '?' })}
          >
            🗑
          </button>
        </div>
      </div>
    )
  }
}

function GuestForm({ onDone }: { onDone: () => void }) {
  const { t, dispatch, userName } = useStore()
  const [name, setName] = useState('')
  const [table, setTable] = useState('')
  const [meal, setMeal] = useState('')
  const [plusOne, setPlusOne] = useState(0)

  function save() {
    if (!name.trim()) return
    dispatch({
      type: 'addGuest',
      user: userName ?? '?',
      guest: {
        id: `guest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim(),
        table: table.trim() || undefined,
        meal: meal.trim() || undefined,
        plusOne,
        status: 'invited',
        updatedAt: Date.now(),
        updatedBy: userName ?? '?',
      },
    })
    onDone()
  }

  return (
    <div className="card form">
      <h3 className="form-title">+ {t('addGuest')}</h3>
      <label className="field">
        <span>{t('title')}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </label>
      <div className="field-row">
        <label className="field">
          <span>{t('table')}</span>
          <input value={table} onChange={(e) => setTable(e.target.value)} placeholder="T1" />
        </label>
        <label className="field">
          <span>{t('meal')}</span>
          <input value={meal} onChange={(e) => setMeal(e.target.value)} placeholder="Veg" />
        </label>
        <label className="field">
          <span>{t('plusOne')}</span>
          <select value={plusOne} onChange={(e) => setPlusOne(Number(e.target.value))}>
            <option value={0}>0</option>
            <option value={1}>1</option>
            <option value={2}>2</option>
          </select>
        </label>
      </div>
      <div className="form-actions">
        <button className="btn" onClick={onDone}>
          {t('cancel')}
        </button>
        <button className="btn primary" onClick={save} disabled={!name.trim()}>
          {t('add')}
        </button>
      </div>
    </div>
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
    <button className={`chip ${active ? 'active' : ''}`} onClick={onClick}>
      {children}
    </button>
  )
}
