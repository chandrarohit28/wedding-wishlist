import BulkDelete from './BulkDelete'
import { useSort } from './Sort'
import { ChevronDown, Link2 } from 'lucide-react'
import Templates from './Templates'
import { uid } from '../seating'
import { useState } from 'react'
import { useStore } from '../store'
import type { Payment, PaymentStatus } from '../types'
import { fmtDate, isOverdue } from '../time'
import { formatMoney } from '../money'
import { byDeadline, parseMoney, paymentPaid, paymentRemaining, paymentStatusOf, paymentTotals, recordAdvance } from '../planning'
import './planning.css'

function usePayments() {
  const store = useStore()
  const { data, lang, t } = store
  const currency = data.settings.currency
  return {
    ...store, currency, de: lang === 'de',
    money: (amount: number) => formatMoney(amount, currency, lang),
    statusLabel: { open: t('openStatus'), partial: t('partialStatus'), paid: t('paidStatus') },
  }
}

function overdue(p: Payment) {
  return paymentStatusOf(p) !== 'paid' && isOverdue(p.dueDate)
}

export default function Payments() {
  const { data, t, de, money, statusLabel, access, dispatch } = usePayments()
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'overdue' | PaymentStatus>('all')
  const { paid, remaining, total, unknown } = paymentTotals(data.payments)
  const labels = { all: t('all'), overdue: t('overdueTasks'), ...statusLabel }
  const sort = useSort<Payment>({
    smart:[de?'Offene zuerst':'Unpaid first',p=>p.name],
    due:[t('dueDate'),p=>p.dueDate],
    remaining:[t('remaining'),p=>p.amount == null ? undefined : paymentRemaining(p)],
  },'smart',(a,b)=>Number(paymentStatusOf(a)==='paid')-Number(paymentStatusOf(b)==='paid') || byDeadline(a,b))
  const matches = data.payments.filter(p => [p.name, data.vendors?.find(v=>v.id===p.vendorId)?.name ?? p.vendor, p.notes]
    .some(field => field?.toLowerCase().includes(query.trim().toLowerCase())))
  const rows = matches.filter(p => filter === 'all' || (filter === 'overdue' ? overdue(p) : paymentStatusOf(p) === filter))
    .sort(sort.compare)
  const budget = data.settings.totalBudget

  function clearFilters() {
    setQuery('')
    setFilter('all')
  }

  return (
    <div className="view payments-view">
      <div className="view-head">
        <h2 className="view-title">{t('payments')}</h2>
        {access.payments === 'edit' && <button className="btn primary" onClick={() => setAdding(!adding)}>
          {adding ? t('cancel') : '+ ' + t('addPayment')}
        </button>}
      </div>
      {access.payments === 'edit' && !adding && <Templates payments onAdded={clearFilters} />}
      <div className="card pay-summary">
        <div className="ps-cell">
          <div className="ps-label">{t('total')}</div>
          <div className="ps-value">{money(total)}</div>
        </div>
        <div className="ps-cell">
          <div className="ps-label">{t('remaining')}</div>
          <div className="ps-value remaining">{money(remaining)}</div>
        </div>
        <div className="ps-cell">
          <div className="ps-label">{t('paidAmount')}</div>
          <div className="ps-value paid">{money(paid)}</div>
        </div>
        {budget != null && <div className={total > budget ? 'plan-warning' : ''}>
          {total > budget ? (de ? 'Über Budget' : 'Over budget') : (de ? 'Budget übrig' : 'Budget left')}
          {' · '}<strong>{money(Math.abs(budget - total))}</strong>
        </div>}
        {unknown > 0 && <div className="plan-warning">
          {de ? 'Unbekannte Kosten (nur Anzahlungen eingerechnet)' : 'Unpriced items (only payments made are included)'} · {unknown}
        </div>}
      </div>

      {access.payments === 'edit' && adding && <PaymentForm onDone={saved => { setAdding(false); if (saved) clearFilters() }} />}
      {data.payments.length > 0 && <div className="filter-bar">
        <input type="search" className="search" aria-label={t('search')} placeholder={t('search')}
          value={query} onChange={e => setQuery(e.target.value)} />
        <div className="chips">
          {(Object.keys(labels) as Array<keyof typeof labels>).map(key => (
            <button key={key} aria-pressed={filter === key} className={'chip ' + (filter === key ? 'active' : '')}
              onClick={() => setFilter(key)}>
              {labels[key]}{key === 'overdue' && ' (' + matches.filter(overdue).length + ')'}
            </button>
          ))}
        </div>
      </div>}
      {!!data.payments.length && sort.toolbar(access.payments==='edit' && !adding && <BulkDelete title={t('payments')}
        rows={rows.map(p=>({id:p.id,name:p.name,detail:(p.amount==null?'':money(p.amount)+' · ')+statusLabel[paymentStatusOf(p)]}))}
        remove={ids=>dispatch({type:'bulkDelete',section:'payments',ids})}/>)}
      <div className="payment-list">
        {rows.length === 0 && <div className="empty">
          {t('noItems')} {data.payments.length > 0 && <button className="btn" onClick={clearFilters}>{t('all')}</button>}
        </div>}
        {rows.map(p => <PaymentRow key={p.id} p={p} />)}
      </div>
    </div>
  )
}

