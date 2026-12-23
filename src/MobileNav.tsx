import {native, sendNative} from './native'
import { useEffect, useRef, useState } from 'react'
import { Folders, Menu, CircleUserRound, X, SlidersHorizontal, type LucideIcon } from 'lucide-react'
import type { Tab } from './App'
import { useStore } from './store'

const defaults:Tab[]=['tasks','payments','guests']
const key='wishlist-shortcuts'
function saved():Tab[] {
  try {
    const ids=JSON.parse(localStorage.getItem(key) || 'null')
    if(Array.isArray(ids)) return ids
  } catch { /* Storage can be disabled. */ }
  return defaults
}

export default function MobileNav({icons,current,visible,navigate,profile,spaces}:{
  spaces?:(()=>void);profile:()=>void; icons:Record<Tab,LucideIcon>,current:Tab,visible:(id:Tab)=>boolean,navigate:(id:Tab)=>void
}) {
  const {lang,t}=useStore()
  const de=lang==='de'
  const [pins,setPins]=useState(saved)
  const [editing,setEditing]=useState(false)
  const drawer=useRef<HTMLDialogElement>(null)
  const all=(Object.keys(icons) as Tab[]).filter(visible)
  const choices=all.filter(id=>id!=='dashboard')
  const slots=[...new Set([...pins,...defaults,...choices])].filter(id=>id!=='dashboard' && choices.includes(id)).slice(0,3)
  const shortcuts:Tab[]=['dashboard',...slots]
  const dock=JSON.stringify({type:'dock',items:[
    ...shortcuts.map(id=>({id,label:id==='dashboard'?(de?'Übersicht':'Home'):t(id)})),
    {id:'all',label:de?'Alle':'All'}
  ],selected:shortcuts.includes(current)?shortcuts.indexOf(current):shortcuts.length})
  useEffect(()=>{
    if(!native?.glass) return
    const sync=()=>sendNative({...JSON.parse(dock),accent:getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()})
    sync()
    const observer=new MutationObserver(sync)
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
    return ()=>observer.disconnect()
  },[dock])
  function change(index:number,id:Tab) {
    const next=slots.slice()
    const old=next.indexOf(id)
    if(old>=0) next[old]=slots[index]
    next[index]=id
    setPins(next)
    try {localStorage.setItem(key,JSON.stringify(next))} catch { /* Session only */ }
  }
  useEffect(()=>{
    let start:Touch|undefined
    function down(e:TouchEvent){
      start=e.touches.length===1 ? e.touches[0] : undefined
      if(document.querySelector('dialog[open]') && !drawer.current?.open) start=undefined
    }
    function up(e:TouchEvent){
      if(!start) return
      const dx=e.changedTouches[0].clientX-start.clientX
      const dy=e.changedTouches[0].clientY-start.clientY
      if(Math.abs(dx)>Math.abs(dy)*1.6){
        if(start.clientX<28 && dx>58) drawer.current?.showModal()
        if(dx< -58 && drawer.current?.open) drawer.current.close()
      }
      start=undefined
    }
    window.addEventListener('touchstart',down,{passive:true})
    window.addEventListener('touchend',up)
    return ()=>{window.removeEventListener('touchstart',down);window.removeEventListener('touchend',up)}
  },[])
  function link(id:Tab,compact=false){
    const Icon=icons[id]
    return <button key={id} aria-current={current===id?'page':undefined} onClick={()=>{
      drawer.current?.close()
      if(id===current) window.scrollTo(0,0)
      else navigate(id)
    }}><Icon size={21}/>{compact && id==='dashboard'?(de?'Übersicht':'Home'):t(id)}</button>
  }
  return <>
    <nav className="quick-nav" hidden={!!native?.glass} aria-label={de?'Favoriten':'Favorites'}>
      {shortcuts.map(id=>link(id,true))}
      <button onClick={()=>drawer.current?.showModal()}><Menu size={21}/>{de?'Alle':'All'}</button>
    </nav>
    <dialog className="section-drawer" ref={drawer} aria-label={de?'Alle Bereiche':'All sections'}
      onClose={()=>setEditing(false)} onClick={e=>{if(e.clientX>e.currentTarget.getBoundingClientRect().right) drawer.current?.close()}}>
      <header><strong>WishList</strong><button aria-label={de?'Schließen':'Close'} onClick={()=>drawer.current?.close()}><X/></button></header>
      <nav>{all.map(id=>link(id))}</nav>
      {spaces && <button onClick={()=>{drawer.current?.close();spaces()}}><Folders size={20}/>{de?'Hochzeitsteam':'Wedding team'}</button>}
      <button onClick={()=>{drawer.current?.close();profile()}}><CircleUserRound size={20}/>{de?'Profil & Richtlinien':'Profile & policies'}</button>
      <button aria-expanded={editing} onClick={()=>setEditing(!editing)}><SlidersHorizontal size={19}/>{de?'Favoriten ändern':'Customize shortcuts'}</button>
      {editing && slots.map((id,i)=><label key={i}>{i+1}
        <select value={id} onChange={e=>change(i,e.target.value as Tab)}>
          {choices.map(item=><option value={item} key={item}>{t(item)}</option>)}
        </select>
      </label>)}
    </dialog>
  </>
}
