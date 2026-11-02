import { deleteField, doc, onSnapshot, writeBatch } from 'firebase/firestore'
import { useEffect, useMemo, useRef, useState } from 'react'
import { listOf, type Kind } from './db'
import { getFirestore } from './firestore'
import { buildLists } from './lists'
import type { Area, Heading, Note, Project, Task } from './types'

// ─── Data from earlier versions ─────────────────────────────

// Local-only versions kept tasks in localStorage; they move to the account on first sign-in
const LOCAL_KEY = 'rumo_tasks_v3'
const LEGACY_KEY = 'rumo_tasks_v2'
// Ids 1–10 were the demo tasks seeded by v2; everything the user created used Date.now()
const LEGACY_SAMPLE_MAX_ID = 10

// Before user-made areas there were four fixed ones, stored on each task as `area`
const FIXED_AREAS: Record<string, string> = {
  work: 'Work',
  personal: 'Personal',
  home: 'Home',
  wellbeing: 'Wellbeing',
}

/** A task as earlier versions stored it: fixed `area`, a single `date` */
type StoredTask = Omit<Task, 'id' | 'order'> & { order?: number; area?: string; date?: string }

type LegacyTask = {
  id: number
  title: string
  project?: string
  note?: string
  time?: string
  completed?: boolean
  date?: string
}

const readLocalTasks = (): (StoredTask & { id: string })[] => {
  if (typeof localStorage === 'undefined') return []
  try {
    const saved = localStorage.getItem(LOCAL_KEY)
    if (saved) return JSON.parse(saved)
    const legacy = localStorage.getItem(LEGACY_KEY)
    if (legacy) {
      return (JSON.parse(legacy) as LegacyTask[])
        .filter((task) => task.id > LEGACY_SAMPLE_MAX_ID)
        .map((task) => ({
          id: String(task.id),
          title: task.title,
          notes: task.note || undefined,
          area: task.project?.toLowerCase(),
          date: task.date || undefined,
          time: task.time || undefined,
          completed: Boolean(task.completed),
        }))
    }
  } catch {
    // corrupt or unavailable storage: nothing to move
  }
  return []
}

const clearLocalTasks = () => {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.removeItem(LOCAL_KEY)
    localStorage.removeItem(LEGACY_KEY)
  } catch {
    // ignore
  }
}

/** Copies tasks kept in localStorage into the account, then forgets the local copy */
const importLocalTasks = async (uid: string) => {
  const local = readLocalTasks()
  if (local.length > 0) {
    const batch = writeBatch(getFirestore())
    for (const { id, ...data } of local) batch.set(doc(listOf(uid, 'tasks'), id), data)
    await batch.commit()
  }
  clearLocalTasks()
}

/**
 * Brings tasks saved by earlier versions up to date: the old fixed `area` values
 * become real areas, `date` becomes `when`, and every task gets an order.
 */
const upgradeTasks = async (uid: string, tasks: (StoredTask & { id: string })[]) => {
  const legacy = tasks.filter((task) => task.area || task.date || task.order === undefined)
  if (legacy.length === 0) return
  const batch = writeBatch(getFirestore())
  const used = [...new Set(legacy.map((task) => task.area))]
  used.filter(Boolean).forEach((key, index) => {
    if (key && FIXED_AREAS[key]) {
      batch.set(doc(listOf(uid, 'areas'), key), { title: FIXED_AREAS[key], order: index }, { merge: true })
    }
  })
  legacy.forEach((task, index) => {
    batch.update(doc(listOf(uid, 'tasks'), task.id), {
      ...(task.area ? { area: deleteField() } : {}),
      ...(task.area && FIXED_AREAS[task.area] ? { areaId: task.area } : {}),
      ...(task.date ? { date: deleteField(), when: task.when ?? task.date } : {}),
      ...(task.order === undefined ? { order: index * 1024 } : {}),
    })
  })
  await batch.commit()
}

// ─── Live collections ───────────────────────────────────────

function useCollection<T extends { id: string }>(uid: string, kind: Kind) {
  const [items, setItems] = useState<T[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let unsubscribe = () => {}
    let retry: number | undefined
    let attempt = 0

    // A listener that errors (e.g. permission denied while new rules roll out)
    // stops for good, so subscribe again with a growing delay
    const subscribe = () => {
      unsubscribe = onSnapshot(
        listOf(uid, kind),
        (snapshot) => {
          attempt = 0
          setItems(snapshot.docs.map((item) => ({ ...(item.data() as Omit<T, 'id'>), id: item.id }) as T))
          setLoaded(true)
        },
        (error) => {
          console.error(`Could not load ${kind}, retrying`, error)
          retry = window.setTimeout(subscribe, Math.min(30_000, 2_000 * 2 ** attempt++))
        },
      )
    }

    subscribe()
    return () => {
      window.clearTimeout(retry)
      unsubscribe()
    }
  }, [uid, kind])

  return { items, loaded }
}

/** Everything the signed-in user has: areas, projects, tasks and notes, kept live from Firestore. */
export function useLibrary(uid: string) {
  const areas = useCollection<Area>(uid, 'areas')
  const projects = useCollection<Project>(uid, 'projects')
  const headings = useCollection<Heading>(uid, 'headings')
  const tasks = useCollection<StoredTask & { id: string }>(uid, 'tasks')
  const notes = useCollection<Note>(uid, 'notes')
  const imported = useRef(false)
  const upgraded = useRef(false)

  useEffect(() => {
    if (imported.current) return
    imported.current = true
    importLocalTasks(uid).catch((error) => console.error('Could not import local tasks', error))
  }, [uid])

  useEffect(() => {
    if (!tasks.loaded || upgraded.current) return
    upgraded.current = true
    upgradeTasks(uid, tasks.items).catch((error) => console.error('Could not upgrade tasks', error))
  }, [uid, tasks.loaded, tasks.items])

  const lists = useMemo(
    () => buildLists(areas.items, projects.items, headings.items),
    [areas.items, projects.items, headings.items],
  )

  // newest first, by when each was made, so a note being typed in keeps its place
  const sortedNotes = useMemo(
    () => [...notes.items].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')),
    [notes.items],
  )

  return { ...lists, tasks: tasks.items as Task[], notes: sortedNotes }
}