function PaymentRow({ p }: { p: Payment }) {
  const { t, lang, dispatch, userName, money, de, statusLabel, access, data } = usePayments()
  const linked=data.vendors?.find(v=>v.id===p.vendorId)
  const vendorName=linked?.name ?? p.vendor
  const [advance, setAdvance] = useState('')
  const [editing, setEditing] = useState(false)
  const status = paymentStatusOf(p)
  const paid = paymentPaid(p)
  const remaining = paymentRemaining(p)
  const progress=status==='paid' ? 100 : p.amount ? Math.min(100,paid/p.amount*100) : paid>0 ? undefined : 0
  const updated = recordAdvance(p, advance)
  const user = userName ?? '?'
  const canUndo = status === 'paid' && (p.amount == null || (p.paidAmount ?? 0) < p.amount)

  function update(payment: Payment) {
    dispatch({ type: 'updatePayment', payment, user })
    setAdvance('')
  }

  return (
    <details className={'pay ' + (status === 'paid' ? 'is-paid' : '')}>
      <summary className="pay-top">
        <span className="pay-name">{p.name}
          {linked && <small className="linked-vendor"><Link2 size={13}/> {linked.name}</small>}
        </span>
        <span className={'pay-badge ' + status}>{statusLabel[status]}</span>
        <strong>{p.amount == null ? (de?'Preis offen':'Price pending') : money(p.amount)}</strong>
        <ChevronDown size={16} aria-hidden />
        <span className="pay-bar" role="progressbar" aria-label={t('paidAmount')+' · '+p.name}
          aria-valuenow={progress} aria-valuetext={progress===undefined ? money(paid) : Math.round(progress)+'%'}>
          <span className="pay-bar-fill" style={{width:progress===undefined?'100%':progress+'%'}} />
        </span>
      </summary>
      {!linked && vendorName && <div className="pay-vendor">{vendorName}</div>}
      {linked && <div className="pay-vendor">{linked.service} · {linked.name}</div>}
      {p.notes && <div className="pay-vendor">{p.notes}</div>}
      {p.dueDate && <div className={'pay-due-date ' + (overdue(p) ? 'plan-warning' : '')}>
        {overdue(p) ? t('overdueTasks') : t('dueDate')} · {fmtDate(p.dueDate, lang)}
      </div>}
      <div className="pay-amounts">
        <span className="pay-paid">{money(paid)}</span>
        <span className="pay-due"> / {p.amount == null ? (de ? 'Preis offen' : 'Price pending') : money(p.amount)}</span>
      </div>
      {editing && access.payments === 'edit' ? <PaymentForm p={p} onDone={() => setEditing(false)} /> : <>
        {p.amount != null && <div className="pay-break-row remaining">
          <span className="lbl">{t('remaining')}</span>
          <span className="val">{money(remaining)}</span>
        </div>}
        {access.payments === 'edit' && <div className="pay-actions">
          {canUndo && <button className="btn sm" onClick={() => update({ ...p, status: p.paidAmount ? 'partial' : 'open' })}>
            {de ? 'Zahlung rückgängig' : 'Undo settlement'} · {money(p.paidAmount ?? 0)}
          </button>}
          {status !== 'paid' && <>
            {p.amount != null && !advance && <button className="btn sm" onClick={() => update({ ...p, status: 'paid' })}>
              ✓ {t('paidStatus')} · {money(remaining)}
            </button>}
            <form className="pay-record" onSubmit={e => { e.preventDefault(); if (updated) update(updated) }}>
              <input className="record-input" inputMode="decimal" aria-label={t('recordAdvance') + ' · ' + p.name}
                placeholder={'+ ' + t('advancePaid')} value={advance} onChange={e => setAdvance(e.target.value)} />
              <button className="btn sm" disabled={!updated}>{t('recordAdvance')}</button>
            </form>
          </>}
          <button className="btn sm" onClick={() => { setAdvance(''); setEditing(true) }}>{t('edit')}</button>
          <button className="btn sm danger" onClick={() => {
            if (window.confirm(t('reallyDelete') + ' · ' + p.name)) dispatch({ type: 'deletePayment', id: p.id, user })
          }}>{t('delete')}</button>
        </div>}
        {advance && !updated && <div role="alert" className="plan-warning">
          {de ? 'Positiven Betrag mit maximal zwei Nachkommastellen eingeben.' : 'Enter a positive amount with up to two decimals.'}
          {p.amount != null && ' Max. ' + money(remaining)}
        </div>}
      </>}
    </details>
  )
}

