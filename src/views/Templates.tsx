import Ideas from './Ideas'
import { native } from '../native'
import { useState } from 'react'
import { categoriesFor, starterTasks } from '../seed'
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
  ...(native ? [['Blumen|Flowers','Autoschmuck|Car flowers','Tischdekoration|Table decorations','Saaldekoration|Hall decorations','Brautstrauß|Bridal bouquet','Ansteckblumen|Boutonnieres']] : []),
  ['Feier|Reception', 'Location|Venue hire', 'Catering|Catering', 'Hochzeitstorte|Wedding cake', 'Getränke|Drinks', 'Servicepersonal|Service staff'],
  ['Musik & Fotos|Music & photos', 'DJ|DJ', 'Fotograf & Kennenlern-Shooting|Photography & engagement shoot', 'Videografie|Videography', 'Liveband|Live band'],
  ['Details|Details', 'Blumen|Flowers', 'Dekoration|Decorations', 'Papeterie|Stationery', 'Eheringe|Wedding rings', 'Styling|Hair & makeup', 'Transport|Transport'],
]

const extraChapters=[
  {en:'Invitations',de:'Einladungen',tasks:[
    'Adressen sammeln|Collect mailing addresses','Einladungstext prüfen|Proofread the invitation','Rückmeldefrist festlegen|Set the RSVP deadline']},
  {en:'Transport',de:'Anreise',tasks:[
    'Shuttle buchen|Book a shuttle','Abholorte bestätigen|Confirm pickup points','Rückfahrt planen|Arrange rides home']},
  {en:'Honeymoon',de:'Flitterwochen',tasks:[
    'Reisepässe prüfen|Check passports','Unterkunft buchen|Book accommodation','Urlaub beantragen|Request time off']},
  {en:'Accommodation',de:'Unterkünfte',tasks:[
    'Zimmerkontingent reservieren|Reserve a block of rooms','Hotelinfos teilen|Share hotel details','Anreisezeiten bestätigen|Confirm check-in times']},
]

export function chapterSuggestions(lang:'en'|'de'){
  return extraChapters.map(c=>c[lang])
}

export function taskSuggestions(chapter:CategoryId, lang:'en'|'de') {
  const name=chapter.startsWith('custom:') ? chapter.slice(7).toLowerCase() : ''
  const extra=extraChapters.find(c=>[c.en,c.de].some(title=>title.toLowerCase()===name))
  const options=extra?.tasks ?? ideas[chapter as keyof typeof ideas] ?? []
  return options.map(pair=>pair.split('|')[lang==='de'?0:1])
}

interface TemplateProps {
  payments?: boolean
  chapter?: CategoryId | 'starter'
  day?: 'eve' | 'am-tag'
  onAdded?: () => void
}

export default function Templates(props:TemplateProps) {
  const {t}=useStore()
  if(!native) return <Options {...props}/>
  const title=props.payments ? 'Budget' : props.day ? t('timeline') : t('tasks')
  return <Ideas title={title}>{close=><Options {...props} onAdded={()=>{close();props.onAdded?.()}}/>}</Ideas>
}

function TaskCategories({value, choose}:{
  value: CategoryId | 'starter'
  choose: (value: CategoryId | 'starter') => void
}) {
  const {data,lang,t}=useStore()
  const catalog=categoriesFor(data.tasks,data.sections)
  return <label className="field">
    <span>{t('category')}</span>
    <select value={value} onChange={event=>choose(event.target.value as typeof value)}>
      <option value="starter">{lang==='de'?'Checkliste':'Starter checklist'}</option>
      {catalog.map(c=><option key={c.id} value={c.id}>{c[lang]}</option>)}
      {extraChapters.filter(extra=>!catalog.some(c=>[extra.en,extra.de].includes(c[lang])))
        .map(c=><option key={c.en} value={'custom:'+c[lang]}>{c[lang]}</option>)}
    </select>
  </label>
}

function Options({payments=false,day,chapter:initialChapter,onAdded}:TemplateProps) {
  const { data, userName, lang, dispatch, t } = useStore()
  const de = lang === 'de'
  const local = (pair: string) => pair.split('|')[de ? 0 : 1]
  const user = userName ?? '?'
  const [expense, setExpense] = useState('0')
  const [picked,setPicked] = useState(initialChapter)
  const chapter = native ? picked : initialChapter
  const group = chapter ?? day ?? expense
  const [selection, setSelection] = useState<{ lang: string; titles: string[] }>({ lang, titles: [] })
  const selected = selection.lang === lang ? selection.titles : []
  const setSelected = (titles: string[]) => setSelection({ lang, titles })
  const milestones = starterTasks(lang, user, data.settings.weddingDate)
  type Idea = { title: string; category?: CategoryId; dueDate?: string; id?: string }
  const options: Idea[] = payments
    ? expenses[Number(group)].slice(1).map(pair => ({ title: local(pair) }))
    : group === 'starter' ? milestones : [
      ...milestones.filter(m => m.category === group),
      ...taskSuggestions(group as CategoryId,lang).map(title => ({ title, category: group as CategoryId })),
    ]
  if(native && !options.length && chapter && chapter!=='starter') {
    for(const title of de?['Angebote vergleichen','Termin bestätigen','Details abstimmen']:['Compare quotes','Confirm the date','Review final details']) options.push({title,category:chapter})
  }
  const exists = (item: Idea) => payments
    ? data.payments.some(p => p.name === item.title && (!native || p.group === local(expenses[Number(group)][0])))
    : data.tasks.some(task => task.id === item.id || (task.category === item.category && task.title === item.title))
  const available = options.filter(item => !exists(item))
  const chosen = available.filter(item => selected.includes(item.title))

  function add() {
    for (const item of chosen) {
      const meta = { updatedAt: Date.now(), updatedBy: user }
      if (payments) dispatch({ type: 'addPayment', user, payment: {
        ...meta, id: uid('pay'), name: item.title, group:native ? local(expenses[Number(group)][0]) : undefined, currency: data.settings.currency, status: 'open',
      } })
      else dispatch({ type: 'addTask', user, task: {
        ...meta, id: item.id ?? uid('task'), category: item.category!, title: item.title,
        dueDate: item.dueDate, status: 'not-started',
      } })
    }
    setSelected([])
    onAdded?.()
  }

  return <details className="card ideas" open={!!native || !!chapter || (payments && !data.payments.length)}>
    <summary>{day || chapter ? (de ? 'Ideen' : 'Ideas') : (de ? 'Vorlagen entdecken' : 'Explore templates')}</summary>
    {native && chapter && <TaskCategories value={chapter} choose={id=>{setPicked(id);setSelected([])}}/>}
    {payments && <div className="choices">
      {expenses.map(([name], i) => ({ id: String(i), name: local(name) }))
        .map(c => <button key={c.id} className="chip" aria-pressed={group === c.id}
          onClick={() => { setExpense(c.id); setSelected([]) }}>{c.name}</button>)}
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
