import { createContext, type Dispatch, type SetStateAction } from 'react'

export const routes = [
  {name:'index',id:'dashboard',en:'Overview',ger:'Übersicht',sf:'house',md:'home'},
  {name:'tasks',id:'tasks',en:'Tasks',ger:'Aufgaben',sf:'checklist',md:'checklist'},
  {name:'guests',id:'guests',en:'Guests',ger:'Gäste',sf:'person.2',md:'group'},
  {name:'payments',id:'payments',en:'Payments',ger:'Zahlungen',sf:'creditcard',md:'payments'},
  {name:'more',id:'more',en:'More',ger:'Mehr',sf:'ellipsis',md:'more_horiz'},
] as const

export const initialChrome = {
  ready:false, modal:false, detail:false, lang:'de',
  tabs:routes.map(r => r.id), accent:undefined as string | undefined, bg:undefined as string | undefined,
}
type Chrome = typeof initialChrome
export type Session = {
  demo:boolean
  data?:unknown
  versions:Record<string,number>
  shortcuts:Record<string,{view:string; category?:string}>
}
export const PlannerContext = createContext<{
  chrome:Chrome; setChrome:(value:Chrome)=>void; session:Session; setSession:Dispatch<SetStateAction<Session>>
}>(null!)

// Only the tab that committed the change may keep rendering the old document.
export function invalidate(session:Session, ids:string[]):Session {
  const versions = {...session.versions}
  const shortcuts = {...session.shortcuts}
  for (const id of ids) {
    versions[id] = (versions[id] ?? 0) + 1
    delete shortcuts[id]
  }
  return {...session,versions,shortcuts}
}
