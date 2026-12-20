import { expect, it } from 'vitest'
import { inspectRoom, type Piece } from './clearance'
import { shapes } from './floor'

const table: Piece = { name:'A', id:'1', capacity:6, position:{x:4,y:4},
  footprint:{shape:'rectangle',width:3,depth:1,angle:0} }
const room = {width:10,depth:10, outline:shapes.rectangle.map(p=>({x:p.x*10,y:p.y*10}))}
it('detects overlap and counts chairs in the editable walking gap', () => {
  const check = (x:number) => inspectRoom({...room,pieces:[table,{...table,id:'2',position:{x,y:4}}]},.9)
  expect(check(5)[0].kind).toBe('overlap')
  expect(check(8.4)[0].kind).toBe('narrow')
  expect(check(8.4)[0].space).toBeCloseTo(.4)
  expect(inspectRoom({...room,pieces:[table,{...table,id:'2',position:{x:4,y:8}}]},.9)).toEqual([])
})
it('checks rotated shapes, recessed walls and curved edges', () => {
  const piece = {...table,position:{x:4,y:1},footprint:{...table.footprint,angle:90}}
  expect(inspectRoom({...room,pieces:[piece]},1)[0].kind).toBe('outside')
  expect(inspectRoom({...room,outline:shapes.U.map(p=>({x:p.x*10,y:p.y*10})),
    pieces:[{...table,position:{x:5,y:5},footprint:{...table.footprint,width:7}}]},1)[0].kind).toBe('outside')
  expect(inspectRoom({...room,pieces:[{...piece,footprint:{...piece.footprint,shape:'oval'}}]},1)[0].kind).toBe('outside')
})
