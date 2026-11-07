/**
 * A note is stored as plain markdown and edited as blocks, Notion-style: one
 * block per line (a code block keeps its lines together). Only the markdown
 * the editor can make round-trips; anything else stays as a plain paragraph.
 */

import type { Note } from './types'

export type BlockType ='p' | 'h1' | 'h2' | 'h3' | 'bullet' | 'number' | 'todo' | 'quote' | 'code' | 'divider'

export type Block = {
  id: string
  type: BlockType
  /** the line's text without its markdown prefix; a code block's may span lines */
  text: string
  /** todo blocks only */
  checked?: boolean
}

let counter = 0
/** Ids only tell blocks apart while editing; they aren't saved */
export const blockId = () => `b${Date.now().toString(36)}${(counter++).toString(36)}`

export const block = (type: BlockType = 'p', text = '', checked?: boolean): Block => ({
  id: blockId(),
  type,
  text,
  ...(type === 'todo' ? { checked: Boolean(checked) } : {}),
})

const PREFIXES: [RegExp, (match: RegExpMatchArray) => Block][] = [
  [/^### (.*)$/, (m) => block('h3', m[1])],
  [/^## (.*)$/, (m) => block('h2', m[1])],
  [/^# (.*)$/, (m) => block('h1', m[1])],
  [/^[-*] \[( |x|X)\] (.*)$/, (m) => block('todo', m[2], m[1] !== ' ')],
  [/^[-*] (.*)$/, (m) => block('bullet', m[1])],
  [/^\d+[.)] (.*)$/, (m) => block('number', m[1])],
  [/^> ?(.*)$/, (m) => block('quote', m[1])],
  [/^(-{3,}|\*{3,})$/, () => block('divider')],
]

export const parseBlocks = (markdown: string): Block[] => {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const blocks: Block[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (line.startsWith('```')) {
      const code: string[] = []
      while (++i < lines.length && !lines[i].startsWith('```')) code.push(lines[i])
      blocks.push(block('code', code.join('\n')))
      continue
    }
    const rule = PREFIXES.find(([pattern]) => pattern.test(line))
    blocks.push(rule ? rule[1](line.match(rule[0])!) : block('p', line))
  }
  // a trailing empty paragraph is just the line break after the last block
  if (blocks.length > 1 && blocks[blocks.length - 1].type === 'p' && !blocks[blocks.length - 1].text) blocks.pop()
  return blocks.length ? blocks : [block()]
}

export const serializeBlocks = (blocks: Block[]) => {
  let number = 0
  return blocks
    .map((item) => {
      number = item.type === 'number' ? number + 1 : 0
      switch (item.type) {
        case 'h1':
          return `# ${item.text}`
        case 'h2':
          return `## ${item.text}`
        case 'h3':
          return `### ${item.text}`
        case 'bullet':
          return `- ${item.text}`
        case 'number':
          return `${number}. ${item.text}`
        case 'todo':
          return `- [${item.checked ? 'x' : ' '}] ${item.text}`
        case 'quote':
          return `> ${item.text}`
        case 'code':
          return '```\n' + item.text + '\n```'
        case 'divider':
          return '---'
        default:
          return item.text
      }
    })
    .join('\n')
    .replace(/\s+$/, '')
}

/** What typing a markdown prefix and a space at the start of a paragraph turns it into */
export const shortcutFor = (prefix: string): { type: BlockType; checked?: boolean } | undefined => {
  switch (prefix) {
    case '#':
      return { type: 'h1' }
    case '##':
      return { type: 'h2' }
    case '###':
      return { type: 'h3' }
    case '-':
    case '*':
      return { type: 'bullet' }
    case '1.':
    case '1)':
      return { type: 'number' }
    case '[]':
    case '[ ]':
      return { type: 'todo', checked: false }
    case '[x]':
      return { type: 'todo', checked: true }
    case '>':
      return { type: 'quote' }
    default:
      return undefined
  }
}

// ─── Inline markdown ────────────────────────────────────────

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'bold' | 'italic' | 'strike' | 'code'; text: string }
  | { kind: 'link'; text: string; href: string }

const INLINE = /`([^`]+)`|\*\*([^*]+)\*\*|~~([^~]+)~~|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_|\[([^\]]+)\]\(([^)\s]+)\)/g

/** Splits a line into plain text and the inline marks the editor shows: **bold**, *italic*, ~~strike~~, `code`, [links](url) */
export const parseInline = (text: string): Inline[] => {
  const parts: Inline[] = []
  let last = 0
  for (const match of text.matchAll(INLINE)) {
    const at = match.index ?? 0
    if (at > last) parts.push({ kind: 'text', text: text.slice(last, at) })
    const [, code, bold, strike, italic, underscored, label, href] = match
    if (code !== undefined) parts.push({ kind: 'code', text: code })
    else if (bold !== undefined) parts.push({ kind: 'bold', text: bold })
    else if (strike !== undefined) parts.push({ kind: 'strike', text: strike })
    else if (italic !== undefined || underscored !== undefined) parts.push({ kind: 'italic', text: italic ?? underscored })
    else parts.push({ kind: 'link', text: label, href })
    last = at + match[0].length
  }
  if (last < text.length) parts.push({ kind: 'text', text: text.slice(last) })
  return parts
}

/**
 * The notes shown with a list: a project's or an area's own, or for the Inbox
 * those in no list (or in one that's been deleted)
 */
export const notesOf = (
  notes: Note[],
  list: { projectId?: string; areaId?: string },
  exists: { project: (id: string) => boolean; area: (id: string) => boolean },
) =>
  notes.filter((note) => {
    if (list.projectId) return note.projectId === list.projectId
    if (list.areaId) return note.areaId === list.areaId && !note.projectId
    return !(note.projectId && exists.project(note.projectId)) && !(note.areaId && exists.area(note.areaId))
  })

/** The first line of the body, for a note that has no title yet */
/** What a note is called where only one line fits: its title, else its first line of text */
export const noteName = (note: Pick<Note, 'title' | 'body'>) => note.title.trim() || notePreview(note.body) || 'Untitled'

export const notePreview = (body: string) => parseBlocks(body).find((item) => item.text.trim())?.text.trim() ?? ''
