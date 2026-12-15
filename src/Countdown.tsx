import { useEffect, useState } from 'react'
import { useStore } from './store'

interface Parts {
  days: number
  hours: number
  minutes: number
  passed: boolean
}

function compute(target: string): Parts {
  const end = new Date(target + 'T12:00:00').getTime()
  const diff = end - Date.now()
  if (diff <= 0) return { days: 0, hours: 0, minutes: 0, passed: true }
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff % 86400000) / 3600000),
    minutes: Math.floor((diff % 36000000) / 60000),
    passed: false,
  }
}

export default function Countdown() {
  const { data, t, lang, dispatch } = useStore()
  const date = data.settings.weddingDate
  const [parts, setParts] = useState<Parts | null>(date ? compute(date) : null)
  const [dateInput, setDateInput] = useState(date ?? '')

  useEffect(() => {
    if (!date) return
    setParts(compute(date))
    const id = setInterval(() => setParts(compute(date)), 60000)
    return () => clearInterval(id)
  }, [date])

  const couple = data.settings.coupleNames.trim()
  const venue = data.settings.venue?.trim()

  if (!date) {
    return (
      <div className="countdown-hero">
        <div className="couple">{couple || '💍 ' + t('appTitle')}</div>
        {venue && <div className="venue-line">📍 {venue}</div>}
        <div className="cd-setup">
          <label className="field">
            <span>{t('setWeddingDate')}</span>
            <input
              type="date"
              value={dateInput}
              onChange={(e) => {
                setDateInput(e.target.value)
                dispatch({
                  type: 'updateSettings',
                  user: data.settings.coupleNames || t('you'),
                  settings: { weddingDate: e.target.value || undefined },
                })
              }}
            />
          </label>
        </div>
      </div>
    )
  }

  if (!parts) return null

  return (
    <div className="countdown-hero">
      <div className="couple">{couple || '💍'}</div>
      {venue && <div className="venue-line">📍 {venue}</div>}
      {parts.passed ? (
        <div className="hero-days-note">
          {lang === 'de' ? 'Hochzeitszeit! 🥂' : "It's wedding time! 🥂"}
        </div>
      ) : (
        <>
          <div className="cd-numbers">
            <Cell value={parts.days} label={lang === 'de' ? 'Tage' : 'Days'} />
            <Cell value={parts.hours} label={t('hours')} />
            <Cell value={parts.minutes} label={t('minutes')} />
          </div>
          <div className="hero-days-note">
            {parts.days} {parts.days === 1 ? t('day') : t('days')} {t('daysToGo')}
          </div>
        </>
      )}
    </div>
  )
}

function Cell({ value, label }: { value: number; label: string }) {
  return (
    <div className="cd-cell">
      <div className="cd-num">{value}</div>
      <div className="cd-label">{label}</div>
    </div>
  )
}
