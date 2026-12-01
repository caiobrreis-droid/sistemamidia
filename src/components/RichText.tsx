import clsx from 'clsx'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Color, FontFamily, FontSize, TextStyle } from '@tiptap/extension-text-style'
import Highlight from '@tiptap/extension-highlight'
import TextAlign from '@tiptap/extension-text-align'
import {
  AlignCenter,
  AlignLeft,
  Bold,
  Highlighter,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  RemoveFormatting,
  Strikethrough,
  Underline as UnderlineIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

const FONTS = [
  { label: 'Padrão', value: '' },
  { label: 'Serifada', value: 'Lora, Georgia, serif' },
  { label: 'Máquina', value: '"JetBrains Mono", ui-monospace, monospace' },
  { label: 'Manuscrita', value: 'Caveat, cursive' },
]
const SIZES = [
  { label: 'Pequeno', value: '13px' },
  { label: 'Normal', value: '' },
  { label: 'Grande', value: '18px' },
  { label: 'Título', value: '24px' },
]
const COLORS = ['', '#e11d48', '#ea580c', '#ca8a04', '#16a34a', '#0284c7', '#7c3aed', '#db2777']

/** Older cards stored the briefing as plain text; turn it into paragraphs. */
export function toHtml(text: string) {
  if (!text) return ''
  if (/<[a-z][\s\S]*>/i.test(text)) return text
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return text
    .split(/\n/)
    .map((l) => `<p>${esc(l)}</p>`)
    .join('')
}

/** Plain text of a briefing (for search and "has content" checks). */
export function plainText(html: string) {
  return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
}

interface Props {
  value: string
  onChange: (html: string) => void
  placeholder?: string
}

/** Briefing editor: bold, fonts, sizes, colors, lists… stored as HTML. */
export function RichText({ value, onChange, placeholder }: Props) {
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        codeBlock: false,
        link: { openOnClick: false, autolink: true, protocols: ['http', 'https', 'mailto'], defaultProtocol: 'https' },
      }),
      TextStyle,
      FontFamily,
      FontSize,
      Color,
      Highlight.configure({ multicolor: false }),
      TextAlign.configure({ types: ['paragraph'] }),
    ],
    content: toHtml(value),
    editorProps: {
      attributes: { class: 'rich-text min-h-28 px-4 py-3 focus:outline-none', 'aria-label': placeholder ?? 'Texto' },
    },
    onUpdate: ({ editor }) => onChangeRef.current(editor.isEmpty ? '' : editor.getHTML()),
  })

  // Someone else edited the briefing: show it, unless this person is typing right now.
  useEffect(() => {
    if (!editor || editor.isFocused) return
    const next = toHtml(value)
    if (next !== (editor.isEmpty ? '' : editor.getHTML())) editor.commands.setContent(next, { emitUpdate: false })
  }, [value, editor])

  return (
    <div className="overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/[0.08] focus-within:ring-white/20">
      {editor && <Toolbar editor={editor} />}
      <div className="relative">
        {editor?.isEmpty && (
          <p className="pointer-events-none absolute top-3 left-4 text-[13.5px] text-zinc-600">{placeholder}</p>
        )}
        <EditorContent editor={editor} />
      </div>
    </div>
  )
}

