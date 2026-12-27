import Ideas from './Ideas'
import { native } from '../native'
import BulkDelete from './BulkDelete'
import { useState } from 'react'
import { ChevronDown, Mail, Phone, FileText } from 'lucide-react'
import { useStore } from '../store'
import { VENDOR_STAGES, type Vendor } from '../types'
import { uid } from '../seating'
import { paymentTotals } from '../planning'
import { formatMoney } from '../money'
import { fmtDate, isOverdue } from '../time'
import { useSort } from './Sort'

const stages = {
  en:{shortlist:'Shortlist',contacted:'Contacted',booked:'Booked',cancelled:'Cancelled'},
  de:{shortlist:'Auswahl',contacted:'Angefragt',booked:'Gebucht',cancelled:'Abgesagt'},
}

export function VendorLinks({vendor:v}:{vendor:Vendor}) {
  return <div className="vendor-links">
    {v.phone && <a href={'tel:'+v.phone.replace(/[^+0-9]/g,'')}><Phone size={15}/>{v.phone}</a>}
    {v.email && <a href={'mailto:'+encodeURIComponent(v.email).replace('%40','@')}><Mail size={15}/>{v.email}</a>}
  </div>
}

export default function Vendors({focusId}:{focusId?:string}){
  const [service,setService]=useState('')
  const [focus,setFocus]=useState(focusId)
  const {data,access,lang,t,dispatch}=useStore()
  const de=lang==='de'
  const editable=access.vendors==='edit'
  const vendors=data.vendors ?? []
  const [editing,setEditing]=useState<Vendor|'new'|null>(null)
  const [query,setQuery]=useState('')
  const [stage,setStage]=useState('')
  const sort=useSort<Vendor>({
    name:['Name',v=>v.name],
    date:[de?'Wiedervorlage':'Follow-up',v=>v.followUp],
    service:[de?'Leistung':'Service',v=>v.service],
  },'name')
  const rows=vendors.filter(v=>(!focus || focus===v.id) && (!stage || v.stage===stage) &&
    [v.name,v.service,v.contact,v.email,v.phone].join(' ').toLowerCase().includes(query.trim().toLowerCase())).sort(sort.compare)
  const booked=vendors.filter(v=>v.stage==='booked').length
  const late=(v:Vendor)=>v.stage!=='cancelled' && isOverdue(v.followUp)
  const money=(n:number)=>formatMoney(n,data.settings.currency,lang)
  return <div className="view vendors">
    <div className="view-head">
      <h2 className="view-title">{t('vendors')}</h2>
      {editable && !editing && <button className="btn primary" onClick={()=>{setService('');setEditing('new')}}>
        + {native ? (de?'Anbieter':'Vendor') : de?'Anbieter hinzufügen':'Add vendor'}
      </button>}
      {native && editable && !editing && <Ideas title={t('vendors')}>{close=><div className="idea-actions">
        {(de?['Location','Fotografie','Catering','Musik','Blumen','Transport','Styling']:['Venue','Photography','Catering','Music','Flowers','Transport','Styling']).map(s=>
          <button key={s} className="btn" onClick={()=>{close();setService(s);setEditing('new')}}>+ {s}</button>)}
      </div>}</Ideas>}
    </div>
    {focus && <button className="btn" onClick={()=>setFocus(undefined)}>{de?'Alle Anbieter':'All vendors'}</button>}
    {editable && editing && <VendorForm serviceIdea={service} key={editing==='new'?'new':editing.id} original={editing==='new'?undefined:editing} close={saved=>{
      setEditing(null)
      if(saved){setFocus(undefined);setQuery('');setStage('')}
    }}/>}
    {!focus && !!vendors.length && <>
      <p className="view-sub">{booked} / {vendors.length} {de?'gebucht':'booked'} · {vendors.filter(late).length} {de?'überfällige Rückfragen':'overdue follow-ups'}</p>
      <div className="task-tools task-search">
        <input type="search" className="search" aria-label={t('search')} placeholder={de?'Anbieter suchen':'Find a vendor'}
          value={query} onChange={e=>setQuery(e.target.value)}/>
        <select className="task-status-sort" aria-label={t('status')} value={stage} onChange={e=>setStage(e.target.value)}>
          <option value="">{t('all')}</option>
          {VENDOR_STAGES.map(s=><option key={s} value={s}>{stages[lang][s]}</option>)}
        </select>
      </div>
      {sort.toolbar(editable && !editing && <BulkDelete title={t('vendors')}
        rows={rows.map(v=>({id:v.id,name:v.name,detail:v.service}))}
        note={de?'Zahlungen bleiben erhalten.':'Payments will be kept.'}
        remove={ids=>dispatch({type:'bulkDelete',section:'vendors',ids})}/>)}
    </>}
    {!rows.length && !editing && <p className="card empty">{vendors.length || !editable ? t('noItems') :
      de?'Erfasst eure Kontakte, Verträge und Ankunftszeiten.':'Add your venue, caterer or photographer to track contacts, contracts and arrivals.'}</p>}
    <div className="vendor-grid">
      {rows.map(v=>{
        const payments=data.payments.filter(p=>p.vendorId===v.id)
        const totals=paymentTotals(payments)
        return <details open={focus===v.id} className="vendor-card" key={v.id}>
          <summary>
            <span><small>{v.service}</small><strong>{v.name}</strong></span>
            <span className={'reply '+(v.stage==='booked'?'confirmed':'')}>{stages[lang][v.stage]}</span>
            <ChevronDown size={16}/>
            {v.followUp && v.stage!=='cancelled' && <small className={late(v)?'overdue-text':''}>
              {de?'Nachfassen':'Follow up'} · {fmtDate(v.followUp,lang)}
            </small>}
          </summary>
          <div className="vendor-body">
            {v.contact && <strong>{v.contact}</strong>}
            <VendorLinks vendor={v}/>
            {v.arrival && <span>{de?'Ankunft am Hochzeitstag':'Wedding day arrival'} · {v.arrival}</span>}
            {v.contract && <a href={v.contract} target="_blank" rel="noopener noreferrer"><FileText size={16}/> {de?'Vertrag öffnen':'Open contract'}</a>}
            {v.notes && <div className="vendor-notes">{v.notes}</div>}
            {access.payments!=='none' && <div className="vendor-bills">
              <strong>{t('payments')} · {payments.length}</strong>
              {payments.map(p=><div key={p.id}>{p.name} · {p.amount==null?'—':money(p.amount)} {p.dueDate && ' · '+fmtDate(p.dueDate,lang)}</div>)}
              {payments.length ? <b>{t('paidAmount')} {money(totals.paid)} · {t('remaining')} {money(totals.remaining)}
                {!!totals.unknown && ' · '+totals.unknown+(de?' ohne Preis':' unpriced')}</b> :
                <div>{de?'Wähle diesen Anbieter in Zahlungen aus.':'Select this vendor when adding a payment.'}</div>}
            </div>}
            {editable && <div className="choices">
              <button className="btn sm" onClick={()=>{setEditing(v);window.scrollTo(0,0)}}>{t('edit')}</button>
              <button className="btn sm danger" onClick={()=>{
                if(confirm(v.name+' · '+(de?'Anbieter löschen? Zahlungen bleiben erhalten.':'Delete vendor? Payments will be kept.')))
                  dispatch({type:'deleteVendor',id:v.id})
              }}>{t('delete')}</button>
            </div>}
          </div>
        </details>
      })}
    </div>
  </div>
}

