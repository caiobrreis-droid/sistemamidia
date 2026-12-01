import type { Formato, Mandato } from '../types'

export const MANDATOS: Record<Mandato, { label: string; short: string; tone: string; dot: string }> = {
  JC: { label: 'Vereador Julio Cezar', short: 'Julio Cezar', tone: 'text-sky-300 bg-sky-400/10 ring-sky-400/20', dot: 'bg-sky-400' },
  AM: { label: 'Deputada Aurelina Medeiros', short: 'Aurelina', tone: 'text-emerald-300 bg-emerald-400/10 ring-emerald-400/20', dot: 'bg-emerald-400' },
  AMBOS: { label: 'Ambos os mandatos', short: 'JC + AM', tone: 'text-amber-200 bg-amber-300/10 ring-amber-300/20', dot: 'bg-amber-300' },
}

/** Formats the media team produces, grouped so the list stays easy to scan. */
export const FORMATO_GRUPOS: { titulo: string; itens: Formato[] }[] = [
  { titulo: 'Redes sociais', itens: ['Post', 'Carrossel', 'Stories', 'Reels', 'TikTok', 'Live', 'Enquete'] },
  { titulo: 'Vídeo e áudio', itens: ['Vídeo', 'Vídeo institucional', 'Motion', 'Corte de vídeo', 'Podcast', 'Spot de rádio'] },
  { titulo: 'Design', itens: ['Arte', 'Banner', 'Thumbnail', 'Convite', 'Card de WhatsApp', 'Impresso', 'Outdoor'] },
  { titulo: 'Cobertura e texto', itens: ['Cobertura', 'Fotos', 'Release', 'Matéria para site', 'Legenda', 'Agenda'] },
]

export const FORMATOS: Formato[] = FORMATO_GRUPOS.flatMap((g) => g.itens)

/** Ready-made checklist steps added when a format is picked. Repeated steps are added once. */
const VIDEO = ['Roteiro', 'Gravação', 'Edição', 'Legenda', 'Capa', 'Publicar']
const ARTE = ['Texto da arte', 'Arte', 'Revisão']
export const CHECKLIST_MODELOS: Record<string, string[]> = {
  Post: ['Texto da arte', 'Arte', 'Legenda', 'Publicar'],
  Carrossel: ['Roteiro dos slides', 'Arte dos slides', 'Legenda', 'Publicar'],
  Stories: ['Arte ou vídeo dos stories', 'Link ou figurinha', 'Publicar'],
  Reels: VIDEO,
  TikTok: VIDEO,
  Live: ['Divulgar a live', 'Testar conexão e áudio', 'Transmitir', 'Salvar a gravação'],
  Enquete: ['Pergunta e opções', 'Arte', 'Publicar'],
  Vídeo: VIDEO,
  'Vídeo institucional': ['Roteiro', 'Aprovação do roteiro', 'Gravação', 'Edição', 'Trilha e legendas', 'Publicar'],
  Motion: ['Roteiro', 'Animação', 'Trilha', 'Publicar'],
  'Corte de vídeo': ['Selecionar trechos', 'Edição', 'Legendas no vídeo', 'Publicar'],
  Podcast: ['Pauta', 'Gravação', 'Edição', 'Publicar'],
  'Spot de rádio': ['Texto', 'Locução', 'Edição', 'Enviar para a rádio'],
  Arte: ARTE,
  Banner: ARTE,
  Thumbnail: ARTE,
  Convite: ARTE,
  'Card de WhatsApp': [...ARTE, 'Enviar nas listas'],
  Impresso: [...ARTE, 'Enviar para a gráfica'],
  Outdoor: [...ARTE, 'Enviar para a gráfica'],
  Cobertura: ['Confirmar local e horário', 'Bateria e cartão de memória', 'Fotos', 'Vídeos', 'Enviar o material'],
  Fotos: ['Fotografar', 'Selecionar e tratar', 'Enviar o material'],
  Release: ['Apuração', 'Texto', 'Revisão', 'Enviar para a imprensa'],
  'Matéria para site': ['Texto', 'Fotos', 'Revisão', 'Publicar no site'],
  Legenda: ['Texto', 'Revisão'],
  Agenda: ['Confirmar compromissos', 'Arte', 'Publicar'],
}

/** Checklist items a format would add that the card doesn't have yet. */
export function missingSteps(formatos: Formato[], existing: { text: string }[]) {
  const have = new Set(existing.map((i) => i.text.trim().toLowerCase()))
  const out: string[] = []
  for (const f of formatos)
    for (const step of CHECKLIST_MODELOS[f] ?? []) {
      const k = step.toLowerCase()
      if (!have.has(k)) (have.add(k), out.push(step))
    }
  return out
}

/** Formats of a card, also for older cards that stored only one. */
export function formatosOf(card: { formato?: Formato; formatos?: Formato[] }): Formato[] {
  if (card.formatos?.length) return card.formatos
  return card.formato ? [card.formato] : []
}

/** Gradient themes used as a cover when the card has no image. */
export const COVER_THEMES = [
  'from-emerald-500/80 via-teal-600/70 to-sky-700/80',
  'from-sky-500/80 via-indigo-600/70 to-violet-700/80',
  'from-rose-500/80 via-red-600/70 to-orange-600/80',
  'from-amber-400/80 via-orange-500/70 to-rose-600/80',
  'from-fuchsia-500/80 via-purple-600/70 to-indigo-700/80',
  'from-zinc-600/80 via-zinc-700/70 to-zinc-900/80',
]
