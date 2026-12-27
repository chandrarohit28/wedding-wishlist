import Spaces, { WeddingRoleField } from './Spaces'
import { demo } from './demo'
import { native, reloadPlanner } from './native'
import { useState } from 'react'
import { Copy, UserPlus } from 'lucide-react'
import { useStore } from './store'
import { defaultAccess, roles, helperLimit, type Access } from './access'
import { ApiError, request } from './workspace'
import { downloadPlan } from './persistence'

const invite = location.hash.startsWith('#join=') ? location.hash.slice(6) : ''
export const joining = !!invite

function message(e: unknown, de: boolean) {
  const status = e instanceof ApiError ? e.status : 0
  switch (status) {
    case 401: return de ? 'Zugangsdaten prüfen.' : 'Check your username and password.'
    case 409: return de ? 'Benutzername vergeben oder Plan geändert. Bitte prüfen.' : 'Username taken or plan changed. Check and try again.'
    case 410: return de ? 'Einladung abgelaufen oder bereits genutzt.' : 'This invitation has expired or was already used.'
    case 413: return de ? 'Plan ist zu groß.' : 'This plan is too large to share.'
    case 422: return de?'Alle fünf Plätze sind belegt.':'All five places are taken.'
    case 429: return de ? 'Zu viele Versuche. Bitte eine Minute warten.' : 'Too many attempts. Wait a minute.'
    case 400: return de ? 'Eingaben und Tischkapazitäten prüfen.' : 'Check your details and table capacities.'
    default: return de ? 'Server nicht verfügbar. Verbindung prüfen.' : 'Workspace server unavailable. Check your connection.'
  }
}

export function Credentials({ mode }: { mode: 'create' | 'join' | 'login' }) {
  const { data, userName, lang } = useStore()
  const [error, setError] = useState('')
  const [useInvite, setUseInvite] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const de = lang === 'de'
  if (useInvite) mode = 'join'
  const title = mode === 'login' ? (de ? 'Anmelden' : 'Sign in') : mode === 'join'
    ? (de ? 'Einladung annehmen' : 'Join wedding') : (de ? 'Plan teilen' : 'Create shared workspace')
  return <form className="credentials" onSubmit={async e => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setWaiting(true)
    setError('')
    try {
      let token = invite
      if (useInvite) {
        const link = new URL(String(form.get('invite')))
        if (link.origin !== new URL(document.baseURI).origin || !link.hash.startsWith('#join=')) {
          setError(de ? 'Einladungslink prüfen.' : 'Check the invitation link.')
          setWaiting(false)
          return
        }
        token = link.hash.slice(6)
      }
      await request(mode, {
        login: form.get('login'), password: form.get('password'),
        ...(mode === 'create' ? { data, name: userName, role:form.get('role') } : mode === 'join' ? { token } : {}),
      })
      if (!native) history.replaceState(null, '', '/')
      reloadPlanner()
    } catch (e) { setError(message(e, de)); setWaiting(false) }
  }}>
    <h2>{title}</h2>
    {native && (mode === 'login' || useInvite) && <button type="button" className="btn" onClick={()=>setUseInvite(!useInvite)}>
      {useInvite ? (de?'Anmelden':'Sign in') : (de?'Mit Einladung beitreten':'Join with an invitation')}
    </button>}
    {useInvite && <label className="field">{de?'Einladungslink':'Invitation link'}<input type="url" name="invite" required /></label>}
    {mode === 'create' && <p>{de
      ? 'Du wirst Admin. Der aktuelle Plan inklusive Gästedaten und Verlauf wird auf diesen Server kopiert. Die lokale Kopie bleibt separat in diesem Browser.'
      : 'You’ll be the admin. This uploads your plan, including guests and history, to this server. Your local copy remains separate in this browser.'}</p>}
    {mode === 'create' && <WeddingRoleField/>}
    {mode === 'join' && <p>{de?'Wähle einen Zugang für diese Hochzeit.':'Choose a new login for this wedding.'}</p>}
    {mode === 'create' && <p>{de ? 'Sichere dein Passwort, es gibt noch keine Wiederherstellung. Geplante Personen müssen separat eingeladen werden.' : 'Keep your password safe. Recovery is unavailable. Invite planned members separately.'}</p>}
    <label className="field"><span>{de ? 'Benutzername' : 'Username'}</span>
      <input name="login" autoComplete="username" required pattern="[a-zA-Z0-9._\-]{3,48}" placeholder="alex_28" />
      <small>{de ? '3–48 Zeichen' : '3–48 characters'} · A–Z, 0–9, . _ -</small>
    </label>
    <label className="field"><span>{de ? 'Passwort' : 'Password'}</span>
      <input type="password" name="password" required minLength={12} maxLength={128}
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
      <small>{de ? 'Mindestens 12 Zeichen' : 'At least 12 characters'}</small>
    </label>
    {error && <p role="alert">{error}</p>}
    <button className="btn primary" disabled={waiting}>{waiting ? '…' : title}</button>
    {mode === 'join' && !native && <a className="btn" href="/">{de ? 'Abbrechen' : 'Cancel'}</a>}
  </form>
}

