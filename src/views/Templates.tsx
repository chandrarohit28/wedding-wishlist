import { useState } from 'react'
import { CATEGORIES, starterTasks } from '../seed'
import { uid } from '../seating'
import { useStore } from '../store'
import type { CategoryId } from '../types'

const ideas = {
  organisieren: ['Playlist erstellen|Create a playlist', 'Plan B für Regen vorbereiten|Make a rain plan', 'QR-Code für den Foto-Upload erstellen|Create a photo upload QR code', 'Unterkünfte für Gäste reservieren|Reserve guest accommodation'],
  kuchen: ['Kaffeebar einrichten|Set up a coffee bar', 'Fingerfood auswählen|Choose finger food', 'Mitternachtssnack planen|Plan a midnight snack', 'Alkoholfreie Getränke auswählen|Choose alcohol-free drinks'],
  basteln: ['Tischnummern gestalten|Make table numbers', 'Namenskarten drucken|Print place cards', 'Willkommensschild gestalten|Make a welcome sign', 'Gastgeschenke basteln|Craft wedding favours', 'Getränkekarten drucken|Print drinks menus'],
  kaufen: ['Ringbox kaufen|Buy a ring box', 'Gästebuch und Stifte besorgen|Buy a guest book and pens', 'Eis und Cocktailzutaten kaufen|Buy ice and cocktail supplies'],
  deko: ['Brautstrauß bestellen|Order the bouquet', 'Traubogen gestalten|Decorate the ceremony arch', 'Vasen sammeln|Collect vases', 'Tischgestecke planen|Plan centrepieces'],
  'kurz-davor': ['Sitzplan drucken|Print the seating chart', 'Rede üben|Rehearse speeches'],
  mitbringen: ['Notfallkörbchen packen|Pack an emergency kit', 'Tortenmesser mitnehmen|Bring a cake knife', 'Ladegeräte einpacken|Pack chargers'],
  eve: ['Tischdecken bügeln|Press tablecloths', 'Gläser waschen|Wash the glasses', 'Kleidung bereitlegen|Lay out outfits', 'Abholzeiten bestätigen|Confirm pickup times'],
  'am-tag': ['Frühstücken|Have breakfast', 'Ringe übergeben|Hand over the rings', 'Brautstrauß abholen|Pick up the bouquet', 'Gruppenfotos koordinieren|Gather everyone for photos', 'Geschenke sicher verstauen|Collect the gifts'],
  sonstiges: ['Tanzkurs buchen|Book dance lessons', 'Dankeskarten schreiben|Write thank-you cards'],
}

const expenses = [
  ['Feier|Reception', 'Location|Venue hire', 'Catering|Catering', 'Hochzeitstorte|Wedding cake', 'Getränke|Drinks', 'Servicepersonal|Service staff'],
  ['Musik & Fotos|Music & photos', 'DJ|DJ', 'Fotograf & Kennenlern-Shooting|Photography & engagement shoot', 'Videografie|Videography', 'Liveband|Live band'],
  ['Details|Details', 'Blumen|Flowers', 'Dekoration|Decorations', 'Papeterie|Stationery', 'Eheringe|Wedding rings', 'Styling|Hair & makeup', 'Transport|Transport'],
]

export default function Templates({ payments = false, day, onAdded }: {
  payments?: boolean
  day?: 'eve' | 'am-tag'
  onAdded?: () => void
}) {
  const { data, userName, lang, dispatch, t } = useStore()
  const de = lang === 'de'
  const local = (pair: string) => pair.split('|')[de ? 0 : 1]
  const user = userName ?? '?'
  const [group, setGroup] = useState<string>(day ?? (payments ? '0' : 'organisieren'))
  const [selection, setSelection] = useState<{ lang: string; titles: string[] }>({ lang, titles: [] })
  const selected = selection.lang === lang ? selection.titles : []
  const setSelected = (titles: string[]) => setSelection({ lang, titles })
  const milestones = starterTasks(lang, user, data.settings.weddingDate)
  type Idea = { title: string; category?: CategoryId; dueDate?: string; id?: string }
  const options: Idea[] = payments
    ? expenses[Number(group)].slice(1).map(pair => ({ title: local(pair) }))
    : group === 'starter' ? milestones : [
      ...milestones.filter(m => m.category === group),
      ...ideas[group as keyof typeof ideas].map(pair => ({ title: local(pair), category: group as CategoryId })),
    ]
  const exists = (item: Idea) => payments
    ? data.payments.some(p => p.name === item.title)
    : data.tasks.some(task => task.id === item.id || (task.category === item.category && task.title === item.title))
  const available = options.filter(item => !exists(item))
  const chosen = available.filter(item => selected.includes(item.title))

  function add() {
    for (const item of chosen) {
      const meta = { updatedAt: Date.now(), updatedBy: user }
      if (payments) dispatch({ type: 'addPayment', user, payment: {
        ...meta, id: uid('pay'), name: item.title, currency: data.settings.currency, status: 'open',
      } })
      else dispatch({ type: 'addTask', user, task: {
        ...meta, id: item.id ?? uid('task'), category: item.category!, title: item.title,
        dueDate: item.dueDate, status: 'not-started',
      } })
    }
    setSelected([])
    onAdded?.()
  }

  return <details className="card ideas" open={day ? false : !(payments ? data.payments : data.tasks).length}>
    <summary>{day ? (de ? 'Ideen' : 'Ideas') : (de ? 'Vorlagen entdecken' : 'Explore templates')}</summary>
    {!day && <div className="choices">
      {(payments ? expenses.map(([name], i) => ({ id: String(i), name: local(name) }))
        : [...CATEGORIES.map(c => ({ id: String(c.id), name: c[lang] })),
          { id: 'starter', name: de ? 'Checkliste (16)' : 'Starter checklist (16)' }])
        .map(c => <button key={c.id} className="chip" aria-pressed={group === c.id}
          onClick={() => { setGroup(c.id); setSelected([]) }}>{c.name}</button>)}
    </div>}
    <div className="idea-list">
      {options.map(item => <label key={item.title}>
        <input type="checkbox" disabled={exists(item)} checked={exists(item) || selected.includes(item.title)}
          onChange={e => setSelected(e.target.checked ? [...selected, item.title] : selected.filter(x => x !== item.title))} />
        {item.title}{item.dueDate && ' · ' + item.dueDate}
      </label>)}
    </div>
    <div className="choices">
      <button className="btn sm" disabled={!available.length} onClick={() => setSelected(available.map(x => x.title))}>
        {de ? 'Alle auswählen' : 'Select all'}
      </button>
      <button className="btn sm primary" disabled={!chosen.length} onClick={add}>{t('add')} ({chosen.length})</button>
    </div>
  </details>
}
