import { createContext } from 'react'

/**
 * Value shape: { color, mode, colorPicked, setColor(hex), setMode(mode),
 * toggleMode() }. Until a colour is picked, it moves to the next preset on its
 * own every 30 seconds.
 */
export const ThemeContext = createContext(null)
