import clsx from 'clsx'
import { AnimatePresence } from 'motion/react'
import { AlertTriangle, CalendarClock, CalendarDays, Kanban, ListTodo, Plus, Search, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Board } from './components/Board'
import { CardModal } from './components/CardModal'
import { Avatar } from './components/Avatar'
import { TeamModal } from './components/TeamModal'
import { AppActions } from './components/AppActions'
import { ThemePanel } from './components/ThemePanel'
import { Backdrop, DEFAULT_BACKGROUND } from './backgrounds'
import { api } from './api'
import { UserMenu } from './components/UserMenu'
import { useToast } from './components/Toast'
import { MANDATOS } from './data/constants'
import { uid, useBoard } from './store'
import type { Background, Card, Mandato, Member, Prefs } from './types'
import { setTheme, useTheme, type Theme } from './theme'
import { dueStatus } from './utils'
import { plainText } from './components/RichText'
import { CalendarView, MyTasks } from './components/Views'
import { clearSharedFiles, readSharedFiles, ShareInbox } from './components/ShareInbox'

type View = 'quadro' | 'agenda' | 'minhas'
const VIEWS: { id: View; label: string; icon: React.ReactNode }[] = [
  { id: 'quadro', label: 'Quadro', icon: <Kanban className="size-3.5" /> },
  { id: 'agenda', label: 'Agenda', icon: <CalendarDays className="size-3.5" /> },
  { id: 'minhas', label: 'Minhas tarefas', icon: <ListTodo className="size-3.5" /> },
]
const savedView = (): View => {
  try {
    const v = localStorage.getItem('sm-view')
    return v === 'agenda' || v === 'minhas' ? v : 'quadro'
  } catch {
    return 'quadro'
  }
}

type Filtro = 'TODOS' | Mandato

