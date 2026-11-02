import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type Ref,
} from 'react'
import { block, parseBlocks, parseInline, serializeBlocks, shortcutFor, type Block, type BlockType } from '@rumo/core/notes'
import { Icon, type IconName } from './Icon'

/** What the slash menu offers, with the markdown each block is saved as */
const BLOCKS: { type: BlockType; label: string; icon: IconName; markdown: string; keywords: string }[] = [
  { type: 'p', label: 'Text', icon: 'text', markdown: '', keywords: 'paragraph plain' },
  { type: 'h1', label: 'Heading 1', icon: 'heading-1', markdown: '#', keywords: 'title h1 big' },
  { type: 'h2', label: 'Heading 2', icon: 'heading-2', markdown: '##', keywords: 'subtitle h2' },
  { type: 'h3', label: 'Heading 3', icon: 'heading-3', markdown: '###', keywords: 'h3 small' },
  { type: 'bullet', label: 'Bulleted list', icon: 'list', markdown: '-', keywords: 'ul unordered' },
  { type: 'number', label: 'Numbered list', icon: 'list-numbered', markdown: '1.', keywords: 'ol ordered' },
  { type: 'todo', label: 'To-do list', icon: 'checklist', markdown: '[]', keywords: 'task check checkbox' },
  { type: 'quote', label: 'Quote', icon: 'quote', markdown: '>', keywords: 'blockquote citation' },
  { type: 'code', label: 'Code', icon: 'code', markdown: '```', keywords: 'snippet pre' },
  { type: 'divider', label: 'Divider', icon: 'divider', markdown: '---', keywords: 'line rule hr separator' },
]

const matching = (query: string) => {
  const q = query.toLowerCase()
  return BLOCKS.filter((item) => `${item.label} ${item.keywords}`.toLowerCase().includes(q))
}

// list blocks carry on to the next line when Enter is pressed
const CONTINUES: BlockType[] = ['bullet', 'number', 'todo']

/** The slash menu, open while "/query" is typed in a block */
type Menu = { blockId: string; start: number; query: string; index: number }

export type NoteEditorHandle = { focusStart: () => void }

/**
 * Notion-style editing of a markdown note: one block per line, markdown
 * shortcuts ("# ", "- ", "[] ", "> ", "---"), and a "/" menu to pick a block.
 * The block being edited shows its raw inline markdown; the others render it.
 */
