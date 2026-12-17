import { useState } from 'react'
import { uid } from '../seating'
import { useStore } from '../store'
import { categoriesFor } from '../seed'
import { taskPriority, type Priority } from '../planning'
import type { Category, CategoryId, Task, TaskStatus } from '../types'
import { TASK_STATUSES } from '../types'
import type { Lang } from '../i18n'

export const STATUS_LABEL = {
  'not-started': 'stNotStarted',
  'in-progress': 'stInProgress',
  'half-done': 'stHalfDone',
  done: 'stDone',
} as const

export function priorityLabels(lang: Lang) {
  return lang === 'de' ? { high: 'Hoch', medium: 'Mittel', low: 'Niedrig' }
    : { high: 'High', medium: 'Medium', low: 'Low' }
}

function newSection(name: string): Category {
  return { id: `section:${uid('section')}`, en: name, de: name, icon: '◆', color: '#37614b' }
}

function named(section: Category, name: string) {
  return [section.en, section.de].some(s => s.trim().toLowerCase() === name.trim().toLowerCase())
}

export function SectionManager({ categories, onDone }: {
  categories: Category[]
  onDone: (id?: CategoryId) => void
}) {
  const { data, lang, t, userName, dispatch } = useStore()
  const [selected, setSelected] = useState<CategoryId | 'new'>('new')
  const [name, setName] = useState('')
  const [destination, setDestination] = useState<CategoryId | ''>('')
  const de = lang === 'de'
  const user = userName ?? '?'
  const current = categories.find(c => c.id === selected)
  const others = categories.filter(c => c.id !== selected)
  const count = data.tasks.filter(x => x.category === selected).length
  const duplicate = others.some(c => named(c, name))
  const valid = !!name.trim() && !duplicate && (current || selected === 'new')

  function save() {
    if (!valid) return
    const section = current ? { ...current, de: name.trim(), en: name.trim() } : newSection(name.trim())
    const sections = current ? categories.map(c => c.id === selected ? section : c) : [...categories, section]
    dispatch({ type: 'setSections', sections, tasks: data.tasks, user })
    onDone(section.id)
  }

  function remove() {
    if (!current || (count && !others.some(c => c.id === destination))) return
    if (!window.confirm(t('reallyDelete') + ' · ' + current[lang])) return
    const tasks = data.tasks.map(x => x.category === selected && destination
      ? { ...x, category: destination, updatedAt: Date.now(), updatedBy: user } : x)
    dispatch({ type: 'setSections', sections: others, tasks, user })
    onDone(destination || undefined)
  }

  return <form className="card form" onSubmit={e => { e.preventDefault(); save() }}>
    <div className="field-row">
      <label className="field">
        <span>{de ? 'Bereich' : 'Section'}</span>
        <select value={selected} onChange={e => {
          const id = e.target.value as typeof selected
          setSelected(id)
          setName(categories.find(c => c.id === id)?.[lang] ?? '')
          setDestination('')
        }}>
          <option value="new">{de ? '+ Neuer Bereich' : '+ New section'}</option>
          {categories.map(c => <option key={c.id} value={c.id}>{c[lang]}</option>)}
        </select>
      </label>
      <label className="field">
        <span>{de ? 'Name des Bereichs' : 'Section name'}</span>
        <input required maxLength={40} value={name} onChange={e => setName(e.target.value)} />
      </label>
    </div>
    {duplicate && <p role="alert">{de ? 'Name bereits vergeben.' : 'This name is already in use.'}</p>}
    {count > 0 && (others.length ? <label className="field">
      <span>{de ? 'Beim Löschen Aufgaben verschieben nach' : 'On deletion, move tasks to'} ({count})</span>
      <select value={destination} onChange={e => setDestination(e.target.value as CategoryId)}>
        <option value="">—</option>
        {others.map(c => <option key={c.id} value={c.id}>{c[lang]}</option>)}
      </select>
    </label> : <p>{de ? 'Erstelle zuerst einen Zielbereich.' : 'Create a destination section before deleting this one.'}</p>)}
    <div className="form-actions">
      {current && <button className="btn danger" type="button" disabled={!!count && !destination} onClick={remove}>{t('delete')}</button>}
      <button className="btn" type="button" onClick={() => onDone()}>{t('cancel')}</button>
      <button className="btn primary" disabled={!valid || current?.[lang] === name.trim()}>{current ? t('save') : t('add')}</button>
    </div>
  </form>
}

