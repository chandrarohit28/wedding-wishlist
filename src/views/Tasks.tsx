import { native } from '../native'
import BulkDelete from './BulkDelete'
import Templates, { chapterSuggestions, taskSuggestions } from './Templates'
import { Pencil, User, Calendar, Notebook, BookOpen, ChevronRight, Plus } from 'lucide-react'
import { uid } from '../seating'
import { useEffect, useLayoutEffect, useMemo, useState, useRef } from 'react'
import { useTaskSort } from './Sort'
import './planning.css'
import { useStore } from '../store'
import { categoriesFor } from '../seed'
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

type Filter = 'all' | 'open' | 'done' | 'overdue' | 'important' | 'unassigned' | 'mine'

export default function Tasks({ focus }: { focus?: TaskFocus | null }) {
  const { data, t, lang, dispatch, userName } = useStore()
  const categories = useMemo(() => {
    const catalog = categoriesFor(data.tasks,data.sections)
    if (!native) return catalog
    const used = new Set(data.tasks.map(task => task.category))
    return catalog.filter(category => used.has(category.id))
  }, [data.tasks,data.sections])
  const [cat, setCat] = useState<CategoryId | 'all'>('all')
  const [filter, setFilter] = useState<Filter>('all')
  const [toolsOpen, setToolsOpen] = useState(!native)
  const [query, setQuery] = useState('')
  const [chooser, setChooser] = useState(!native && data.tasks.length === 0)
  const [custom, setCustom] = useState('')
  const ideas=useRef<HTMLDialogElement>(null)
  const bar=useRef<HTMLDivElement>(null)
  const [starter, setStarter] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const de = lang === 'de'
  const marker=useRef<HTMLSpanElement>(null)
  useLayoutEffect(()=>{
    const rail=bar.current
    const active=rail?.querySelector<HTMLElement>('[aria-pressed=true]')
    const indicator=marker.current
    if(!native || !active || !indicator || !rail) return
    const place=()=>{
      indicator.style.width=active.offsetWidth+'px'
      indicator.style.height=active.offsetHeight+'px'
      indicator.style.transform='translate3d('+active.offsetLeft+'px,'+active.offsetTop+'px,0)'
    }
    place()
    const observer=new ResizeObserver(place)
    observer.observe(rail)
    observer.observe(active)
    return ()=>observer.disconnect()
  },[cat,chooser,showForm,lang,categories])
  const [direction,setDirection]=useState(1)
  function openChapter(id: CategoryId | 'all') {
    const index=(key:string)=>categories.findIndex(c=>c.id===key)
    setDirection(index(id)<index(cat)?-1:1)
    reset()
    setCat(id)
    setShowForm(false)
    setChooser(false)
    setCustom('')
    setStarter(false)
    setEditingId(null)
  }
  const [editingId, setEditingId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [showTop, setShowTop] = useState(false)

  useEffect(() => {
    if (!showForm && cat !== 'all' && !categories.some(c => c.id === cat)) setCat('all')
  }, [cat, categories, showForm])

  // Open the chapter requested from the dashboard.
  useEffect(() => {
    if (!focus) return
    setChooser(false)
    setCat(focus.category)
    setFilter('all')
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
    if (filter === 'unassigned' && x.assignee) return false
    if (filter==='mine' && x.assignee?.trim().toLowerCase() !== userName?.trim().toLowerCase()) return false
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

  const sort = useTaskSort()
  const rows = data.tasks.filter(matches).sort((a,b)=>
    (native && sort.key==='due' ? Number(a.status==='done')-Number(b.status==='done') : 0) || sort.compare(a,b))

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

    }
  }

  // Weighted overall progress: half-done counts half, in-progress a quarter.
  const total = data.tasks.length
  const chapterTasks=data.tasks.filter(x=>cat==='all' || x.category===cat)
  const doneCount=chapterTasks.filter(x=>x.status==='done').length
  const pct=chapterTasks.length ? Math.round(chapterTasks.reduce((s,x)=>s+STATUS_PROGRESS[x.status],0)*100/chapterTasks.length) : 0
  const chapter=categories.find(c=>c.id===cat)?.[lang] ?? cat.slice(7)
  const hasIdeas=cat!=='all' && taskSuggestions(cat,lang).length>0
  const choosing=chooser || (!native && !total && cat==='all')
  useEffect(()=>{
    const rail=bar.current
    const button=rail?.querySelector<HTMLElement>('[aria-pressed=true]')
    if(!rail || !button || rail.scrollWidth<=rail.clientWidth) return
    const diff=button.getBoundingClientRect().left-rail.getBoundingClientRect().left
    if(diff<0 || diff+button.offsetWidth>rail.clientWidth) rail.scrollLeft+=diff-(rail.clientWidth-button.offsetWidth)/2
  },[cat,choosing,showForm])
  const names = new Set([userName, ...data.tasks.map(task => task.assignee)])
  const filters: Record<Filter, string> = {
    all: t('all'), mine:t('mine'), open: t('open'), overdue: t('overdueTasks'), important: t('important'),
    unassigned: t('unassigned'), done: t('done'),
  }
  function reset() {
    setCat('all')
    setQuery('')
    setFilter('all')
  }
  const showCatCol = cat === 'all'

  const swipe=useRef<React.Touch | null>(null)
  return (
    <div className={native?"view task-screen":"view"} onTouchStart={e=>{
      const point=e.touches[0]
      swipe.current=native && !choosing && !showForm && !editingId && e.touches.length===1 &&
        point.clientX>28 && !(e.target as Element).closest('input,button,select,dialog,textarea,.chapter-bar') ? point : null
    }} onTouchEnd={e=>{
      const start=swipe.current
      swipe.current=null
      if(!start) return
      const dx=e.changedTouches[0].clientX-start.clientX
      const dy=e.changedTouches[0].clientY-start.clientY
      if(Math.abs(dx)<65 || Math.abs(dy)*1.8>Math.abs(dx)) return
      const ids:('all'|CategoryId)[]=['all',...categories.map(c=>c.id)]
      const next=ids[ids.indexOf(cat)+(dx<0?1:-1)]
      if(next){
        openChapter(next)
        if(window.scrollY>100) window.scrollTo({top:Math.max(0,(bar.current?.getBoundingClientRect().bottom ?? 0)+window.scrollY-68),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
      }
    }}>
      <div className="view-head task-heading">
        <h2 className="view-title">{!native && !choosing && cat!=='all' ? chapter : t('tasks')}</h2>
        {!choosing && (native || cat!=='all') && !showForm &&
          <button className="btn primary" onClick={()=>{setEditingId(null);setShowForm(true)}}>{native?<><Plus size={17}/>{de?'Aufgabe':'Task'}</>:'+ '+t('addTask')}</button>}
        {native && !showForm && <Templates key={cat} chapter={cat==='all'?'starter':cat} onAdded={()=>openChapter('all')}/>}
        <div className="task-tools">
          {(native ? choosing : !!total || cat!=='all') && <button className="btn" onClick={()=>{
            setChooser(!chooser)
            setShowForm(false)
            setEditingId(null)
          }}>{choosing ? (de?'Zurück':'Back') : native ? (de?'Bereiche':'Sections') : (de?'Kapitel wählen':'Choose a chapter')}</button>}
          {!native && !choosing && cat!=='all' && !showForm && <>
            {hasIdeas && <button className="btn" onClick={()=>ideas.current?.showModal()}>
              {de?'Ideen':'Ideas'}
            </button>}
          </>}
        </div>
      </div>
      {!choosing && !showForm && (!native || total>0) && <div ref={bar} className="chapter-bar" role="group" aria-label={t('category')}>
        {native && <span className="section-marker" ref={marker} aria-hidden/>}
        {(native || !!total) && <button aria-pressed={cat==='all'} onClick={()=>openChapter('all')}>
          {de?'Alle Aufgaben':'All tasks'}<ChapterCount tasks={data.tasks}/>
        </button>}
        {categories.map(c=><button key={c.id} aria-pressed={cat===c.id} onClick={()=>openChapter(c.id)}>
          <span>{c[lang]}</span><ChapterCount tasks={data.tasks.filter(task=>task.category===c.id)} />
        </button>)}
      </div>}
      {choosing ? <section className="chapters">
        <h3><BookOpen size={22} /> {de ? 'Wählt ein Kapitel' : 'Choose a chapter'}</h3>
        <p>{de ? 'Eigene Aufgaben schreiben oder Ideen auswählen.' : 'Write your own tasks or pick a few ideas to get started.'}</p>
        <form className="choices" onSubmit={e => {
          e.preventDefault()
          const name = custom.trim()
          if (!name) return
          openChapter(categories.find(c => c[lang].toLowerCase() === name.toLowerCase())?.id ?? `custom:${name}`)
          setShowForm(true)
        }}>
          <input className="search" aria-label={de ? 'Neues Kapitel' : 'New chapter'} maxLength={40}
            value={custom} onChange={e => setCustom(e.target.value)} placeholder={de ? 'Eigenes Kapitel benennen' : 'Name your own chapter'} />
          <button className="btn primary" disabled={!custom.trim()}><Plus size={16}/> {de ? 'Kapitel anlegen' : 'Create chapter'}</button>
        </form>
        <div className="suggestion-row">
          {chapterSuggestions(lang)
            .filter(name=>!categories.some(c=>c[lang].toLowerCase()===name.toLowerCase()))
            .map(name=><button key={name} type="button" onClick={()=>setCustom(name)}>+ {name}</button>)}
        </div>
        {native && !!total && <button className="btn" onClick={()=>openChapter('all')}>
          {de?'Alle Aufgaben':'All tasks'}
        </button>}
        <div className="chapter-grid">
          {categories.map((c, i) => <button key={c.id} onClick={() => openChapter(c.id)}>
            <small aria-hidden>{String(i + 1).padStart(2, '0')}</small>
            <span>{c[lang]} <ChapterCount tasks={data.tasks.filter(task=>task.category===c.id)} /></span>
            <ChevronRight size={16} />
          </button>)}
        </div>
        {!native && <button className="btn" aria-expanded={starter} onClick={() => setStarter(!starter)}>
          {de ? 'Checkliste (16)' : 'Starter checklist (16)'}
        </button>}
        {starter && <Templates chapter="starter" onAdded={() => openChapter('all')} />}
      </section> : <>
      {!native && cat!=='all' && hasIdeas && <dialog ref={ideas} className="chapter-ideas" aria-label={chapter}>
        <div className="view-head"><h3>{chapter}</h3>
          <button className="btn sm" onClick={()=>ideas.current?.close()}>{de?'Schließen':'Close'}</button>
        </div>
        <Templates key={cat} chapter={cat} onAdded={()=>{ideas.current?.close();openChapter(cat)}} />
      </dialog>}
      {showForm && (native || cat !== 'all') && <TaskForm key={cat} defaultCategory={cat==='all'?undefined:cat} fixed={cat!=='all'} onDone={saved => {
        openChapter(saved?.category ?? cat)
        if (saved) setToast('✓ ' + saved.title)
      }} />}
      <datalist id="task-assignees">
        {Array.from(names).map(name => name && <option key={name} value={name} />)}
      </datalist>

      <div key={'results-'+cat} className={native ? 'task-results '+(direction===1?'forward':'backward') : 'web-task-results'}>
      {native && total>0 && !showForm && <h3 aria-live="polite">{cat==='all'?(de?'Alle Aufgaben':'All tasks'):chapter}</h3>}
      {!showForm && !chapterTasks.length && <p className="empty">
        {native ? (de?'Erstelle eine Aufgabe oder wähle unter Ideen eine Kategorie und passende Aufgaben aus.':'Add a task or open Ideas to choose a category and its tasks.') : de?'Hier ist noch nichts geplant. Füge deine erste Aufgabe hinzu.':'This chapter is empty. Add your first task to get started.'}
      </p>}
      {!showForm && !!chapterTasks.length && <>
      {native && <button className="task-options" aria-expanded={toolsOpen}
        onClick={() => setToolsOpen(!toolsOpen)}>
        <span>{filter!=='all' && filters[filter]+' · '}{de?'Suche und Filter':'Search & filters'}{query && ' · '+query}</span>
        <ChevronRight size={18} aria-hidden />
      </button>}
      {toolsOpen && <>
      <div className="task-tools task-search">
        <input
          className="search"
          type="search"
          aria-label={t('search')}
          placeholder={t('search')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="task-status-sort" aria-label={de?'Aufgaben filtern':'Filter tasks'}
          value={filter} onChange={e=>setFilter(e.target.value as Filter)}>
          {(Object.keys(filters) as Filter[]).map(key=><option key={key} value={key}>{filters[key]}</option>)}
        </select>
      </div>
      {sort.toolbar(!editingId && <BulkDelete title={t('tasks')}
        rows={rows.map(x=>({id:x.id,name:x.title,detail:[x.assignee,x.dueDate].filter(Boolean).join(' · ')}))}
        remove={ids=>dispatch({type:'bulkDelete',section:'tasks',ids})}/>)}
      </>}
      <div className="task-progress">
        <div className="task-progress-head">
          <span>
            {doneCount} {t('of')} {chapterTasks.length} {t('done')}
          </span>
          <b>{pct}%</b>
        </div>
        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="card list">
          <div className="empty">
            {t('noItems')} {total > 0 && <button type="button" className="btn" onClick={()=>openChapter(cat)}>{t('all')}</button>}
          </div>
        </div>
      ) : (
        <div key={cat} className="card task-table-card">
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

      </>}
      </div>
      </>}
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
          <select className="task-status" aria-label={t('status') + ' · ' + task.title}
            value={task.status} disabled={editing} onChange={e => onStatus(e.target.value as TaskStatus)}>
            {TASK_STATUSES.map(s => <option key={s} value={s}>{t(STATUS_LABEL[s])}</option>)}
          </select>
        </td>
        {showCatCol && (
          <td className="cell-cat">
            <span className="cat-chip">
              {catName}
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
            {task.time && <span>{task.time}</span>}
            {task.assignee && <span className="assignee"><User size={14} aria-hidden /> {task.assignee}</span>}
            {native && showCatCol && <span>{catName}</span>}
            {task.notes && (!native || editing) && <span className="notes-preview" title={task.notes}><Notebook size={14} aria-hidden /> {task.notes}</span>}
            {task.updatedAt && (!native || editing) ? (
              <span className="updated">
                {t('lastChanged')} {lastUser} · {timeAgo(task.updatedAt, lang)}
              </span>
            ) : null}
          </div>
        </td>
        <td className="cell-due">
          {task.dueDate ? (
            <span className={`due ${od ? 'overdue' : ''}`}><Calendar size={14} aria-hidden /> {fmtDate(task.dueDate, lang)}</span>
          ) : (
            <span className="no-due">–</span>
          )}
        </td>
        <td className="cell-actions">
          <button
            className="row-btn"
            title={t('edit')}
            aria-label={t('edit') + ' · ' + task.title}
            onClick={editing ? onCloseEdit : onOpenEdit}
          >
            <Pencil size={16} aria-hidden />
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

/* Inline editor – one expanded row under the task it edits. */
export function TaskEditor({ task, onClose }: { task: Task; onClose: () => void }) {
  const { t, lang, dispatch, userName } = useStore()
  const [title, setTitle] = useState(task.title)
  const { category, categoryField } = useCategoryField(task.category)
  const [assignee, setAssignee] = useState(task.assignee ?? '')
  const [assigneeId, setAssigneeId] = useState(task.assigneeId ?? '')
  const { members } = useStore()
  const [dueDate, setDueDate] = useState(task.dueDate ?? '')
  const [status, setStatus] = useState<TaskStatus>(task.status)
  const [notes, setNotes] = useState(task.notes ?? '')
  const [important, setImportant] = useState(task.important ?? false)
  const [time, setTime] = useState(task.time ?? '')
  const [version] = useState(task.updatedAt)
  const stale = version !== task.updatedAt
  const [delConfirm, setDelConfirm] = useState(false)

  function save() {
    if (!title.trim() || !category || stale) return
    const now = Date.now()
    dispatch({
      type: 'updateTask',
      user: userName ?? '?',
      task: {
        ...task,
        time: time || undefined,
        title: title.trim(),
        category,
        assigneeId: assigneeId || undefined,
        assignee: members.find(m => m.id === assigneeId)?.name || assignee.trim() || undefined,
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
    <form className="task-editor" onSubmit={e => { e.preventDefault(); save() }}>
      <div className="te-title">
        <Pencil size={16} aria-hidden /> {t('editTask')}
      </div>
      <label className="field">
        <span>{t('title')}</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className="field-row">
        {categoryField}
        <label className="field">
          <span>{lang==='de'?'Uhrzeit':'Time'} · HH:mm</span>
          <input type="time" value={time} onChange={e => setTime(e.target.value)} />
        </label>
        <Assignment id={assigneeId} name={assignee} change={id => { setAssigneeId(id); setAssignee('') }} rename={setAssignee} />
      </div>
      <div className="field-row">
        <label className="field">
          <span>{t('dueDate')}</span>
          <input type="date" min="0001-01-01" max="9999-12-31" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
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
      {stale && <div role="alert" className="plan-warning">
        {lang === 'de' ? 'Aufgabe wurde geändert. Bitte erneut öffnen.' : 'Task changed. Reopen to edit the latest version.'}
      </div>}
      <div className="form-actions te-actions">
        <button type="button" className="btn danger" onClick={del} disabled={stale}>
          {delConfirm ? `🗑 ${t('confirmDelete')}` : `🗑 ${t('delete')}`}
        </button>
        <span className="te-spacer" />
        <button type="button" className="btn" onClick={onClose}>
          {t('cancel')}
        </button>
        <button className="btn primary" type="submit" disabled={stale || !title.trim() || !category}>
          {t('save')}
        </button>
      </div>
      {delConfirm && <div className="te-hint">⚠️ {t('reallyDelete')}</div>}
    </form>
  )
}

export function TaskForm({ onDone, defaultCategory, fixed }: { fixed?: boolean; onDone: (saved?: { category: CategoryId; title: string }) => void; defaultCategory?: CategoryId }) {
  const { t, dispatch, userName, lang, data } = useStore()
  const [title, setTitle] = useState('')
  const { category, categoryField } = useCategoryField(defaultCategory ?? 'sonstiges')
  const [assignee, setAssignee] = useState('')
  const [assigneeId, setAssigneeId] = useState('')
  const { members } = useStore()
  const [dueDate, setDueDate] = useState('')
  const [notes, setNotes] = useState('')
  const [time, setTime] = useState('')
  const [important, setImportant] = useState(false)

  const suggestions=category && fixed ? taskSuggestions(category,lang)
    .filter(name=>!data.tasks.some(task=>task.category===category && task.title===name)) : []

  function save() {
    if (!title.trim() || !category) return
    const id = uid('task')
    dispatch({
      type: 'addTask',
      user: userName ?? '?',
      task: {
        id,
        time: time || undefined,
        title: title.trim(),
        category,
        assigneeId: assigneeId || undefined,
        assignee: members.find(m => m.id === assigneeId)?.name || assignee.trim() || undefined,
        dueDate: dueDate || undefined,
        notes: notes.trim() || undefined,
        status: 'not-started',
        important,
        updatedAt: Date.now(),
        updatedBy: userName ?? '?',
      },
    })
    onDone({ category, title: title.trim() })
  }

  return (
    <form className="card form" onSubmit={e => { e.preventDefault(); save() }}>
      <h3 className="form-title">{t('addTask')}</h3>
      <label className="field">
        <span>{t('title')}</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          autoFocus
        />
      </label>
      {!!suggestions.length && <div className="suggestion-row">
        {suggestions.slice(0,3).map(name=><button type="button" key={name} onClick={()=>setTitle(name)}>{name}</button>)}
      </div>}
      <div className="field-row">
        {!fixed && categoryField}
        <label className="field">
          <span>{lang==='de'?'Uhrzeit':'Time'} · HH:mm</span>
          <input type="time" value={time} onChange={e => setTime(e.target.value)} />
        </label>
        <Assignment id={assigneeId} name={assignee} change={id => { setAssigneeId(id); setAssignee('') }} rename={setAssignee} />
      </div>
      <div className="field-row">
        <label className="field">
          <span>{t('dueDate')}</span>
          <input type="date" min="0001-01-01" max="9999-12-31" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
        <label className="field">
          <span>{t('notes')}</span>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
      </div>
      <label><input type="checkbox" checked={important} onChange={e => setImportant(e.target.checked)} /> {t('important')}</label>
      <div className="form-actions">
        <button type="button" className="btn" onClick={() => onDone()}>
          {t('cancel')}
        </button>
        <button className="btn primary" type="submit" disabled={!title.trim() || !category}>
          {t('add')}
        </button>
      </div>
    </form>
  )
}

function ChapterCount({tasks}:{tasks:Task[]}) {
  if(!tasks.length) return native ? <small aria-hidden>0</small> : null
  return <small aria-hidden>{tasks.filter(t=>t.status==='done').length}/{tasks.length}</small>
}

function useCategoryField(initial: CategoryId) {
  const { data, lang, t } = useStore()
  const categories = categoriesFor(data.tasks,data.sections)
  const [choice, setChoice] = useState<CategoryId | 'new'>(initial)
  const [name, setName] = useState('')
  const clean = name.trim()
  const match = categories.find(c => c[lang].toLowerCase() === clean.toLowerCase())
  const category: CategoryId | undefined = choice !== 'new' ? choice
    : clean ? match?.id ?? `custom:${clean}` : undefined
  const label = native ? (lang === 'de' ? 'Neue Kategorie' : 'New category') : lang === 'de' ? 'Neues Kapitel' : 'New chapter'
  const categoryField = <div className="field">
    <label className="field">
      <span>{t('category')}</span>
      <select value={choice} onChange={e => setChoice(e.target.value as typeof choice)}>
        {categories.map(c => <option key={c.id} value={c.id}>{c.icon} {c[lang]}</option>)}
        <option value="new">+ {label}</option>
      </select>
    </label>
    {choice === 'new' && <input required maxLength={40} aria-label={label} placeholder={label}
      value={name} onChange={e => setName(e.target.value)} />}
  </div>
  return { category, categoryField }
}
function Assignment({ id, name, change, rename }: {
  id: string; name: string; change: (id: string) => void; rename: (name: string) => void
}) {
  const { members, lang, t } = useStore()
  return <div className="field">
    {!!members.length && <label className="field">
      <span>{lang === 'de' ? 'Teammitglied' : 'Team member'}</span>
      <select value={id} onChange={e => change(e.target.value)}>
        <option value="">{t('unassigned')}</option>
        {members.map(m => <option key={m.id} value={m.id} disabled={m.access?.tasks === 'none' || (!!m.expires && m.expires <= Date.now())}>
          {m.name}{members.some(x => x.name === m.name && x.id !== m.id) && ' · ' + m.id.slice(0,6)}
        </option>)}
      </select>
    </label>}
    {!id && <label className="field"><span>{t('assignee')}</span>
      <input list="task-assignees" value={name} onChange={e => rename(e.target.value)} />
    </label>}
  </div>
}
