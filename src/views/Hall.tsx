import { useEffect, useMemo, useRef, useState } from 'react'
import { occupiedSeats } from '../seating'
import { useStore } from '../store'
import { inside, positions, shapes, validOutline } from '../floor'
import type { Point, SeatingTable } from '../types'

const clamp = (n: number) => Math.min(1, Math.max(0, n))
const arrows: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
}

export default function Hall({ tables, sizes, save }: {
  tables: SeatingTable[]
  sizes: Map<string, number>
  save: (tables: SeatingTable[], message: string) => void
}) {
  const { data, dispatch, userName, lang, t } = useStore()
  const de = lang === 'de'
  const [draft, setDraft] = useState<Point[]>()
  const [selected, setSelected] = useState(0)
  const [outside, setOutside] = useState(false)
  const outline = data.settings.hall?.outline ?? shapes.rectangle
  const path = draft ?? outline
  const { width, depth } = data.settings.hall ?? { width: 18, depth: 12 }
  const viewport = useRef<HTMLDivElement>(null)
  const [availableWidth, setAvailableWidth] = useState(300)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width))
    observer.observe(viewport.current!)
    return () => observer.disconnect()
  }, [])
  const [drag, setDrag] = useState<{ id: string; start: Point; point: Point; origin: Point }>()
  const cols = Math.max(1, Math.min(tables.length, Math.ceil(Math.sqrt(tables.length * width / depth))))
  const rows = Math.max(1, Math.ceil(tables.length / cols))
  const scale = Math.max(Math.min((availableWidth - 74) / width, 720 / depth), 80 * cols / width, 80 * rows / depth,
    draft ? Math.max(220 / width, 180 / depth) : 0)
  const w = width * scale, h = depth * scale
  const slots = useMemo(() => positions(outline, tables, width / depth), [outline, tables, width, depth])
  function changeCorner(point: Point, index = selected) {
    setDraft(path.map((p, i) => i === index ? point : p))
  }
  function splitWall() {
    const a = path[selected], b = path[(selected + 1) % path.length]
    setDraft([...path.slice(0, selected + 1), { x: (a.x+b.x)/2, y: (a.y+b.y)/2 }, ...path.slice(selected+1)])
    setSelected(selected + 1)
  }
  function move(table: SeatingTable, position: Point) {
    const valid = inside(outline, position)
    setOutside(!valid)
    if (!valid) return
    save(tables.map(tb => tb.id === table.id
      ? { ...tb, position, updatedBy: userName ?? '?', updatedAt: Date.now() } : tb),
      (de ? 'Tisch verschoben · ' : 'Moved table · ') + table.name)
  }

  return <section className="card hall">
    {!draft && <form className="choices" onSubmit={event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      const hall = { outline, width: Number(fields.get('width')), depth: Number(fields.get('depth')) }
      dispatch({ type: 'updateSettings', settings: { hall }, user: userName ?? '?' })
    }}>
      <label className="field"><span>{de ? 'Breite (m)' : 'Width (m)'}</span>
        <input type="number" name="width" min="3" max="100" step="0.1" required defaultValue={width} />
      </label>
      <label className="field"><span>{de ? 'Länge (m)' : 'Depth (m)'}</span>
        <input type="number" name="depth" min="3" max="100" step="0.1" required defaultValue={depth} />
      </label>
      <button className="btn">{t('save')}</button>
      <button className="btn" type="button" onClick={() => { setSelected(0); setDraft(outline); setOutside(false) }}>
        {de ? 'Grundriss bearbeiten' : 'Edit room shape'}
      </button>
    </form>}
    {draft && <>
      <div className="choices">
        {(Object.keys(shapes) as Array<keyof typeof shapes>).map(key =>
          <button key={key} className="chip" onClick={() => { setSelected(0); setDraft(shapes[key]) }}>
            {key === 'rectangle' ? (de ? 'Rechteck' : 'Rectangle') : key === 'oval' ? 'Oval' : key}
          </button>)}
      </div>
      <p>{de ? 'Ecken ziehen oder mit Pfeiltasten bewegen. Neue Ecke teilt die nächste Wand.'
        : 'Drag corners or use arrow keys. Add a corner to split the wall after the selected point.'}</p>
      <div className="choices">
        <b>{de ? 'Ecke' : 'Corner'} {selected + 1} · {(draft[selected].x * width).toFixed(2)} × {(draft[selected].y * depth).toFixed(2)} m</b>
        <button className="btn sm" disabled={path.length >= 100} onClick={splitWall}>{de ? 'Ecke hinzufügen' : 'Add corner'}</button>
        <button className="btn sm" disabled={path.length <= 3} onClick={() => {
          setDraft(path.filter((_, i) => selected !== i))
          setSelected(0)
        }}>{de ? 'Ecke entfernen' : 'Remove corner'}</button>
      </div>
      {!validOutline(path) && <p role="alert">{de ? 'Wände dürfen sich nicht kreuzen oder überlappen.' : 'Walls must not cross or overlap.'}</p>}
      <div className="choices">
        <button className="btn primary" disabled={!validOutline(path)} onClick={() => {
          dispatch({ type: 'updateSettings', settings: { hall: { width, depth, outline: draft } }, user: userName ?? '?' })
          setDraft(undefined)
        }}>{de ? 'Grundriss speichern' : 'Save shape'}</button>
        <button className="btn" onClick={() => setDraft(undefined)}>{t('cancel')}</button>
      </div>
    </>}
    <p>{width} × {depth} m · {de ? '1 m Raster. Tische ziehen oder mit Pfeiltasten bewegen. Tischsymbole nicht maßstabsgetreu.'
      : '1 m grid. Drag tables or use arrow keys. Table icons are illustrative.'}</p>
    {!draft && tables.some(tb => tb.position && !inside(outline, tb.position)) && <p>
      {de ? 'Tische außerhalb der Wände werden automatisch neu platziert. Ziehen, um die Position festzulegen.'
        : 'Tables outside the outline have been repositioned automatically. Drag to pin a new position.'}
    </p>}
    {outside && <p role="alert">{de ? 'Tischmitte muss im Saal liegen.' : 'Keep the centre of the table inside the room.'}</p>}
    {!tables.length && <p>{t('noTables')}</p>}
    <div className="floor-scroll" ref={viewport}>
      <div className="floor" style={{ width: w + 74, height: h + 74 }}>
        <div className="room-grid" style={{
          width: w, height: h, backgroundSize: scale + 'px ' + scale + 'px',
          clipPath: 'polygon(' + path.map(p => p.x * 100 + '% ' + p.y * 100 + '%').join(',') + ')',
        }} />
        <svg aria-hidden width={w + 74} height={h + 74}>
          <polygon points={path.map(p => [37 + p.x * w, 37 + p.y * h].join(',')).join(' ')}
            fill="none" stroke="var(--accent)" strokeWidth="2" />
        </svg>
        {draft ? draft.map((point, i) => <button key={i} className="corner" aria-pressed={i === selected}
          aria-label={(de ? 'Ecke ' : 'Corner ') + (i + 1)}
          style={{ left: 37 + point.x * w, top: 37 + point.y * h }}
          onFocus={() => setSelected(i)}
          onPointerDown={e => {
            setSelected(i)
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={e => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
            const rect = e.currentTarget.parentElement!.getBoundingClientRect()
            changeCorner({ x: clamp((e.clientX - rect.left - 37) / w), y: clamp((e.clientY - rect.top - 37) / h) }, i)
          }}
          onKeyDown={e => {
            const delta = arrows[e.key]
            if (!delta) return
            e.preventDefault()
            changeCorner({ x: clamp(point.x + delta.x * .1 / width), y: clamp(point.y + delta.y * .1 / depth) }, i)
          }}>{i + 1}</button>) : tables.map((table, i) => {
          const point = drag?.id === table.id ? drag.point : slots[i]
          const occupied = occupiedSeats(table, sizes)
          return <button key={table.id} title={table.name}
            className={occupied > table.capacity ? 'over' : ''}
            style={{ left: point.x * w, top: point.y * h }}
            onPointerDown={e => {
              if (!e.isPrimary || e.button !== 0) return
              e.currentTarget.setPointerCapture(e.pointerId)
              setDrag({ id: table.id, start: { x: e.clientX, y: e.clientY }, origin: point, point })
            }}
            onPointerMove={e => {
              if (drag?.id !== table.id || !e.currentTarget.hasPointerCapture(e.pointerId)) return
              setDrag({ ...drag, point: {
                x: clamp(drag.origin.x + (e.clientX - drag.start.x) / w),
                y: clamp(drag.origin.y + (e.clientY - drag.start.y) / h),
              } })
            }}
            onPointerUp={() => {
              if (drag?.id === table.id && drag.point !== drag.origin) move(table, drag.point)
              setDrag(undefined)
            }}
            onPointerCancel={() => setDrag(undefined)}
            onKeyDown={e => {
              const delta = arrows[e.key]
              if (!delta) return
              e.preventDefault()
              move(table, { x: clamp(point.x + delta.x * .02), y: clamp(point.y + delta.y * .02) })
            }}>
            <strong>{table.name}</strong>{occupied}/{table.capacity}
          </button>
        })}
      </div>
    </div>
  </section>
}
