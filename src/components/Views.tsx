import clsx from 'clsx'
import { ChevronLeft, ChevronRight, Clock, Paperclip } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import type { BoardState, Card, Column } from '../types'
import { formatosOf, MANDATOS } from '../data/constants'
import { DUE_STYLES, dueStatus, formatRange } from '../utils'
import { AvatarStack } from './Avatar'

interface ViewProps {
  state: BoardState
  visible: (c: Card) => boolean
  onOpen: (id: string) => void
}

const pad = (n: number) => String(n).padStart(2, '0')
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Every card with the column it's in, filtered by the current filters. */
function useEntries(state: BoardState, visible: (c: Card) => boolean) {
  return useMemo(
    () =>
      state.columns.flatMap((col) =>
        col.cardIds.flatMap((id) => {
          const card = state.cards[id]
          return card && visible(card) ? [{ card, column: col }] : []
        }),
      ),
    [state, visible],
  )
}

/** Compact card line used by the calendar and "Minhas tarefas". */
function CardRow({ card, column, state, onOpen }: { card: Card; column: Column; state: BoardState; onOpen: (id: string) => void }) {
  const done = column.id === 'concluido'
  const status = dueStatus(card.due, done, card.dueTime)
  const files = card.attachments?.filter((a) => !a.voice).length ?? 0
  return (
    <button
      onClick={() => onOpen(card.id)}
      className="flex w-full items-center gap-3 rounded-2xl bg-ink-800/90 p-3 text-left ring-1 ring-white/[0.06] transition-colors hover:bg-ink-700/80 hover:ring-white/[0.12]"
    >
      <span className="h-10 w-1 shrink-0 rounded-full" style={{ background: column.accent }} />
      <span className="min-w-0 flex-1">
        <span className={clsx('block truncate text-[14px] font-medium', done ? 'text-zinc-500 line-through' : 'text-zinc-100')}>{card.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-zinc-500">
          <span className="text-zinc-400">{column.title}</span>
          <span className={clsx('size-1.5 rounded-full', MANDATOS[card.mandato].dot)} />
          {formatosOf(card).slice(0, 2).join(' · ')}
          {status !== 'none' && (
            <span className={clsx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium tabular-nums ring-1 ring-inset', DUE_STYLES[status])}>
              <Clock className="size-3" />
              {formatRange(undefined, card.due, card.dueTime)}
            </span>
          )}
          {files > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <Paperclip className="size-3" /> {files}
            </span>
          )}
        </span>
      </span>
      <AvatarStack members={state.members.filter((m) => card.memberIds.includes(m.id))} size="xs" />
    </button>
  )
}

function Group({ title, tone, count, children }: { title: string; tone?: string; count: number; children: ReactNode }) {
  return (
    <section>
      <h2 className="on-bg mb-2 flex items-center gap-2 px-1 text-[13px] font-semibold">
        <span className={clsx('size-2 rounded-full', tone ?? 'bg-zinc-400')} />
        {title}
        <span className="on-bg-muted font-normal tabular-nums">{count}</span>
      </h2>
      <div className="space-y-2">{children}</div>
    </section>
  )
}

const GROUPS = [
  { id: 'overdue', title: 'Atrasadas', tone: 'bg-rose-500' },
  { id: 'today', title: 'Hoje', tone: 'bg-amber-400' },
  { id: 'tomorrow', title: 'Amanhã', tone: 'bg-sky-400' },
  { id: 'week', title: 'Próximos 7 dias', tone: 'bg-violet-400' },
  { id: 'later', title: 'Mais pra frente', tone: 'bg-zinc-400' },
  { id: 'none', title: 'Sem prazo', tone: 'bg-zinc-500' },
] as const

function groupOf(card: Card): (typeof GROUPS)[number]['id'] {
  if (!card.due) return 'none'
  const s = dueStatus(card.due, false, card.dueTime)
  if (s === 'overdue') return 'overdue'
  if (s === 'today') return 'today'
  const today = new Date()
  today.setHours(12, 0, 0, 0)
  const diff = Math.round((new Date(card.due + 'T12:00:00').getTime() - today.getTime()) / 86400000)
  return diff === 1 ? 'tomorrow' : diff <= 7 ? 'week' : 'later'
}

const sortKey = (c: Card) => `${c.due ?? '9999'}T${c.dueTime ?? '99:99'}`

/** What's on my plate, most urgent first. */
export function MyTasks({ state, visible, onOpen, userId }: ViewProps & { userId: string }) {
  const entries = useEntries(state, visible).filter(({ card, column }) => column.id !== 'concluido' && card.memberIds.includes(userId))
  const groups = GROUPS.map((g) => ({
    ...g,
    items: entries.filter((e) => groupOf(e.card) === g.id).sort((a, b) => sortKey(a.card).localeCompare(sortKey(b.card))),
  })).filter((g) => g.items.length)

  return (
    <div className="scroll-thin h-full overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+96px)] sm:px-8 sm:pb-10">
      <div className="mx-auto max-w-2xl space-y-6">
        {groups.length === 0 && (
          <div className="glass rounded-3xl px-6 py-12 text-center ring-1 ring-white/[0.08]">
            <p className="text-[15px] font-medium text-zinc-100">Nada pendente com você 🎉</p>
            <p className="mt-1 text-[13px] text-zinc-500">Quando alguém te colocar como responsável, a pauta aparece aqui.</p>
          </div>
        )}
        {groups.map((g) => (
          <Group key={g.id} title={g.title} tone={g.tone} count={g.items.length}>
            {g.items.map(({ card, column }) => (
              <CardRow key={card.id} card={card} column={column} state={state} onOpen={onOpen} />
            ))}
          </Group>
        ))}
      </div>
    </div>
  )
}

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const monthFmt = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })
const dayFmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

