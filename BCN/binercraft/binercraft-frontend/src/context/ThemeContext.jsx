import { createContext, useContext, useEffect, useState } from 'react'

const ThemeContext = createContext(null)
function getInitialTheme() {
  try {
    const saved = localStorage.getItem('theme')
    if (saved === 'dark' || saved === 'light') return saved === 'dark'
  } catch { /* Fall back to the BinerCraft default. */ }
  return true
}

export function ThemeProvider({ children }) {
  const [isDark, setIsDark] = useState(getInitialTheme)
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', isDark)
    root.style.colorScheme = isDark ? 'dark' : 'light'
    try { localStorage.setItem('theme', isDark ? 'dark' : 'light') } catch { /* Storage may be disabled. */ }
  }, [isDark])
  const toggleTheme = () => setIsDark(value => !value)
  return <ThemeContext.Provider value={{ isDark, toggleTheme }}>{children}</ThemeContext.Provider>
}
export function useTheme() {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme must be used within a ThemeProvider')
  return context
}
