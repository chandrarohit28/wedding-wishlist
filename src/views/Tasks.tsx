import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { isAssigned, sortedTasks, taskPriority, type TaskSort } from '../planning'
import './planning.css'
import { SectionManager, TaskForm, priorityLabels, STATUS_LABEL } from './TaskForms'
import { useStore } from '../store'
import { categoriesFor } from '../seed'
import type { Task, TaskStatus, CategoryId } from '../types'
import { TASK_STATUSES, STATUS_PROGRESS } from '../types'
import { fmtDate, isOverdue } from '../time'

export interface TaskFocus {
  category: CategoryId
  token: number
}

type Filter = 'all' | 'open' | 'done' | 'overdue' | 'important' | 'unassigned'

export default function Tasks({ focus }: { focus?: TaskFocus | null }) {
  const { data: plan, t, lang, dispatch, userName, access, memberId } = useStore()
  const full = access.admin || access.tasks === 'edit'
  const assigned = !access.admin && access.tasks.startsWith('assigned-')
  const tasks = useMemo(() => assigned ? plan.tasks.filter(x => isAssigned(x, memberId, null)) : plan.tasks,
    [assigned, plan.tasks, memberId])
  const categories = useMemo(() => categoriesFor(tasks, plan.sections)
    .filter(c => !assigned || tasks.some(x => x.category === c.id)), [tasks, plan.sections, assigned])
  const [managing, setManaging] = useState(false)
  const [sorts, setSorts] = useState<Partial<Record<CategoryId | 'all', TaskSort>>>({})
  const [cat, setCat] = useState<CategoryId | 'all'>('all')
  const [filter, setFilter] = useState<Filter>('all')
  const [onlyMine, setOnlyMine] = useState(false)
  const [query, setQuery] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [showTop, setShowTop] = useState(false)

  useEffect(() => {
    if (cat !== 'all' && !categories.some(c => c.id === cat)) setCat('all')
  }, [cat, categories])

  // Deep-link from the dashboard: open the matching category tab at the top.
  useEffect(() => {
    if (!focus) return
    setCat(focus.category)
    setFilter('all')
    setOnlyMine(false)
    setQuery('')
    setEditingId(null)
    window.scrollTo({ top: 0 })
  }, [focus])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 1800)
    return () => window.clearTimeout(timer)
  }, [toast])

  // Floating back-to-top button.
  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 480)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const matches = (x: Task): boolean => {
    if (cat !== 'all' && x.category !== cat) return false
    if (filter === 'open' && x.status === 'done') return false
    if (filter === 'done' && x.status !== 'done') return false
    if (filter === 'overdue' && (x.status === 'done' || !isOverdue(x.dueDate))) return false
    if (filter === 'important' && !x.important) return false
    if (filter === 'unassigned' && (x.assignee || x.assigneeId)) return false
    if (onlyMine && !isAssigned(x, memberId, userName)) return false
    if (query) {
      const q = query.trim().toLowerCase()
      if (
        !x.title.toLowerCase().includes(q) &&
        !(x.assignee || '').toLowerCase().includes(q) &&
        !(x.notes || '').toLowerCase().includes(q)
      )
        return false
    }
    return true
  }

  if (access.tasks === 'none' && !access.admin) return null
  const de = lang === 'de'
  const labels: Record<TaskSort, string> = {
    original: de ? 'Reihenfolge der Eingabe' : 'Order added',
    deadline: t('dueDate'), priority: de ? 'Priorität' : 'Priority',
    title: t('title'), assignee: t('assignee'), status: t('status'),
  }
  const rows = sortedTasks(tasks.filter(matches), sorts[cat] ?? 'original', lang)

  const setTaskStatus = (task: Task, status: TaskStatus) => {
    if (task.status === status) return
    dispatch({ type: 'setTaskStatus', id: task.id, status, user: userName ?? '?' })
    if (status === 'done') {
      const all = tasks.length
      const doneCount = tasks.filter((x) => x.status === 'done').length + 1
      if (doneCount === all) {
        setToast('🎉 ' + (lang === 'de' ? 'Alles erledigt – wunderbar!' : 'Everything is done – wonderful!'))
      } else {
        setToast(`✓ ${task.title}`)
      }

    }
  }

  // Weighted overall progress: half-done counts half, in-progress a quarter.
  const total = tasks.length
  const doneCount = tasks.filter((x) => x.status === 'done').length
  const pct = total ? Math.round((tasks.reduce((s, x) => s + STATUS_PROGRESS[x.status], 0) / total) * 100) : 0
  const names = new Set([userName, ...tasks.map(task => task.assignee)])
  const filters: Record<Filter, string> = {
    all: t('all'), open: t('open'), overdue: t('overdueTasks'), important: t('important'),
    unassigned: t('unassigned'), done: t('done'),
  }
  function reset() {
    setCat('all')
    setQuery('')
    setFilter('all')
    setOnlyMine(false)
  }
  const showCatCol = cat === 'all'

  return (
    <div className="view">
      <div className="view-head">
        <h2 className="view-title">{t('tasks')}</h2>
        {full && <div className="task-tools">
          <button className="btn" aria-expanded={managing} onClick={() => {
            setShowForm(false)
            setEditingId(null)
            setManaging(!managing)
          }}>{de ? 'Bereiche verwalten' : 'Manage sections'}</button>
          <button className="btn primary" onClick={() => {
            setManaging(false)
            setEditingId(null)
            setShowForm(!showForm)
          }}>{showForm ? t('cancel') : '+ ' + t('addTask')}</button>
        </div>}
      </div>

      {full && managing && <SectionManager categories={categories}
        onDone={id => { setManaging(false); reset(); setCat(id ?? 'all') }} />}

      <datalist id="task-assignees">
        {Array.from(names).map(name => name && <option key={name} value={name} />)}
      </datalist>

      <div className="filter-bar">
        <input
          className="search"
          type="search"
          aria-label={t('search')}
          placeholder={t('search')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="chips">
          {(Object.keys(filters) as Filter[]).map(key => (
            <Chip key={key} active={filter === key} onClick={() => setFilter(key)}>{filters[key]}</Chip>
          ))}
          {!assigned && userName && <Chip className="mine-chip" active={onlyMine} onClick={() => setOnlyMine(!onlyMine)}>
            {t('mine')}
          </Chip>}
        </div>
      </div>


      <div className="cat-tabs" role="group" aria-label={t('category')}>
        <button
          className={`cat-tab all ${cat === 'all' ? 'active' : ''}`}
          onClick={() => { setCat('all'); setEditingId(null) }}
          aria-pressed={cat === 'all'}
        >
          <span className="ct-icon">✦</span>
          <span className="ct-name">{t('all')}</span>
          <span className="ct-count">{doneCount}/{total}</span>
        </button>
        {categories.map((c) => {
          const cs = tasks.filter((x) => x.category === c.id)
          const cd = cs.filter((x) => x.status === 'done').length
          return (
            <button
              key={c.id}
              className={`cat-tab ${cat === c.id ? 'active' : ''}`}
              style={{ ['--sec' as string]: c.color }}
              onClick={() => { setCat(c.id); setEditingId(null) }}
              aria-pressed={cat === c.id}
            >
              <span className="ct-icon">{c.icon}</span>
              <span className="ct-name">{lang === 'de' ? c.de : c.en}</span>
              <span className="ct-count">
                {cd}/{cs.length}
              </span>
            </button>
          )
        })}
      </div>

      <div className="task-progress">
        <div className="task-progress-head">
          <span>
            {doneCount} {t('of')} {total} {t('done')}
          </span>
          <b>{pct}%</b>
        </div>
        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="task-sort">
        {de ? 'Sortieren nach' : 'Sort by'}
        <select className="task-status-sort" aria-label={de ? 'Sortieren nach' : 'Sort by'} value={sorts[cat] ?? 'original'}
          onChange={e => setSorts({ ...sorts, [cat]: e.target.value as TaskSort })}>
          {(Object.keys(labels) as TaskSort[]).map(key => <option key={key} value={key}>{labels[key]}</option>)}
        </select>
      </div>

      {full && showForm && (
        <TaskForm
          onDone={saved => {
            setShowForm(false)
            if (saved) {
              reset()
              setCat(saved.category)
              setToast('✓ ' + saved.title)
            }
          }}
          defaultCategory={cat === 'all' ? undefined : cat}
        />
      )}

      {rows.length === 0 ? (
        <div className="card list">
          <div className="empty">
            {t('noItems')} {total > 0 && <button type="button" className="btn" onClick={reset}>{t('all')}</button>}
          </div>
        </div>
      ) : (
        <div className="card task-table-card">
          <div className="task-table-wrap">
            <table className="task-table">
              <thead>
                <tr>
                  <th className="col-status">{t('status')}</th>
                  {showCatCol && <th className="col-cat">{t('category')}</th>}
                  <th className="col-title">{t('tasks')}</th>
                  <th className="col-due">{t('dueDate')}</th>
                  <th className="col-actions">
                    <span className="sr-only">{t('actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((task) => {
                  const od = task.status !== 'done' && isOverdue(task.dueDate)
                  const cat = categories.find((c) => c.id === task.category)
                  return (
                    <RowPair
                      key={task.id}
                      task={task}
                      od={od}
                      catIcon={cat?.icon}
                      catName={cat ? (lang === 'de' ? cat.de : cat.en) : task.category}
                      showCatCol={showCatCol}
                      cols={showCatCol ? 5 : 4}
                      editing={editingId === task.id}
                      onOpenEdit={() => { setShowForm(false); setManaging(false); setEditingId(task.id) }}
                      onCloseEdit={() => setEditingId(null)}
                      onStatus={(s) => setTaskStatus(task, s)}
                    />
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}

      <button
        className={`back-top ${showTop ? 'show' : ''}`}
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        aria-label={t('backToTop')}
        title={t('backToTop')}
      >
        ↑
      </button>
    </div>
  )
}

/* One task row, plus its inline editor row when open. */
function RowPair({
  task,
  od,
  catIcon,
  catName,
  showCatCol,
  cols,
  editing,
  onOpenEdit,
  onCloseEdit,
  onStatus,
}: {
  task: Task
  od: boolean
  catIcon?: string
  catName?: string
  showCatCol: boolean
  cols: number
  editing: boolean
  onOpenEdit: () => void
  onCloseEdit: () => void
  onStatus: (s: TaskStatus) => void
}) {
  const { t, lang, access, memberId, members } = useStore()
  const editable = access.admin || access.tasks === 'edit' ||
    (access.tasks === 'assigned-edit' && isAssigned(task, memberId, null))
  const editingTask = editable && editing ? task : null
  const priority = taskPriority(task)
  const assignee = members.find(m => m.id === task.assigneeId)?.name ?? task.assignee
  return (
    <>
      <tr className={`task-row ${task.status === 'done' ? 'is-done' : ''}`}>
        <td className="cell-status">
          <select className="task-status" aria-label={t('status') + ' · ' + task.title}
            value={task.status} disabled={editing || !editable} onChange={e => onStatus(e.target.value as TaskStatus)}>
            {TASK_STATUSES.map(s => <option key={s} value={s}>{t(STATUS_LABEL[s])}</option>)}
          </select>
        </td>
        {showCatCol && (
          <td className="cell-cat">
            <span className="cat-chip">
              {catIcon} {catName}
            </span>
          </td>
        )}
        <td className="cell-title">
          <div className="t-row1">
            {task.important && (
              <span className="flag" title={t('important')}>
                ★
              </span>
            )}
            <span className="task-title">{task.title}</span>
          </div>
          <div className="t-meta">
            <span className={'task-priority ' + priority}>
              {priorityLabels(lang)[priority]}
            </span>
            {assignee && <span className="assignee">{assignee}</span>}
          </div>
          {task.notes && <div className="task-note">{task.notes}</div>}
        </td>
        <td className="cell-due">
          {task.dueDate ? (
            <span className={`due ${od ? 'overdue' : ''}`}>📅 {fmtDate(task.dueDate, lang)}</span>
          ) : (
            <span className="no-due">–</span>
          )}
        </td>
        <td className="cell-actions">
          {editable && <button
            className="row-btn"
            title={t('edit')}
            aria-label={t('edit') + ' · ' + task.title}
            onClick={editing ? onCloseEdit : onOpenEdit}
          >
            ✏️
          </button>}
        </td>
      </tr>
      {editingTask && (
        <tr className="edit-row">
          <td colSpan={cols}>
            <TaskForm task={editingTask} onDone={onCloseEdit} />
          </td>
        </tr>
      )}
    </>
  )
}

function Chip({ active, onClick, children, className = '' }: {
  active: boolean
  onClick: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <button aria-pressed={active} className={'chip ' + className + (active ? ' active' : '')} onClick={onClick}>
      {children}
    </button>
  )
}