export function Workspace({ user, onLogout }: { user: Member; onLogout: () => void }) {
  const toast = useToast()
  const { state, dispatch, connected, reload } = useBoard(toast)
  const CURRENT_USER = user.id
  const [teamOpen, setTeamOpen] = useState(false)
  const [themeOpen, setThemeOpen] = useState(false)
  const [bg, setBg] = useState<Background>(user.prefs?.background ?? DEFAULT_BACKGROUND)
  const theme = useTheme()
  const prefsRef = useRef<Prefs>({ ...user.prefs })
  const saveTimer = useRef<number | undefined>(undefined)

  // The theme saved in the profile wins over this device's cached choice.
  useEffect(() => {
    if (user.prefs?.theme) setTheme(user.prefs.theme)
  }, [user.prefs?.theme])

  // Apply appearance changes immediately; save them to the user's profile after a short pause.
  const savePrefs = useCallback(
    (patch: Prefs) => {
      prefsRef.current = { ...prefsRef.current, ...patch }
      clearTimeout(saveTimer.current)
      saveTimer.current = window.setTimeout(() => {
        api.savePrefs(prefsRef.current).catch((e: Error) => toast(e.message))
      }, 600)
    },
    [toast],
  )
  const changeBg = useCallback((next: Background) => (setBg(next), savePrefs({ background: next })), [savePrefs])
  const changeTheme = useCallback((t: Theme) => (setTheme(t), savePrefs({ theme: t })), [savePrefs])
  const [openId, setOpenId] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('TODOS')
  const [query, setQuery] = useState('')
  const [people, setPeople] = useState<string[]>([])
  const [view, setViewState] = useState<View>(savedView)
  const setView = (v: View) => {
    setViewState(v)
    try {
      localStorage.setItem('sm-view', v)
    } catch {
      /* private mode */
    }
  }
  const [shared, setShared] = useState<{ files: File[]; text: string } | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const doneIds = useMemo(() => new Set(state?.columns.find((c) => c.id === 'concluido')?.cardIds), [state?.columns])

  const visible = useCallback(
    (c: Card) => {
      if (filtro !== 'TODOS' && c.mandato !== filtro && c.mandato !== 'AMBOS') return false
      if (people.length && !c.memberIds.some((id) => people.includes(id))) return false
      const q = query.trim().toLowerCase()
      return !q || c.title.toLowerCase().includes(q) || plainText(c.description).toLowerCase().includes(q)
    },
    [filtro, people, query],
  )

  const stats = useMemo(() => {
    const all = Object.values(state?.cards ?? {})
    const active = all.filter((c) => !doneIds.has(c.id))
    return {
      active: active.length,
      overdue: active.filter((c) => dueStatus(c.due, false, c.dueTime) === 'overdue').length,
      today: active.filter((c) => dueStatus(c.due, false, c.dueTime) === 'today').length,
      done: doneIds.size,
    }
  }, [state?.cards, doneIds])

  const blankCard = (title: string): Card => ({
      id: uid(),
      title,
      description: '',
      mandato: filtro === 'TODOS' ? 'AMBOS' : filtro,
      formatos: ['Post'],
      prioridade: 'media',
      memberIds: [CURRENT_USER],
      checklist: [],
      comments: [],
      coverTheme: Math.floor(Math.random() * 6),
      createdAt: new Date().toISOString(),
  })

  const quickAdd = (columnId: string, title: string) => {
    const card = blankCard(title)
    dispatch({ type: 'add', columnId, card })
    return card.id
  }

  // Used when files arrive from the phone's share sheet: the card must exist before uploading.
  const createCardNow = async (title: string) => {
    const card = blankCard(title)
    await api.addCard('planejar', card)
    await reload()
    return card.id
  }

  // Global shortcuts: "/" focuses search, "n" creates a card in Planejar.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (!state || openId || teamOpen || el.closest('input, textarea, [contenteditable]')) return
      if (e.key === '/') {
        e.preventDefault()
        searchRef.current?.focus()
      } else if (e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        setOpenId(quickAdd('planejar', 'Nova pauta'))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Notifications link to /?card=<id>: open that card, on load or when the app is already open.
  useEffect(() => {
    const openFrom = (href: string) => {
      const id = new URL(href, location.origin).searchParams.get('card')
      if (id) setOpenId(id)
    }
    openFrom(location.href)
    // Files shared from the gallery (Android) land here via the service worker.
    if (new URL(location.href).searchParams.has('share')) {
      readSharedFiles()
        .then((r) => {
          if (r.files.length) setShared(r)
          else clearSharedFiles()
        })
        .catch(() => {})
    }
    if (location.search) history.replaceState(null, '', location.pathname)
    const onMsg = (e: MessageEvent) => e.data?.type === 'open' && openFrom(e.data.url)
    navigator.serviceWorker?.addEventListener('message', onMsg)
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg)
  }, [])

  const close = useCallback(() => setOpenId(null), [])
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'

  if (!state) {
    return (
      <div className="aurora grid h-full place-items-center">
        <div className="flex items-center gap-3 text-[13px] text-zinc-500">
          <span className="size-4 animate-spin rounded-full border-2 border-white/10 border-t-emerald-300" /> Carregando quadro…
        </div>
      </div>
    )
  }
  const openCard = openId ? state.cards[openId] : null

  const newCard = () => setOpenId(quickAdd('planejar', 'Nova pauta'))
  const hasFilters = filtro !== 'TODOS' || people.length > 0 || !!query

  return (
    <div className="grain pt-safe isolate flex h-full flex-col overflow-hidden">
      <Backdrop bg={bg} theme={theme} />
      {/* Top navigation */}
      <nav className="flex items-center gap-2 px-4 pt-3 sm:gap-3 sm:px-8 sm:pt-5">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <img src="/favicon.svg" alt="" className="size-9 shrink-0 rounded-xl ring-1 ring-white/10" />
          <div className="min-w-0 leading-tight">
            <p className="on-bg truncate text-[14px] font-semibold tracking-tight sm:text-[13px]">Estúdio Mídia</p>
            <p className="on-bg-muted hidden truncate text-[11px] sm:block">Julio Cezar · Aurelina Medeiros</p>
          </div>
        </div>

        <label className="glass ml-auto hidden h-10 w-full max-w-sm items-center gap-2.5 rounded-full px-4 ring-1 ring-white/[0.08] transition-colors focus-within:ring-white/20 md:flex">
          <Search className="size-4 text-zinc-500" />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && (setQuery(''), searchRef.current?.blur())}
            placeholder="Buscar pautas…"
            className="flex-1 bg-transparent text-[13px] text-zinc-200 placeholder:text-zinc-600 focus:outline-none"
          />
          <kbd className="rounded-md bg-white/[0.06] px-1.5 py-0.5 font-sans text-[10px] text-zinc-500">/</kbd>
        </label>

        <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-0">
          <button
            onClick={newCard}
            className="hidden h-10 items-center gap-2 rounded-full bg-white px-4 text-[13px] font-semibold text-ink-950 shadow-[0_8px_30px_-8px_rgb(255_255_255/0.4)] transition-transform hover:scale-[1.02] active:scale-[0.98] sm:inline-flex"
          >
            <Plus className="size-4" /> Nova pauta
            <kbd className="rounded bg-ink-950/10 px-1 text-[10px]">N</kbd>
          </button>
          <AppActions onError={toast} />
          <span
            title={connected ? 'Sincronizado em tempo real' : 'Reconectando…'}
            className={clsx('hidden size-2 shrink-0 rounded-full sm:block', connected ? 'bg-emerald-400 shadow-[0_0_10px] shadow-emerald-400/60' : 'animate-pulse bg-amber-400')}
          />
          <div className="relative">
            <UserMenu user={user} onTheme={() => setThemeOpen(true)} onTeam={() => setTeamOpen(true)} onLogout={onLogout} onError={toast} />
            {/* On phones the sync dot rides on the avatar. */}
            <span className={clsx('pointer-events-none absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-ink-950 sm:hidden', connected ? 'bg-emerald-400' : 'animate-pulse bg-amber-400')} />
          </div>
        </div>
      </nav>

      {/* Hero */}
      <header className="space-y-4 px-4 pt-5 pb-4 sm:flex sm:flex-wrap sm:items-end sm:gap-x-10 sm:gap-y-5 sm:space-y-0 sm:px-8 sm:pt-8 sm:pb-6">
        <div>
          <p className="on-bg flex items-center gap-1.5 text-[12.5px] font-medium">
            <Sparkles className="size-3.5" /> {greeting}, {user.name.split(' ')[0]}
          </p>
          <h1 className="on-bg mt-1 font-display text-[40px] leading-none tracking-tight sm:text-6xl">
            Quadro de <em className="bg-gradient-to-r from-emerald-300 to-sky-300 bg-clip-text text-transparent">produção</em>
          </h1>
        </div>

        <dl className="grid grid-cols-4 gap-2 sm:flex">
          <Stat label="Em andamento" short="Ativas" value={stats.active} />
          <Stat label="Vencem hoje" short="Hoje" value={stats.today} icon={<CalendarClock className="size-3.5" />} tone={stats.today ? 'amber' : undefined} />
          <Stat label="Atrasadas" short="Atraso" value={stats.overdue} icon={<AlertTriangle className="size-3.5" />} tone={stats.overdue ? 'rose' : undefined} />
          <Stat label="Publicadas" short="Feitas" value={stats.done} tone="emerald" />
        </dl>

        {/* Search on phones (desktop has it in the top bar). */}
        <label className="glass flex h-11 items-center gap-2.5 rounded-2xl px-4 ring-1 ring-white/[0.08] focus-within:ring-white/20 md:hidden">
          <Search className="size-4 text-zinc-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar pautas…"
            className="min-w-0 flex-1 bg-transparent text-[16px] text-zinc-200 placeholder:text-zinc-600 focus:outline-none"
          />
        </label>

        <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:w-full sm:flex-wrap sm:gap-3 sm:overflow-visible sm:px-0">
          <div className="glass flex shrink-0 rounded-full p-1 ring-1 ring-white/[0.08]" role="tablist" aria-label="Visualização">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                role="tab"
                aria-selected={view === v.id}
                onClick={() => setView(v.id)}
                className={clsx(
                  'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors',
                  view === v.id ? 'bg-white text-ink-950' : 'text-zinc-500 hover:text-zinc-200',
                )}
              >
                {v.icon}
                {v.id === 'minhas' ? (
                  <>
                    <span className="sm:hidden">Minhas</span>
                    <span className="hidden sm:inline">{v.label}</span>
                  </>
                ) : (
                  v.label
                )}
              </button>
            ))}
          </div>

          <div className="glass flex shrink-0 rounded-full p-1 ring-1 ring-white/[0.08]">
            {(['TODOS', 'JC', 'AM'] as Filtro[]).map((f) => (
              <button
                key={f}
                onClick={() => setFiltro(f)}
                className={clsx(
                  'flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors',
                  filtro === f ? 'bg-white/10 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]' : 'text-zinc-500 hover:text-zinc-200',
                )}
              >
                {f !== 'TODOS' && <span className={clsx('size-1.5 rounded-full', MANDATOS[f].dot)} />}
                <span className="sm:hidden">{f === 'TODOS' ? 'Todos' : MANDATOS[f].short}</span>
                <span className="hidden sm:inline">{f === 'TODOS' ? 'Todos os mandatos' : MANDATOS[f].label}</span>
              </button>
            ))}
          </div>

          <div className="glass flex shrink-0 items-center gap-1 rounded-full p-1 ring-1 ring-white/[0.08]">
            {state.members.map((m) => {
              const on = people.includes(m.id)
              return (
                <button
                  key={m.id}
                  onClick={() => setPeople(on ? people.filter((id) => id !== m.id) : [...people, m.id])}
                  aria-pressed={on}
                  aria-label={`Filtrar por ${m.name}`}
                  className={clsx('rounded-full transition-all', on ? 'ring-2 ring-white/70' : people.length ? 'opacity-40 hover:opacity-80' : '')}
                >
                  <Avatar member={m} size="md" className="ring-0" />
                </button>
              )
            })}
          </div>

          {hasFilters && (
            <button
              onClick={() => (setFiltro('TODOS'), setPeople([]), setQuery(''))}
              className="on-bg-muted shrink-0 px-1 text-[12.5px] whitespace-nowrap underline-offset-4 hover:underline"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </header>

      <main className="min-h-0 flex-1">
        {view === 'quadro' && <Board state={state} dispatch={dispatch} visible={visible} onOpen={setOpenId} onQuickAdd={quickAdd} onCancel={reload} />}
        {view === 'agenda' && <CalendarView state={state} visible={visible} onOpen={setOpenId} />}
        {view === 'minhas' && <MyTasks state={state} visible={visible} onOpen={setOpenId} userId={CURRENT_USER} />}
      </main>

      {/* Phones: floating "new card" button above the home indicator. */}
      <button
        onClick={newCard}
        aria-label="Nova pauta"
        className="fixed right-5 bottom-[calc(env(safe-area-inset-bottom)+20px)] z-30 grid size-14 place-items-center rounded-full bg-white text-ink-950 shadow-[0_12px_40px_-8px_rgb(0_0_0/0.8),0_0_0_1px_rgb(255_255_255/0.2)] transition-transform active:scale-95 sm:hidden"
      >
        <Plus className="size-6" strokeWidth={2.4} />
      </button>

      <AnimatePresence>
        {openCard && <CardModal key={openCard.id} card={openCard} state={state} currentUserId={CURRENT_USER} dispatch={dispatch} onClose={close} onFilesChanged={reload} />}
      </AnimatePresence>
      <AnimatePresence>{themeOpen && <ThemePanel bg={bg} theme={theme} onTheme={changeTheme} onChange={changeBg} onClose={() => setThemeOpen(false)} onError={toast} />}</AnimatePresence>
      <AnimatePresence>
        {shared && (
          <ShareInbox
            files={shared.files}
            text={shared.text}
            state={state}
            createCard={createCardNow}
            onError={toast}
            onDone={(id) => {
              setShared(null)
              if (id) (reload(), setOpenId(id))
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>{teamOpen && <TeamModal user={user} members={state.members} onClose={() => setTeamOpen(false)} onError={toast} onChanged={reload} />}</AnimatePresence>
    </div>
  )
}

function Stat({ label, short, value, icon, tone }: { label: string; short: string; value: number; icon?: React.ReactNode; tone?: 'amber' | 'rose' | 'emerald' }) {
  return (
    <div className="glass min-w-0 rounded-2xl px-3 py-2.5 ring-1 ring-white/[0.08] sm:min-w-[104px] sm:px-4 sm:py-3">
      <dt className="flex items-center gap-1.5 truncate text-[11px] text-zinc-500">
        <span className="hidden sm:contents">{icon}</span>
        <span className="sm:hidden">{short}</span>
        <span className="hidden sm:inline">{label}</span>
      </dt>
      <dd
        className={clsx(
          'mt-0.5 text-xl font-semibold tracking-tight tabular-nums sm:mt-1 sm:text-2xl',
          tone === 'amber' && 'text-amber-200',
          tone === 'rose' && 'text-rose-300',
          tone === 'emerald' && 'text-emerald-300',
          !tone && 'text-white',
        )}
      >
        {value}
      </dd>
    </div>
  )
}
