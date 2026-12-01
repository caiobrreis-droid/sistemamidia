import clsx from 'clsx'
import { motion } from 'motion/react'
import { FileText, Inbox, Loader2, Mic, Play, Search, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { uploadFile } from '../api'
import type { BoardState } from '../types'
import { kindOf } from './Attachments'

const CACHE = 'share-inbox'

/** Files shared to the app from the phone's gallery (Android), stashed by the service worker. */
export async function readSharedFiles() {
  if (!('caches' in window)) return { files: [] as File[], text: '' }
  const cache = await caches.open(CACHE)
  const files: File[] = []
  let text = ''
  for (const req of await cache.keys()) {
    const res = await cache.match(req)
    if (!res) continue
    if (new URL(req.url).pathname === '/shared/text') text = await res.text()
    else {
      const blob = await res.blob()
      const name = decodeURIComponent(res.headers.get('X-Name') || 'arquivo')
      files.push(new File([blob], name, { type: res.headers.get('Content-Type') || blob.type }))
    }
  }
  return { files, text }
}

export const clearSharedFiles = () => ('caches' in window ? caches.delete(CACHE) : Promise.resolve(false))

interface Props {
  files: File[]
  text: string
  state: BoardState
  createCard: (title: string) => Promise<string>
  onDone: (cardId: string | null) => void
  onError: (msg: string) => void
}

export function ShareInbox({ files, text, state, createCard, onDone, onError }: Props) {
  const [mode, setMode] = useState<'new' | 'existing'>('new')
  const [title, setTitle] = useState(() => text.split('\n')[0]?.slice(0, 120) || 'Nova pauta')
  const [query, setQuery] = useState('')
  const [target, setTarget] = useState<string | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const previews = useMemo(() => files.map((f) => ({ f, url: URL.createObjectURL(f) })), [files])
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews])

  const open = state.columns
    .filter((c) => c.id !== 'concluido')
    .flatMap((c) => c.cardIds.map((id) => ({ card: state.cards[id], column: c })))
    .filter((e) => e.card && e.card.title.toLowerCase().includes(query.trim().toLowerCase()))

  const send = async () => {
    try {
      setProgress(0)
      const cardId = mode === 'new' ? await createCard(title.trim() || 'Nova pauta') : target
      if (!cardId) return setProgress(null)
      const total = files.reduce((s, f) => s + f.size, 0) || 1
      let done = 0
      for (const f of files) {
        await uploadFile(cardId, f, f.name, { onProgress: (p) => setProgress((done + p * f.size) / total) })
        done += f.size
      }
      await clearSharedFiles()
      onDone(cardId)
    } catch (e) {
      setProgress(null)
      onError((e as Error).message)
    }
  }

  const discard = async () => {
    await clearSharedFiles()
    onDone(null)
  }

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Arquivos recebidos"
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-ink-900 p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] ring-1 ring-white/10 sm:rounded-[28px]"
      >
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-2xl bg-emerald-400/15 text-emerald-300">
            <Inbox className="size-5" />
          </span>
          <div className="flex-1">
            <p className="text-[15px] font-semibold text-zinc-100">
              {files.length} {files.length === 1 ? 'arquivo recebido' : 'arquivos recebidos'}
            </p>
            <p className="text-[12px] text-zinc-500">Escolha em qual pauta guardar.</p>
          </div>
          <button onClick={discard} aria-label="Descartar" className="grid size-9 place-items-center rounded-full text-zinc-400 hover:bg-white/[0.06]">
            <X className="size-4" />
          </button>
        </div>

        <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto">
          {previews.map(({ f, url }) => {
            const kind = kindOf(f.type)
            return (
              <div key={url} className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-white/[0.05] ring-1 ring-white/10">
                {kind === 'image' && <img src={url} alt="" className="size-full object-cover" />}
                {kind === 'video' && (
                  <>
                    <video src={`${url}#t=0.1`} muted playsInline preload="metadata" className="size-full object-cover" />
                    <Play className="absolute top-1.5 left-1.5 size-3.5 fill-current text-[#fff]" />
                  </>
                )}
                {kind === 'audio' && <Mic className="m-auto mt-7 size-6 text-zinc-400" />}
                {kind === 'file' && <FileText className="m-auto mt-7 size-6 text-zinc-400" />}
              </div>
            )
          })}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-white/[0.03] p-1 ring-1 ring-white/[0.06]">
          {(['new', 'existing'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={clsx('rounded-lg py-2 text-[13px] font-medium transition-colors', mode === m ? 'bg-white/10 text-white' : 'text-zinc-500')}
            >
              {m === 'new' ? 'Nova pauta' : 'Pauta existente'}
            </button>
          ))}
        </div>

        {mode === 'new' ? (
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título da pauta"
            className="mt-3 h-12 w-full rounded-2xl bg-white/[0.03] px-4 text-[16px] text-zinc-100 ring-1 ring-white/[0.08] focus:ring-white/20 focus:outline-none"
          />
        ) : (
          <div className="mt-3">
            <label className="flex h-11 items-center gap-2 rounded-2xl bg-white/[0.03] px-3 ring-1 ring-white/[0.08]">
              <Search className="size-4 text-zinc-500" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar pauta…" className="flex-1 bg-transparent text-[16px] text-zinc-100 focus:outline-none" />
            </label>
            <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto">
              {open.map(({ card, column }) => (
                <li key={card.id}>
                  <button
                    onClick={() => setTarget(card.id)}
                    className={clsx('flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13.5px]', target === card.id ? 'bg-white/10 text-white' : 'text-zinc-300 hover:bg-white/[0.04]')}
                  >
                    <span className="size-2 shrink-0 rounded-full" style={{ background: column.accent }} />
                    <span className="min-w-0 flex-1 truncate">{card.title}</span>
                    <span className="text-[11px] text-zinc-500">{column.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          onClick={send}
          disabled={progress !== null || (mode === 'existing' && !target)}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[14px] font-semibold text-ink-950 disabled:opacity-50"
        >
          {progress !== null ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Enviando {Math.round(progress * 100)}%
            </>
          ) : (
            'Guardar na pauta'
          )}
        </button>
      </motion.div>
    </motion.div>
  )
}
