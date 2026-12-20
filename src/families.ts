import type { Guest } from './types'

export const familyKey = (name:string) => name.trim().replace(/\s+/g,' ').normalize().toLowerCase()

export function householdName(value:string,de:boolean) {
  const clean=value.trim().replace(/\s+/g,' ')
  return !clean || /^(family|familie) /i.test(clean) ? clean : (de?'Familie ':'Family ')+clean
}

export function familyGroups(guests:Guest[]) {
  const groups = new Map<string, Guest[]>()
  for (const guest of guests) {
    const key = guest.family ? 'family:' + familyKey(guest.family) : 'person:' + guest.id
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(guest)
  }
  return [...groups.values()]
}
