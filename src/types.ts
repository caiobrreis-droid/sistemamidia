export type Mandato = 'JC' | 'AM' | 'AMBOS'
export type Formato = string
export type Prioridade = 'baixa' | 'media' | 'alta'

export interface Member {
  id: string
  name: string
  role: string
  color: string
  email?: string
  isAdmin?: boolean
  /** Only present on the logged-in user. */
  prefs?: Prefs
}

export type BackgroundSource =
  | { kind: 'preset'; id: string }
  | { kind: 'color'; color: string }
  | { kind: 'image'; url: string; /** average brightness 0–1, measured on upload */ luma?: number }

export interface Background {
  source: BackgroundSource
  /** 0–0.9: dark veil over the background so cards stay readable. */
  dim: number
  blur: boolean
}

export interface Prefs {
  background?: Background
  theme?: 'light' | 'dark'
}

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
}

export interface Comment {
  id: string
  authorId: string
  text: string
  createdAt: string
  /** Set when the comment came from the Aprovar / Pedir ajuste buttons. */
  review?: 'approved' | 'changes'
}

/** A file attached to a card. Stored by the server, read-only on the client. */
export interface Attachment {
  id: string
  cardId: string
  userId: string | null
  name: string
  mime: string
  size: number
  /** Voice note recorded in the briefing. */
  voice: boolean
  createdAt: string
  url: string
}

export interface WorkLink {
  id: string
  url: string
}

export interface Card {
  id: string
  title: string
  description: string
  mandato: Mandato
  /** Older cards: a single format. Read with `formatosOf(card)`. */
  formato?: Formato
  /** One card can need several pieces (e.g. Post + Stories + Reels). */
  formatos?: Formato[]
  prioridade: Prioridade
  start?: string
  due?: string
  /** Delivery time, "HH:MM" */
  dueTime?: string
  memberIds: string[]
  checklist: ChecklistItem[]
  comments: Comment[]
  cover?: string
  coverTheme: number
  createdAt: string
  /** Instagram caption + hashtags. */
  caption?: string
  /** Drive, Canva, CapCut… */
  links?: WorkLink[]
  /** Links of the published posts. */
  postUrls?: string[]
  /** Filled by the server from the attachments table. */
  attachments?: Attachment[]
}

/** One entry of a card's change history. */
export interface CardEvent {
  id: string
  userId: string
  userName?: string
  kind: 'create' | 'move' | 'edit' | 'comment' | 'attach' | 'detach' | 'review'
  detail: { from?: string; to?: string; fields?: string[]; name?: string; voice?: boolean; decision?: 'approved' | 'changes'; note?: string }
  createdAt: string
}

export interface Column {
  id: string
  title: string
  hint: string
  accent: string
  cardIds: string[]
}

export interface BoardState {
  columns: Column[]
  cards: Record<string, Card>
  members: Member[]
}
