import type { ReactNode } from 'react'
import { ChevronRight, UserRound, UsersRound } from 'lucide-react'
import { familyGroups, familyKey, householdName } from '../families'
import { awaitingReply, partySize } from '../seating'
import { useStore } from '../store'
import type { Guest, GuestStatus } from '../types'

type Props = {
  guests: Guest[]
  expanded?: boolean
  roster?: Guest[]
  render: (guest:Guest)=>ReactNode
}

export default function GuestTree({guests,expanded=false,roster=guests,render}:Props) {
  const {t,lang}=useStore()
  const de=lang==='de'
  const families=new Map(familyGroups(roster).filter(([g])=>g.family)
    .map(group=>[familyKey(group[0].family!),group]))
  return <div className="guest-directory">
    {familyGroups(guests).map(group=>{
      const first=group[0]
      const family=first.family && familyKey(first.family)
      const members=family ? families.get(family) ?? group : group
      const count=(...statuses:GuestStatus[])=>members.reduce((n,g)=>
        n+(!statuses.length || statuses.includes(g.status)?partySize(g):0),0)
      const maybe=members.reduce((n,g)=>n+(g.rsvpMaybe?partySize(g):0),0)
      const adults=group.filter(g=>!g.child)
      const kids=group.filter(g=>g.child)
      const Icon=family?UsersRound:UserRound
      const row=(g:Guest)=><div className="tree-node" key={g.id}>{render(g)}</div>
      return <details key={family?'family:'+family:'guest:'+first.id}
        className={'invitation-row '+(family?'household':'individual')} open={expanded}>
        <summary>
          <span className="party-icon"><Icon size={18}/></span>
          <strong>{first.family?householdName(first.family,de):first.name}</strong>
          {family ? <span className="rsvp-counts">
            <b>{count('confirmed')}/{count()} {t('confirmed')}</b>
            {maybe>0 && <span>{maybe} {de?'vielleicht':'maybe'}</span>}
            <span>{awaitingReply(members)} {de?'offen':'awaiting'}</span>
            <span>{count('declined')} {t('declined')}</span>
          </span> : <span className={'reply '+first.status}>{first.rsvpMaybe?(de?'Vielleicht':'Maybe'):t(first.status)}</span>}
          <ChevronRight className="tree-arrow" size={18} />
        </summary>
        <div className="family-tree">
          {adults.map(row)}
          {!!kids.length && <div className="children">
            <strong>{de?'Kinder':'Children'}</strong>
            {kids.map(row)}
          </div>}
        </div>
      </details>
    })}
  </div>
}
