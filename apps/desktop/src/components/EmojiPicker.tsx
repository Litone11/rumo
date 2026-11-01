import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { EMOJI_CHOICES, firstEmoji } from '@rumo/core/lists'
import { Icon } from './Icon'
import { usePlacement } from './pickers/usePlacement'

/** The big tile in the list editor; opens a grid of emoji, or takes any typed one */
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
  const placement = usePlacement<HTMLDivElement>()

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [open])

  const pick = (emoji?: string) => {
    onChange(emoji)
    setOpen(false)
  }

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
        <div aria-label="Emoji" className="popover emoji-menu" ref={placement} role="dialog">
          <div className="emoji-grid" role="listbox" aria-label="Emoji">
            {EMOJI_CHOICES.map((emoji) => (
              <button
                aria-selected={emoji === value}
                className="emoji-choice"
                key={emoji}
                onClick={() => pick(emoji)}
                role="option"
                type="button"
              >
                {emoji}
              </button>
            ))}
          </div>
          <div className="emoji-footer">
            <input
              aria-label="Type any emoji"
              className="emoji-input"
              onChange={(event) => {
                const emoji = firstEmoji(event.target.value)
                if (emoji) pick(emoji)
              }}
              placeholder="Or type any emoji"
              value=""
            />
            {value && (
              <button className="pill-button" onClick={() => pick(undefined)} type="button">
                Remove
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
