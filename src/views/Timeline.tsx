import { useTaskSort } from './Sort'
import { useState } from 'react'
import { Pencil, Unlink } from 'lucide-react'
import { useStore } from '../store'
import type { Task } from '../types'
import { categoriesFor } from '../seed'
import { fmtDate } from '../time'
import { TaskEditor, TaskForm } from './Tasks'
import Templates from './Templates'

export default function Timeline() {
  const { data, lang, t, userName, dispatch } = useStore()
  const sort = useTaskSort(true)
  const de = lang === 'de'
  const date = data.settings.weddingDate
  const [editing, setEditing] = useState('')
  const [adding, setAdding] = useState('')
  const days = [
    { id: 'eve', title: de ? 'Vortag' : 'Day before', date: date && new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10) },
    { id: 'am-tag', title: de ? 'Hochzeitstag' : 'Wedding day', date },
  ] as const

  function dayFor(task: Task) {
    return task.timelineDay ?? days.find(day => day.id === task.category)?.id ??
      days.find(day => day.date && day.date === task.dueDate)?.id
  }
  function link(task: Task, timelineDay: Task['timelineDay']) {
    dispatch({ type: 'updateTask', user: userName ?? '?', task: { ...task, timelineDay } })
    setEditing('')
  }
  const chapters = categoriesFor(data.tasks,data.sections)
  return <div className="view">
    <h2 className="view-title">{t('timeline')}</h2>
    <p className="view-sub">{de
      ? 'Verknüpft bestehende Aufgaben oder plant neue. Änderungen werden unter Aufgaben übernommen. Beim Lösen der Verknüpfung bleibt die Aufgabe erhalten.'
      : 'Link a task or add a new one. Edits appear in Tasks, and unlinking keeps the original task.'}</p>
    {sort.control}
    <div className="days">
      {days.map(day => {
        const items = data.tasks.filter(task => dayFor(task) === day.id)
          .sort(sort.compare)
        return <section className="card" key={day.id}>
          <div className="day-head">
            <span>{day.date && fmtDate(day.date, lang)}</span>
            <strong>{items.filter(i => i.status === 'done').length} / {items.length}</strong>
          </div>
          <h3>{day.title}</h3>
          <button className="btn primary" onClick={() => setAdding(day.id)}>+ {t('addTask')}</button>
          <label className="field link-task">
            <span>{de ? 'Vorhandene Aufgabe verknüpfen' : 'Link existing task'}</span>
            <select value="" onChange={e => {
              const task = data.tasks.find(task => task.id === e.target.value)
              if (task) link(task, day.id)
            }}>
              <option value="" disabled>{de ? 'Aus Aufgaben wählen' : 'Choose from Tasks'}</option>
              {chapters.map(c => {
                const options = data.tasks.filter(task => task.category === c.id && dayFor(task) !== day.id)
                return !!options.length && <optgroup key={c.id} label={c[lang]}>
                  {options.map(task => {
                    const previous = days.find(d => d.id === dayFor(task))
                    return <option key={task.id} value={task.id}>{task.title}
                      {previous && (de ? ' · verschieben von ' : ' · move from ') + previous.title}
                    </option>
                  })}
                </optgroup>
              })}
            </select>
          </label>
          {adding === day.id && <TaskForm fixed defaultCategory={day.id} onDone={() => setAdding('')} />}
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
              <button className="btn sm" title={de ? 'Nur aus dem Ablauf entfernen' : 'Remove from timeline only'}
                aria-label={(de ? 'Verknüpfung lösen' : 'Unlink') + ' · ' + item.title}
                onClick={() => link(item, 'hidden')}><Unlink size={15}/></button>
            </div>)}
        </section>
      })}
    </div>
  </div>
}
