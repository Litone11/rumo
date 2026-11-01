import type { CSSProperties } from 'react'
import { useLists } from '@rumo/core/ListsContext'
import { areaColor, INBOX_COLOR } from '@rumo/core/lists'
import { Icon } from '../Icon'
import { ListIcon } from '../ListIcon'
import { usePlacement } from './usePlacement'

/** Which area a project belongs to, or none */
export function AreaPicker({
  value,
  onChange,
  onClose,
}: {
  value?: string
  onChange: (areaId?: string) => void
  onClose: () => void
}) {
  const { areas } = useLists()
  const placement = usePlacement<HTMLDivElement>()

  const pick = (areaId?: string) => {
    onChange(areaId)
    onClose()
  }

  return (
    <div aria-label="Area" className="popover area-picker" ref={placement} role="listbox">
      <button
        aria-selected={!value}
        className="list-option"
        onClick={() => pick(undefined)}
        role="option"
        style={{ '--list': INBOX_COLOR } as CSSProperties}
        type="button"
      >
        <Icon name="close" size={14} />
        <span>No area</span>
        {!value && <Icon name="check" size={13} strokeWidth={2.4} />}
      </button>
      {areas.map((area) => (
        <button
          aria-selected={area.id === value}
          className="list-option is-area"
          key={area.id}
          onClick={() => pick(area.id)}
          role="option"
          style={{ '--list': areaColor(area) } as CSSProperties}
          type="button"
        >
          <ListIcon color={areaColor(area)} emoji={area.emoji} kind="area" />
          <span>{area.title}</span>
          {area.id === value && <Icon name="check" size={13} strokeWidth={2.4} />}
        </button>
      ))}
      {areas.length === 0 && <p className="when-hint">No areas yet. Create one from New list.</p>}
    </div>
  )
}
