import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useStore } from '../store'
import { CATEGORIES } from '../seed'
import type { Task, CategoryId } from '../types'
import { fmtDate, isOverdue, timeAgo } from '../time'

export interface TaskFocus {
  category: CategoryId
  token: number
}

export default function Tasks({ focus }: { focus?: TaskFocus | null }) {
  const { data, t, lang, dispatch, userName } = useStore()
  const [filter, setFilter] = useState<CategoryId | 'all' | 'open' | 'done'>('all')
  const [onlyMine, setOnlyMine] = useState(false)
  const [query, setQuery] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState<Set<CategoryId>>(new Set())
  const [showTop, setShowTop] = useState(false)

  // Deep-link from the dashboard: open the target category and scroll to it.
  useEffect(() => {
    if (!focus) return
    setCollapsed((prev) => {
      if (!prev.has(focus.category)) return prev
      const next = new Set(prev)
      next.delete(focus.category)
      return next
    })
    const id = window.setTimeout(() => {
      document
        .getElementById(`cat-section-${focus.category}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 60)
    return () => window.clearTimeout(id)
  }, [focus])

  // Floating back-to-top button.
  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 480)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // When the user comes in with a fresh focus, reset filters so the section shows.
  useEffect(() => {
    if (focus) {
      setFilter('all')
      setOnlyMine(false)
      setQuery('')
    }
  }, [focus])

  const matches = (x: Task): boolean => {
    if (filter === 'open' && x.done) return false
    if (filter === 'done' && !x.done) return false
    if (filter !== 'all' && filter !== 'open' && filter !== 'done' && x.category !== filter) return false
    if (onlyMine && x.assignee !== userName) return false
    if (query) {
      const q = query.toLowerCase()
      if (!x.title.toLowerCase().includes(q) && !(x.assignee || '').toLowerCase().includes(q)) return false
    }
    return true
  }

  const sortByOpen = (a: Task, b: Task) => {
    if (a.done !== b.done) return a.done ? 1 : -1
    if (a.dueDate && b.dueDate) return a.dueDate < b.dueDate ? -1 : 1
    return 0
  }

  // Categories that have at least one visible task, or the deep-link target.
  const activeCategories = useMemo(
    () =>
      CATEGORIES.filter((c) => {
        if (focus?.category === c.id) return true
        return data.tasks.some((x) => x.category === c.id && matches(x))
      }),
    [data.tasks, filter, query, onlyMine, userName, focus],
  )

  // Any task that survives the current filters/search.
  const anyVisible = activeCategories.some((c) =>
    data.tasks.some((x) => x.category === c.id && matches(x)),
  )

  const myOpen = data.tasks.filter((x) => !x.done && x.assignee === userName).length
  const allCollapsed = activeCategories.every((c) => collapsed.has(c.id))

  function celebrate(task: Task) {
    if (!task.done) return
    const doneCount = data.tasks.filter((x) => x.done).length
    if (doneCount === data.tasks.length) {
      setToast('🎉 ' + (lang === 'de' ? 'Alles erledigt – wunderbar!' : 'Everything is done – wonderful!'))
    } else {
      setToast(`✓ ${task.title}`)
    }
    window.setTimeout(() => setToast(null), 1800)
  }

  function toggleCollapse(id: CategoryId) {
    setCollapsed((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  return (
    <div className="view">
      <div className="view-head">
        <h2 className="view-title">{t('tasks')}</h2>
        <button className="btn primary" onClick={() => setShowForm(true)}>
          + {t('addTask')}
        </button>
      </div>

      <div className="filter-bar">
        {activeCategories.length > 0 && (
          <div className="toolbar-actions">
            <button
              className="toggle-all"
              onClick={() =>
                setCollapsed(allCollapsed ? new Set() : new Set(activeCategories.map((c) => c.id)))
              }
            >
              {allCollapsed ? '⌄ ' + t('expandAll') : '⌃ ' + t('collapseAll')}
            </button>
          </div>
        )}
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

      {showForm && <TaskForm onDone={() => setShowForm(false)} />}

      {!anyVisible && <div className="card list"><div className="empty">{t('noItems')}</div></div>}

      {activeCategories.map((c) => {
        const allInCat = data.tasks.filter((x) => x.category === c.id)
        const visible = allInCat.filter(matches).sort(sortByOpen)
        if (visible.length === 0) return null
        const cd = allInCat.filter((x) => x.done).length
        const isCollapsed = collapsed.has(c.id)
        return (
          <div
            className={`cat-section ${isCollapsed ? 'collapsed' : ''}`}
            id={`cat-section-${c.id}`}
            style={{ ['--sec' as string]: c.color }}
            key={c.id}
          >
            <button
              className="cat-section-head"
              onClick={() => toggleCollapse(c.id)}
              aria-expanded={!isCollapsed}
            >
              <span className="cat-icon">{c.icon}</span>
              <span className="cat-name">{lang === 'de' ? c.de : c.en}</span>
              <span className="cat-count">
                {cd}/{allInCat.length}
              </span>
              <span className="cat-progress">
                <span className="cat-progress-fill" style={{ width: `${allInCat.length ? (cd / allInCat.length) * 100 : 0}%` }} />
              </span>
              <svg className="cat-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
            <div className="cat-section-body">
              <div className="card task-list" style={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0, margin: 0 }}>
                {visible.map((task) => (
                  <TaskRow key={task.id} task={task} onToggled={celebrate} />
                ))}
              </div>
            </div>
          </div>
        )
      })}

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

  function TaskRow({ task, onToggled }: { task: Task; onToggled: (task: Task) => void }) {
    const lastUser = task.updatedBy === userName ? t('you') : task.updatedBy
    const od = isOverdue(task.dueDate) && !task.done
    return (
      <div className={`task ${task.done ? 'is-done' : ''}`}>
        <button
          className={`check ${task.done ? 'checked' : ''}`}
          onClick={() => {
            dispatch({ type: 'toggleTask', id: task.id, user: userName ?? '?' })
            onToggled({ ...task, done: !task.done })
          }}
          aria-label={task.done ? t('markOpen') : t('markDone')}
        >
          {task.done ? '✓' : ''}
        </button>
        <div>
          <div className="task-top">
            {task.important && (
              <span className="flag" title={t('important')}>
                ★
              </span>
            )}
            <span className="task-title">{task.title}</span>
          </div>
          <div className="task-meta">
            {task.assignee && (
              <span className="assignee">👤 {task.assignee}</span>
            )}
            {task.dueDate && <span className={`due ${od ? 'overdue' : ''}`}>📅 {fmtDate(task.dueDate, lang)}</span>}
          </div>
          <div className="task-updated">
            {t('lastChanged')} {lastUser}
            {task.updatedAt ? ` · ${timeAgo(task.updatedAt, lang)}` : ''}
            {task.completedAt ? (
              <>
                {' · '}
                <b>{lang === 'de' ? 'erledigt' : 'done'}</b> {task.completedBy || ''} ·{' '}
                {timeAgo(task.completedAt, lang)}
              </>
            ) : null}
          </div>
        </div>
      </div>
    )
  }
}

function TaskForm({ onDone }: { onDone: () => void }) {
  const { t, dispatch, userName } = useStore()
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<CategoryId>('sonstiges')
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
        done: false,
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
        <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
      </label>
      <div className="field-row">
        <label className="field">
          <span>{t('category')}</span>
          <select value={category} onChange={(e) => setCategory(e.target.value as CategoryId)}>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.de}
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
          <input value={notes} onChange={(e) => setNotes(e.target.value)} />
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
