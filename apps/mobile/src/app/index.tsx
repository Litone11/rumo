import { toKey } from '@rumo/core/dates'
import { selectInbox, selectToday } from '@rumo/core/tasks'
import { useEffect, useMemo, useState } from 'react'
import { NewListSheet, QuickFind } from '../components/Sheets'
import { SidebarPage } from '../components/SidebarPage'
import { useShared } from '../library'
import { createList } from '../lists'
import { openList, openNote } from '../navigation'
import { useSession } from '../session'

// the app opens on Today, with the lists underneath to go back to, once per launch
let openedToday = false

/** Things' home: every list. Each opens pushed over it; swipe from the edge or tap back to return */
export default function ListsScreen() {
  const user = useSession()
  const { library, today } = useShared()
  const todayKey = toKey(today)
  const [finding, setFinding] = useState(false)
  const [choosing, setChoosing] = useState(false)

  useEffect(() => {
    if (openedToday) return
    openedToday = true
    openList('today')
  }, [])

  const counts = useMemo(
    () => ({
      inbox: selectInbox(library.tasks).length,
      today: selectToday(library.tasks, todayKey).filter((task) => !task.completed).length,
    }),
    [library.tasks, todayKey],
  )

  return (
    <>
      <SidebarPage
        counts={counts}
        library={library}
        onNavigate={openList}
        onNewList={() => setChoosing(true)}
        onSearch={() => setFinding(true)}
      />
      {choosing && (
        <NewListSheet
          onClose={() => setChoosing(false)}
          onPick={(kind) => {
            setChoosing(false)
            createList(user.uid, library, kind)
          }}
        />
      )}
      {finding && (
        <QuickFind
          library={library}
          onClose={() => setFinding(false)}
          onOpenList={(view) => {
            setFinding(false)
            openList(view)
          }}
          onOpenTask={(task) => {
            setFinding(false)
            openList(task.projectId ? `project:${task.projectId}` : task.areaId ? `area:${task.areaId}` : 'inbox')
          }}
          onOpenNote={(note) => {
            setFinding(false)
            openNote(note.id)
          }}
        />
      )}
    </>
  )
}
