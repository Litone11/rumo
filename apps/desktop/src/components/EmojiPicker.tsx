import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { EMOJI_GROUPS, EMOJI_TONES, firstEmoji, inTone, searchEmoji, type Emoji } from '@rumo/core/emoji'
import { Icon } from './Icon'
import { usePlacement } from './pickers/usePlacement'

const COLUMNS = 8
const CELL = 34
const CELL_GAP = 2
const HEADING = 26

/** A category's height, known ahead so the ones off screen can skip drawing and still scroll true */
const sectionHeight = (count: number) => {
  const rows = Math.ceil(count / COLUMNS)
  return HEADING + rows * CELL + (rows - 1) * CELL_GAP
}

function EmojiGrid({ emojis, tone, value, onPick }: { emojis: Emoji[]; tone: number; value?: string; onPick: (emoji: string) => void }) {
  return (
    <div className="emoji-grid">
      {emojis.map((emoji) => {
        const char = inTone(emoji, tone)
        return (
          <button
            aria-label={char}
            aria-selected={char === value || emoji.char === value}
            className="emoji-choice"
            key={emoji.char}
            onClick={() => onPick(char)}
            role="option"
            type="button"
          >
            {char}
          </button>
        )
      })}
    </div>
  )
}

/** Every emoji: search by name in English or Portuguese (or type or paste one), jump by category, pick a skin tone */
function EmojiMenu({ value, onPick, onClose }: { value?: string; onPick: (emoji?: string) => void; onClose: () => void }) {
  const placement = usePlacement<HTMLDivElement>()
  const scroller = useRef<HTMLDivElement>(null)
  const sections = useRef<(HTMLElement | null)[]>([])
  const [query, setQuery] = useState('')
  const [tone, setTone] = useState(0)
  const [choosingTone, setChoosingTone] = useState(false)
  const [category, setCategory] = useState(0)
  const searching = query.trim().length > 0
  const found = useMemo(() => searchEmoji(query), [query])

  // out of a search, the categories have to be back before one can be scrolled to
  const [jumping, setJumping] = useState<number | null>(null)
  useLayoutEffect(() => {
    if (jumping === null) return
    const section = sections.current[jumping]
    if (section && scroller.current) scroller.current.scrollTop = section.offsetTop
  }, [jumping, query])

  const jump = (index: number) => {
    setCategory(index)
    setQuery('')
    setJumping(index)
    const section = sections.current[index]
    if (section && scroller.current) scroller.current.scrollTop = section.offsetTop
  }

  const search = (text: string) => {
    // an emoji typed or pasted is the choice itself
    const typed = firstEmoji(text)
    setJumping(null)
    if (typed) onPick(typed)
    else setQuery(text)
  }

  return (
    <div
      aria-label="Emoji"
      className="popover emoji-menu"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        // only the picker closes, not the editor it's in
        event.stopPropagation()
        onClose()
      }}
      ref={placement}
      role="dialog"
    >
      <div className="emoji-search">
        <input
          aria-label="Search emoji"
          autoFocus
          className="emoji-input"
          onChange={(event) => search(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            if (found[0]) onPick(inTone(found[0], tone))
          }}
          placeholder="Search emoji"
          value={query}
        />
        <button
          aria-expanded={choosingTone}
          aria-label="Skin tone"
          className="emoji-tone"
          onClick={() => setChoosingTone(!choosingTone)}
          type="button"
        >
          {EMOJI_TONES[tone]}
        </button>
      </div>

      {choosingTone ? (
        <div aria-label="Skin tone" className="emoji-tabs" role="radiogroup">
          {EMOJI_TONES.map((hand, index) => (
            <button
              aria-checked={index === tone}
              aria-label={hand}
              className="emoji-tab"
              key={hand}
              onClick={() => {
                setTone(index)
                setChoosingTone(false)
              }}
              role="radio"
              type="button"
            >
              {hand}
            </button>
          ))}
        </div>
      ) : (
        <div aria-label="Categories" className="emoji-tabs" role="tablist">
          {EMOJI_GROUPS.map((group, index) => (
            <button
              aria-label={group.label}
              aria-selected={!searching && index === category}
              className="emoji-tab"
              key={group.key}
              onClick={() => jump(index)}
              role="tab"
              title={group.label}
              type="button"
            >
              {group.icon}
            </button>
          ))}
        </div>
      )}

      <div
        className="emoji-scroll"
        onScroll={(event) => {
          if (searching) return
          const y = event.currentTarget.scrollTop + 1
          const next = sections.current.findIndex((section) => section && section.offsetTop > y)
          const at = (next < 0 ? sections.current.length : next) - 1
          if (at >= 0 && at !== category) setCategory(at)
        }}
        ref={scroller}
        role="listbox"
        aria-label="Emoji"
      >
        {searching ? (
          found.length > 0 ? (
            <EmojiGrid emojis={found} onPick={onPick} tone={tone} value={value} />
          ) : (
            <div className="emoji-empty">No emoji found.</div>
          )
        ) : (
          EMOJI_GROUPS.map((group, index) => (
            <section
              className="emoji-section"
              key={group.key}
              ref={(element) => {
                sections.current[index] = element
              }}
              style={{ containIntrinsicHeight: `${sectionHeight(group.emojis.length)}px` } as CSSProperties}
            >
              <div className="emoji-heading">{group.label}</div>
              <EmojiGrid emojis={group.emojis} onPick={onPick} tone={tone} value={value} />
            </section>
          ))
        )}
      </div>

      {value && (
        <div className="emoji-footer">
          <button className="pill-button" onClick={() => onPick(undefined)} type="button">
            Remove
          </button>
        </div>
      )}
    </div>
  )
}

/** The big tile in the list editor; opens the picker */
export function EmojiPicker({
  value,
  color,
  onChange,
}: {
  value?: string
  color: string
  onChange: (emoji?: string) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [open])

  return (
    <div className="emoji-picker" ref={rootRef}>
      <button
        aria-expanded={open}
        aria-label={value ? `Emoji ${value}, change` : 'Choose an emoji'}
        className="emoji-tile"
        onClick={() => setOpen(!open)}
        style={{ '--list': color } as CSSProperties}
        type="button"
      >
        {value ? <span className="list-emoji">{value}</span> : <Icon name="smile" size={22} />}
      </button>

      {open && (
        <EmojiMenu
          onClose={() => setOpen(false)}
          onPick={(emoji) => {
            onChange(emoji)
            setOpen(false)
          }}
          value={value}
        />
      )}
    </div>
  )
}
