import { useEffect } from 'react'
import type { Background } from './types'
import { setBackgroundTone, type Theme } from './theme'

type Glow = [position: string, rgb: string, strength: number]

interface Preset {
  id: string
  name: string
  glows: Glow[]
  dark: string
  light: string
}

/** Ready-made backgrounds: soft colored glows over a base that matches the light or dark theme. */
export const PRESETS: Preset[] = [
  { id: 'aurora', name: 'Aurora', dark: '#07080b', light: '#f3f4f7', glows: [['10% -10%', '16 185 129', 0.16], ['90% -20%', '59 130 246', 0.16], ['50% 120%', '168 85 247', 0.08]] },
  { id: 'oceano', name: 'Oceano', dark: '#061018', light: '#eef6fb', glows: [['0% 0%', '14 165 233', 0.32], ['100% 100%', '20 184 166', 0.26]] },
  { id: 'por-do-sol', name: 'Pôr do sol', dark: '#140a0c', light: '#fdf3ef', glows: [['100% 0%', '251 146 60', 0.3], ['0% 100%', '244 63 94', 0.28]] },
  { id: 'ametista', name: 'Ametista', dark: '#0e0815', light: '#f6f1fb', glows: [['20% 0%', '168 85 247', 0.32], ['90% 100%', '236 72 153', 0.22]] },
  { id: 'floresta', name: 'Floresta', dark: '#07110b', light: '#f0f7f1', glows: [['0% 100%', '34 197 94', 0.26], ['100% 0%', '132 204 22', 0.14]] },
  { id: 'ouro', name: 'Dourado', dark: '#0f0c06', light: '#fbf7ec', glows: [['50% -20%', '234 179 8', 0.26], ['100% 100%', '180 83 9', 0.2]] },
  { id: 'meia-noite', name: 'Meia-noite', dark: '#070915', light: '#f0f1fa', glows: [['50% 120%', '79 70 229', 0.3], ['0% 0%', '56 189 248', 0.1]] },
  { id: 'grafite', name: 'Neutro', dark: '#0b0c0f', light: '#f4f4f5', glows: [['50% 0%', '128 128 128', 0.08]] },
]

export function presetCss(p: Preset, theme: Theme) {
  // Glows read stronger on white, so tone them down in the light theme.
  const k = theme === 'light' ? 0.65 : 1
  const layers = p.glows.map(([pos, rgb, a]) => `radial-gradient(70rem 40rem at ${pos}, rgb(${rgb} / ${(a * k).toFixed(3)}), transparent 60%)`)
  return [...layers, theme === 'light' ? p.light : p.dark].join(', ')
}

export const DEFAULT_BACKGROUND: Background = { source: { kind: 'preset', id: 'aurora' }, dim: 0, blur: false }

/** CSS `background` for a background choice (without the veil). */
export function backgroundCss(bg: Background, theme: Theme): string {
  const s = bg.source
  if (s.kind === 'color') return s.color
  if (s.kind === 'image') return `center / cover no-repeat url("${s.url}"), ${theme === 'light' ? '#f3f4f7' : '#07080b'}`
  return presetCss(PRESETS.find((p) => p.id === s.id) ?? PRESETS[0], theme)
}

/** The veil lightens photos in the light theme and darkens them in the dark theme. */
export const veilColor = (theme: Theme) => (theme === 'light' ? '#ffffff' : '#000000')

function hexLuma(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return 0.5
  const n = parseInt(m[1], 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Is the background, as actually seen (after the veil), light or dark? */
export function backgroundTone(bg: Background, theme: Theme): 'light' | 'dark' {
  const s = bg.source
  let luma: number
  if (s.kind === 'preset') luma = theme === 'light' ? 0.95 : 0.04
  else if (s.kind === 'color') luma = hexLuma(s.color)
  else luma = s.luma ?? 0.4
  const veil = theme === 'light' ? 1 : 0
  const seen = luma * (1 - bg.dim) + veil * bg.dim
  return seen > 0.55 ? 'light' : 'dark'
}

/** Fixed layer painted behind the whole app; also publishes the background tone for `.on-bg` text. */
export function Backdrop({ bg, theme }: { bg: Background; theme: Theme }) {
  const tone = backgroundTone(bg, theme)
  useEffect(() => setBackgroundTone(tone), [tone])

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-ink-950">
      <div
        className="absolute inset-0 transition-[background] duration-500"
        style={{
          background: backgroundCss(bg, theme),
          // Slight overscan so the blur doesn't show soft edges.
          ...(bg.blur ? { filter: 'blur(18px)', transform: 'scale(1.08)' } : null),
        }}
      />
      <div className="absolute inset-0 transition-opacity duration-300" style={{ opacity: bg.dim, background: veilColor(theme) }} />
    </div>
  )
}

/**
 * Downscale an uploaded photo to a JPEG data URL small enough to store with the user,
 * and measure its average brightness (0–1) so text on top can pick a readable color.
 */
export async function compressImage(file: File, maxSide = 1920, quality = 0.82): Promise<{ url: string; luma: number }> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

  // Average brightness from a tiny copy (fast and good enough).
  const probe = document.createElement('canvas')
  probe.width = probe.height = 24
  const pctx = probe.getContext('2d')!
  pctx.drawImage(bitmap, 0, 0, 24, 24)
  const px = pctx.getImageData(0, 0, 24, 24).data
  let sum = 0
  for (let i = 0; i < px.length; i += 4) sum += (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255
  bitmap.close()

  return { url: canvas.toDataURL('image/jpeg', quality), luma: sum / (px.length / 4) }
}
