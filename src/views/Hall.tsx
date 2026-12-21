import BulkDelete from './BulkDelete'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Inspector, footprintStyle, standard } from './Furniture'
import { occupiedSeats, uid } from '../seating'
import { useStore } from '../store'
import { inside, positions, shapes, validOutline } from '../floor'
import type { Point, Fixture, SeatingTable } from '../types'

import { inspectRoom, type Room } from '../clearance'

const Room3D = lazy(() => import('./Room3D'))
const emptyFixtures: Fixture[] = []
const clamp = (n: number) => Math.min(1, Math.max(0, n))
const arrows: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
}

export default function Hall({ tables, sizes, save, guests }: {
  guests: (table: SeatingTable) => React.ReactNode
  tables: SeatingTable[]
  sizes: Map<string, number>
  save: (tables: SeatingTable[], message: string) => void
}) {
  const { data, dispatch, userName, lang, t, access } = useStore()
  const editable = access.seating === 'edit'
  const [three, setThree] = useState(false)
  const [target, setTarget] = useState(.9)
  const de = lang === 'de'
  const [current, setCurrent] = useState('')
  const [pending, setPending] = useState<Fixture>()
  function closeInspector() {
    setPending(undefined)
    setCurrent('')
  }
  const [zoom, setZoom] = useState(1)
  const fixtures = data.settings.fixtures ?? emptyFixtures
  const item = pending ?? [...tables, ...fixtures].find(i => i.id === current)
  const presets: [string, string, number, number][] = [
    ['Tanzfläche', 'Dance floor', 4, 4], ['Bühne', 'Stage', 4, 2], ['Bar', 'Bar', 3, 1],
    ['Eingang', 'Entrance', 2, .6], ['Buffet', 'Buffet', 3, 1], ['DJ', 'DJ', 2, 1],
    ['Eigenes Objekt', 'Custom object', 2, 2],
  ]
  function updateFixtures(next: Fixture[]) {
    dispatch({ type: 'updateSettings', settings: { fixtures: next }, user: userName ?? '?' })
  }
  const [draft, setDraft] = useState<Point[]>()
  const [selected, setSelected] = useState(0)
  const [outside, setOutside] = useState(false)
  const outline = data.settings.hall?.outline ?? shapes.rectangle
  const path = draft ?? outline
  const { width, depth } = data.settings.hall ?? { width: 18, depth: 12 }
  const viewport = useRef<HTMLDivElement>(null)
  const [availableWidth, setAvailableWidth] = useState(300)
  const [availableHeight, setAvailableHeight] = useState(window.innerHeight)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width))
    observer.observe(viewport.current!)
    const resize = () => setAvailableHeight(window.innerHeight)
    window.addEventListener('resize', resize)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', resize)
    }
  }, [])
  const [drag, setDrag] = useState<{ id: string; start: Point; point: Point; origin: Point }>()
  const cols = Math.max(1, Math.min(tables.length, Math.ceil(Math.sqrt(tables.length * width / depth))))
  const rows = Math.max(1, Math.ceil(tables.length / cols))
  const scale = zoom * Math.max(Math.min((availableWidth - 74) / width, (availableHeight * .64 - 74) / depth), 80 * cols / width, 80 * rows / depth,
    draft ? Math.max(220 / width, 180 / depth) : 0)
  const w = width * scale, h = depth * scale
  const slots = useMemo(() => positions(outline, [...tables, ...fixtures], width / depth),
    [outline, tables, fixtures, width, depth])
  const room = useMemo<Room>(() => {
    const metres = (p: Point) => ({x:p.x*width, y:p.y*depth})
    return {
      width, depth, outline: outline.map(metres),
      pieces: [...tables,...fixtures].map((piece,i) => ({
        id: piece.id, name: piece.name, footprint: piece.footprint ?? standard,
        position: metres(slots[i]),
        capacity: 'guestIds' in piece ? piece.capacity : undefined,
      })),
    }
  }, [width,depth,outline,tables,fixtures,slots])
  const issues = useMemo(() => inspectRoom(room,target), [room,target])
  const flagged = new Set(issues.flatMap(issue => issue.items.map(p => p.id)))
  const labels = de ? { outside:'Außerhalb des Saals', overlap:'Überlappung', narrow:'Enger Durchgang' }
    : { outside:'Outside room', overlap:'Overlap or contact', narrow:'Narrow passage' }
  function changeCorner(point: Point, index = selected) {
    setDraft(path.map((p, i) => i === index ? point : p))
  }
  function splitWall() {
    const a = path[selected], b = path[(selected + 1) % path.length]
    setDraft([...path.slice(0, selected + 1), { x: (a.x+b.x)/2, y: (a.y+b.y)/2 }, ...path.slice(selected+1)])
    setSelected(selected + 1)
  }
  function move(table: SeatingTable | Fixture, position: Point) {
    const valid = inside(outline, position)
    setOutside(!valid)
    if (!valid) return
    if (!('guestIds' in table)) {
      updateFixtures(fixtures.map(f => f.id === table.id ? { ...f, position } : f))
      return
    }
    save(tables.map(tb => tb.id === table.id
      ? { ...tb, position, updatedBy: userName ?? '?', updatedAt: Date.now() } : tb),
      (de ? 'Tisch verschoben · ' : 'Moved table · ') + table.name)
  }

  return <section className="card hall">
    {!draft && <div className="view-switch">
      <button className="chip" aria-pressed={!three} onClick={() => setThree(false)}>2D</button>
      <button className="chip" aria-pressed={three} onClick={() => setThree(true)}>3D</button>
      <label>{de ? 'Gangbreite' : 'Walking gap'} · {target.toFixed(1)} m
        <input type="range" min=".4" max="2" step=".1" value={target} onChange={e => setTarget(Number(e.target.value))} />
      </label>
    </div>}
    {!draft && !!issues.length && <div className="warnings" role="status">
      <strong>{de ? 'Grundriss prüfen' : 'Check layout'} · {issues.length}</strong>
      {issues.map((issue,i) => <div key={i}>
        {issue.items.map(p=>p.name).join(' + ')} · {labels[issue.kind]}
        {issue.space !== undefined && ' · ' + issue.space.toFixed(2) + ' m'}
      </div>)}
    </div>}
    {!draft && <p>{de ? 'Schätzung mit 50 cm pro Tischseite für Stühle. Laufwege vor Ort prüfen.'
      : 'Estimated gaps allow 50 cm per table edge for chairs. Check actual routes at the venue.'}</p>}
    {!draft && editable && !three && <form className="choices" onSubmit={event => {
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
    {!draft && editable && !three && <div className="palette">
      {presets.map(([german, english, x, y]) => <button key={english} className="chip" onClick={() => {
        const id = uid('fixture')
        const position = positions(outline, [...tables, ...fixtures, {}], width / depth).slice(-1)[0]
        setPending({ id, name: de ? german : english, position,
          footprint: { shape: 'rectangle', width: x, depth: y, angle: 0 } })
        setCurrent(id)
      }}>+ {de ? german : english}</button>)}
    </div>}
    {!three && <div className="zoom">
      <button className="btn sm" disabled={zoom <= 1} onClick={() => setZoom(zoom - .5)}>−</button>
      {zoom * 100}%
      <button className="btn sm" disabled={zoom >= 5} onClick={() => setZoom(zoom + .5)}>+</button>
    </div>}
    <p>{width} × {depth} m · {three ? (de ? 'Ziehen zum Drehen, mit zwei Fingern zoomen.' : 'Drag to orbit. Pinch or scroll to zoom.')
      : !editable ? (de ? 'Nur Lesen' : 'View only') : de ? '1 m Raster. Ziehen zum Verschieben, anklicken zum Bearbeiten und Platzieren von Gästen.'
      : '1 m grid. Drag to move, click to edit or seat guests.'}</p>
    {!draft && [...tables, ...fixtures].some(tb => tb.position && !inside(outline, tb.position)) && <p>
      {de ? 'Objekte außerhalb der Wände werden automatisch neu platziert. Ziehen, um die Position festzulegen.'
        : 'Objects outside the outline have been repositioned automatically. Drag to pin a new position.'}
    </p>}
    {outside && <p role="alert">{de ? 'Objektmitte muss im Saal liegen.' : 'Keep the centre of the object inside the room.'}</p>}
    {!tables.length && <p>{t('noTables')}</p>}
    {three && <Suspense fallback={<p>3D …</p>}><Room3D room={room} de={de} /></Suspense>}
    <div hidden={three} className="floor-scroll" ref={viewport}>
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
          }}>{i + 1}</button>) : [...tables, ...fixtures].map((table, i) => {
          const isTable = 'guestIds' in table
          const point = drag?.id === table.id ? drag.point : slots[i]
          const occupied = isTable ? occupiedSeats(table, sizes) : 0
          const footprint = table.footprint ?? standard
          return <button key={table.id} title={table.name} disabled={!editable} data-warning={flagged.has(table.id) || undefined}
            aria-label={table.name}
            className={isTable ? 'piece table-piece' + (occupied > table.capacity ? ' over' : '') : 'piece fixture'}
            style={{ left: 37 + point.x * w, top: 37 + point.y * h, ...footprintStyle(footprint, scale) }}
            onClick={e => { if (!e.detail) setCurrent(table.id) }}
            onPointerDown={e => {
              if (!editable || !e.isPrimary || e.button !== 0) return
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
            onPointerUp={e => {
              if (drag?.id === table.id) {
                if (Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) < 4) setCurrent(table.id)
                else move(table, drag.point)
              }
              setDrag(undefined)
            }}
            onPointerCancel={() => setDrag(undefined)}
            onKeyDown={e => {
              const delta = arrows[e.key]
              if (!delta) return
              e.preventDefault()
              move(table, { x: clamp(point.x + delta.x * .02), y: clamp(point.y + delta.y * .02) })
            }}>
            {isTable && footprint.width * scale > 44 && table.capacity <= 24 &&
              Array.from({ length: table.capacity }, (_, index) => {
                const angle = 2 * Math.PI * index / table.capacity
                const x = Math.sin(angle), y = -Math.cos(angle)
                const radius = ['round', 'oval'].includes(footprint.shape) ? 1 : Math.max(Math.abs(x), Math.abs(y))
                return <i key={index} aria-hidden className={index < occupied ? 'filled' : ''}
                  style={{ left: 50 + 50 * x / radius + '%', top: 50 + 50 * y / radius + '%' }} />
              })}
            <span style={{ transform: 'rotate(' + -footprint.angle + 'deg)' }}>
              <strong>{table.name}</strong>{isTable && footprint.width * scale > 47 && <small>{occupied}/{table.capacity}</small>}
            </span>
          </button>
        })}
      </div>
    </div>
    {!draft && editable && <div className="palette inventory">
      {!!fixtures.length && !item && <BulkDelete title={lang==='de'?'Objekte':'Floor objects'} rows={fixtures}
        remove={ids=>updateFixtures(fixtures.filter(f=>!ids.has(f.id)))}/>}
      {[...tables, ...fixtures].map(i => <button className="chip" key={i.id} onClick={() => setCurrent(i.id)}>{i.name}</button>)}
    </div>}
    {item && <Inspector key={item.id} item={item} close={closeInspector}
      remove={pending || 'guestIds' in item ? undefined : () => {
        updateFixtures(fixtures.filter(f => f.id !== item.id))
        setCurrent('')
      }}
      apply={(name, footprint) => {
        if ('guestIds' in item) save(tables.map(tb => tb.id === item.id ?
          { ...tb, footprint, updatedAt: Date.now(), updatedBy: userName ?? '?' } : tb),
          (de ? 'Tisch bearbeitet · ' : 'Edited table · ') + name)
        else if (pending) updateFixtures([...fixtures, { ...pending, name, footprint }])
        else updateFixtures(fixtures.map(f => f.id === item.id ? { ...f, name, footprint } : f))
        closeInspector()
      }}>
      {'guestIds' in item && <>
        <h3>{t('guests')} · {occupiedSeats(item, sizes)}/{item.capacity}</h3>
        {guests(item)}
      </>}
    </Inspector>}
  </section>
}
