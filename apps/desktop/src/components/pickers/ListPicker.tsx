import { useState, type CSSProperties } from 'react'
import { useLists } from '@rumo/core/ListsContext'
import { areaColor, INBOX_COLOR } from '@rumo/core/lists'
import { BuiltInIcon } from '../BuiltInIcon'
import { ListIcon } from '../ListIcon'
import { usePlacement } from './usePlacement'

export type ListValue = { projectId?: string; headingId?: string; areaId?: string }

/** Move to: the Inbox, an area, a project, or one of a project's headings */
export function ListPicker({
  value,
  onChange,
  onClose,
}: {
  value: ListValue
  onChange: (value: ListValue) => void
  onClose: () => void
}) {
  const placement = usePlacement<HTMLDivElement>()
  const { areas, projects, areaById, headingsOf } = useLists()
  const [filter, setFilter] = useState('')
  const q = filter.trim().toLowerCase()
  const matches = (title: string) => !q || title.toLowerCase().includes(q)

  const pick = (next: ListValue) => {
    onChange(next)
    onClose()
  }

  const loose = projects.filter((project) => !project.areaId || !areaById.has(project.areaId))
  const isOn = (next: ListValue) =>
    next.projectId === value.projectId && next.areaId === value.areaId && next.headingId === value.headingId

  const projectRows = (projectList: typeof projects) =>
    projectList.flatMap((project) => [
      matches(project.title) && (
        <button
          aria-pressed={isOn({ projectId: project.id })}
          className="list-option"
          key={project.id}
          onClick={() => pick({ projectId: project.id })}
          style={{ '--list': project.color } as CSSProperties}
          type="button"
        >
          <ListIcon color={project.color} emoji={project.emoji} kind="project" />
          <span>{project.title}</span>
        </button>
      ),
      ...headingsOf(project.id)
        .filter((heading) => matches(heading.title) || matches(project.title))
        .map((heading) => (
          <button
            aria-pressed={isOn({ projectId: project.id, headingId: heading.id })}
            className="list-option is-heading"
            key={heading.id}
            onClick={() => pick({ projectId: project.id, headingId: heading.id })}
            type="button"
          >
            <span>{heading.title}</span>
          </button>
        )),
    ])

  return (
    <div aria-label="Move to" className="popover list-picker" ref={placement} role="dialog">
      <label className="when-input">
        <input
          aria-label="Find a list"
          autoFocus
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Move to…"
          value={filter}
        />
      </label>
      <div className="list-options">
        {matches('Inbox') && (
          <button aria-pressed={isOn({})} className="list-option" onClick={() => pick({})} style={{ '--list': INBOX_COLOR } as CSSProperties} type="button">
            <BuiltInIcon list="inbox" size={16} />
            <span>Inbox</span>
          </button>
        )}
        {projectRows(loose)}
        {areas.map((area) => {
          const areaProjects = projects.filter((project) => project.areaId === area.id)
          return [
            matches(area.title) && (
              <button
                aria-pressed={isOn({ areaId: area.id })}
                className="list-option is-area"
                key={area.id}
                onClick={() => pick({ areaId: area.id })}
                style={{ '--list': areaColor(area) } as CSSProperties}
                type="button"
              >
                <ListIcon color={areaColor(area)} emoji={area.emoji} kind="area" />
                <span>{area.title}</span>
              </button>
            ),
            ...projectRows(areaProjects),
          ]
        })}
      </div>
    </div>
  )
}
