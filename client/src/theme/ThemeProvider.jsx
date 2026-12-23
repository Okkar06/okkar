import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { applyTheme } from './applyTheme.js'
import { normalizeHex } from './color.js'
import { AUTO_CYCLE_MS, LIGHT_QUERY, THEME_MODES, findPreset, nextPresetColor, systemMode } from './presets.js'
import { THEME_STORAGE_KEY, parseStoredTheme, readStoredTheme, writeStoredTheme } from './storage.js'
import { ThemeContext } from './ThemeContext.js'

const sameTheme = (a, b) =>
  a.color === b.color &&
  a.mode === b.mode &&
  a.colorPicked === b.colorPicked &&
  a.followsSystem === b.followsSystem

const pageVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden'

/**
 * Owns the one piece of theme state (see sanitizeTheme) and keeps <html>, the
 * stored choice and every open tab in step with it.
 */
function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(readStoredTheme)
  const [visible, setVisible] = useState(pageVisible)

  // Layout effect: the tokens are on <html> before the browser paints.
  useLayoutEffect(() => {
    const palette = applyTheme(theme)
    writeStoredTheme(theme, palette)
  }, [theme])

  useEffect(() => {
    const adopt = (next) => {
      if (next) setTheme((current) => (sameTheme(current, next) ? current : next))
    }

    // Another tab changed the theme.
    const handleStorage = (event) => {
      if (event.key === THEME_STORAGE_KEY) adopt(parseStoredTheme(event.newValue))
    }

    const handleVisibility = () => setVisible(pageVisible())

    // Restored from the back/forward cache: the choice may have changed since.
    const handlePageShow = (event) => {
      if (event.persisted) adopt(readStoredTheme())
    }

    // The device switched between light and dark: follow it, unless the
    // visitor has already chosen with the toggle.
    const handleSystemMode = () =>
      setTheme((current) => {
        const mode = systemMode()
        return current.followsSystem && current.mode !== mode ? { ...current, mode } : current
      })

    const systemLight = window.matchMedia?.(LIGHT_QUERY)
    systemLight?.addEventListener?.('change', handleSystemMode)
    window.addEventListener('storage', handleStorage)
    window.addEventListener('pageshow', handlePageShow)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      systemLight?.removeEventListener?.('change', handleSystemMode)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener('pageshow', handlePageShow)
    }
  }, [])

  // Auto-cycle: move to the next preset after AUTO_CYCLE_MS, until the visitor
  // picks a colour. From then on their choice stays (WCAG 2.2.2: anything that
  // changes on its own needs a way to stop it). It waits while the tab is
  // hidden so a background tab does not churn through colours.
  useEffect(() => {
    if (!visible || theme.colorPicked) return undefined
    const timer = setTimeout(() => {
      setTheme((current) => ({ ...current, color: nextPresetColor(current.color) }))
    }, AUTO_CYCLE_MS)
    return () => clearTimeout(timer)
  }, [visible, theme.color, theme.colorPicked])

  const setColor = useCallback((value) => {
    // Only the picker's presets are accepted.
    const color = findPreset(normalizeHex(value))?.color
    if (!color) return
    // Picking the colour already showing counts too: it means "keep this one".
    setTheme((current) =>
      current.color === color && current.colorPicked ? current : { ...current, color, colorPicked: true },
    )
  }, [])

  const setMode = useCallback((mode) => {
    if (!THEME_MODES.includes(mode)) return
    setTheme((current) =>
      current.mode === mode && !current.followsSystem ? current : { ...current, mode, followsSystem: false },
    )
  }, [])

  const toggleMode = useCallback(() => {
    setTheme((current) => ({
      ...current,
      mode: current.mode === 'dark' ? 'light' : 'dark',
      followsSystem: false,
    }))
  }, [])

  const value = useMemo(
    () => ({ color: theme.color, mode: theme.mode, colorPicked: theme.colorPicked, setColor, setMode, toggleMode }),
    [theme, setColor, setMode, toggleMode],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export default ThemeProvider
