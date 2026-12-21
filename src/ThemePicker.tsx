import { native } from './native'
import { useEffect, useState } from 'react'
import { Palette } from 'lucide-react'
import { useStore } from './store'

export default function ThemePicker() {
  const { lang } = useStore()
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('wedding-theme')
      if (saved === 'garden' || saved === 'cherry' || (native && (saved === 'orange' || saved === 'pink'))) return saved
    } catch { /* Optional preference */ }
    return 'chateau'
  })
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('wedding-theme', theme)
    } catch { /* Optional preference */ }
  }, [theme])
  return <label className="theme-picker" title="Design">
    <Palette size={19} />
    <select aria-label="Design" value={theme} onChange={e => setTheme(e.target.value)}>
      <option value="chateau">Château</option>
      <option value="cherry">{lang === 'de' ? 'Rosé' : 'Rose'}</option>
      <option value="garden">{lang === 'de' ? 'Garten' : 'Garden'}</option>
      {native && <><option value="orange">Orange</option><option value="pink">Pink</option></>}
    </select>
  </label>
}
