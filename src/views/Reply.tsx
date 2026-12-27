import { useEffect, useState } from 'react'
import { CalendarHeart, Check, X, CircleHelp } from 'lucide-react'
import './rsvp.css'

export type Questions = {lang:'de'|'en'; meal:boolean; maybe:boolean}
type Answer = 'confirmed'|'declined'|'pending'

async function post(route:string, body:object) {
  const response=await fetch('/api/rsvp-'+route,{
    method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
    headers:{'Content-Type':'application/json','X-Wishlist':'1'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(15000),
  })
  if(!response.ok) throw new Error(String(response.status))
  return response.json()
}

export function ReplyPage({token}:{token:string}) {
  const [questions,setQuestions]=useState<Questions>()
  const [error,setError]=useState('')
  useEffect(()=>{
    let live=true
    post('info',{token}).then(options=>{if(live) setQuestions(options)})
      .catch(e=>{if(live) setError(e.message==='410'?'closed':'offline')})
    return ()=>{live=false}
  },[token])
  const de=navigator.language.startsWith('de')
  return <main className="reply-page">
    <article>
      <div className="reply-brand"><CalendarHeart/> WishList</div>
      {questions ? <ReplyForm questions={questions} token={token}/> : error==='closed'
        ? <p role="alert">{de?'Dieser Link ist nicht mehr gültig. Bitte frag das Brautpaar nach einem neuen Link.':'This link is no longer active. Ask the couple for a new one.'}</p>
        : error ? <p role="alert">{de?'Bitte prüfe deine Verbindung und öffne die Einladung erneut.':'Check your connection and reopen the invitation.'}</p>
        : <p role="status">…</p>}
    </article>
  </main>
}

export function ReplyForm({questions,token}:{questions:Questions;token?:string}) {
  const [lang,setLang]=useState(questions.lang)
  const de=lang==='de'
  useEffect(()=>{
    if(token) document.documentElement.lang=lang
  },[lang,token])
  const [status,setStatus]=useState<Answer>()
  const [meal,setMeal]=useState('')
  const [state,setState]=useState<'ready'|'busy'|'sent'|'failed'|'closed'>('ready')
  const labels={confirmed:de?'Ja, ich komme':'Yes, I’ll be there',declined:de?'Nein, leider nicht':'No, I can’t come',pending:de?'Vielleicht':'Maybe'}
  if(state==='sent') return <div className="reply-confirm" role="status">
    <Check size={36}/><h2>{de?'Vielen Dank!':'Thank you!'}</h2>
    <p>{token ? de?'Deine Antwort ist angekommen.':'Your reply has been received.' : de?'Vorschau · Nichts wurde gesendet.':'Preview · Nothing was sent.'}</p>
  </div>
  async function submit(){
    if(!status || state==='busy') return
    setState('busy')
    try {
      if(token) await post('answer',{token,status,meal:questions.meal && status==='confirmed'?meal.trim():undefined})
      setState('sent')
    } catch(e){setState(e instanceof Error && e.message==='410'?'closed':'failed')}
  }
  return <form className="reply-form" lang={lang} onSubmit={e=>{e.preventDefault();void submit()}}>
    <button className="btn lang-choice" type="button" onClick={()=>setLang(de?'en':'de')}>{de?'English':'Deutsch'}</button>
    <h2>{de?'Bist du bei unserer Hochzeit dabei?':'Can you join us for our wedding?'}</h2>
    {(['confirmed','declined','pending'] as const).map(key=>{
      const Icon=key==='confirmed'?Check:key==='declined'?X:CircleHelp
      return key==='pending' && !questions.maybe ? null :
        <button key={key} type="button" aria-pressed={status===key} disabled={state==='busy'} onClick={()=>setStatus(key)}>
          <Icon aria-hidden/>{labels[key]}
        </button>
    })}
    {questions.meal && status==='confirmed' && <label className="field">
      {de?'Essenswünsche oder Allergien (optional)':'Food preferences or allergies (optional)'}
      <textarea maxLength={240} rows={3} value={meal} onChange={e=>setMeal(e.target.value)}/>
      <small>{de?'Für das Paar und sein Gästeteam sichtbar.':'Visible to the couple and their guest team.'}</small>
    </label>}
    {state==='failed' && <p role="alert">{de?'Versand nicht bestätigt. Bitte prüfe deine Verbindung.':'Reply unconfirmed. Please check your connection.'}</p>}
    {state==='closed' ? <p role="alert">{de?'Link nicht mehr gültig. Bitte frag das Paar.':'This link is no longer active. Please contact the couple.'}</p>
      : <button className="btn primary" disabled={!status || state==='busy'}>{state==='busy'?'…':de?'Antwort senden':'Send reply'}</button>}
  </form>
}
