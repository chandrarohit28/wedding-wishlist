import { useStore } from '../store'
import { timeAgo } from '../time'

export default function Activity() {
  const { data, t, lang, userName } = useStore()
  const items = data.activity

  if (items.length === 0) return <div className="view"><div className="empty">{t('activityEmpty')}</div></div>

  return (
    <div className="view">
      <h2 className="view-title">{t('activity')}</h2>
      <p className="view-sub">
        {items.length} {lang === 'de' ? 'Einträge' : 'entries'} · {lang === 'de' ? 'Wer zuletzt geändert hat, wird hier angezeigt' : 'shows who changed what'}
      </p>
      <div className="card timeline">
        {items.map((a) => (
          <div className="tl-item" key={a.id}>
            <div className="tl-dot" data-kind={a.kind} />
            <div className="tl-body">
              <div className="tl-msg">{a.message}</div>
              <div className="tl-meta">
                <span className="tl-user">{a.user === userName ? t('you') : a.user}</span>
                <span>· {timeAgo(a.ts, lang)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
