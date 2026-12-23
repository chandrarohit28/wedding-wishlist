import { CircleUserRound, ChevronRight } from 'lucide-react'
import { useStore } from './store'
import { demo } from './demo'

export default function Profile({settings}:{settings:()=>void}) {
  const {userName,memberId,lang,access,t}=useStore()
  const de=lang==='de'
  return <section className="app-profile">
    <h2>{de?'Profil & Richtlinien':'Profile & policies'}</h2>
    <div><CircleUserRound size={32}/><strong>{userName}</strong></div>
    <p>{demo ? de?'Testplan':'Demo wedding' : memberId ? de?'Geteilter Plan':'Shared workspace' : de?'Lokaler Plan':'Local plan'}</p>
    {(!demo || access.admin) && <button className="btn" onClick={settings}>{access.admin?t('settings'):'Team'}<ChevronRight size={17}/></button>}
    <details><summary>{de?'Datenschutz & Speicherung':'Privacy & storage'}</summary>
      <p>{de?'Lokale Pläne werden im App-Speicher auf diesem Gerät gesichert. Änderungen am Testplan gehen beim Neustart verloren. Geteilte Pläne werden mit dem eingerichteten Server synchronisiert.':'Local plans are stored on this device. Demo edits disappear on restart. Shared plans sync with the configured workspace server.'}</p>
      <p>{de?'Sicherungen können Gästedaten, Notizen und Kosten enthalten. Bewahre sie geschützt auf.':'Backups can contain guest details, notes and costs. Store them securely.'}</p>
    </details>
    <details><summary>{de?'Richtlinien für die Zusammenarbeit':'Sharing guidelines'}</summary>
      <p>{de?'Teile Einladungen nur mit den vorgesehenen Personen. Prüfe vor dem Teilen die Zugriffsrechte im Team und speichere nur benötigte Gästedaten.':'Send invitations only to the intended people. Review team permissions before sharing and record only the guest details you need.'}</p>
    </details>
    <details><summary>{de?'Über WishList':'About WishList'}</summary>
      <p>{de?'Hochzeitsplaner für Aufgaben, Budget, Gäste und den Hochzeitstag. Unter Alle kannst du deine drei Favoriten einstellen.':'A wedding planner for tasks, budget, guests and your wedding day. Choose three shortcuts under All.'}</p>
    </details>
  </section>
}
