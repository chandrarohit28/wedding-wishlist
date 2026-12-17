import type { AppData, Category, CategoryId, Task } from './types'

export const CATEGORIES: Category[] = [
  { id: 'organisieren', de: 'Organisieren', en: 'Organizing', color: '#7c3aed', icon: '📋' },
  { id: 'kuchen', de: 'Kuchen & Getränke', en: 'Cake & Drinks', color: '#f59e0b', icon: '🎂' },
  { id: 'basteln', de: 'Basteln & Plotten', en: 'Crafting & Plotting', color: '#ec4899', icon: '✂️' },
  { id: 'kaufen', de: 'Kaufen', en: 'Shopping', color: '#10b981', icon: '🛒' },
  { id: 'deko', de: 'Dekoration & Blumen', en: 'Decoration & Flowers', color: '#f43f5e', icon: '🌸' },
  { id: 'kurz-davor', de: 'Kurz davor', en: 'Right Before', color: '#0ea5e9', icon: '⏳' },
  { id: 'mitbringen', de: 'Mitbringen', en: 'Things to bring', color: '#8b5cf6', icon: '📦' },
  { id: 'am-tag', de: 'Am Tag der Hochzeit', en: 'Wedding Day', color: '#ef4444', icon: '💍' },
  { id: 'sonstiges', de: 'Sonstiges', en: 'Other', color: '#64748b', icon: '✨' },
]

export const CATEGORY_IDS = CATEGORIES.map(c => c.id)

export function categoriesFor(tasks: Task[], sections?: Category[]): Category[] {
  const available = new Map((sections ?? CATEGORIES).map(c => [c.id, c]))
  // Older plans only saved custom names as task category IDs. Preserve those
  // and recover any missing referenced section without readding empty defaults.
  for (const { category: id } of tasks) {
    if (available.has(id)) continue
    const name = id.startsWith('custom:') ? id.slice(7) : id
    available.set(id, CATEGORIES.find(c => c.id === id) ?? {
      id, en: name, de: name, icon: '◆', color: '#37614b',
    })
  }
  return [...available.values()]
}

export function buildSeedData(): AppData {
  return {
    tasks: [], payments: [], guests: [], activity: [], seatingTables: [],
    settings: { coupleNames: '', currency: '€' },
  }
}

const milestones: [number, CategoryId, string, string][] = [
  [365, 'organisieren', 'Budget und Gästezahl festlegen', 'Agree on a budget and guest count'],
  [330, 'organisieren', 'Ort und Termin reservieren', 'Reserve the venue and date'],
  [300, 'organisieren', 'Anmeldung der Trauung klären', 'Check marriage paperwork and deadlines'],
  [270, 'organisieren', 'Foto und Musik buchen', 'Book photography and music'],
  [240, 'organisieren', 'Termin ankündigen', 'Send save-the-dates'],
  [180, 'kaufen', 'Hochzeitskleidung aussuchen', 'Choose wedding outfits'],
  [150, 'kuchen', 'Menü und Getränke planen', 'Plan the menu and drinks'],
  [120, 'deko', 'Blumen und Dekoration auswählen', 'Choose flowers and decorations'],
  [100, 'organisieren', 'Einladungen mit Antwortfrist senden', 'Send invitations with an RSVP deadline'],
  [90, 'kaufen', 'Ringe bestellen', 'Order rings'],
  [60, 'kuchen', 'Torte bestätigen', 'Confirm the cake order'],
  [35, 'kurz-davor', 'Fehlende Rückmeldungen einholen', 'Follow up on missing RSVPs'],
  [28, 'kurz-davor', 'Sitzplan und Essenswünsche bestätigen', 'Confirm seating and dietary needs'],
  [14, 'kurz-davor', 'Ablauf an alle Dienstleister schicken', 'Share the timeline with vendors'],
  [1, 'mitbringen', 'Ringe und Dokumente einpacken', 'Pack rings and documents'],
  [0, 'am-tag', 'Ansprechperson vor Ort einweisen', 'Brief the day-of coordinator'],
]

export function starterTasks(lang: 'de' | 'en', user: string, date?: string, now = new Date()): Task[] {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const end = date ? Date.parse(date) : NaN
  const days = (end - today) / 86400000
  return milestones.map(([offset, category, de, en]) => ({
    id: 'starter-' + offset, category, title: lang === 'de' ? de : en,
    status: 'not-started', updatedAt: now.getTime(), updatedBy: user,
    dueDate: days >= 0
      ? new Date(end - Math.round(offset * Math.min(1, days / 365)) * 86400000).toISOString().slice(0, 10)
      : undefined,
  }))
}
