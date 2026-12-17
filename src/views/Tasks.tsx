import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useStore } from '../store'
import { CATEGORIES } from '../seed'
import type { Task, TaskStatus, CategoryId } from '../types'
import { TASK_STATUSES, STATUS_PROGRESS } from '../types'
import { fmtDate, isOverdue, timeAgo } from '../time'

export interface TaskFocus {
  category: CategoryId
  token: number
}

const STATUS_LABEL: Record<TaskStatus, 'stNotStarted' | 'stInProgress' | 'stHalfDone' | 'stDone'> = {
  'not-started': 'stNotStarted',
  'in-progress': 'stInProgress',
  'half-done': 'stHalfDone',
  done: 'stDone',
}

const STATUS_RANK: Record<TaskStatus, number> = {
  'not-started': 0,
  'in-progress': 1,
  'half-done': 2,
  done: 3,
}

export default function Tasks({ focus }: { focus?: TaskFocus | null }) {
  const { data, t, lang, dispatch, userName } = useStore()
  const [cat, setCat] = useState<CategoryId | 'all'>('all')
  const [filter, setFilter] = useState<'all' | 'open' | 'done'>('all')
  const [onlyMine, setOnlyMine] = useState(false)
  const [query, setQuery] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [showTop, setShowTop] = useState(false)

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
    if (onlyMine && x.assignee !== userName) return false
    if (query) {
      const q = query.toLowerCase()
      if (
        !x.title.toLowerCase().includes(q) &&
        !(x.assignee || '').toLowerCase().includes(q) &&
        !(x.notes || '').toLowerCase().includes(q)
      )
        return false
    }
    return true
  }

  const rows = useMemo(
    () =>
      data.tasks
        .filter(matches)
        .sort((a, b) => {
          if (a.status !== b.status) return STATUS_RANK[a.status] - STATUS_RANK[b.status]
          if (a.dueDate && b.dueDate) return a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0
          if (a.dueDate) return -1
          if (b.dueDate) return 1
          return 0
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.tasks, cat, filter, onlyMine, query, userName],
  )

  const setTaskStatus = (task: Task, status: TaskStatus) => {
    if (task.status === status) return
    dispatch({ type: 'setTaskStatus', id: task.id, status, user: userName ?? '?' })
    if (status === 'done') {
      const all = data.tasks.length
      const doneCount = data.tasks.filter((x) => x.status === 'done').length + 1
      if (doneCount === all) {
        setToast('🎉 ' + (lang === 'de' ? 'Alles erledigt – wunderbar!' : 'Everything is done – wonderful!'))
      } else {
        setToast(`✓ ${task.title}`)
      }
      window.setTimeout(() => setToast(null), 1800)
    }
  }

  // Weighted overall progress: half-done counts half, in-progress a quarter.
  const total = data.tasks.length
  const doneCount = data.tasks.filter((x) => x.status === 'done').length
  const pct = total ? Math.round((data.tasks.reduce((s, x) => s + STATUS_PROGRESS[x.status], 0) / total) * 100) : 0
  const myOpen = data.tasks.filter((x) => x.status !== 'done' && x.assignee === userName).length
  const showCatCol = cat === 'all'

  return (
    <div className="view">
      <div className="view-head">
        <h2 className="view-title">{t('tasks')}</h2>
        <button className="btn primary" onClick={() => setShowForm((v) => !v)}>
          {showForm ? '✕' : '+'} {t('addTask')}
        </button>
      </div>

      <p className="view-sub task-tip">💡 {t('taskTip')}</p>

      <div className="filter-bar">
        <input
          className="search"
          placeholder={`🔍 ${t('search')}`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="chips">
          <Chip active={filter === 'all' && !onlyMine} onClick={() => { setFilter('all'); setOnlyMine(false) }}>
            {t('all')}
          </Chip>
          <Chip active={filter === 'open' && !onlyMine} onClick={() => { setFilter('open'); setOnlyMine(false) }}>
            {t('open')}
          </Chip>
          <Chip active={filter === 'done' && !onlyMine} onClick={() => { setFilter('done'); setOnlyMine(false) }}>
            {t('done')}
          </Chip>
          <Chip
            className="mine-chip"
            active={onlyMine}
            onClick={() => { setOnlyMine(!onlyMine); setFilter('all') }}
          >
            💗 {t('mine')}
            {myOpen > 0 ? ` (${myOpen})` : ''}
          </Chip>
        </div>
      </div>

      {/* Categories fixed on top: sticky tab strip, one tab per category */}
      <div className="cat-tabs" role="tablist" aria-label={t('category')}>
        <button
          role="tab"
          className={`cat-tab all ${cat === 'all' ? 'active' : ''}`}
          onClick={() => setCat('all')}
          aria-selected={cat === 'all'}
        >
          <span className="ct-icon">✦</span>
          <span className="ct-name">{t('all')}</span>
          <span className="ct-count">{doneCount}/{total}</span>
        </button>
        {CATEGORIES.map((c) => {
          const cs = data.tasks.filter((x) => x.category === c.id)
          const cd = cs.filter((x) => x.status === 'done').length
          return (
            <button
              key={c.id}
              role="tab"
              className={`cat-tab ${cat === c.id ? 'active' : ''}`}
              style={{ ['--sec' as string]: c.color }}
              onClick={() => setCat(c.id)}
              aria-selected={cat === c.id}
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

      {showForm && (
        <TaskForm
          onDone={() => setShowForm(false)}
          defaultCategory={cat === 'all' ? undefined : cat}
        />
      )}

      {rows.length === 0 ? (
        <div className="card list">
          <div className="empty">{t('noItems')}</div>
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
                  const cat = CATEGORIES.find((c) => c.id === task.category)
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
                      onOpenEdit={() => setEditingId(task.id)}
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

      {toast && <div className="toast">{toast}</div>}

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
  const { t, lang, userName } = useStore()
  const lastUser = task.updatedBy === userName ? t('you') : task.updatedBy
  const editingTask = editing ? task : null
  return (
    <>
      <tr className={`task-row ${task.status === 'done' ? 'is-done' : ''}`}>
        <td className="cell-status">
          <StatusPicker status={task.status} onPick={onStatus} />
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
            {task.assignee && <span className="assignee">👤 {task.assignee}</span>}
            {task.notes && <span className="notes-preview" title={task.notes}>📝 {task.notes}</span>}
            {task.updatedAt ? (
              <span className="updated">
                {t('lastChanged')} {lastUser} · {timeAgo(task.updatedAt, lang)}
              </span>
            ) : null}
          </div>
        </td>
        <td className="cell-due">
          {task.dueDate ? (
            <span className={`due ${od ? 'overdue' : ''}`}>📅 {fmtDate(task.dueDate, lang)}</span>
          ) : (
            <span className="no-due">–</span>
          )}
        </td>
        <td className="cell-actions">
          <button
            className="row-btn"
            title={t('edit')}
            aria-label={t('edit')}
            onClick={editing ? onCloseEdit : onOpenEdit}
          >
            ✏️
          </button>
        </td>
      </tr>
      {editingTask && (
        <tr className="edit-row">
          <td colSpan={cols}>
            <TaskEditor task={editingTask} onClose={onCloseEdit} />
          </td>
        </tr>
      )}
    </>
  )
}

/* The four little progress circles: tap the one you mean, done gets the ✓. */
function StatusPicker({ status, onPick }: { status: TaskStatus; onPick: (s: TaskStatus) => void }) {
  const { t } = useStore()
  return (
    <div className="status-cell">
      <div className="status-picker" role="radiogroup" aria-label={t('status')}>
        {TASK_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={status === s}
            title={t(STATUS_LABEL[s])}
            className={`step s-${s} ${status === s ? 'active' : ''}`}
            onClick={() => onPick(s)}
          >
            {s === 'done' && <span className="step-check">✓</span>}
          </button>
        ))}
      </div>
      <span className={`status-label sl-${status}`}>{t(STATUS_LABEL[status])}</span>
    </div>
  )
}

/* Inline editor – one expanded row under the task it edits. */
function TaskEditor({ task, onClose }: { task: Task; onClose: () => void }) {
  const { t, lang, dispatch, userName } = useStore()
  const [title, setTitle] = useState(task.title)
  const [category, setCategory] = useState<CategoryId>(task.category)
  const [assignee, setAssignee] = useState(task.assignee ?? '')
  const [dueDate, setDueDate] = useState(task.dueDate ?? '')
  const [status, setStatus] = useState<TaskStatus>(task.status)
  const [notes, setNotes] = useState(task.notes ?? '')
  const [important, setImportant] = useState(task.important ?? false)
  const [delConfirm, setDelConfirm] = useState(false)

  function save() {
    if (!title.trim()) return
    const now = Date.now()
    dispatch({
      type: 'updateTask',
      user: userName ?? '?',
      task: {
        ...task,
        title: title.trim(),
        category,
        assignee: assignee.trim() || undefined,
        dueDate: dueDate || undefined,
        status,
        notes: notes.trim() || undefined,
        important: important || undefined,
        completedAt: status === 'done' ? (task.completedAt ?? now) : undefined,
        completedBy: status === 'done' ? (task.completedBy ?? (userName ?? '?')) : undefined,
      },
    })
    onClose()
  }

  function del() {
    if (!delConfirm) {
      setDelConfirm(true)
      return
    }
    dispatch({ type: 'deleteTask', id: task.id, user: userName ?? '?' })
    onClose()
  }

  return (
    <div className="task-editor">
      <div className="te-title">
        ✏️ {t('editTask')}
      </div>
      <label className="field">
        <span>{t('title')}</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className="field-row">
        <label className="field">
          <span>{t('category')}</span>
          <select value={category} onChange={(e) => setCategory(e.target.value as CategoryId)}>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {lang === 'de' ? c.de : c.en}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('assignee')}</span>
          <input value={assignee} onChange={(e) => setAssignee(e.target.value)} placeholder={t('unassigned')} />
        </label>
      </div>
      <div className="field-row">
        <label className="field">
          <span>{t('dueDate')}</span>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
        <label className="field">
          <span>{t('status')}</span>
          <select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(STATUS_LABEL[s])}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        <span>{t('notes')}</span>
        <input value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <button
        type="button"
        className={`te-important ${important ? 'on' : ''}`}
        onClick={() => setImportant(!important)}
      >
        ★ {t('important')}
      </button>
      <div className="form-actions te-actions">
        <button className="btn danger" onClick={del}>
          {delConfirm ? `🗑 ${t('confirmDelete')}` : `🗑 ${t('delete')}`}
        </button>
        <span className="te-spacer" />
        <button className="btn" onClick={onClose}>
          {t('cancel')}
        </button>
        <button className="btn primary" onClick={save} disabled={!title.trim()}>
          {t('save')}
        </button>
      </div>
      {delConfirm && <div className="te-hint">⚠️ {t('reallyDelete')}</div>}
    </div>
  )
}

function TaskForm({ onDone, defaultCategory }: { onDone: () => void; defaultCategory?: CategoryId }) {
  const { t, lang, dispatch, userName } = useStore()
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<CategoryId>(defaultCategory ?? 'sonstiges')
  const [assignee, setAssignee] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [notes, setNotes] = useState('')

  function save() {
    if (!title.trim()) return
    const id = `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    dispatch({
      type: 'addTask',
      user: userName ?? '?',
      task: {
        id,
        title: title.trim(),
        category,
        assignee: assignee.trim() || undefined,
        dueDate: dueDate || undefined,
        notes: notes.trim() || undefined,
        status: 'not-started',
        updatedAt: Date.now(),
        updatedBy: userName ?? '?',
      },
    })
    onDone()
  }

  return (
    <div className="card form">
      <h3 className="form-title">+ {t('addTask')}</h3>
      <label className="field">
        <span>{t('title')}</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') save()
          }}
        />
      </label>
      <div className="field-row">
        <label className="field">
          <span>{t('category')}</span>
          <select value={category} onChange={(e) => setCategory(e.target.value as CategoryId)}>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {lang === 'de' ? c.de : c.en}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('assignee')}</span>
          <input value={assignee} onChange={(e) => setAssignee(e.target.value)} />
        </label>
      </div>
      <div className="field-row">
        <label className="field">
          <span>{t('dueDate')}</span>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
        <label className="field">
          <span>{t('notes')}</span>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save()
            }}
          />
        </label>
      </div>
      <div className="form-actions">
        <button className="btn" onClick={onDone}>
          {t('cancel')}
        </button>
        <button className="btn primary" onClick={save} disabled={!title.trim()}>
          {t('add')}
        </button>
      </div>
    </div>
  )
}

function Chip({
  active,
  onClick,
  children,
  className,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <button className={`chip ${className ?? ''} ${active ? 'active' : ''}`} onClick={onClick}>
      {children}
    </button>
  )
}