function PaymentForm({ p, onDone }: { p?: Payment; onDone: (saved: boolean) => void }) {
  const { t, dispatch, userName, currency, de, money, data, access } = usePayments()
  const [name, setName] = useState(p?.name ?? '')
  const [amount, setAmount] = useState(p?.amount == null ? '' : String(p.amount))
  const [paid, setPaid] = useState(p ? String(paymentPaid(p)) : '')
  const vendors=data.vendors ?? []
  const [vendorId,setVendorId]=useState(p?.vendorId ?? '')
  const selected=vendors.find(v=>v.id===vendorId)
  const [manual,setManual]=useState(p?.vendor ?? '')
  const missing=!!vendorId && !selected && access.vendors!=='none'
  const [dueDate, setDueDate] = useState(p?.dueDate ?? '')
  const [notes, setNotes] = useState(p?.notes ?? '')
  const [initialVersion] = useState(p?.updatedAt)
  const stale = initialVersion !== p?.updatedAt
  const total = parseMoney(amount)
  const deposit = paid ? parseMoney(paid) : 0
  const invalid = (amount && total == null) || deposit == null
  const overpaid = total != null && deposit != null && deposit > total

  function save() {
    if (!name.trim() || invalid || overpaid || stale) return
    const user = userName ?? '?'
    const unchanged = p && total === p.amount && deposit === paymentPaid(p)
    const payment: Payment = {
      id: p?.id ?? uid('pay'),
      name: name.trim(),
      amount: total,
      paidAmount: unchanged ? p.paidAmount : deposit,
      status: unchanged ? paymentStatusOf(p) : total != null && total === deposit ? 'paid' : deposit ? 'partial' : 'open',
      vendor: selected?.name ?? (manual.trim() || undefined),
      vendorId: missing ? undefined : vendorId || undefined,
      dueDate: dueDate || undefined,
      notes: notes.trim() || undefined,
      currency,
      updatedAt: Date.now(),
      updatedBy: user,
    }
    dispatch({ type: p ? 'updatePayment' : 'addPayment', user, payment })
    onDone(true)
  }

  return (
    <form className={p ? 'edit-form' : 'card form'} onSubmit={e => { e.preventDefault(); save() }}>
      <h3 className="form-title">{p ? t('edit') : t('addPayment')}</h3>
      <label className="field">
        <span>{t('title')}</span>
        <input required value={name} onChange={e => setName(e.target.value)} autoFocus />
      </label>
      <div className="field-row">
        <label className="field">
          <span>{t('total')} ({currency})</span>
          <input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} />
        </label>
        <label className="field">
          <span>{t('paidAmount')} ({currency})</span>
          <input inputMode="decimal" value={paid} onChange={e => setPaid(e.target.value)} />
        </label>
      </div>
      {invalid ? <div role="alert" className="plan-warning">
        {de ? 'Beträge ab 0 mit maximal zwei Nachkommastellen eingeben.' : 'Enter non-negative amounts with up to two decimals.'}
      </div> : overpaid ? <div role="alert" className="plan-warning">
        {de ? 'Die Zahlung übersteigt den Gesamtbetrag.' : 'Paid amount exceeds the total.'}
      </div> : total != null && deposit != null && <div className="edit-remaining">
        {t('remaining')} · <strong>{money(total - deposit)}</strong>
      </div>}
      <div className="field-row">
        <div className="field">
          {(vendors.length>0 || missing) && <label className="field">
            <span>{t('vendor')}</span>
            <select value={selected?.id ?? ''} onChange={event=>{
              setVendorId(event.target.value)
              setManual('')
            }}>
              <option value="">{de?'Nicht verknüpft':'No linked vendor'}</option>
              {vendors.map(v=><option key={v.id} value={v.id}>{v.name} · {v.service}</option>)}
            </select>
          </label>}
          {!selected && <label className="field">
            <span>{vendors.length || missing ? (de?'Freier Name (optional)':'Custom name (optional)') : t('vendor')}</span>
            <input value={manual} onChange={e=>{setManual(e.target.value);setVendorId('')}} />
          </label>}
        </div>
        <label className="field">
          <span>{t('dueDate')}</span>
          <input type="date" min="0001-01-01" max="9999-12-31" value={dueDate} onChange={e => setDueDate(e.target.value)} />
        </label>
      </div>
      <label className="field">
        <span>{t('notes')}</span>
        <input value={notes} onChange={e => setNotes(e.target.value)} />
      </label>
      {stale && <div role="alert" className="plan-warning">
        {de ? 'Zahlung wurde geändert. Bitte erneut öffnen.' : 'Payment changed. Reopen to edit the latest version.'}
      </div>}
      <div className="form-actions">
        <button type="button" className="btn" onClick={() => onDone(false)}>{t('cancel')}</button>
        <button className="btn primary" disabled={!name.trim() || !!invalid || overpaid || stale}>{p ? t('save') : t('add')}</button>
      </div>
    </form>
  )
}