function Rights({ value, change }: { value: Access; change: (rights: Access) => void }) {
  const { lang, t } = useStore()
  const de = lang === 'de'
  const options = { none: de ? 'Ausgeblendet' : 'Hidden', read: de ? 'Lesen' : 'View', edit: de ? 'Bearbeiten' : 'Edit' }
  return <>
    <div className="access-presets">
      <button type="button" className="btn sm" onClick={()=>change({...defaultAccess,tasks:'assigned-edit'})}>{de?'Nur eigene Aufgaben':'Assigned tasks only'}</button>
      <button type="button" className="btn sm" onClick={()=>change({...defaultAccess,tasks:'edit',vendors:'edit'})}>{de?'Aufgaben & Anbieter':'Tasks & vendors'}</button>
    </div>
    <div className="rights">
    {(['tasks','payments','vendors','guests','seating'] as const).map(key =>
      <label className="field" key={key}><span>{key==='payments'?'Budget':t(key)}</span>
        <select value={value[key]} onChange={event => {
          const next = { ...value, [key]: event.target.value }
          if (key === 'payments') next.budget=next.payments!=='none'
          if (key === 'guests' && next.guests === 'none') next.seating = 'none'
          if (key === 'seating' && next.seating !== 'none' && next.guests === 'none') next.guests = 'read'
          change(next)
        }}>
          {Object.entries(options).map(([v,label]) => <option value={v} key={v}>{label}</option>)}
          {key === 'tasks' && <>
            <option value="assigned-read">{de ? 'Nur eigene lesen' : 'View assigned only'}</option>
            <option value="assigned-edit">{de ? 'Nur eigene bearbeiten' : 'Update assigned only'}</option>
          </>}
        </select>
      </label>)}
    {value.budget!==(value.payments!=='none') && <label><input type="checkbox" checked={value.budget} onChange={e => change({...value, budget:e.target.checked})} />
      {de ? 'Gesamtbudget anzeigen' : 'Show total budget'}</label>}
    <small>{de ? 'Eigene Aufgaben erlauben nur Status und Notizen. Der Sitzplan benötigt Lesezugriff auf Gäste. Zahlungen zeigen Einzelbeträge. Anbieterzugriff umfasst Kontakte und Vertragslinks.' :
      'Assigned updates cover status and notes only. Seating requires guest access. Payments show costs and totals. Vendor access includes contacts and contract links.'}</small>
  </div></>
}