export function TaskForm({ task, defaultCategory, onDone }: {
  task?: Task
  defaultCategory?: CategoryId
  onDone: (task?: Task) => void
}) {
  const { data, lang, t, access, members, userName, dispatch } = useStore()
  const full = access.admin || access.tasks === 'edit'
  const categories = categoriesFor(data.tasks, data.sections)
  const [title, setTitle] = useState(task?.title ?? '')
  const [choice, setChoice] = useState<CategoryId | 'new'>(task?.category ?? defaultCategory ??
    categories.find(c => c.id === 'sonstiges')?.id ?? categories[0]?.id ?? 'new')
  const [name, setName] = useState('')
  const [assignee, setAssignee] = useState(task?.assignee ?? '')
  const [assigneeId, setAssigneeId] = useState(task?.assigneeId ?? '')
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? 'not-started')
  const [notes, setNotes] = useState(task?.notes ?? '')
  const [dueDate, setDueDate] = useState(task?.dueDate ?? '')
  const [priority, setPriority] = useState<Priority>(task ? taskPriority(task) : 'medium')
  const [important, setImportant] = useState(task?.important ?? false)
  const [version] = useState(task?.updatedAt)
  const stale = version !== task?.updatedAt
  const current = categories.find(c => c.id === choice)
  const de = lang === 'de'
  const label = de ? 'Neue Kategorie' : 'New category'
  const priorities = priorityLabels(lang)
  const user = userName ?? '?'
  const member = members.find(m => m.id === assigneeId)
  const duplicate = choice === 'new' && categories.find(c => named(c, name))
  const valid = !stale && (full ? title.trim() && (current || (choice === 'new' && name.trim())) : !!task)

  function save() {
    if (!valid) return
    const changes = { status, notes: notes.trim() || undefined }
    if (!full) {
      if (task) dispatch({ type: 'updateTask', user, task: { ...task, ...changes } })
      onDone()
      return
    }
    const section = current || duplicate || newSection(name.trim())
    const now = Date.now()
    const result: Task = {
      ...task, ...changes, id: task?.id ?? uid('task'), title: title.trim(), category: section.id,
      assignee: member?.name || assignee.trim() || undefined, assigneeId: assigneeId || undefined,
      priority, important, dueDate: dueDate || undefined, updatedAt: now, updatedBy: user,
      completedBy: status === 'done' ? task?.completedBy ?? user : undefined,
      completedAt: status === 'done' ? task?.completedAt ?? now : undefined,
    }
    if (!current && !duplicate) {
      const tasks = task ? data.tasks.map(x => x.id === task.id ? result : x) : [...data.tasks, result]
      dispatch({ type: 'setSections', sections: [...categories, section], tasks, user })
    } else {
      dispatch({ type: task ? 'updateTask' : 'addTask', task: result, user })
    }
    onDone(result)
  }

  return <form className={task ? 'task-editor' : 'card form'} onSubmit={e => { e.preventDefault(); save() }}>
    <h3 className="form-title">{task ? t('editTask') : t('addTask')}</h3>
    {full && <>
      <label className="field">
        <span>{t('title')}</span>
        <input required autoFocus value={title} onChange={e => setTitle(e.target.value)} />
      </label>
      <div className="field-row">
        <div className="field">
          <label className="field">
            <span>{de ? 'Bereich' : 'Section'}</span>
            <select value={choice} onChange={e => setChoice(e.target.value as typeof choice)}>
              {categories.map(c => <option key={c.id} value={c.id}>{c.icon} {c[lang]}</option>)}
              <option value="new">+ {label}</option>
            </select>
          </label>
          {choice === 'new' && <input required maxLength={40} aria-label={label} placeholder={label}
            value={name} onChange={e => setName(e.target.value)} />}
          {duplicate && <small>{de ? 'Bestehender Bereich' : 'Existing section'} · {duplicate[lang]}</small>}
        </div>
        <div className="field">
          {(members.length > 0 || assigneeId) && <label className="field">
            <span>{de ? 'Teammitglied' : 'Team member'}</span>
            <select value={assigneeId} onChange={e => { setAssigneeId(e.target.value); setAssignee('') }}>
              <option value="">{de ? 'Keine Zuordnung / Name' : 'Unassigned / enter name'}</option>
              {assigneeId && !member && <option value={assigneeId}>{assignee}</option>}
              {members.map(m => <option key={m.id} value={m.id} disabled={m.access?.tasks === 'none' || (!!m.expires && m.expires <= Date.now())}>
                {m.name}{members.some(other => other.id !== m.id && other.name === m.name) ? ' · ' + m.id.slice(0,6) : ''}
              </option>)}
            </select>
          </label>}
          {!assigneeId && <label className="field">
            <span>{t('assignee')}</span>
            <input list="task-assignees" value={assignee} onChange={e => setAssignee(e.target.value)} />
          </label>}
        </div>
      </div>
      <div className="field-row">
        <label className="field">
          <span>{t('dueDate')}</span>
          <input type="date" min="0001-01-01" max="9999-12-31" value={dueDate} onChange={e => setDueDate(e.target.value)} />
        </label>
        <label className="field">
          <span>{de ? 'Priorität' : 'Priority'}</span>
          <select value={priority} onChange={e => setPriority(e.target.value as Priority)}>
            {(Object.keys(priorities) as Priority[]).map(key => <option key={key} value={key}>{priorities[key]}</option>)}
          </select>
        </label>
      </div>
      <label><input type="checkbox" checked={important} onChange={e => setImportant(e.target.checked)} /> {t('important')}</label>
    </>}
    {task && <label className="field">
      <span>{t('status')}</span>
      <select value={status} onChange={e => setStatus(e.target.value as TaskStatus)}>
        {TASK_STATUSES.map((s) => <option key={s} value={s}>
          {t(STATUS_LABEL[s])}
        </option>)}
      </select>
    </label>}
    <label className="field">
      <span>{t('notes')}</span>
      <textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} />
    </label>
    {stale && <div role="alert" className="plan-warning">
      {de ? 'Aufgabe wurde geändert. Bitte erneut öffnen.' : 'Task changed. Reopen to edit the latest version.'}
    </div>}
    <div className="form-actions">
      {task && full && <button type="button" className="btn danger" disabled={stale} onClick={() => {
        if (window.confirm(t('reallyDelete') + ' · ' + task.title)) {
          dispatch({ type: 'deleteTask', user, id: task.id })
          onDone()
        }
      }}>{t('delete')}</button>}
      <button type="button" className="btn" onClick={() => onDone()}>{t('cancel')}</button>
      <button className="btn primary" disabled={!valid}>{task ? t('save') : t('add')}</button>
    </div>
  </form>
}