export function NoteEditor({
  initial,
  onChange,
  handle,
}: {
  initial: string
  /** the whole note as markdown, after every change */
  onChange: (markdown: string) => void
  handle?: Ref<NoteEditorHandle>
}) {
  const [blocks, setBlocks] = useState(() => parseBlocks(initial))
  const [active, setActive] = useState<string | null>(null)
  const [menu, setMenu] = useState<Menu | null>(null)
  const inputs = useRef(new Map<string, HTMLTextAreaElement>())
  // where the caret goes once the block's textarea is on screen
  const pendingFocus = useRef<{ id: string; at: number } | null>(null)

  const focus = (id: string, at: number) => {
    pendingFocus.current = { id, at }
    setActive(id)
  }

  useLayoutEffect(() => {
    const target = pendingFocus.current
    if (!target) return
    const input = inputs.current.get(target.id)
    if (!input) return
    pendingFocus.current = null
    input.focus()
    const at = Math.min(target.at, input.value.length)
    input.setSelectionRange(at, at)
  })

  // the option picked with the arrows stays in view as the menu scrolls
  const menuRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    menuRef.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' })
  }, [menu?.index, menu?.query])

  useImperativeHandle(handle, () => ({ focusStart: () => blocks[0] && focus(blocks[0].id, 0) }), [blocks])

  const commit = (next: Block[]) => {
    setBlocks(next)
    onChange(serializeBlocks(next))
  }

  const replace = (id: string, ...withBlocks: Block[]) => {
    const index = blocks.findIndex((item) => item.id === id)
    commit([...blocks.slice(0, index), ...withBlocks, ...blocks.slice(index + 1)])
  }

  const patch = (id: string, fields: Partial<Block>) =>
    commit(blocks.map((item) => (item.id === id ? { ...item, ...fields } : item)))

  // ─── Typing ──────────────────────────────────────────────

  const onInput = (item: Block, value: string, caret: number) => {
    if (item.type === 'p') {
      // a markdown prefix and a space at the start turns the paragraph into that block
      const prefix = value.match(/^(\S{1,3}) /)?.[1]
      const shortcut = prefix !== undefined && caret === prefix.length + 1 ? shortcutFor(prefix) : undefined
      if (shortcut) {
        setMenu(null)
        replace(item.id, { ...item, type: shortcut.type, text: value.slice(caret), checked: shortcut.checked })
        return focus(item.id, 0)
      }
      if (value === '---') {
        const next = block()
        replace(item.id, { ...item, type: 'divider', text: '' }, next)
        return focus(next.id, 0)
      }
      if (value === '```') {
        replace(item.id, { ...item, type: 'code', text: '' })
        return focus(item.id, 0)
      }
    }

    const query = item.type === 'code' ? null : value.slice(0, caret).match(/(?:^|\s)\/([^\s/]{0,24})$/)
    if (query && matching(query[1]).length > 0) {
      setMenu({ blockId: item.id, start: caret - query[1].length - 1, query: query[1], index: 0 })
    } else if (menu) {
      setMenu(null)
    }
    patch(item.id, { text: value })
  }

  const choose = (item: Block, type: BlockType) => {
    if (!menu) return
    const input = inputs.current.get(item.id)
    const end = input?.selectionStart ?? menu.start + menu.query.length + 1
    const rest = item.text.slice(0, menu.start) + item.text.slice(end)
    setMenu(null)

    if (type === 'divider') {
      const next = block()
      const kept = rest.trim() ? [{ ...item, text: rest }] : []
      replace(item.id, ...kept, block('divider'), next)
      return focus(next.id, 0)
    }
    if (!rest.trim()) {
      replace(item.id, { ...item, type, text: '', checked: type === 'todo' ? false : undefined })
      return focus(item.id, 0)
    }
    // the block already has text: the new kind starts on the line below
    const next = block(type)
    replace(item.id, { ...item, text: rest }, next)
    focus(next.id, 0)
  }

  // ─── Keys ────────────────────────────────────────────────

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>, item: Block, index: number) => {
    const input = event.currentTarget
    const { selectionStart: start, selectionEnd: end, value } = input

    if (menu?.blockId === item.id) {
      const options = matching(menu.query)
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const step = event.key === 'ArrowDown' ? 1 : -1
        return setMenu({ ...menu, index: (menu.index + step + options.length) % options.length })
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault()
        return choose(item, options[menu.index]?.type ?? 'p')
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        return setMenu(null)
      }
    }

    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      if (item.type === 'code') {
        // Enter on an empty last line leaves the code block
        if (start === value.length && value.endsWith('\n')) {
          event.preventDefault()
          const next = block()
          replace(item.id, { ...item, text: value.slice(0, -1) }, next)
          focus(next.id, 0)
        }
        return
      }
      event.preventDefault()
      // Enter on an empty list item ends the list
      if (!value && item.type !== 'p') {
        replace(item.id, { ...item, type: 'p', checked: undefined })
        return focus(item.id, 0)
      }
      const next = block(CONTINUES.includes(item.type) ? item.type : 'p', value.slice(end))
      replace(item.id, { ...item, text: value.slice(0, start) }, next)
      return focus(next.id, 0)
    }

    if (event.key === 'Backspace' && start === 0 && end === 0) {
      // first, a block goes back to plain text; then it joins the line above
      if (item.type !== 'p') {
        event.preventDefault()
        replace(item.id, { ...item, type: 'p', checked: undefined })
        return focus(item.id, 0)
      }
      const previous = blocks[index - 1]
      if (!previous) return
      event.preventDefault()
      if (previous.type === 'divider') {
        commit(blocks.filter((other) => other.id !== previous.id))
        return focus(item.id, 0)
      }
      commit(
        blocks
          .filter((other) => other.id !== item.id)
          .map((other) => (other.id === previous.id ? { ...other, text: other.text + value } : other)),
      )
      return focus(previous.id, previous.text.length)
    }

    if (event.key === 'Delete' && start === value.length && end === value.length) {
      const next = blocks[index + 1]
      if (!next) return
      event.preventDefault()
      commit(
        blocks
          .filter((other) => other.id !== next.id)
          .map((other) => (other.id === item.id && next.type !== 'divider' ? { ...other, text: value + next.text } : other)),
      )
      return focus(item.id, value.length)
    }

    // the arrows leave the block from its first or last line
    const singleLine = input.scrollHeight <= parseFloat(getComputedStyle(input).lineHeight) * 1.5
    if (event.key === 'ArrowUp' && (start === 0 || (singleLine && !value.slice(0, start).includes('\n')))) {
      const previous = blocks.slice(0, index).reverse().find((other) => other.type !== 'divider')
      if (previous) {
        event.preventDefault()
        focus(previous.id, previous.text.length)
      }
    }
    if (event.key === 'ArrowDown' && (end === value.length || (singleLine && !value.slice(end).includes('\n')))) {
      const next = blocks.slice(index + 1).find((other) => other.type !== 'divider')
      if (next) {
        event.preventDefault()
        focus(next.id, next.text.length)
      }
    }
  }

  // ─── Clicking ────────────────────────────────────────────

  /** Opens a rendered block for editing, with the caret where it was clicked */
  const onTextMouseDown = (event: MouseEvent<HTMLDivElement>, item: Block) => {
    if ((event.target as HTMLElement).closest('a')) return
    event.preventDefault()
    focus(item.id, rawOffsetAt(event, item.text))
  }

  // clicking below the last block writes on: in it if it's an empty paragraph, else in a new one
  const onTailMouseDown = (event: MouseEvent) => {
    event.preventDefault()
    const last = blocks[blocks.length - 1]
    if (last && last.type === 'p' && !last.text) return focus(last.id, 0)
    const next = block()
    commit([...blocks, next])
    focus(next.id, 0)
  }

  let number = 0

  return (
    <div className="note-editor">
      {blocks.map((item, index) => {
        number = item.type === 'number' ? number + 1 : 0
        const editing = active === item.id
        const options = menu?.blockId === item.id ? matching(menu.query) : []

        if (item.type === 'divider') {
          return (
            <div className="note-block is-divider" key={item.id}>
              <hr />
            </div>
          )
        }

        return (
          <div className={`note-block is-${item.type}${item.checked ? ' is-checked' : ''}`} key={item.id}>
            {item.type === 'bullet' && <span aria-hidden="true" className="note-marker">•</span>}
            {item.type === 'number' && <span aria-hidden="true" className="note-marker">{number}.</span>}
            {item.type === 'todo' && (
              <input
                aria-label={item.checked ? 'Mark as not done' : 'Mark as done'}
                checked={Boolean(item.checked)}
                className="note-check"
                onChange={() => patch(item.id, { checked: !item.checked })}
                type="checkbox"
              />
            )}

            {editing ? (
              <AutoTextarea
                inputRef={(element) => {
                  if (element) inputs.current.set(item.id, element)
                  else inputs.current.delete(item.id)
                }}
                onBlur={() => {
                  setActive((current) => (current === item.id ? null : current))
                  setMenu(null)
                }}
                onChange={(value, caret) => onInput(item, value, caret)}
                onKeyDown={(event) => onKeyDown(event, item, index)}
                placeholder={item.type === 'p' ? "Type '/' for blocks" : placeholderFor(item.type)}
                value={item.text}
              />
            ) : (
              <div className="note-text" onMouseDown={(event) => onTextMouseDown(event, item)}>
                {item.text ? (
                  item.type === 'code' ? item.text : <InlineText text={item.text} />
                ) : (
                  <span className="note-empty">{blocks.length === 1 ? "Type '/' for blocks" : placeholderFor(item.type)}</span>
                )}
              </div>
            )}

            {options.length > 0 && menu && (
              <div aria-label="Insert block" className="menu note-menu" ref={menuRef} role="listbox">
                {options.map((option, at) => (
                  <button
                    aria-selected={at === menu.index}
                    className={at === menu.index ? 'is-active' : undefined}
                    key={option.type}
                    onMouseDown={(event) => {
                      event.preventDefault()
                      choose(item, option.type)
                    }}
                    onMouseEnter={() => setMenu({ ...menu, index: at })}
                    role="option"
                    type="button"
                  >
                    <Icon name={option.icon} size={17} />
                    <span>
                      <strong>{option.label}</strong>
                    </span>
                    {option.markdown && <kbd>{option.markdown}</kbd>}
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      })}
      <div aria-hidden="true" className="note-tail" onMouseDown={onTailMouseDown} />
    </div>
  )
}

const placeholderFor = (type: BlockType) =>
  ({ h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', bullet: 'List', number: 'List', todo: 'To-do', quote: 'Quote', code: 'Code' })[
    type as string
  ] ?? ''

/** A textarea that grows with its text, so a block (or the title) is always as tall as its lines */
export function AutoTextarea({
  value,
  onChange,
  inputRef,
  className = 'note-input',
  ...rest
}: {
  value: string
  onChange: (value: string, caret: number) => void
  inputRef: (element: HTMLTextAreaElement | null) => void
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void
  onBlur?: () => void
  placeholder: string
  className?: string
  'aria-label'?: string
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    element.style.height = '0px'
    element.style.height = `${element.scrollHeight}px`
  }, [value])

  // the window resizing rewraps the lines
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      element.style.height = '0px'
      element.style.height = `${element.scrollHeight}px`
    })
    observer.observe(element.parentElement ?? element)
    return () => observer.disconnect()
  }, [])

  return (
    <textarea
      className={className}
      onChange={(event) => onChange(event.target.value, event.target.selectionStart)}
      ref={(element) => {
        ref.current = element
        inputRef(element)
      }}
      rows={1}
      spellCheck
      value={value}
      {...rest}
    />
  )
}

/** A block's text with its inline markdown shown as formatting; each piece remembers where it sits in the raw text */
function InlineText({ text }: { text: string }) {
  let raw = 0
  return (
    <>
      {parseInline(text).map((part, index) => {
        const start = raw
        // the markdown hidden on each side: ** for bold, ` for code, [ for a link…
        const lead = { text: 0, bold: 2, strike: 2, italic: 1, code: 1, link: 1 }[part.kind]
        raw += part.kind === 'link' ? part.text.length + part.href.length + 4 : part.text.length + lead * 2
        const props = { 'data-raw': start + lead, key: index }
        switch (part.kind) {
          case 'bold':
            return <strong {...props}>{part.text}</strong>
          case 'italic':
            return <em {...props}>{part.text}</em>
          case 'strike':
            return <s {...props}>{part.text}</s>
          case 'code':
            return <code {...props}>{part.text}</code>
          case 'link':
            return (
              <a {...props} href={part.href} rel="noreferrer" target="_blank">
                {part.text}
              </a>
            )
          default:
            return <span {...props}>{part.text}</span>
        }
      })}
    </>
  )
}

/** Where in the raw markdown a click on the rendered text lands */
const rawOffsetAt = (event: MouseEvent, text: string) => {
  const range = document.caretRangeFromPoint?.(event.clientX, event.clientY)
  const piece = range?.startContainer.parentElement?.closest<HTMLElement>('[data-raw]')
  if (!range || !piece) return text.length
  return Number(piece.dataset.raw) + range.startOffset
}
