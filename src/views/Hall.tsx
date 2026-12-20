import { useEffect, useRef, useState } from 'react'
import { occupiedSeats } from '../seating'
import { useStore } from '../store'
import type { SeatingTable } from '../types'

type Point = { x: number; y: number }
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
  const scale = Math.max(Math.min(availableWidth / width, 720 / depth), 86 * cols / width, 86 * rows / depth)
  function move(table: SeatingTable, position: Point) {
    save(tables.map(tb => tb.id === table.id
      ? { ...tb, position, updatedBy: userName ?? '?', updatedAt: Date.now() } : tb),
      (de ? 'Tisch verschoben · ' : 'Moved table · ') + table.name)
  }

  return <section className="card hall">
    <form className="choices" onSubmit={event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      const hall = { width: Number(fields.get('width')), depth: Number(fields.get('depth')) }
      dispatch({ type: 'updateSettings', settings: { hall }, user: userName ?? '?' })
    }}>
      <label className="field"><span>{de ? 'Breite (m)' : 'Width (m)'}</span>
        <input type="number" name="width" min="3" max="100" step="0.1" required defaultValue={width} />
      </label>
      <label className="field"><span>{de ? 'Länge (m)' : 'Depth (m)'}</span>
        <input type="number" name="depth" min="3" max="100" step="0.1" required defaultValue={depth} />
      </label>
      <button className="btn">{t('save')}</button>
    </form>
    <p>{width} × {depth} m · {de ? '1 m Raster. Tische ziehen oder mit Pfeiltasten bewegen. Tischsymbole nicht maßstabsgetreu.'
      : '1 m grid. Drag tables or use arrow keys. Table icons are illustrative.'}</p>
    {!tables.length && <p>{t('noTables')}</p>}
    <div className="floor-scroll" ref={viewport}>
      <div className="floor" style={{ width: width * scale, height: depth * scale, backgroundSize: scale + 'px ' + scale + 'px' }}>
        {tables.map((table, i) => {
          const point = drag?.id === table.id ? drag.point : table.position ?? {
            x: (i % cols + .5) / cols, y: (Math.floor(i / cols) + .5) / rows,
          }
          const occupied = occupiedSeats(table, sizes)
          return <button key={table.id} title={table.name}
            className={occupied > table.capacity ? 'over' : ''}
            style={{ left: point.x * (width * scale - 74), top: point.y * (depth * scale - 74) }}
            onPointerDown={e => {
              if (!e.isPrimary || e.button !== 0) return
              e.currentTarget.setPointerCapture(e.pointerId)
              setDrag({ id: table.id, start: { x: e.clientX, y: e.clientY }, origin: point, point })
            }}
            onPointerMove={e => {
              if (drag?.id !== table.id || !e.currentTarget.hasPointerCapture(e.pointerId)) return
              setDrag({ ...drag, point: {
                x: clamp(drag.origin.x + (e.clientX - drag.start.x) / (width * scale - 74)),
                y: clamp(drag.origin.y + (e.clientY - drag.start.y) / (depth * scale - 74)),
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
