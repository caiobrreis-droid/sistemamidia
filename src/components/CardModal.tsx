import clsx from 'clsx'
import { motion } from 'motion/react'
import {
  CalendarDays,
  Check,
  ChevronDown,
  History as HistoryIcon,
  ImagePlus,
  Hash,
  Layers,
  Link2,
  ListChecks,
  MessageCircle,
  Paperclip,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { BoardState, Card, CardEvent, Mandato, Prioridade } from '../types'
import { FORMATO_GRUPOS, formatosOf, MANDATOS, missingSteps } from '../data/constants'
import { Attachments, VoiceNotes } from './Attachments'
import { Caption, PostLinks, ReviewBar, WorkLinks } from './Publication'
import { findColumnOf, uid, type Action } from '../store'
import { api } from '../api'
import { formatDateTime, timeAgo } from '../utils'
import { Avatar } from './Avatar'
import { RichText } from './RichText'

interface Props {
  card: Card
  state: BoardState
  currentUserId: string
  dispatch: (a: Action) => void
  onClose: () => void
  /** Attachments live on the server: refetch the board after an upload or delete. */
  onFilesChanged: () => void
}

const PRIORIDADES: { id: Prioridade; label: string }[] = [
  { id: 'baixa', label: 'Baixa' },
  { id: 'media', label: 'Média' },
  { id: 'alta', label: 'Urgente' },
]

export function CardModal({ card, state, currentUserId, dispatch, onClose, onFilesChanged }: Props) {
  const patch = (p: Partial<Card>) => dispatch({ type: 'update', card: { ...card, ...p } })
  const column = findColumnOf(state, card.id)
  const [newItem, setNewItem] = useState('')
  const [comment, setComment] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const checked = card.checklist.filter((i) => i.done).length
  const progress = card.checklist.length ? Math.round((checked / card.checklist.length) * 100) : 0

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const onCover = (file?: File) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => patch({ cover: String(reader.result) })
    reader.readAsDataURL(file)
  }

  const addItem = () => {
    const t = newItem.trim()
    if (!t) return
    patch({ checklist: [...card.checklist, { id: uid(), text: t, done: false }] })
    setNewItem('')
  }

  const addComment = () => {
    const t = comment.trim()
    if (!t) return
    patch({ comments: [...card.comments, { id: uid(), authorId: currentUserId, text: t, createdAt: new Date().toISOString() }] })
    setComment('')
  }

  // Approval: leave a note in the conversation and move the card; the server notifies the team.
  const review = (decision: 'approved' | 'changes', note = '') => {
    const text = decision === 'approved' ? '✅ Aprovado' : `✏️ Ajuste pedido: ${note}`
    patch({ comments: [...card.comments, { id: uid(), authorId: currentUserId, text, createdAt: new Date().toISOString(), review: decision }] })
    dispatch({
      type: 'move',
      cardId: card.id,
      toColumn: decision === 'approved' ? 'finalizar' : 'executar',
      toIndex: 0,
      review: { review: decision, note },
    })
  }

  // Picking a format adds its ready-made checklist steps.
  const toggleFormato = (f: string) => {
    const atuais = formatosOf(card)
    const on = atuais.includes(f)
    const formatos = on ? atuais.filter((x) => x !== f) : [...atuais, f]
    const extra = on ? [] : missingSteps([f], card.checklist).map((text) => ({ id: uid(), text, done: false }))
    patch({ formatos, formato: undefined, ...(extra.length && { checklist: [...card.checklist, ...extra] }) })
  }
  const suggested = missingSteps(formatosOf(card), card.checklist)

  return (
    <motion.div
      className="scroll-thin fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-black/60 backdrop-blur-sm sm:p-10"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={card.title}
        className="relative min-h-full w-full max-w-4xl overflow-hidden bg-ink-900 sm:min-h-0 sm:rounded-[28px] sm:ring-1 sm:ring-white/10 shadow-[0_40px_120px_-30px_rgb(0_0_0/0.9)]"
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* Header: same surface as the card. An image only appears if someone adds one. */}
        {card.cover && (
          <div className="relative h-[calc(env(safe-area-inset-top)+150px)] sm:h-56">
            <img src={card.cover} alt="" className="size-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink-900 via-transparent to-black/25" />
          </div>
        )}
        <div
          className={clsx(
            'flex items-center justify-between gap-2 px-5 sm:px-8',
            card.cover ? 'absolute inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] sm:top-4 sm:px-4' : 'pt-[calc(env(safe-area-inset-top)+14px)] sm:pt-6',
          )}
        >
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => fileRef.current?.click()}
              className={clsx(
                'flex h-9 items-center gap-2 rounded-full px-3.5 text-[12.5px] font-medium transition-colors',
                card.cover ? 'bg-black/45 text-[#fff] backdrop-blur-md hover:bg-black/60' : 'text-zinc-400 ring-1 ring-white/[0.1] hover:bg-white/[0.05] hover:text-zinc-100',
              )}
            >
              <ImagePlus className="size-4" /> {card.cover ? 'Trocar imagem' : 'Adicionar imagem'}
            </button>
            {card.cover && (
              <button
                onClick={() => patch({ cover: undefined })}
                aria-label="Remover imagem"
                className="grid size-9 place-items-center rounded-full bg-black/45 text-[#fff] backdrop-blur-md transition-colors hover:bg-rose-600"
              >
                <Trash2 className="size-4" />
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onCover(e.target.files?.[0])} />
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className={clsx(
              'grid size-9 place-items-center rounded-full transition-colors',
              card.cover ? 'bg-black/45 text-[#fff] backdrop-blur-md hover:bg-black/60' : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100',
            )}
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="px-5 pt-4 sm:px-8">
          <p className="text-[11px] font-medium tracking-[0.14em] text-zinc-500 uppercase">
            em <span className="text-zinc-300">{column?.title}</span>
            {formatosOf(card).length > 0 && ` · ${formatosOf(card).join(', ')}`}
          </p>
        </div>

        <div className="px-5 pt-1 sm:px-8">
          <textarea
            value={card.title}
            onChange={(e) => patch({ title: e.target.value.replace(/\n/g, ' ') })}
            rows={1}
            className="w-full resize-none overflow-hidden [field-sizing:content] bg-transparent font-display text-[30px] sm:text-[34px] leading-[1.1] text-white placeholder:text-zinc-600 focus:outline-none"
            placeholder="Título"
          />
        </div>

        {/* On top so it's the first thing seen, also on phones. */}
        {column?.id === 'aprovar' && (
          <div className="px-5 pt-5 sm:px-8">
            <ReviewBar onApprove={() => review('approved')} onChanges={(note) => review('changes', note)} />
          </div>
        )}

        <div className="grid gap-8 px-5 pt-6 pb-[calc(env(safe-area-inset-bottom)+32px)] sm:px-8 sm:pb-8 md:grid-cols-[1fr_260px]">
          {/* Main */}
          <div className="min-w-0 space-y-8">

            <Section icon={<Layers className="size-4" />} title="Briefing">
              <RichText value={card.description} onChange={(html) => patch({ description: html })} placeholder="Objetivo da peça, referências, texto de apoio, links…" />
              <VoiceNotes card={card} members={state.members} onChanged={onFilesChanged} />
            </Section>

            <Section
              icon={<Paperclip className="size-4" />}
              title="Arquivos"
              aside={(card.attachments?.filter((a) => !a.voice).length ?? 0) > 0 && <span className="text-[12px] text-zinc-500">vídeos, fotos e artes</span>}
            >
              <Attachments card={card} members={state.members} onChanged={onFilesChanged} />
            </Section>

            <Section icon={<Hash className="size-4" />} title="Legenda">
              <Caption value={card.caption ?? ''} onChange={(caption) => patch({ caption })} />
            </Section>

            <Section icon={<Link2 className="size-4" />} title="Links de trabalho">
              <WorkLinks links={card.links ?? []} onChange={(links) => patch({ links })} />
            </Section>

            <Section icon={<Check className="size-4" />} title="Link do post publicado">
              <PostLinks urls={card.postUrls ?? []} onChange={(postUrls) => patch({ postUrls })} />
            </Section>

            <Section
              icon={<ListChecks className="size-4" />}
              title="Checklist"
              aside={card.checklist.length > 0 && <span className="text-[12px] text-zinc-500 tabular-nums">{progress}%</span>}
            >
              {card.checklist.length > 0 && (
                <div className="mb-3 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <motion.div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400" animate={{ width: `${progress}%` }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} />
                </div>
              )}
              <ul className="space-y-1">
                {card.checklist.map((item) => (
                  <li key={item.id} className="group flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-white/[0.03]">
                    <button
                      onClick={() => patch({ checklist: card.checklist.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)) })}
                      aria-label={item.done ? 'Desmarcar' : 'Marcar como feito'}
                      className={clsx('grid size-[18px] shrink-0 place-items-center rounded-md ring-1 transition-colors', item.done ? 'bg-emerald-400 ring-emerald-400 text-ink-950' : 'ring-white/20 hover:ring-white/40')}
                    >
                      {item.done && <Check className="size-3" strokeWidth={3} />}
                    </button>
                    <span className={clsx('flex-1 text-[13.5px] transition-colors', item.done ? 'text-zinc-500 line-through' : 'text-zinc-200')}>{item.text}</span>
                    <button
                      onClick={() => patch({ checklist: card.checklist.filter((i) => i.id !== item.id) })}
                      aria-label="Remover item"
                      className="text-zinc-600 opacity-0 transition-opacity group-hover:opacity-100 hover:text-rose-300"
                    >
                      <X className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
              {card.checklist.length === 0 && suggested.length > 0 && (
                <button
                  onClick={() => patch({ checklist: [...card.checklist, ...suggested.map((text) => ({ id: uid(), text, done: false }))] })}
                  className="mt-2 flex w-full items-center gap-2 rounded-xl bg-emerald-400/[0.07] px-3 py-2 text-left text-[12.5px] text-emerald-200 ring-1 ring-emerald-400/20 transition-colors hover:bg-emerald-400/[0.12]"
                >
                  <Sparkles className="size-3.5 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">Adicionar etapas de {formatosOf(card).join(', ')}: {suggested.join(', ')}</span>
                </button>
              )}
              <div className="mt-2 flex items-center gap-2 rounded-xl px-2 py-1.5">
                <Plus className="size-4 text-zinc-600" />
                <input
                  value={newItem}
                  onChange={(e) => setNewItem(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addItem()}
                  placeholder="Adicionar item"
                  className="flex-1 bg-transparent text-[13.5px] text-zinc-200 placeholder:text-zinc-600 focus:outline-none"
                />
              </div>
            </Section>

            <Section icon={<MessageCircle className="size-4" />} title="Conversa">
              <div className="space-y-4">
                {card.comments.map((c) => {
                  const author = state.members.find((m) => m.id === c.authorId)
                  return (
                    <div key={c.id} className="flex gap-3">
                      {author && <Avatar member={author} size="md" />}
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] text-zinc-500">
                          <span className="font-medium text-zinc-300">{author?.name ?? 'Alguém'}</span> · {timeAgo(c.createdAt)}
                        </p>
                        <p className="mt-1 rounded-2xl rounded-tl-md bg-white/[0.04] px-3.5 py-2.5 text-[13.5px] text-zinc-200">{c.text}</p>
                      </div>
                    </div>
                  )
                })}
                <div className="flex items-center gap-2 rounded-2xl bg-white/[0.03] p-1.5 pl-4 ring-1 ring-white/[0.06] focus-within:ring-white/15">
                  <input
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && addComment()}
                    placeholder="Escreva um comentário ou pedido de ajuste…"
                    className="flex-1 bg-transparent text-[13.5px] text-zinc-200 placeholder:text-zinc-600 focus:outline-none"
                  />
                  <button onClick={addComment} disabled={!comment.trim()} aria-label="Enviar comentário" className="grid size-8 place-items-center rounded-xl bg-emerald-400 text-ink-950 transition-opacity disabled:opacity-30">
                    <Send className="size-3.5" />
                  </button>
                </div>
              </div>
            </Section>

            <History cardId={card.id} members={state.members} version={card} />
          </div>

          {/* Sidebar */}
          <aside className="order-first space-y-6 rounded-3xl bg-white/[0.02] p-4 ring-1 ring-white/[0.05] md:order-none md:rounded-none md:bg-transparent md:p-0 md:pt-2 md:ring-0">
            <Field label="Etapa">
              <div className="grid grid-cols-2 gap-1 md:grid-cols-1">
                {state.columns.map((col) => (
                  <button
                    key={col.id}
                    onClick={() => col.id !== column?.id && dispatch({ type: 'move', cardId: card.id, toColumn: col.id, toIndex: 0 })}
                    className={clsx(
                      'flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] transition-colors',
                      col.id === column?.id ? 'bg-white/[0.07] text-white' : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200',
                    )}
                  >
                    <span className="size-2 rounded-full" style={{ background: col.accent }} />
                    {col.title}
                    {col.id === column?.id && <Check className="ml-auto size-3.5" />}
                  </button>
                ))}
              </div>
            </Field>

            <Field label="Mandato">
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-white/[0.03] p-1 ring-1 ring-white/[0.06]">
                {(Object.keys(MANDATOS) as Mandato[]).map((k) => (
                  <button
                    key={k}
                    onClick={() => patch({ mandato: k })}
                    className={clsx('rounded-lg py-1.5 text-[12px] font-medium transition-colors', card.mandato === k ? 'bg-white/10 text-white' : 'text-zinc-500 hover:text-zinc-200')}
                  >
                    {k === 'AMBOS' ? 'Ambos' : k}
                  </button>
                ))}
              </div>
            </Field>

            <Field label="Formatos" hint="pode marcar vários">
              <div className="space-y-3">
                {FORMATO_GRUPOS.map((g) => (
                  <div key={g.titulo}>
                    <p className="mb-1.5 text-[11px] text-zinc-500">{g.titulo}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {g.itens.map((f) => {
                        const on = formatosOf(card).includes(f)
                        return (
                          <Chip key={f} active={on} onClick={() => toggleFormato(f)}>
                            {on && <Check className="-ml-0.5 mr-1 inline size-3" strokeWidth={3} />}
                            {f}
                          </Chip>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </Field>

            <Field label="Prioridade">
              <div className="flex gap-1.5">
                {PRIORIDADES.map((p) => (
                  <Chip key={p.id} active={card.prioridade === p.id} onClick={() => patch({ prioridade: p.id })} danger={p.id === 'alta'}>
                    {p.label}
                  </Chip>
                ))}
              </div>
            </Field>

            <Field label="Datas" icon={<CalendarDays className="size-3.5" />}>
              <div className="grid grid-cols-2 gap-2">
                <PickerInput type="date" label="Início" value={card.start} onChange={(v) => patch({ start: v })} />
                <PickerInput type="date" label="Entrega" value={card.due} onChange={(v) => patch({ due: v })} />
                <div className="col-span-2">
                  <PickerInput type="time" label="Horário da entrega" value={card.dueTime} onChange={(v) => patch({ dueTime: v })} />
                </div>
              </div>
            </Field>

            <Field label="Responsáveis" icon={<Users className="size-3.5" />}>
              <div className="grid grid-cols-2 gap-1 md:grid-cols-1">
                {state.members.map((m) => {
                  const on = card.memberIds.includes(m.id)
                  return (
                    <button
                      key={m.id}
                      onClick={() => patch({ memberIds: on ? card.memberIds.filter((id) => id !== m.id) : [...card.memberIds, m.id] })}
                      className={clsx('flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors', on ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]')}
                    >
                      <Avatar member={m} size="sm" className={clsx(!on && 'opacity-50 grayscale')} />
                      <span className="min-w-0 flex-1">
                        <span className={clsx('block truncate text-[13px]', on ? 'text-white' : 'text-zinc-400')}>{m.name}</span>
                        <span className="block text-[11px] text-zinc-600">{m.role}</span>
                      </span>
                      {on && <Check className="size-3.5 text-emerald-400" />}
                    </button>
                  )
                })}
              </div>
            </Field>

            <div className="border-t border-white/[0.06] pt-4">
              {confirmDelete ? (
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      dispatch({ type: 'remove', cardId: card.id })
                      onClose()
                    }}
                    className="flex-1 rounded-xl bg-rose-600 py-2 text-[12.5px] font-semibold text-[#fff] hover:bg-rose-500"
                  >
                    Excluir de vez
                  </button>
                  <button onClick={() => setConfirmDelete(false)} className="rounded-xl px-3 py-2 text-[12.5px] text-zinc-400 hover:bg-white/[0.05]">
                    Cancelar
                  </button>
                </div>
              ) : (
                <button onClick={() => setConfirmDelete(true)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] text-zinc-500 transition-colors hover:bg-rose-500/10 hover:text-rose-300">
                  <Trash2 className="size-3.5" /> Excluir cartão
                </button>
              )}
            </div>
          </aside>
        </div>
      </motion.div>
    </motion.div>
  )
}

function Section({ icon, title, aside, children }: { icon: ReactNode; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-center gap-2 text-zinc-400">
        {icon}
        <h3 className="text-[13px] font-semibold text-zinc-200">{title}</h3>
        <span className="ml-auto">{aside}</span>
      </div>
      {children}
    </section>
  )
}

function Field({ label, icon, hint, children }: { label: string; icon?: ReactNode; hint?: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium tracking-[0.12em] text-zinc-500 uppercase">
        {icon}
        {label}
        {hint && <span className="ml-1 font-normal tracking-normal normal-case text-zinc-600">· {hint}</span>}
      </p>
      {children}
    </div>
  )
}

function Chip({ active, danger, onClick, children }: { active: boolean; danger?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        'rounded-full px-2.5 py-1 text-[12px] font-medium ring-1 ring-inset transition-colors',
        active ? (danger ? 'bg-rose-500/15 text-rose-200 ring-rose-400/30' : 'bg-white/10 text-white ring-white/20') : 'text-zinc-500 ring-white/[0.08] hover:text-zinc-200 hover:ring-white/15',
      )}
    >
      {children}
    </button>
  )
}

/** Date/time field: clicking anywhere on it opens the calendar or clock, not only the small icon. */
function PickerInput({ type, label, value, onChange }: { type: 'date' | 'time'; label: string; value?: string; onChange: (v?: string) => void }) {
  const open = (el: HTMLInputElement) => {
    try {
      el.showPicker()
    } catch {
      /* older browsers: the native control still works */
    }
  }
  return (
    <label className="block cursor-pointer rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-white/[0.08] transition-colors hover:bg-white/[0.05] focus-within:ring-white/20">
      <span className="flex items-center justify-between text-[10.5px] text-zinc-500">
        {label}
        {value && (
          <button
            type="button"
            onClick={(e) => (e.preventDefault(), onChange(undefined))}
            aria-label={`Limpar ${label.toLowerCase()}`}
            className="text-zinc-500 hover:text-rose-300"
          >
            <X className="size-3" />
          </button>
        )}
      </span>
      <input
        type={type}
        value={value ?? ''}
        onClick={(e) => open(e.currentTarget)}
        onChange={(e) => onChange(e.target.value || undefined)}
        className="w-full cursor-pointer bg-transparent text-[13px] text-zinc-200 focus:outline-none"
      />
    </label>
  )
}

const VERB: Record<string, string> = {
  create: 'criou o cartão',
  move: 'moveu',
  edit: 'editou',
  comment: 'comentou',
  attach: 'enviou',
  detach: 'excluiu',
}

function describeEvent(ev: CardEvent) {
  if (ev.kind === 'review') return ev.detail.decision === 'approved' ? 'aprovou' : `pediu ajuste${ev.detail.note ? `: “${ev.detail.note}”` : ''}`
  if (ev.kind === 'attach') return ev.detail.voice ? 'gravou um áudio' : `enviou ${ev.detail.name ?? 'um arquivo'}`
  if (ev.kind === 'detach') return `excluiu ${ev.detail.name ?? 'um arquivo'}`
  return VERB[ev.kind] ?? ev.kind
}

/** Who changed this card and when (loaded from the server). */
function History({ cardId, members, version }: { cardId: string; members: BoardState['members']; version: Card }) {
  const [items, setItems] = useState<CardEvent[] | null>(null)
  const [open, setOpen] = useState(false)

  // Refresh shortly after the card changes (edits are saved with a small delay).
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => api.history(cardId).then((r) => setItems(r.events)).catch(() => setItems([])), items ? 1500 : 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId, open, version])

  return (
    <section>
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mb-3 flex w-full items-center gap-2 text-zinc-400">
        <HistoryIcon className="size-4" />
        <h3 className="text-[13px] font-semibold text-zinc-200">Histórico</h3>
        <ChevronDown className={clsx('ml-auto size-4 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <ol className="relative space-y-3 border-l border-white/[0.08] pl-4">
          {items === null && <li className="text-[12.5px] text-zinc-500">Carregando…</li>}
          {items?.length === 0 && <li className="text-[12.5px] text-zinc-500">Nenhuma alteração registrada ainda.</li>}
          {items?.map((ev) => {
            const who = members.find((m) => m.id === ev.userId)
            return (
              <li key={ev.id} className="relative">
                <span className="absolute top-1.5 -left-[21px] size-2 rounded-full bg-zinc-600 ring-4 ring-ink-900" />
                <p className="text-[13px] text-zinc-300">
                  <span className="font-medium text-white">{who?.name ?? ev.userName ?? 'Alguém'}</span> {describeEvent(ev)}
                  {ev.kind === 'move' && ev.detail.from && (
                    <>
                      {' '}
                      de <b className="font-medium text-zinc-200">{ev.detail.from}</b> para <b className="font-medium text-zinc-200">{ev.detail.to}</b>
                    </>
                  )}
                  {ev.kind === 'edit' && ev.detail.fields?.length ? ` ${ev.detail.fields.join(', ')}` : ''}
                </p>
                <p className="text-[11.5px] text-zinc-500">{formatDateTime(ev.createdAt)}</p>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