/** Month calendar of deliveries/posts, by delivery date. */
export function CalendarView({ state, visible, onOpen }: ViewProps) {
  const today = isoDay(new Date())
  const [month, setMonth] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [selected, setSelected] = useState(today)
  const entries = useEntries(state, visible)

  const byDay = useMemo(() => {
    const map = new Map<string, typeof entries>()
    for (const e of entries) if (e.card.due) map.set(e.card.due, [...(map.get(e.card.due) ?? []), e])
    for (const list of map.values()) list.sort((a, b) => sortKey(a.card).localeCompare(sortKey(b.card)))
    return map
  }, [entries])

  const days = useMemo(() => {
    const first = new Date(month)
    first.setDate(1 - first.getDay())
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(first)
      d.setDate(first.getDate() + i)
      return d
    })
  }, [month])

  const shift = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1))
  const goToday = () => {
    const d = new Date()
    setMonth(new Date(d.getFullYear(), d.getMonth(), 1))
    setSelected(today)
  }
  const dayItems = byDay.get(selected) ?? []
  const noDate = entries.filter((e) => !e.card.due && e.column.id !== 'concluido').length

  return (
    <div className="scroll-thin h-full overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+96px)] sm:px-8 sm:pb-10">
      <div className="mx-auto grid max-w-6xl gap-5 lg:grid-cols-[1fr_340px]">
        <div className="glass rounded-3xl p-3 ring-1 ring-white/[0.08] sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="flex-1 pl-1 text-[17px] font-semibold text-zinc-100 first-letter:uppercase">{monthFmt.format(month)}</h2>
            <button onClick={goToday} className="h-9 rounded-full px-3 text-[12.5px] font-medium text-zinc-300 ring-1 ring-white/[0.1] hover:bg-white/[0.05]">
              Hoje
            </button>
            <button onClick={() => shift(-1)} aria-label="Mês anterior" className="grid size-9 place-items-center rounded-full text-zinc-300 hover:bg-white/[0.06]">
              <ChevronLeft className="size-4" />
            </button>
            <button onClick={() => shift(1)} aria-label="Próximo mês" className="grid size-9 place-items-center rounded-full text-zinc-300 hover:bg-white/[0.06]">
              <ChevronRight className="size-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-zinc-500">
            {WEEKDAYS.map((d, i) => (
              <span key={i} className="py-1">
                {d}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const key = isoDay(d)
              const items = byDay.get(key) ?? []
              const out = d.getMonth() !== month.getMonth()
              const isSel = key === selected
              const late = items.some((e) => e.column.id !== 'concluido' && dueStatus(e.card.due, false, e.card.dueTime) === 'overdue')
              return (
                <button
                  key={key}
                  onClick={() => setSelected(key)}
                  className={clsx(
                    'flex min-h-14 flex-col items-stretch rounded-xl p-1 text-left transition-colors sm:min-h-24 sm:p-1.5',
                    isSel ? 'bg-white/[0.1] ring-1 ring-white/25' : 'hover:bg-white/[0.04]',
                    out && 'opacity-40',
                  )}
                >
                  <span
                    className={clsx(
                      'mx-auto grid size-6 place-items-center rounded-full text-[12px] tabular-nums sm:mx-0',
                      key === today ? 'bg-emerald-400 font-semibold text-[#0b0d12]' : 'text-zinc-300',
                    )}
                  >
                    {d.getDate()}
                  </span>
                  {/* Phones: dots. Larger screens: titles. */}
                  {items.length > 0 && (
                    <span className="mt-1 flex flex-wrap justify-center gap-0.5 sm:hidden">
                      {items.slice(0, 4).map(({ card, column }) => (
                        <span key={card.id} className="size-1.5 rounded-full" style={{ background: column.accent }} />
                      ))}
                      {late && <span className="size-1.5 rounded-full bg-rose-500" />}
                    </span>
                  )}
                  <span className="mt-1 hidden space-y-0.5 sm:block">
                    {items.slice(0, 3).map(({ card, column }) => (
                      <span
                        key={card.id}
                        className="block truncate rounded-md px-1.5 py-0.5 text-[11px] text-zinc-200"
                        style={{ background: `color-mix(in srgb, ${column.accent} 22%, transparent)` }}
                      >
                        {card.dueTime && <span className="tabular-nums text-zinc-400">{card.dueTime} </span>}
                        {card.title}
                      </span>
                    ))}
                    {items.length > 3 && <span className="block px-1.5 text-[10.5px] text-zinc-500">+{items.length - 3} mais</span>}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 px-1 text-[11px] text-zinc-500">
            {state.columns.map((c) => (
              <span key={c.id} className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: c.accent }} /> {c.title}
              </span>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="on-bg px-1 text-[14px] font-semibold first-letter:uppercase">{dayFmt.format(new Date(selected + 'T12:00:00'))}</h2>
          {dayItems.length === 0 && (
            <p className="glass rounded-2xl px-4 py-6 text-center text-[13px] text-zinc-500 ring-1 ring-white/[0.08]">Nenhuma entrega neste dia.</p>
          )}
          {dayItems.map(({ card, column }) => (
            <CardRow key={card.id} card={card} column={column} state={state} onOpen={onOpen} />
          ))}
          {noDate > 0 && (
            <p className="on-bg-muted px-1 text-[12px]">
              {noDate} {noDate === 1 ? 'pauta ainda está' : 'pautas ainda estão'} sem data de entrega.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
