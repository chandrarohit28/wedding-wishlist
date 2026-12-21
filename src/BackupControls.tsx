import { native, reloadPlanner, sendNative } from './native'
import { buildSeedData } from './seed'
import { useRef, useState } from 'react'
import { useStore } from './store'
import { downloadPlan, parsePlan } from './persistence'

export function BackupControls() {
  const { lang, data, restore } = useStore()
  const en = lang === 'en'
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')

  async function importFile(file: File) {
    setError('')
    if (file.size > 20 * 1024 * 1024) {
      setError(en ? 'Select a file under 20 MB.' : 'Datei unter 20 MB auswählen.')
      return
    }
    try {
      const plan = parsePlan(await file.text())
      const summary = en
        ? `${plan.tasks.length} tasks, ${plan.guests.length} guests, ${plan.payments.length} payments, ${plan.vendors?.length ?? 0} vendors`
        : `${plan.tasks.length} Aufgaben, ${plan.guests.length} Gäste, ${plan.payments.length} Zahlungen, ${plan.vendors?.length ?? 0} Anbieter`
      const warning = en
        ? 'Replace the entire plan on this device and reload? Unsaved edits will be lost.'
        : 'Gesamten Plan auf diesem Gerät ersetzen und neu laden? Ungespeicherte Änderungen gehen verloren.'
      if (!window.confirm([plan.settings.coupleNames, summary, warning].filter(Boolean).join('\n'))) return
      const issue = restore(plan)
      if (!issue) reloadPlanner()
      else if (issue === 'conflict') setError(en ? 'Plan changed elsewhere. Reload first.' : 'Plan wurde geändert. Zuerst neu laden.')
      else setError(en ? 'Restore failed. Check available browser storage.' : 'Wiederherstellung fehlgeschlagen. Browserspeicher prüfen.')
    } catch {
      setError(en ? 'Invalid backup. Your plan is unchanged.' : 'Ungültige Sicherung. Dein Plan ist unverändert.')
    }
  }

  return <section className="backup-controls">
    <p>{native ? (en ? 'Saved on this device. Backups include private guest, vendor and payment details.' : 'Auf diesem Gerät gespeichert. Sicherungen enthalten private Gäste-, Anbieter- und Zahlungsdaten.') : en
      ? 'Saved in this browser only. Keep backups private. They include guest, vendor and payment details.'
      : 'Nur in diesem Browser gespeichert. Sicherungen enthalten Gäste-, Anbieter- und Zahlungsdaten. Bitte vertraulich aufbewahren.'}</p>
    <button className="btn sm" type="button" onClick={() => downloadPlan(JSON.stringify(data))}>
      {en ? 'Download backup' : 'Sicherung herunterladen'}
    </button>{' '}
    <button className="btn sm" type="button" onClick={() => input.current?.click()}>
      {en ? 'Restore backup' : 'Wiederherstellen'}
    </button>
    <button className="btn sm danger" type="button" onClick={() => {
      if (native) {
        const proceed = en ? 'Save a backup before clearing this plan?' : 'Vor dem Leeren eine Sicherung speichern?'
        if (!window.confirm(proceed)) return
        window.addEventListener('backup-returned', () => {
          if (!window.confirm(en ? 'Did you save your backup? Clear this plan now?' : 'Sicherung gespeichert? Plan jetzt leeren?')) return
          if (!restore(buildSeedData())) reloadPlanner()
          else setError(en ? 'Could not reset.' : 'Zurücksetzen fehlgeschlagen.')
        }, {once:true})
        sendNative({type:'share',format:'json',text:JSON.stringify(data),reset:true})
        return
      }
      const warning = en
        ? 'Replace the saved plan with an empty plan? A backup will download first. Only your profile and preferences will remain.'
        : 'Gespeicherten Plan leeren? Zuerst wird eine Sicherung heruntergeladen. Nur Profil und Einstellungen zur Anzeige bleiben erhalten.'
      if (!window.confirm(warning)) return
      downloadPlan(JSON.stringify(data))
      const issue = restore(buildSeedData())
      if (!issue) reloadPlanner()
      else setError(en ? 'Could not reset. Check storage and reload.' : 'Zurücksetzen fehlgeschlagen. Speicher prüfen und neu laden.')
    }}>{en ? 'Start fresh' : 'Neu anfangen'}</button>
    <input ref={input} type="file" hidden style={{ display: 'none' }} accept=".json,application/json"
      onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void importFile(file)
      }} />
    {error && <p role="alert">{error}</p>}
  </section>
}
