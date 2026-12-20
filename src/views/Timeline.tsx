import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { useStore } from '../store'
import { fmtDate } from '../time'
import { TaskEditor, TaskForm } from './Tasks'
import Templates from './Templates'

export default function Timeline() {
  const { data, lang, t, userName, dispatch } = useStore()
  const de = lang === 'de'
  const date = data.settings.weddingDate
  const [editing, setEditing] = useState('')
  const [adding, setAdding] = useState('')
  const days = [
    { id: 'eve', title: de ? 'Vortag' : 'Day before', date: date && new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10) },
    { id: 'am-tag', title: de ? 'Hochzeitstag' : 'Wedding day', date },
  ] as const

  return <div className="view">
    <h2 className="view-title">{t('timeline')}</h2>
    <p className="view-sub">{de
      ? 'Aufgaben aus den beiden Tageskategorien und weitere Aufgaben mit passendem Datum. Änderungen erscheinen auch unter Aufgaben.'
      : 'Includes both day categories and other tasks due on these dates. Changes also appear in Tasks.'}</p>
    <div className="days">
      {days.map(day => {
        const items = data.tasks.filter(task => task.category === day.id ||
          (day.date && task.dueDate === day.date && !days.some(d => d.id === task.category)))
          .sort((a, b) => (a.time || '99').localeCompare(b.time || '99'))
        return <section className="card" key={day.id}>
          <div className="day-head">
            <span>{day.date && fmtDate(day.date, lang)}</span>
            <strong>{items.filter(i => i.status === 'done').length} / {items.length}</strong>
          </div>
          <h3>{day.title}</h3>
          <button className="btn primary" onClick={() => setAdding(day.id)}>+ {t('addTask')}</button>
          {adding === day.id && <TaskForm defaultCategory={day.id} onDone={() => setAdding('')} />}
          <Templates day={day.id} />
          {!items.length && <p className="view-sub">{t('noItems')}</p>}
          {items.map(item => editing === item.id
            ? <TaskEditor key={item.id} task={item} onClose={() => setEditing('')} />
            : <div className="moment" key={item.id}>
              <label>
                <input type="checkbox" checked={item.status === 'done'} onChange={e => dispatch({
                  type: 'setTaskStatus', id: item.id, user: userName ?? '?', status: e.target.checked ? 'done' : 'not-started',
                })} />
                <span><b>{item.time} {item.assignee}</b>{item.title}<small>{item.notes}</small></span>
              </label>
              <button className="btn sm" aria-label={t('edit') + ' · ' + item.title} onClick={() => setEditing(item.id)}><Pencil size={15} /></button>
            </div>)}
        </section>
      })}
    </div>
  </div>
}
