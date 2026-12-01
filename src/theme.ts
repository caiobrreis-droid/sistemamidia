import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'
const KEY = 'sm-theme'
const listeners = new Set<() => void>()

/** Light is the default; the choice is cached locally so the right theme paints before login. */
export function getTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b0d12' : '#f3f4f7')
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    /* storage unavailable: theme still applies for this visit */
  }
  listeners.forEach((l) => l())
}

export function useTheme() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    getTheme,
  )
}

/** Tell CSS whether the background behind the UI is light or dark (drives `.on-bg` text). */
export function setBackgroundTone(tone: 'light' | 'dark') {
  document.documentElement.dataset.bgTone = tone
}
