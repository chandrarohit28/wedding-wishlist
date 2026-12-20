import { expect, it } from 'vitest'
import { inside, layout, positions, shapes, validOutline } from './floor'
import { parsePlan } from './persistence'
import { buildSeedData } from './seed'

it('places table centres inside concave and rounded rooms', () => {
  for (const shape of Object.values(shapes)) {
    expect(validOutline(shape)).toBe(true)
    for (const count of [1, 2, 7, 19, 50]) {
      const slots = layout(shape, count, 1.5)
      expect(slots).toHaveLength(count)
      expect(slots.every(point => inside(shape, point))).toBe(true)
    }
  }
  expect(inside(shapes.U, { x: .5, y: .2 })).toBe(false)
})

it('rejects crossed, incomplete or out of bounds walls during restore', () => {
  const plan = buildSeedData()
  const [a,b,c,d] = shapes.rectangle
  for (const outline of [[a,c,b,d], [a,b], [a,b,c,{ x: -1, y: 1 }], [a,a,b,c]]) {
    plan.settings.hall = { width: 10, depth: 12, outline }
    expect(() => parsePlan(JSON.stringify(plan))).toThrow()
  }
})
it('moves displaced tables inside without covering a pinned table', () => {
  const pinned = { x: .84, y: .5 }
  const slots = positions(shapes.U, [{ position: pinned }, { position: { x: .5, y: .2 } }], 2)
  expect(slots[0]).toEqual(pinned)
  expect(slots[1].x).toBeLessThan(.32)
  expect(inside(shapes.U, slots[1])).toBe(true)
})
