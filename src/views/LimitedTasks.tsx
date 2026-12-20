import { useTaskSort } from './Sort'
import { useStore } from '../store'
import { TASK_STATUSES, type TaskStatus } from '../types'

export default function LimitedTasks() {
  const { data, userName, access, t, dispatch } = useStore()
  const sort = useTaskSort()
  const editable = access.tasks === 'assigned-edit'
  const user = userName ?? ''
  return <section className="view">
    <h2 className="view-title">{t('tasks')}</h2>
    {!data.tasks.length && <p>{t('noItems')}</p>}
    {sort.control}
    {[...data.tasks].sort(sort.compare).map(task => <article className="card" key={task.id}>
      <h3 className="task-title">{task.title}</h3>
      <p>{[task.assignee, task.dueDate, task.time].filter(Boolean).join(' · ')}</p>
      <select className="task-status" disabled={!editable} aria-label={t('status') + ' · ' + task.title}
        value={task.status} onChange={e => dispatch({type:'setTaskStatus', id:task.id, user, status:e.target.value as TaskStatus})}>
        {TASK_STATUSES.map((status,i) => <option value={status} key={status}>
          {t((['stNotStarted','stInProgress','stHalfDone','stDone'] as const)[i])}
        </option>)}
      </select>
      {editable ? <form key={task.notes} onSubmit={e => {
        e.preventDefault()
        dispatch({type:'updateTask', user, task:{...task, notes:String(new FormData(e.currentTarget).get('notes'))}})
      }}>
        <label className="field">{t('notes')}<input name="notes" defaultValue={task.notes} /></label>
        <button className="btn sm">{t('save')}</button>
      </form> : <p>{task.notes}</p>}
    </article>)}
  </section>
}
