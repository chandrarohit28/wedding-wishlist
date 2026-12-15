import { useState } from 'react'
import { useStore, paymentStatusOf, paymentRemaining, paymentPaid } from '../store'
import type { Payment, PaymentStatus } from '../types'
import { fmtDate, timeAgo } from '../time'

export default function Payments() {
  const { data, t, lang, dispatch, userName } = useStore()
  const [showForm, setShowForm] = useState(false)

  const totalDue = data.payments.reduce((s, p) => s + (p.amount || 0), 0)
  const totalPaid = data.payments.reduce((s, p) => s + paymentPaid(p), 0)
  const totalRemaining = data.payments.reduce((s, p) => s + paymentRemaining(p), 0)

  const statusLabel: Record<PaymentStatus, string> = {
    open: t('openStatus'),
    partial: t('partialStatus'),
    paid: t('paidStatus'),
  }

  return (
    <div className="view">
      <div className="view-head">
        <h2 className="view-title">{t('payments')}</h2>
        <button className="btn primary" onClick={() => setShowForm(true)}>
          + {t('addPayment')}
        </button>
      </div>

      <div className="card pay-summary">
        <div className="ps-cell">
          <div className="ps-label">{t('total')}</div>
          <div className="ps-value">€ {totalDue.toLocaleString('de-DE')}</div>
        </div>
        <div className="ps-cell">
          <div className="ps-label">{t('remaining')}</div>
          <div className="ps-value remaining">€ {totalRemaining.toLocaleString('de-DE')}</div>
        </div>
        <div className="ps-cell">
          <div className="ps-label">{t('paidAmount')}</div>
          <div className="ps-value paid">€ {totalPaid.toLocaleString('de-DE')}</div>
        </div>
      </div>

      {showForm && <PaymentForm onDone={() => setShowForm(false)} />}

      <div className="card list">
        {data.payments.length === 0 && <div className="empty">{t('noItems')}</div>}
        {data.payments.map((p) => (
          <PaymentRow key={p.id} p={p} statusLabel={statusLabel} />
        ))}
      </div>
    </div>
  )

  function PaymentRow({ p, statusLabel }: { p: Payment; statusLabel: Record<PaymentStatus, string> }) {
    const st = paymentStatusOf(p)
    const lastUser = p.updatedBy === userName ? t('you') : p.updatedBy
    const paid = paymentPaid(p)
    const remaining = paymentRemaining(p)
    const pct = p.amount
      ? Math.min(100, Math.round((paid / p.amount) * 100))
      : st === 'paid'
        ? 100
        : 0
    const [advance, setAdvance] = useState('')
    const [editing, setEditing] = useState(false)

    function record() {
      const v = Number(advance)
      if (!v || v <= 0) return
      dispatch({
        type: 'updatePayment',
        user: userName ?? '?',
        payment: {
          ...p,
          paidAmount: paid + v,
          status: p.amount && paid + v >= p.amount ? 'paid' : 'open',
        },
      })
      setAdvance('')
    }

    return (
      <div className={`pay ${st === 'paid' ? 'is-paid' : ''}`}>
        <div className="pay-top">
          <span className="pay-name">{p.name}</span>
          <span className={`pay-badge ${st}`}>{statusLabel[st]}</span>
        </div>
        {p.vendor && <div className="pay-vendor">{p.vendor}</div>}
        <div className="pay-amounts">
          <span className="pay-paid">€ {paid.toLocaleString('de-DE')}</span>
          {p.amount ? <span className="pay-due"> / € {p.amount.toLocaleString('de-DE')}</span> : null}
        </div>

        {editing ? (
          <EditPaymentForm p={p} onDone={() => setEditing(false)} />
        ) : (
          <>
            {p.amount ? (
              <div className="pay-bar">
                <div className="pay-bar-fill" style={{ width: `${pct}%` }} />
              </div>
            ) : null}
            <div className="pay-break">
              <div className="pay-break-row advance">
                <span className="lbl">{t('advancePaid')}</span>
                <span className="val">€ {paid.toLocaleString('de-DE')}</span>
              </div>
              <div className={`pay-break-row remaining ${remaining === 0 ? 'zero' : ''}`}>
                <span className="lbl">{remaining === 0 ? t('noRemaining') : t('remaining')}</span>
                <span className="val">€ {remaining.toLocaleString('de-DE')}</span>
              </div>
            </div>
          </>
        )}

        {p.dueDate && <div className="pay-due-date">📅 {fmtDate(p.dueDate, lang)}</div>}
        <div className="pay-meta">
          {t('lastChanged')} {lastUser}
          {p.updatedAt ? ` · ${timeAgo(p.updatedAt, lang)}` : ''}
        </div>
        <div className="pay-actions">
          <button
            className="btn sm"
            onClick={() =>
              dispatch({
                type: 'updatePayment',
                user: userName ?? '?',
                payment: { ...p, status: st === 'paid' ? 'open' : 'paid' },
              })
            }
          >
            {st === 'paid' ? '↩ ' + t('openStatus') : '✓ ' + t('paidStatus')}
          </button>
          <div className="pay-record">
            <input
              className="record-input"
              type="number"
              min="1"
              placeholder={`+ ${t('advancePaid')}`}
              value={advance}
              onChange={(e) => setAdvance(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && record()}
            />
            <button className="btn sm" onClick={record} disabled={!advance}>
              {t('recordAdvance')}
            </button>
          </div>
          <button className="btn sm" onClick={() => setEditing(true)}>
            ✎ {t('edit')}
          </button>
          <button
            className="btn sm danger"
            onClick={() => dispatch({ type: 'deletePayment', id: p.id, user: userName ?? '?' })}
          >
            🗑 {t('delete')}
          </button>
        </div>
      </div>
    )
  }
}

function EditPaymentForm({ p, onDone }: { p: Payment; onDone: () => void }) {
  const { t, dispatch, userName } = useStore()
  const [amount, setAmount] = useState(p.amount != null ? String(p.amount) : '')
  const [paid, setPaid] = useState(p.paidAmount != null ? String(p.paidAmount) : '')
  const [vendor, setVendor] = useState(p.vendor ?? '')
  const [dueDate, setDueDate] = useState(p.dueDate ?? '')
  const [notes, setNotes] = useState(p.notes ?? '')

  const total = amount ? Number(amount) : undefined
  const paidV = paid ? Number(paid) : 0
  const liveRemaining = total != null ? Math.max(total - (paidV || 0), 0) : 0

  function save() {
    dispatch({
      type: 'updatePayment',
      user: userName ?? '?',
      payment: {
        ...p,
        amount: total,
        paidAmount: paid ? Number(paid) : undefined,
        vendor: vendor.trim() || undefined,
        dueDate: dueDate || undefined,
        notes: notes.trim() || undefined,
        status: total != null && (paidV || 0) >= total ? 'paid' : 'open',
      },
    })
    onDone()
  }

  return (
    <div className="edit-form">
      <div className="field-row">
        <label className="field">
          <span>{t('total')}</span>
          <input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="field">
          <span>{t('advancePaid')}</span>
          <input type="number" min="0" value={paid} onChange={(e) => setPaid(e.target.value)} />
        </label>
      </div>
      <div className="edit-remaining">
        {t('remaining')}: <b>€ {liveRemaining.toLocaleString('de-DE')}</b>
      </div>
      <div className="field-row">
        <label className="field">
          <span>{t('vendor')}</span>
          <input value={vendor} onChange={(e) => setVendor(e.target.value)} />
        </label>
        <label className="field">
          <span>{t('dueDate')}</span>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
      </div>
      <label className="field">
        <span>{t('notes')}</span>
        <input value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <div className="form-actions">
        <button className="btn" onClick={onDone}>
          {t('cancel')}
        </button>
        <button className="btn primary" onClick={save}>
          {t('save')}
        </button>
      </div>
    </div>
  )
}

function PaymentForm({ onDone }: { onDone: () => void }) {
  const { t, dispatch, userName } = useStore()
  const [name, setName] = useState('')
  const [vendor, setVendor] = useState('')
  const [amount, setAmount] = useState('')
  const [advance, setAdvance] = useState('')
  const [dueDate, setDueDate] = useState('')

  function save() {
    if (!name.trim()) return
    const id = `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const total = amount ? Number(amount) : undefined
    const paid = advance ? Number(advance) : undefined
    dispatch({
      type: 'addPayment',
      user: userName ?? '?',
      payment: {
        id,
        name: name.trim(),
        vendor: vendor.trim() || undefined,
        amount: total,
        paidAmount: paid,
        currency: '€',
        dueDate: dueDate || undefined,
        status: total != null && paid != null && paid >= total ? 'paid' : 'open',
        updatedAt: Date.now(),
        updatedBy: userName ?? '?',
      },
    })
    onDone()
  }

  return (
    <div className="card form">
      <h3 className="form-title">+ {t('addPayment')}</h3>
      <label className="field">
        <span>{t('title')}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </label>
      <div className="field-row">
        <label className="field">
          <span>{t('vendor')}</span>
          <input value={vendor} onChange={(e) => setVendor(e.target.value)} />
        </label>
        <label className="field">
          <span>{t('dueDate')}</span>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
      </div>
      <div className="field-row">
        <label className="field">
          <span>{t('total')}</span>
          <input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="field">
          <span>{t('advancePaid')}</span>
          <input type="number" min="0" value={advance} onChange={(e) => setAdvance(e.target.value)} />
        </label>
      </div>
      <div className="form-actions">
        <button className="btn" onClick={onDone}>{t('cancel')}</button>
        <button className="btn primary" onClick={save} disabled={!name.trim()}>
          {t('add')}
        </button>
      </div>
    </div>
  )
}
