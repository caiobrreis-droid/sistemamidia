import clsx from 'clsx'
import { Check, CheckCircle2, Copy, ExternalLink, Pencil, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { uid } from '../store'
import type { WorkLink } from '../types'

const CAPTION_MAX = 2200
const HASHTAG_MAX = 30

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Older iOS / non-secure contexts.
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}

/** Instagram caption with a counter and a one-tap copy button. */
export function Caption({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [copied, setCopied] = useState(false)
  const hashtags = (value.match(/#[\p{L}\p{N}_]+/gu) ?? []).length
  const tooLong = value.length > CAPTION_MAX

  const copy = async () => {
    if (await copyText(value)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    }
  }

  return (
    <div className="rounded-2xl bg-white/[0.03] ring-1 ring-white/[0.08] focus-within:ring-white/20">
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={'Texto do post, chamada e #hashtags…'}
        className="block min-h-28 w-full resize-none [field-sizing:content] bg-transparent px-4 pt-3 pb-2 text-[16px] leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:outline-none sm:text-[13.5px]"
      />
      <div className="flex items-center gap-3 border-t border-white/[0.06] px-3 py-2">
        <span className={clsx('text-[11.5px] tabular-nums', tooLong ? 'font-semibold text-rose-300' : 'text-zinc-500')}>
          {value.length}/{CAPTION_MAX}
        </span>
        <span className={clsx('text-[11.5px] tabular-nums', hashtags > HASHTAG_MAX ? 'font-semibold text-rose-300' : 'text-zinc-500')}>
          {hashtags} {hashtags === 1 ? 'hashtag' : 'hashtags'}
        </span>
        <button
          onClick={copy}
          disabled={!value.trim()}
          className={clsx(
            'ml-auto flex h-9 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold transition-colors disabled:opacity-30',
            copied ? 'bg-emerald-400 text-[#0b0d12]' : 'bg-white text-ink-950',
          )}
        >
          {copied ? <Check className="size-3.5" strokeWidth={3} /> : <Copy className="size-3.5" />}
          {copied ? 'Copiada!' : 'Copiar legenda'}
        </button>
      </div>
    </div>
  )
}

const SERVICES: { test: RegExp; label: string; short: string; color: string }[] = [
  { test: /(^|\.)(drive|docs)\.google\.com$/, label: 'Google Drive', short: 'Dr', color: '#1fa463' },
  { test: /(^|\.)canva\.(com|link)$/, label: 'Canva', short: 'Ca', color: '#00a8b5' },
  { test: /(^|\.)capcut\.(com|net)$/, label: 'CapCut', short: 'Cc', color: '#18181b' },
  { test: /(^|\.)instagram\.com$/, label: 'Instagram', short: 'Ig', color: '#d62976' },
  { test: /(^|\.)(youtube\.com|youtu\.be)$/, label: 'YouTube', short: 'Yt', color: '#e11d1d' },
  { test: /(^|\.)tiktok\.com$/, label: 'TikTok', short: 'Tk', color: '#18181b' },
  { test: /(^|\.)(facebook\.com|fb\.watch)$/, label: 'Facebook', short: 'Fb', color: '#1877f2' },
  { test: /(^|\.)(wa\.me|whatsapp\.com)$/, label: 'WhatsApp', short: 'Wa', color: '#1da851' },
  { test: /(^|\.)dropbox\.com$/, label: 'Dropbox', short: 'Db', color: '#0061ff' },
  { test: /(^|\.)(wetransfer\.com|we\.tl)$/, label: 'WeTransfer', short: 'We', color: '#4f46e5' },
  { test: /(^|\.)figma\.com$/, label: 'Figma', short: 'Fg', color: '#a259ff' },
  { test: /(^|\.)(x|twitter)\.com$/, label: 'X', short: 'X', color: '#18181b' },
]

export function describeLink(url: string) {
  let host = ''
  try {
    host = new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return { label: url, short: '↗', color: '#52525b', host: url }
  }
  const s = SERVICES.find((x) => x.test.test(host))
  return s ? { ...s, host } : { label: host, short: host.slice(0, 2).toUpperCase(), color: '#52525b', host }
}

export function normalizeUrl(raw: string) {
  const t = raw.trim()
  if (!t) return null
  const url = /^https?:\/\//i.test(t) ? t : `https://${t}`
  try {
    new URL(url)
    return url
  } catch {
    return null
  }
}

function LinkBadge({ url }: { url: string }) {
  const d = describeLink(url)
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-xl text-[11px] font-bold text-[#fff]" style={{ background: d.color }}>
      {d.short}
    </span>
  )
}

function AddUrl({ placeholder, onAdd }: { placeholder: string; onAdd: (url: string) => void }) {
  const [value, setValue] = useState('')
  const [bad, setBad] = useState(false)
  const add = () => {
    const url = normalizeUrl(value)
    if (!url) return setBad(!!value.trim())
    onAdd(url)
    setValue('')
    setBad(false)
  }
  return (
    <div className={clsx('flex items-center gap-2 rounded-2xl bg-white/[0.03] p-1.5 pl-3 ring-1', bad ? 'ring-rose-400/50' : 'ring-white/[0.08] focus-within:ring-white/20')}>
      <Plus className="size-4 shrink-0 text-zinc-600" />
      <input
        value={value}
        onChange={(e) => (setValue(e.target.value), setBad(false))}
        onKeyDown={(e) => e.key === 'Enter' && add()}
        onPaste={(e) => {
          // Pasting a link is the common case on phones: add it right away.
          const text = e.clipboardData.getData('text')
          const url = normalizeUrl(text)
          if (url && !value) {
            e.preventDefault()
            onAdd(url)
          }
        }}
        inputMode="url"
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-[16px] text-zinc-200 placeholder:text-zinc-600 focus:outline-none sm:text-[13.5px]"
      />
      <button onClick={add} disabled={!value.trim()} className="h-8 rounded-xl bg-white/10 px-3 text-[12px] font-medium text-zinc-200 disabled:opacity-30">
        Adicionar
      </button>
    </div>
  )
}

/** Drive, Canva, CapCut… links that open straight in the app on the phone. */
export function WorkLinks({ links, onChange }: { links: WorkLink[]; onChange: (l: WorkLink[]) => void }) {
  return (
    <div className="space-y-2">
      {links.map((l) => {
        const d = describeLink(l.url)
        return (
          <div key={l.id} className="group flex items-center gap-3 rounded-2xl p-1.5 pr-2 hover:bg-white/[0.03]">
            <LinkBadge url={l.url} />
            <a href={l.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1">
              <span className="block text-[13px] font-medium text-zinc-100">{d.label}</span>
              <span className="block truncate text-[11.5px] text-zinc-500">{l.url.replace(/^https?:\/\/(www\.)?/, '')}</span>
            </a>
            <a href={l.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${d.label}`} className="grid size-8 place-items-center rounded-xl text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100">
              <ExternalLink className="size-3.5" />
            </a>
            <button onClick={() => onChange(links.filter((x) => x.id !== l.id))} aria-label="Remover link" className="grid size-8 place-items-center rounded-xl text-zinc-600 hover:bg-white/[0.06] hover:text-rose-300">
              <X className="size-3.5" />
            </button>
          </div>
        )
      })}
      <AddUrl placeholder="Cole o link do Drive, Canva, CapCut…" onAdd={(url) => onChange([...links, { id: uid(), url }])} />
    </div>
  )
}

/** Links of the posts once they're live: the card becomes a record of what was published. */
export function PostLinks({ urls, onChange }: { urls: string[]; onChange: (u: string[]) => void }) {
  return (
    <div className="space-y-2">
      {urls.map((url) => {
        const d = describeLink(url)
        return (
          <div key={url} className="flex items-center gap-3 rounded-2xl bg-emerald-400/[0.06] p-1.5 pr-2 ring-1 ring-emerald-400/20">
            <LinkBadge url={url} />
            <a href={url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[13px] font-medium text-emerald-200">
                <CheckCircle2 className="size-3.5" /> Publicado no {d.label}
              </span>
              <span className="block truncate text-[11.5px] text-zinc-500">{url.replace(/^https?:\/\/(www\.)?/, '')}</span>
            </a>
            <button onClick={() => onChange(urls.filter((x) => x !== url))} aria-label="Remover link" className="grid size-8 place-items-center rounded-xl text-zinc-600 hover:bg-white/[0.06] hover:text-rose-300">
              <X className="size-3.5" />
            </button>
          </div>
        )
      })}
      <AddUrl placeholder="Cole o link do post publicado" onAdd={(url) => !urls.includes(url) && onChange([...urls, url])} />
    </div>
  )
}

/** Big Aprovar / Pedir ajuste buttons while the card waits for approval. */
export function ReviewBar({ onApprove, onChanges }: { onApprove: () => void; onChanges: (note: string) => void }) {
  const [asking, setAsking] = useState(false)
  const [note, setNote] = useState('')

  return (
    <div className="rounded-3xl bg-amber-400/[0.08] p-4 ring-1 ring-amber-400/25">
      <p className="text-[13px] font-semibold text-amber-100">Esta peça está aguardando aprovação</p>
      <p className="mt-0.5 text-[12px] text-zinc-400">Veja os arquivos abaixo e decida. Quem é responsável recebe a notificação.</p>
      {asking ? (
        <div className="mt-3 space-y-2">
          <textarea
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="O que precisa mudar?"
            className="block min-h-20 w-full resize-none [field-sizing:content] rounded-2xl bg-black/20 px-3.5 py-2.5 text-[16px] text-zinc-100 ring-1 ring-white/10 placeholder:text-zinc-500 focus:ring-white/25 focus:outline-none sm:text-[13.5px]"
          />
          <div className="flex gap-2">
            <button
              onClick={() => note.trim() && onChanges(note.trim())}
              disabled={!note.trim()}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-amber-400 text-[13.5px] font-semibold text-[#0b0d12] disabled:opacity-40"
            >
              <Pencil className="size-4" /> Devolver para ajuste
            </button>
            <button onClick={() => setAsking(false)} className="h-11 rounded-2xl px-4 text-[13px] text-zinc-400 hover:bg-white/[0.05]">
              Voltar
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={onApprove} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-[14px] font-semibold text-[#fff] transition-transform active:scale-[0.98]">
            <Check className="size-4" strokeWidth={3} /> Aprovar
          </button>
          <button onClick={() => setAsking(true)} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-white/[0.06] text-[14px] font-semibold text-zinc-100 ring-1 ring-white/10 transition-transform active:scale-[0.98]">
            <Pencil className="size-4" /> Pedir ajuste
          </button>
        </div>
      )}
    </div>
  )
}
