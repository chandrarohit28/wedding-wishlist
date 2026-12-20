import { useEffect, useRef, useState, type ReactNode } from 'react'
import { RotateCw, X } from 'lucide-react'
import { useStore } from '../store'
import type { Fixture, Footprint, SeatingTable } from '../types'

export const standard: Footprint = { shape: 'round', width: 1.8, depth: 1.8, angle: 0 }

export function footprintStyle(f: Footprint, scale: number) {
  return {
    width: f.width * scale, height: f.depth * scale,
    borderRadius: f.shape === 'oval' || f.shape === 'round' ? '50%' : '3px',
    transform: 'translate(-50%, -50%) rotate(' + f.angle + 'deg)',
  }
}

export function Inspector({ item, close, apply, remove, children }: {
  item: Fixture | SeatingTable
  close: () => void
  apply: (name: string, footprint: Footprint) => void
  remove?: () => void
  children?: ReactNode
}) {
  const { t, lang } = useStore()
  const de = lang === 'de'
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])
  const initial = item.footprint ?? standard
  const [shape, setShape] = useState(initial.shape)
  const [width, setWidth] = useState(String(initial.width))
  const [depth, setDepth] = useState(String(initial.depth))
  const [angle, setAngle] = useState(initial.angle)
  const [name, setName] = useState(item.name)
  const equal = shape === 'round' || shape === 'square'
  const footprint = { shape, width: Number(width), depth: Number(equal ? width : depth), angle }
  const labels = {
    round: de ? 'Rund' : 'Round', rectangle: de ? 'Rechteckig' : 'Rectangle',
    oval: 'Oval', square: de ? 'Quadratisch' : 'Square',
  }
  return <dialog ref={dialog} className="inspector" onCancel={close} aria-label={item.name}>
    <button className="dismiss" aria-label={t('cancel')} onClick={close}><X /></button>
    <h2>{item.name}</h2>
    <form onSubmit={e => {
      e.preventDefault()
      if (name.trim()) apply(name.trim(), footprint)
    }}>
      {!('guestIds' in item) && <label className="field"><span>{de ? 'Bezeichnung' : 'Label'}</span>
        <input required maxLength={50} value={name} onChange={e => setName(e.target.value)} />
      </label>}
      <div className="choices">
        {(Object.keys(labels) as Array<Footprint['shape']>).map(key =>
          <button type="button" className="chip" key={key} aria-pressed={key === shape} onClick={() => setShape(key)}>{labels[key]}</button>)}
      </div>
      <div className="dimension-row">
        <div className="sample"><i style={footprintStyle(footprint, 65 / Math.max(.2, footprint.width, footprint.depth))} /></div>
        <label className="field"><span>{shape === 'round' ? (de ? 'Durchmesser' : 'Diameter') : (de ? 'Breite' : 'Width')} (m)</span>
          <input required type="number" step=".01" min=".2" max="100" value={width} onChange={e => setWidth(e.target.value)} />
        </label>
        {!equal && <label className="field"><span>{de ? 'Länge' : 'Depth'} (m)</span>
          <input required type="number" step=".01" min=".2" max="100" value={depth} onChange={e => setDepth(e.target.value)} />
        </label>}
      </div>
      <div className="choices">
        <label>{de ? 'Drehung' : 'Rotation'} · {angle}°
          <input type="range" min="0" max="360" value={angle} onChange={e => setAngle(Number(e.target.value))} />
        </label>
        <button type="button" className="btn sm" onClick={() => setAngle((angle + 45) % 360)}><RotateCw size={14} /> 45°</button>
      </div>
      <div className="form-actions">
        {remove && <button type="button" className="btn danger" onClick={() => window.confirm(t('reallyDelete')) && remove()}>{t('delete')}</button>}
        <button className="btn primary" disabled={!name.trim()}>{de ? 'Maße übernehmen' : 'Apply layout'}</button>
      </div>
    </form>
    {children}
  </dialog>
}
