import { useEffect, useRef, useState } from 'react'
import { toQR } from 'toqr'
import { X } from 'lucide-react'
import { native, sendNative } from '../native'
import { useStore } from '../store'
import type { Guest } from '../types'
import { ReplyForm } from './Reply'

function Code({url}:{url:string}) {
  const cells=toQR(url)
  const size=Math.sqrt(cells.length)
  const path=Array.from(cells,(v,i)=>v?'M'+(4+i%size)+' '+(4+Math.floor(i/size))+'h1v1h-1z':'').join('')
  return <svg role="img" aria-label="RSVP QR" viewBox={'0 0 '+(size+8)+' '+(size+8)} shapeRendering="crispEdges">
    <rect width="100%" height="100%" fill="white"/><path d={path} fill="black"/>
  </svg>
}

export default function Invitation({guest,close}:{guest:Guest;close:()=>void}) {
  const {lang,memberId,manage,busy,rsvpOrigin,rsvpGuests,data}=useStore()
  const de=lang==='de'
  const dialog=useRef<HTMLDialogElement>(null)
  const [maybe,setMaybe]=useState(true)
  const [meal,setMeal]=useState(false)
  const [preview,setPreview]=useState(false)
  const [link,setLink]=useState('')
  const [notice,setNotice]=useState('')
  const active=rsvpGuests?.find(row=>row.guest===guest.id)
  const [issued,setIssued]=useState<number>()
  useEffect(()=>{
    if(link && active && !issued) setIssued(active.expires)
  },[link,active,issued])
  const online=!!(memberId && rsvpOrigin)
  const url=active && active.expires===issued ? link : ''
  useEffect(()=>{dialog.current?.showModal()},[])
  async function change(create:boolean){
    setNotice('')
    try {
      const token=await manage(create?'rsvp-create':'rsvp-revoke',{id:guest.id,meal,maybe,lang})
      setIssued(undefined)
      setLink(token?rsvpOrigin+'/rsvp#'+token:'')
      if(!create) setNotice(de?'Link deaktiviert.':'Link revoked.')
    }catch{setNotice(de?'Bitte prüfe die Verbindung und die Gästedaten und versuche es erneut.':'Check your connection and guest details, then try again.')}
  }
  async function copy(){
    try {
      await navigator.clipboard.writeText(url)
      setNotice(de?'Link kopiert.':'Link copied.')
    } catch {setNotice(de?'Zum Kopieren den Link gedrückt halten.':'Press and hold the link to copy it.')}
  }
  function message(channel:'sms'|'whatsapp'){
    const phone=guest.phone?.replace(/[^+0-9]/g,'') ?? ''
    const text=[data.settings.coupleNames,de?'Bist du bei unserer Hochzeit dabei? Bitte antworte hier.':'Can you join us for our wedding? Please reply here.',url].filter(Boolean).join('\n')
    if(native) return sendNative({type:'invitation',channel,phone,text})
    const encoded=encodeURIComponent(text)
    location.href=channel==='sms'?'sms:'+phone+(/iPhone|iPad/.test(navigator.userAgent)?'&':'?')+'body='+encoded
      : 'whatsapp://send?'+(phone.startsWith('+')?'phone='+phone.slice(1)+'&':'')+'text='+encoded
  }
  return <dialog className="rsvp-invitation" ref={dialog} onClose={close} aria-label="RSVP">
    <header><h2>{guest.name}</h2><button className="btn" aria-label={de?'Schließen':'Close'} onClick={()=>dialog.current?.close()}><X/></button></header>
    {!preview && <small>{[guest.family,guest.phone].filter(Boolean).join(' · ') || (de?'Empfänger in der App wählen':'Choose the recipient in the messaging app')}</small>}
    {preview ? <>
      <button className="btn" onClick={()=>setPreview(false)}>{de?'Zurück · Vorschau':'Back · Preview'}</button>
      <ReplyForm questions={{meal,maybe,lang}}/>
    </> : <>
      {!url && <>
        <p>{de?'Eine persönliche Einladung für diesen Gast und seine Begleitung.':'One private invitation for this guest and their companions.'}</p>
        <label><input type="checkbox" checked={maybe} onChange={e=>setMaybe(e.target.checked)}/>{de?'„Vielleicht“ erlauben':'Allow “Maybe”'}</label>
        <label><input type="checkbox" checked={meal} onChange={e=>setMeal(e.target.checked)}/>{de?'Nach Essenswünschen fragen':'Ask about food requirements'}</label>
        <button className="btn" onClick={()=>setPreview(true)}>{de?'Vorschau':'Preview invitation'}</button>
        {!online && <p>{de?'Nur Vorschau. Für echte Antworten ist ein geteilter Online-Plan erforderlich.':'Preview only. Live replies need an online shared wedding.'}</p>}
        {online && <>
          <p>{de?'Einmal nutzbar, 90 Tage gültig. Wer den Link hat, kann antworten. Ein neuer Link ersetzt den bisherigen.':'One reply within 90 days. Anyone with the link can respond. Creating a link replaces the previous one.'}</p>
          <button disabled={busy} className="btn primary" onClick={()=>change(true)}>{active?(de?'Link ersetzen':'Replace link'):(de?'Link erstellen':'Create RSVP link')}</button>
        </>}
      </>}
      {url && <>
        <Code url={url}/>
        <p>{de?'Bitte jetzt privat teilen. Der Link wird nur einmal angezeigt.':'Share privately now. This link is only displayed once.'}</p>
        <input aria-label={de?"RSVP-Link":"RSVP link"} readOnly value={url} onFocus={e=>e.target.select()}/>
        <button className="btn primary" onClick={copy}>{de?'Link kopieren':'Copy link'}</button>
        {!guest.phone?.startsWith('+') && <small>{de?'Bitte Empfänger in WhatsApp wählen.':'Choose the recipient in WhatsApp.'}</small>}
        <div className="send-options">
          <button className="btn" onClick={()=>message('whatsapp')}>WhatsApp</button>
          <button className="btn" onClick={()=>message('sms')}>SMS</button>
        </div>
      </>}
      {active && <button className="btn danger" disabled={busy} onClick={()=>change(false)}>{de?'Link deaktivieren':'Revoke link'}</button>}
      {notice && <p role="status">{notice}</p>}
    </>}
  </dialog>
}
