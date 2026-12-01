import clsx from 'clsx'
import { AnimatePresence, motion } from 'motion/react'
import { Download, FileText, Loader2, Mic, Play, Share2, Square, Trash2, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api, uploadFile } from '../api'
import type { Attachment, Card, Member } from '../types'
import { timeAgo } from '../utils'
import { useToast } from './Toast'

export const kindOf = (mime: string) =>
  mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : 'file'

export function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1048576).toFixed(bytes < 10 * 1048576 ? 1 : 0)} MB`
  return `${(bytes / 1073741824).toFixed(1)} GB`
}

interface Upload {
  id: number
  name: string
  progress: number
}

/** Upload queue shared by files and voice notes. */
function useUploads(cardId: string, onChanged: () => void) {
  const toast = useToast()
  const [uploads, setUploads] = useState<Upload[]>([])
  const n = useRef(0)

  const send = async (blob: Blob, name: string, voice = false) => {
    const id = ++n.current
    setUploads((u) => [...u, { id, name, progress: 0 }])
    try {
      await uploadFile(cardId, blob, name, { voice, onProgress: (p) => setUploads((u) => u.map((x) => (x.id === id ? { ...x, progress: p } : x))) })
      onChanged()
    } catch (e) {
      toast(`${name}: ${(e as Error).message}`)
    } finally {
      setUploads((u) => u.filter((x) => x.id !== id))
    }
  }
  return { uploads, send }
}

function UploadRows({ uploads }: { uploads: Upload[] }) {
  if (!uploads.length) return null
  return (
    <ul className="mt-3 space-y-2">
      {uploads.map((u) => (
        <li key={u.id} className="rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-white/[0.06]">
          <div className="flex items-center gap-2 text-[12.5px] text-zinc-300">
            <Loader2 className="size-3.5 animate-spin text-emerald-300" />
            <span className="min-w-0 flex-1 truncate">{u.name}</span>
            <span className="tabular-nums text-zinc-500">{Math.round(u.progress * 100)}%</span>
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full rounded-full bg-emerald-400 transition-[width] duration-200" style={{ width: `${u.progress * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Videos, photos and other files of the card, with upload from gallery/camera. */
export function Attachments({ card, members, onChanged }: { card: Card; members: Member[]; onChanged: () => void }) {
  const files = (card.attachments ?? []).filter((a) => !a.voice)
  const inputRef = useRef<HTMLInputElement>(null)
  const { uploads, send } = useUploads(card.id, onChanged)
  const [open, setOpen] = useState<Attachment | null>(null)

  const pick = (list: FileList | null) => {
    for (const f of Array.from(list ?? [])) send(f, f.name)
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <div>
      {files.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {files.map((a) => (
            <li key={a.id}>
              <button
                onClick={() => setOpen(a)}
                className="group relative block aspect-[4/5] w-full overflow-hidden rounded-2xl bg-white/[0.04] ring-1 ring-white/[0.08] transition-shadow hover:ring-white/20"
              >
                <Thumb a={a} />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 pt-6 pb-1.5 text-left">
                  <span className="block truncate text-[11px] font-medium text-[#fff]">{a.name}</span>
                  <span className="block text-[10px] text-[#fff]/70">{formatSize(a.size)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <UploadRows uploads={uploads} />
      <button
        onClick={() => inputRef.current?.click()}
        className={clsx(
          'flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 py-3.5 text-[13px] font-medium text-zinc-300 transition-colors hover:border-white/30 hover:bg-white/[0.03]',
          (files.length > 0 || uploads.length > 0) && 'mt-3',
        )}
      >
        <Upload className="size-4" /> Enviar vídeo, foto ou arquivo
      </button>
      <input ref={inputRef} type="file" multiple accept="video/*,image/*,audio/*,application/pdf,.zip,.psd,.ai,.prproj" hidden onChange={(e) => pick(e.target.files)} />

      {/* Portal: the card dialog is animated (transformed), which would trap a fixed overlay inside it. */}
      {createPortal(
        <AnimatePresence>{open && <Viewer a={open} members={members} onClose={() => setOpen(null)} onDeleted={onChanged} />}</AnimatePresence>,
        document.body,
      )}
    </div>
  )
}

function Thumb({ a }: { a: Attachment }) {
  const kind = kindOf(a.mime)
  if (kind === 'image') return <img src={a.url} alt="" loading="lazy" className="size-full object-cover" />
  if (kind === 'video')
    return (
      <>
        {/* "#t=0.1" makes phones show a frame instead of a black box. */}
        <video src={`${a.url}#t=0.1`} preload="metadata" muted playsInline className="size-full object-cover" />
        <span className="absolute top-2 left-2 grid size-7 place-items-center rounded-full bg-black/55 text-[#fff] backdrop-blur">
          <Play className="size-3.5 fill-current" />
        </span>
      </>
    )
  return (
    <span className="grid size-full place-items-center text-zinc-400">
      {kind === 'audio' ? <Mic className="size-7" /> : <FileText className="size-7" />}
    </span>
  )
}

type ShareState = 'idle' | 'loading' | 'ready'

/** Sends the real file to Instagram/WhatsApp/etc. through the phone's share sheet. */
function useShare(a: Attachment) {
  const toast = useToast()
  const [state, setState] = useState<ShareState>('idle')
  const file = useRef<File | null>(null)
  const canShareFiles = typeof navigator !== 'undefined' && 'canShare' in navigator

  const share = async () => {
    try {
      if (!file.current) {
        setState('loading')
        const blob = await (await fetch(a.url)).blob()
        file.current = new File([blob], a.name, { type: a.mime })
      }
      if (!navigator.canShare?.({ files: [file.current] })) {
        setState('idle')
        window.location.href = `${a.url}?download=1`
        return
      }
      await navigator.share({ files: [file.current] })
      setState('idle')
    } catch (e) {
      const name = (e as Error).name
      // Phones only allow sharing right after a tap; downloading took too long, so ask for one more tap.
      if (name === 'NotAllowedError' && file.current) return setState('ready')
      setState('idle')
      if (name !== 'AbortError') toast('Não foi possível compartilhar. Tente baixar o arquivo.')
    }
  }
  return { state, share, canShareFiles }
}

function Viewer({ a, members, onClose, onDeleted }: { a: Attachment; members: Member[]; onClose: () => void; onDeleted: () => void }) {
  const toast = useToast()
  const kind = kindOf(a.mime)
  const who = members.find((m) => m.id === a.userId)
  const { state, share, canShareFiles } = useShare(a)
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const remove = async () => {
    try {
      await api.deleteFile(a.id)
      onDeleted()
      onClose()
    } catch (e) {
      toast((e as Error).message)
    }
  }

  return (
    <motion.div
      className="fixed inset-0 z-[70] flex flex-col bg-[#050608]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
    >
      <div className="flex items-center gap-3 px-4 pt-[calc(env(safe-area-inset-top)+12px)] pb-3 text-[#fff]">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-medium">{a.name}</p>
          <p className="text-[11.5px] text-[#fff]/60">
            {formatSize(a.size)} · {who?.name.split(' ')[0] ?? 'Alguém'} · {timeAgo(a.createdAt)}
          </p>
        </div>
        <button onClick={onClose} aria-label="Fechar" className="grid size-10 place-items-center rounded-full bg-[#fff]/10 hover:bg-[#fff]/20">
          <X className="size-5" />
        </button>
      </div>

      <div className="grid min-h-0 flex-1 place-items-center px-2" onClick={(e) => e.target === e.currentTarget && onClose()}>
        {kind === 'image' && <img src={a.url} alt={a.name} className="max-h-full max-w-full rounded-lg object-contain" />}
        {kind === 'video' && <video src={a.url} controls autoPlay playsInline className="max-h-full max-w-full rounded-lg" />}
        {kind === 'audio' && <audio src={a.url} controls autoPlay className="w-full max-w-md" />}
        {kind === 'file' && (
          <div className="text-center text-[#fff]/80">
            <FileText className="mx-auto size-14" />
            <p className="mt-3 text-[13px]">Sem pré-visualização. Baixe para abrir.</p>
          </div>
        )}
      </div>

      <div className="flex items-center justify-center gap-2 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+16px)]">
        {canShareFiles && (
          <button
            onClick={share}
            disabled={state === 'loading'}
            className={clsx(
              'flex h-12 flex-1 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition-colors sm:flex-none',
              state === 'ready' ? 'animate-pulse bg-emerald-400 text-[#0b0d12]' : 'bg-[#fff] text-[#0b0d12]',
            )}
          >
            {state === 'loading' ? <Loader2 className="size-4 animate-spin" /> : <Share2 className="size-4" />}
            {state === 'loading' ? 'Preparando…' : state === 'ready' ? 'Toque para compartilhar' : 'Compartilhar'}
          </button>
        )}
        <a
          href={`${a.url}?download=1`}
          download={a.name}
          className="flex h-12 items-center justify-center gap-2 rounded-full bg-[#fff]/10 px-5 text-[14px] font-medium text-[#fff] hover:bg-[#fff]/20"
        >
          <Download className="size-4" /> <span className={clsx(canShareFiles && 'hidden sm:inline')}>Baixar</span>
        </a>
        {confirm ? (
          <button onClick={remove} className="h-12 rounded-full bg-rose-600 px-5 text-[14px] font-semibold text-[#fff]">
            Excluir de vez
          </button>
        ) : (
          <button onClick={() => setConfirm(true)} aria-label="Excluir arquivo" className="grid size-12 place-items-center rounded-full bg-[#fff]/10 text-[#fff] hover:bg-rose-600">
            <Trash2 className="size-4" />
          </button>
        )}
      </div>
    </motion.div>
  )
}

function pickMime() {
  if (typeof MediaRecorder === 'undefined') return null
  for (const t of ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg']) if (MediaRecorder.isTypeSupported(t)) return t
  return ''
}

/** Record a voice note for the briefing, like on WhatsApp. */
export function VoiceNotes({ card, members, onChanged }: { card: Card; members: Member[]; onChanged: () => void }) {
  const toast = useToast()
  const notes = (card.attachments ?? []).filter((a) => a.voice)
  const { uploads, send } = useUploads(card.id, onChanged)
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const rec = useRef<{ mr: MediaRecorder; chunks: Blob[]; cancel: boolean; stream: MediaStream; timer: number } | null>(null)
  const supported = pickMime() !== null && !!navigator.mediaDevices?.getUserMedia

  useEffect(() => () => stopAll(true), [])

  function stopAll(cancel: boolean) {
    const r = rec.current
    if (!r) return
    r.cancel = cancel
    clearInterval(r.timer)
    if (r.mr.state !== 'inactive') r.mr.stop()
    r.stream.getTracks().forEach((t) => t.stop())
  }

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mime = pickMime() || undefined
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      const r = { mr, chunks: [] as Blob[], cancel: false, stream, timer: 0 }
      mr.ondataavailable = (e) => e.data.size && r.chunks.push(e.data)
      mr.onstop = () => {
        setRecording(false)
        rec.current = null
        if (r.cancel || !r.chunks.length) return
        const type = mr.mimeType || mime || 'audio/webm'
        const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'
        const when = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '')
        send(new Blob(r.chunks, { type: type.split(';')[0] }), `Áudio ${when}.${ext}`.replace(/[/:]/g, '-'), true)
      }
      setSeconds(0)
      r.timer = window.setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= 300) stopAll(false) // 5 minutes max
          return s + 1
        })
      }, 1000)
      rec.current = r
      mr.start(1000)
      setRecording(true)
    } catch {
      toast('Permita o acesso ao microfone para gravar o áudio.')
    }
  }

  if (!supported && notes.length === 0) return null

  return (
    <div className="mt-3 space-y-2">
      {notes.map((a) => {
        const who = members.find((m) => m.id === a.userId)
        return (
          <div key={a.id} className="flex items-center gap-2 rounded-2xl bg-white/[0.03] p-2 pl-3 ring-1 ring-white/[0.06]">
            <Mic className="size-4 shrink-0 text-emerald-300" />
            <div className="min-w-0 flex-1">
              <audio src={a.url} controls preload="metadata" className="h-9 w-full" />
              <p className="px-1 text-[11px] text-zinc-500">
                {who?.name.split(' ')[0] ?? 'Alguém'} · {timeAgo(a.createdAt)}
              </p>
            </div>
            <DeleteVoice id={a.id} onDeleted={onChanged} />
          </div>
        )
      })}
      <UploadRows uploads={uploads} />
      {supported &&
        (recording ? (
          <div className="flex items-center gap-3 rounded-2xl bg-rose-500/10 p-2 pl-4 ring-1 ring-rose-400/25">
            <span className="size-2.5 animate-pulse rounded-full bg-rose-500" />
            <span className="flex-1 text-[13px] font-medium text-rose-200 tabular-nums">
              Gravando {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
            </span>
            <button onClick={() => stopAll(true)} className="rounded-xl px-3 py-2 text-[12.5px] text-zinc-400 hover:bg-white/[0.05]">
              Cancelar
            </button>
            <button onClick={() => stopAll(false)} className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-[12.5px] font-semibold text-[#fff]">
              <Square className="size-3 fill-current" /> Enviar
            </button>
          </div>
        ) : (
          <button onClick={start} className="flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] font-medium text-zinc-400 ring-1 ring-white/[0.1] transition-colors hover:bg-white/[0.05] hover:text-zinc-100">
            <Mic className="size-3.5" /> Gravar áudio
          </button>
        ))}
    </div>
  )
}

function DeleteVoice({ id, onDeleted }: { id: string; onDeleted: () => void }) {
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  const remove = () => api.deleteFile(id).then(onDeleted, (e: Error) => toast(e.message))
  return confirm ? (
    <button onClick={remove} className="rounded-xl bg-rose-600 px-2.5 py-1.5 text-[11.5px] font-semibold text-[#fff]">
      Excluir
    </button>
  ) : (
    <button onClick={() => setConfirm(true)} aria-label="Excluir áudio" className="grid size-8 place-items-center rounded-xl text-zinc-500 hover:bg-white/[0.05] hover:text-rose-300">
      <Trash2 className="size-3.5" />
    </button>
  )
}