export default function WorkspacePanel() {
  const { members, access, memberId, manage, busy, lang, data, t } = useStore()
  const de = lang === 'de'
  const [editing, setEditing] = useState('')
  const [rights, setRights] = useState(defaultAccess)
  const [error, setError] = useState('')
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const [working, setWorking] = useState(false)
  const disabled = busy || working
  const person = members.find(m => m.id === editing)
  const local=!memberId && !demo
  const count=members.filter(m=>m.id!==memberId && (!m.expires || m.expires>Date.now())).length
  const add = local ? (de?'Person hinzufügen':'Add person') : de ? 'Person einladen' : 'Invite someone'
  async function submit(route: string, args: object) {
    setError('')
    setWorking(true)
    try {
      const token = await manage(route, args)
      setLink(token ? new URL(document.baseURI).origin + '/#join=' + token : '')
      setCopied(false)
      setEditing('')
    } catch (e) { setError(message(e,de)) }
    finally { setWorking(false) }
  }

  if (!memberId && !local) return <>
    <Credentials mode="create" />
    <details><summary>{de ? 'Bestehender Zugang' : 'Already have a login?'}</summary><Credentials mode="login" /></details>
  </>
  return <section className="workspace">
    {!editing && <Spaces/>}
    {local && <p>{de?'Nur auf diesem Gerät. Lege Rollen und Rechte fest. Es werden keine Einladungen verschickt.':'On this device only. Plan roles and access here. No invitations are sent.'}</p>}
    {local && !editing && (!native || native.online) && <details open={!native}><summary>{de?'Plan teilen oder anmelden':'Share this plan or sign in'}</summary>
      <Credentials mode="create"/><details><summary>{de?'Bestehender Zugang':'Already have a login?'}</summary><Credentials mode="login"/></details>
    </details>}
    <h3>{de?'Team & Rechte':'Team & access'}</h3>
    {access.admin ? <>
      {!local && <p>{de ? 'Nur du siehst Aktivitäten und verwaltest Zugänge. Weise Aufgaben über das Feld Teammitglied zu.' : 'Only you can see activity and manage access. Assign tasks using the Team member field.'}</p>}
      {!editing && <>
        {members.map(m => <div key={m.id} className="person">
          <div><b>{m.name}{members.some(other => other.id !== m.id && other.name === m.name) ? ' · ' + m.id.slice(0,6) : ''}</b>
            <small>{m.role && roles[m.role][de?0:1]+' · '}{local ? (de?'Geplant':'Planned') : m.id === memberId ? 'Admin' : m.expires ? m.expires <= Date.now() ? (de ? 'Abgelaufen' : 'Expired') :
              (de ? 'Eingeladen' : 'Invited') : (de ? 'Mitglied' : 'Member')}</small>
          </div>
          {m.id !== memberId && m.access && <button className="btn sm" onClick={() => {
            setEditing(m.id); setRights(m.access!); setLink(''); setError('')
          }}>{de ? 'Rechte' : 'Permissions'}</button>}
        </div>)}
        {link && <div className="invite-link">
          <p>{de ? 'Link jetzt kopieren. Einmal verwendbar, 7 Tage gültig. Nur privat teilen.' : 'Copy now. This single-use link expires in 7 days. Share it privately.'}</p>
          <input aria-label={de ? 'Einladungslink' : 'Invitation link'} readOnly value={link} onFocus={e => e.target.select()} />
          <button className="btn sm" onClick={async () => {
            try { await navigator.clipboard.writeText(link); setCopied(true) }
            catch { setError(de ? 'Link manuell kopieren.' : 'Select and copy the link manually.') }
          }}><Copy size={14} /> {copied ? '✓' : de ? 'Kopieren' : 'Copy'}</button>
        </div>}
        <p>{count} / {helperLimit} {de?'Plätze belegt':'places taken'}</p>
        <button className="btn primary" disabled={disabled || count>=helperLimit} onClick={() => {
          setEditing('new'); setRights({...defaultAccess,tasks:'assigned-edit'}); setError(''); setLink('')
        }}><UserPlus size={16}/> {add}</button>
      </>}
      {editing && <form onSubmit={e => {
        e.preventDefault()
        const role=new FormData(e.currentTarget).get('role')
        if (person) void submit('rights', { id: person.id, access: rights, role })
        else if (editing === 'new') void submit('invite', { name: new FormData(e.currentTarget).get('name'), access: rights, role })
      }}>
        {person ? <h3>{person.name}</h3> : <label className="field"><span>{de ? 'Name der Person' : 'Invitee name'}</span>
          <input name="name" required maxLength={30} pattern=".*\S.*" />
        </label>}
        <WeddingRoleField initial={person?.role ?? 'friend'}/>
        <Rights value={rights} change={setRights} />
        <div className="form-actions">
          {person && <button type="button" className="btn danger" disabled={disabled} onClick={() => {
            if (confirm(de ? 'Zugriff sofort entfernen und Aufgaben freigeben?' : 'Revoke access immediately and unassign their tasks?')) void submit('remove', {id:person.id})
          }}>{de ? 'Entfernen' : 'Revoke'}</button>}
          <button type="button" className="btn" onClick={() => setEditing('')}>{t('cancel')}</button>
          <button className="btn primary" disabled={disabled}>{person || local ? t('save') : de ? 'Link erstellen' : 'Create link'}</button>
        </div>
      </form>}
    </> : <>
      <p>{de ? 'Die Rechte für diesen Plan werden vom Admin festgelegt.' : 'The admin manages your access to this plan.'}</p>
      <fieldset disabled><Rights value={access} change={() => {}} /></fieldset>
    </>}
    {error && <p role="alert">{error}</p>}
    {!editing && !local && <div className="workspace-footer">
      {access.admin && <button className="btn sm" onClick={() => downloadPlan(JSON.stringify(data))}>
        {de ? 'Sicherung herunterladen' : 'Download backup'}
      </button>}
      <button className="btn sm" disabled={disabled} onClick={async () => {
        try { await request('logout', {}); reloadPlanner() }
        catch (e) { setError(message(e,de)) }
      }}>{de ? 'Abmelden' : 'Sign out'}</button>
    </div>}
  </section>
}
