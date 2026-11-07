import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from 'react'
import { useLists } from '@rumo/core/ListsContext'
import type { Area, Project, View } from '@rumo/core/types'
import { areaColor } from '@rumo/core/lists'
import { orderBetween } from '@rumo/core/tasks'
import { BuiltInIcon, type BuiltIn } from './BuiltInIcon'
import { Icon } from './Icon'
import { ListIcon } from './ListIcon'
import { ProgressRing } from './ProgressRing'

// Grouped as in Things: Inbox on its own, the day-to-day lists, then the archive
const BUILT_IN_GROUPS: { view: BuiltIn; label: string }[][] = [
  [{ view: 'inbox', label: 'Inbox' }],
  [
    { view: 'today', label: 'Today' },
    { view: 'upcoming', label: 'Upcoming' },
    { view: 'calendar', label: 'Calendar' },
  ],
  [
    { view: 'logbook', label: 'Logbook' },
    { view: 'trash', label: 'Trash' },
  ],
]

const COLLAPSED_KEY = 'rumo_collapsed_areas'

const loadCollapsed = () => {
  try {
    return new Set<string>(JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]'))
  } catch {
    return new Set<string>()
  }
}

export function Sidebar({
  view,
  counts,
  progress,
  account,
  onNavigate,
  onNewProject,
  onNewArea,
  onReorder,
  onSearch,
  onSignOut,
  folded,
  onToggle,
  searching,
}: {
  /** null while search is open, so nothing is highlighted */
  view: View | null
  counts: Partial<Record<View, number>>
  /** share of each project's tasks that are done */
  progress: (projectId: string) => number
  /** the signed-in email, shown in the sign-out tooltip */
  account?: string
  onNavigate: (view: View) => void
  onNewProject: () => void
  onNewArea: () => void
  /** a project or area dragged to a new place among its siblings */
  onReorder: (kind: 'areas' | 'projects', id: string, order: number) => void
  onSignOut: () => void
  /** hidden, leaving only the button that opens it again */
  folded: boolean
  onToggle: () => void
  onSearch: () => void
  searching: boolean
}) {
  const { areas, projects, areaById } = useLists()
  const looseProjects = projects.filter((project) => !project.areaId || !areaById.has(project.areaId))

  // Dragging reorders a list among its siblings: areas among areas, a project within its group
  const [drag, setDrag] = useState<{ kind: 'areas' | 'projects'; id: string; siblings: (Area | Project)[] } | null>(null)
  const [drop, setDrop] = useState<{ id: string; edge: 'before' | 'after' } | null>(null)

  const dragProps = (kind: 'areas' | 'projects', item: Area | Project, siblings: (Area | Project)[]) => ({
    draggable: true,
    onDragStart: (event: DragEvent) => {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', item.id)
      setDrag({ kind, id: item.id, siblings })
    },
    onDragOver: (event: DragEvent) => {
      if (!drag || drag.kind !== kind || drag.id === item.id || !drag.siblings.includes(item)) return
      event.preventDefault()
      const rect = event.currentTarget.getBoundingClientRect()
      setDrop({ id: item.id, edge: event.clientY > rect.top + rect.height / 2 ? 'after' : 'before' })
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault()
      if (drag && drop) {
        const others = drag.siblings.filter((sibling) => sibling.id !== drag.id)
        const at = others.findIndex((sibling) => sibling.id === drop.id) + (drop.edge === 'after' ? 1 : 0)
        onReorder(drag.kind, drag.id, orderBetween(others[at - 1]?.order, others[at]?.order))
      }
      setDrag(null)
      setDrop(null)
    },
    onDragEnd: () => {
      setDrag(null)
      setDrop(null)
    },
  })

  const dropClass = (id: string) => (drop?.id === id ? ` drop-${drop.edge}` : '')

  // Areas can be folded to hide their projects; remembered on this device
  const [collapsed, setCollapsed] = useState(loadCollapsed)
  const toggleArea = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      try {
        localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...next]))
      } catch {
        // not saved; stays folded until the app closes
      }
      return next
    })

  const projectItem = (project: Project, nested: boolean, siblings: Project[]) => {
    const target: View = `project:${project.id}`
    return (
      <button
        aria-current={view === target ? 'page' : undefined}
        className={`nav-item is-list${nested ? ' is-nested' : ''}${dropClass(project.id)}`}
        key={project.id}
        onClick={() => onNavigate(target)}
        style={{ '--list': project.color } as CSSProperties}
        {...dragProps('projects', project, siblings)}
      >
        <ListIcon color={project.color} emoji={project.emoji} kind="project" progress={progress(project.id)} />
        <span className="nav-label">{project.title}</span>
        {project.emoji && <ProgressRing color="currentColor" size={12} value={progress(project.id)} />}
      </button>
    )
  }

  const toggle = (
    <button
      aria-expanded={!folded}
      aria-label={folded ? 'Show sidebar' : 'Hide sidebar'}
      className={`icon-button sidebar-toggle${folded ? ' is-floating' : ''}`}
      onClick={onToggle}
      title={`${folded ? 'Show' : 'Hide'} sidebar (Ctrl+\\)`}
    >
      <Icon name="sidebar" size={20} />
    </button>
  )

  const search = (
    <button
      aria-label="Search"
      aria-pressed={searching}
      className={`icon-button sidebar-search${folded ? ' is-floating' : ''}`}
      onClick={onSearch}
      title="Search (⌘F)"
    >
      <Icon name="search" size={20} />
    </button>
  )

  // hidden: only these buttons are left, floating over the hero's corner
  if (folded) {
    return (
      <>
        {toggle}
        {search}
      </>
    )
  }

  return (
    <aside className="sidebar">
      {/* room for the window's traffic lights, with the buttons at the end */}
      <div className="sidebar-top">
        {search}
        {toggle}
      </div>

      <div className="sidebar-scroll">
        {BUILT_IN_GROUPS.map((group) => (
          <nav aria-label={group[0].label} className="nav" key={group[0].view}>
            {group.map((item) => (
              <button
                aria-current={view === item.view ? 'page' : undefined}
                className="nav-item"
                key={item.view}
                onClick={() => onNavigate(item.view)}
              >
                <BuiltInIcon list={item.view} />
                <span className="nav-label">{item.label}</span>
                {counts[item.view] ? <span className="nav-count">{counts[item.view]}</span> : null}
              </button>
            ))}
          </nav>
        ))}

        {(looseProjects.length > 0 || areas.length > 0) && (
          <div className="sidebar-lists">
            {looseProjects.length > 0 && (
              <nav aria-label="Projects" className="nav">
                {looseProjects.map((project) => projectItem(project, false, looseProjects))}
              </nav>
            )}

            {areas.map((area) => {
              const target: View = `area:${area.id}`
              const areaProjects = projects.filter((project) => project.areaId === area.id)
              const isCollapsed = collapsed.has(area.id)
              return (
                <nav aria-label={area.title} className="nav" key={area.id}>
                  <div className="nav-row">
                    <button
                      aria-current={view === target ? 'page' : undefined}
                      className={`nav-item is-list is-area${dropClass(area.id)}`}
                      onClick={() => onNavigate(target)}
                      style={{ '--list': areaColor(area) } as CSSProperties}
                      {...dragProps('areas', area, areas)}
                    >
                      <ListIcon color={areaColor(area)} emoji={area.emoji} kind="area" />
                      <span className="nav-label">{area.title}</span>
                      {isCollapsed && areaProjects.length > 0 && <span className="nav-count">{areaProjects.length}</span>}
                    </button>
                    {areaProjects.length > 0 && (
                      <button
                        aria-expanded={!isCollapsed}
                        aria-label={isCollapsed ? `Show ${area.title}'s projects` : `Hide ${area.title}'s projects`}
                        className="nav-toggle"
                        onClick={() => toggleArea(area.id)}
                      >
                        <Icon name="chevron-right" size={12} strokeWidth={2.2} />
                      </button>
                    )}
                  </div>
                  {!isCollapsed && areaProjects.map((project) => projectItem(project, true, areaProjects))}
                </nav>
              )
            })}
          </div>
        )}
      </div>

      <div className="sidebar-footer">
        <NewListMenu onNewArea={onNewArea} onNewProject={onNewProject} />
        <button aria-label="Sign out" className="icon-button" onClick={onSignOut} title={`Sign out ${account ?? ''}`}>
          <Icon name="sign-out" size={16} />
        </button>
      </div>
    </aside>
  )
}

function NewListMenu({ onNewProject, onNewArea }: { onNewProject: () => void; onNewArea: () => void }) {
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

  const pick = (action: () => void) => () => {
    setOpen(false)
    action()
  }

  return (
    <div className="new-list" ref={rootRef}>
      <button aria-expanded={open} className="new-list-button" onClick={() => setOpen(!open)}>
        <Icon name="plus" size={16} strokeWidth={1.8} />
        New list
      </button>
      {open && (
        <div className="menu is-up" role="menu">
          <button onClick={pick(onNewProject)} role="menuitem">
            <ProgressRing color="var(--muted)" value={0} />
            <span>
              <strong>New project</strong>
              <small>A goal with its own tasks</small>
            </span>
          </button>
          <button onClick={pick(onNewArea)} role="menuitem">
            <Icon name="area" size={17} />
            <span>
              <strong>New area</strong>
              <small>A part of life, like Work or Home</small>
            </span>
          </button>
        </div>
      )}
    </div>
  )
}