function Toolbar({ editor }: { editor: Editor }) {
  // Re-render the toolbar when the selection's formatting changes.
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      highlight: e.isActive('highlight'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      quote: e.isActive('blockquote'),
      link: e.isActive('link'),
      center: e.isActive({ textAlign: 'center' }),
      font: (e.getAttributes('textStyle').fontFamily as string) || '',
      size: (e.getAttributes('textStyle').fontSize as string) || '',
      color: (e.getAttributes('textStyle').color as string) || '',
    }),
  })
  const [colorsOpen, setColorsOpen] = useState(false)
  const c = () => editor.chain().focus()

  const setLink = () => {
    const prev = editor.getAttributes('link').href as string | undefined
    const url = window.prompt('Endereço do link (deixe vazio para remover)', prev ?? 'https://')
    if (url === null) return
    if (!url.trim() || url.trim() === 'https://') c().extendMarkRange('link').unsetLink().run()
    else c().extendMarkRange('link').setLink({ href: url.trim() }).run()
  }

  const select = 'h-8 rounded-lg bg-white/[0.05] px-2 text-[12.5px] text-zinc-200 ring-1 ring-white/[0.08] focus:outline-none focus:ring-white/20'

  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-white/[0.06] p-1.5">
      <select aria-label="Fonte" title="Fonte" value={s.font} onChange={(e) => (e.target.value ? c().setFontFamily(e.target.value).run() : c().unsetFontFamily().run())} className={select}>
        {FONTS.map((f) => (
          <option key={f.label} value={f.value}>
            {f.label}
          </option>
        ))}
      </select>
      <select aria-label="Tamanho" title="Tamanho" value={s.size} onChange={(e) => (e.target.value ? c().setFontSize(e.target.value).run() : c().unsetFontSize().run())} className={select}>
        {SIZES.map((f) => (
          <option key={f.label} value={f.value}>
            {f.label}
          </option>
        ))}
      </select>

      <Sep />
      <Btn label="Negrito (Ctrl+B)" on={s.bold} onClick={() => c().toggleBold().run()}>
        <Bold className="size-4" strokeWidth={2.5} />
      </Btn>
      <Btn label="Itálico (Ctrl+I)" on={s.italic} onClick={() => c().toggleItalic().run()}>
        <Italic className="size-4" />
      </Btn>
      <Btn label="Sublinhado (Ctrl+U)" on={s.underline} onClick={() => c().toggleUnderline().run()}>
        <UnderlineIcon className="size-4" />
      </Btn>
      <Btn label="Riscado" on={s.strike} onClick={() => c().toggleStrike().run()}>
        <Strikethrough className="size-4" />
      </Btn>

      <div className="relative">
        <Btn label="Cor do texto" on={!!s.color} onClick={() => setColorsOpen((v) => !v)}>
          <span className="flex flex-col items-center leading-none">
            <span className="text-[13px] font-bold">A</span>
            <span className="mt-0.5 h-1 w-4 rounded-full" style={{ background: s.color || 'currentColor' }} />
          </span>
        </Btn>
        {colorsOpen && (
          <div className="absolute top-10 left-0 z-20 flex gap-1.5 rounded-xl bg-ink-800 p-2 ring-1 ring-white/10 shadow-xl">
            {COLORS.map((col) => (
              <button
                key={col || 'none'}
                aria-label={col ? `Cor ${col}` : 'Cor padrão'}
                onClick={() => {
                  if (col) c().setColor(col).run()
                  else c().unsetColor().run()
                  setColorsOpen(false)
                }}
                className={clsx('grid size-6 place-items-center rounded-full ring-2', s.color === col ? 'ring-emerald-400' : 'ring-transparent')}
                style={{ background: col || 'var(--color-white)' }}
              >
                {!col && <span className="text-[9px] font-bold text-ink-900">A</span>}
              </button>
            ))}
          </div>
        )}
      </div>
      <Btn label="Marca-texto" on={s.highlight} onClick={() => c().toggleHighlight().run()}>
        <Highlighter className="size-4" />
      </Btn>

      <Sep />
      <Btn label="Lista com marcadores" on={s.bullet} onClick={() => c().toggleBulletList().run()}>
        <List className="size-4" />
      </Btn>
      <Btn label="Lista numerada" on={s.ordered} onClick={() => c().toggleOrderedList().run()}>
        <ListOrdered className="size-4" />
      </Btn>
      <Btn label="Citação" on={s.quote} onClick={() => c().toggleBlockquote().run()}>
        <Quote className="size-4" />
      </Btn>
      <Btn label={s.center ? 'Alinhar à esquerda' : 'Centralizar'} on={s.center} onClick={() => (s.center ? c().setTextAlign('left').run() : c().setTextAlign('center').run())}>
        {s.center ? <AlignCenter className="size-4" /> : <AlignLeft className="size-4" />}
      </Btn>
      <Btn label="Link" on={s.link} onClick={setLink}>
        <Link2 className="size-4" />
      </Btn>
      <Btn label="Limpar formatação" onClick={() => c().unsetAllMarks().clearNodes().run()}>
        <RemoveFormatting className="size-4" />
      </Btn>
    </div>
  )
}

function Btn({ label, on, onClick, children }: { label: string; on?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on}
      // Keep the text selection when clicking toolbar buttons.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={clsx('grid size-8 place-items-center rounded-lg transition-colors', on ? 'bg-emerald-400/15 text-emerald-300' : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100')}
    >
      {children}
    </button>
  )
}

const Sep = () => <span className="mx-0.5 h-5 w-px bg-white/[0.08]" />