function VendorForm({original,close,serviceIdea}:{serviceIdea:string;original?:Vendor;close:(saved:boolean)=>void}){
  const {data,lang,t,userName,dispatch}=useStore()
  const de=lang==='de'
  const [name,setName]=useState(original?.name ?? '')
  const vendors=data.vendors ?? []
  const duplicate=vendors.some(v=>v.id!==original?.id && v.name.toLowerCase()===name.trim().toLowerCase())
  const stale=original && vendors.find(v=>v.id===original.id)?.updatedAt!==original.updatedAt
  return <form className="card form vendor-form" key={original?.id} onSubmit={e=>{
    e.preventDefault()
    const form=new FormData(e.currentTarget)
    const field=(key:string)=>String(form.get(key) ?? '').trim() || undefined
    const service=field('service')
    if(!name.trim() || !service || duplicate || stale) return
    dispatch({type:'saveVendor',vendor:{
      arrived:field('stage')==='booked' && field('arrival')===original?.arrival ? original?.arrived : undefined,
      id:original?.id ?? uid('vendor'),name:name.trim(),service,stage:field('stage') as Vendor['stage'],
      phone:field('phone'),contact:field('contact'),email:field('email'),arrival:field('arrival'),
      contract:field('contract'),notes:field('notes'),followUp:field('followUp'),updatedAt:Date.now(),updatedBy:userName ?? '?',
    }})
    close(true)
  }}>
    <div className="field-row">
      <label className="field"><span>{de?'Anbietername':'Vendor name'}</span>
        <input required autoFocus value={name} onChange={e=>setName(e.target.value)}/>
      </label>
      <label className="field"><span>{de?'Leistung':'Service'}</span>
        <input required name="service" list="services" defaultValue={original?.service ?? serviceIdea}/>
        <datalist id="services">{(de?['Location','Fotografie','Catering','Musik','Blumen','Transport','Styling']:['Venue','Photography','Catering','Music','Flowers','Transport','Styling']).map(s=><option key={s}>{s}</option>)}</datalist>
      </label>
    </div>
    <div className="field-row">
      <label className="field"><span>{de?'Buchungsstatus':'Booking status'}</span>
        <select name="stage" defaultValue={original?.stage}>{VENDOR_STAGES.map(s=><option key={s} value={s}>{stages[lang][s]}</option>)}</select>
      </label>
      <label className="field"><span>{de?'Kontaktperson':'Contact person'}</span><input name="contact" defaultValue={original?.contact}/></label>
    </div>
    <div className="field-row">
      <label className="field"><span>{de?'Telefon':'Phone'}</span><input name="phone" type="tel" defaultValue={original?.phone}/></label>
      <label className="field"><span>{de?'E-Mail':'Email'}</span><input type="email" name="email" defaultValue={original?.email}/></label>
    </div>
    <div className="field-row">
      <label className="field"><span>{de?'Nachfassen am':'Follow-up date'}</span><input type="date" name="followUp" min="0001-01-01" max="9999-12-31" defaultValue={original?.followUp}/></label>
      <label className="field"><span>{de?'Ankunft am Hochzeitstag':'Wedding day arrival'}</span><input type="time" name="arrival" defaultValue={original?.arrival}/></label>
    </div>
    <label className="field"><span>{de?'Vertragslink (HTTPS)':'Contract link (HTTPS)'}</span><input type="url" pattern="https://.+" name="contract" placeholder="https://" defaultValue={original?.contract}/></label>
    <label className="field"><span>{t('notes')}</span><textarea rows={2} name="notes" defaultValue={original?.notes}/></label>
    {duplicate && <p role="alert">{de?'Name bereits vergeben':'Vendor name already used'}</p>}
    {stale && <p role="alert">{de?'Anbieter geändert. Bitte erneut öffnen.':'Vendor changed. Please reopen to edit.'}</p>}
    <div className="form-actions"><button type="button" className="btn" onClick={()=>close(false)}>{t('cancel')}</button>
      <button className="btn primary" disabled={duplicate || stale || !name.trim()}>{t('save')}</button>
    </div>
  </form>
}
