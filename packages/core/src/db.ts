import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import type { Area, AreaDraft, Heading, Note, Project, ProjectDraft, Task, TaskDraft } from './types'
import { getFirestore } from './firestore'
import { nextOccurrence, shiftDeadline } from './repeat'

/**
 * Every write the app makes. Each one lands in the local cache first (the UI
 * updates at once, offline too) and syncs to the cloud in the background.
 */

export type Kind = 'areas' | 'projects' | 'headings' | 'tasks' | 'notes'

const db = getFirestore

export const listOf = (uid: string, kind: Kind) => collection(db(), 'users', uid, kind)

const ref = (uid: string, kind: Kind, id: string) => doc(listOf(uid, kind), id)

const report = (what: string) => (error: unknown) => console.error(`Could not ${what}`, error)

type Batch = ReturnType<typeof writeBatch>

// Firestore batches hold at most 500 writes
const BATCH_LIMIT = 450

const commitInChunks = async (database: Firestore, writes: ((batch: Batch) => void)[]) => {
  for (let start = 0; start < writes.length; start += BATCH_LIMIT) {
    const batch = writeBatch(database)
    writes.slice(start, start + BATCH_LIMIT).forEach((write) => write(batch))
    await batch.commit()
  }
}

// Firestore's own ids: made on the device, no crypto API needed (Hermes on iPhone has none)
export const newId = () => doc(collection(db(), 'ids')).id

const now = () => new Date().toISOString()

/** Optional fields left empty are removed rather than stored blank */
const orRemove = <T>(value: T | undefined) =>
  value === undefined || value === '' || (Array.isArray(value) && value.length === 0) ? deleteField() : value

// ─── Tasks ──────────────────────────────────────────────────

export const addTask = (uid: string, draft: TaskDraft, order = Date.now()) =>
  setDoc(ref(uid, 'tasks', newId()), {
    ...draft,
    order,
    completed: false,
    createdAt: now(),
    updatedAt: now(),
  }).catch(report('add task'))

/** Saves the task editor: every field it shows, cleared ones removed (and its new place, if it moved with them) */
export const updateTask = (uid: string, id: string, draft: TaskDraft, order?: number) =>
  updateDoc(ref(uid, 'tasks', id), {
    ...(order === undefined ? {} : { order }),
    title: draft.title,
    notes: orRemove(draft.notes),
    projectId: orRemove(draft.projectId),
    headingId: orRemove(draft.headingId),
    areaId: orRemove(draft.areaId),
    when: orRemove(draft.when),
    time: orRemove(draft.time),
    duration: orRemove(draft.duration),
    deadline: orRemove(draft.deadline),
    checklist: orRemove(draft.checklist),
    repeat: orRemove(draft.repeat),
    updatedAt: now(),
  }).catch(report('update task'))

/**
 * Completes or reopens a task. Completing a repeating one also creates its
 * next occurrence, with the checklist unticked, as Things does.
 */
export const toggleTask = (uid: string, task: Task, today: Date) => {
  if (task.completed) {
    return updateDoc(ref(uid, 'tasks', task.id), {
      completed: false,
      completedAt: deleteField(),
      updatedAt: now(),
    }).catch(report('reopen task'))
  }

  const batch = writeBatch(db())
  batch.update(ref(uid, 'tasks', task.id), { completed: true, completedAt: now(), updatedAt: now() })
  if (task.repeat) {
    const when = nextOccurrence(task, task.repeat, today)
    const { id: _id, completed: _c, completedAt: _ca, createdAt: _cr, updatedAt: _u, ...rest } = task
    batch.set(ref(uid, 'tasks', newId()), {
      ...rest,
      when,
      deadline: shiftDeadline(task, when),
      checklist: task.checklist?.map((item) => ({ ...item, done: false })),
      completed: false,
      createdAt: now(),
      updatedAt: now(),
    })
  }
  return batch.commit().catch(report('complete task'))
}

/** Moves a task within or between lists/headings by giving it a new place in the order */
export const moveTask = (uid: string, id: string, fields: { order: number; headingId?: string | null }) =>
  updateDoc(ref(uid, 'tasks', id), {
    order: fields.order,
    ...(fields.headingId !== undefined ? { headingId: fields.headingId ?? deleteField() } : {}),
    updatedAt: now(),
  }).catch(report('move task'))

export const trashTask = (uid: string, id: string) =>
  updateDoc(ref(uid, 'tasks', id), { deletedAt: now(), updatedAt: now() }).catch(report('delete task'))

/** Back from the Trash; a task whose project or area is gone returns to the Inbox */
export const restoreTask = (uid: string, task: Task, listExists: boolean) =>
  updateDoc(ref(uid, 'tasks', task.id), {
    deletedAt: deleteField(),
    ...(listExists ? {} : { projectId: deleteField(), headingId: deleteField(), areaId: deleteField() }),
    updatedAt: now(),
  }).catch(report('restore task'))

export const emptyTrash = (uid: string, tasks: Task[]) =>
  commitInChunks(
    db(),
    tasks.filter((task) => task.deletedAt).map((task) => (batch: Batch) => batch.delete(ref(uid, 'tasks', task.id))),
  ).catch(report('empty the trash'))

// ─── Headings ───────────────────────────────────────────────

export const addHeading = (uid: string, projectId: string, title: string, order = Date.now()) => {
  const id = newId()
  setDoc(ref(uid, 'headings', id), { projectId, title, order }).catch(report('add heading'))
  return id
}

export const renameHeading = (uid: string, id: string, title: string) =>
  updateDoc(ref(uid, 'headings', id), { title }).catch(report('rename heading'))

export const moveHeading = (uid: string, id: string, order: number) =>
  updateDoc(ref(uid, 'headings', id), { order }).catch(report('move heading'))

/** Removes the heading; its tasks stay in the project, above the other headings */
export const deleteHeading = (uid: string, heading: Heading, tasks: Task[]) =>
  commitInChunks(db(), [
    (batch) => batch.delete(ref(uid, 'headings', heading.id)),
    ...tasks
      .filter((task) => task.headingId === heading.id)
      .map((task) => (batch: Batch) => batch.update(ref(uid, 'tasks', task.id), { headingId: deleteField() })),
  ]).catch(report('delete heading'))

// ─── Ordering lists in the sidebar ──────────────────────────

export const moveList = (uid: string, kind: 'areas' | 'projects', id: string, order: number) =>
  updateDoc(ref(uid, kind, id), { order }).catch(report('reorder list'))

// ─── Areas ──────────────────────────────────────────────────

export const addArea = (uid: string, draft: AreaDraft) => {
  const id = newId()
  setDoc(ref(uid, 'areas', id), { ...draft, order: Date.now() }).catch(report('add area'))
  return id
}

export const updateArea = (uid: string, id: string, draft: AreaDraft) =>
  updateDoc(ref(uid, 'areas', id), {
    title: draft.title,
    color: draft.color,
    emoji: draft.emoji || deleteField(),
  }).catch(report('update area'))

/** Removes the area; its projects and tasks stay, just no longer in an area */
export const deleteArea = (uid: string, area: Area, projects: Project[], tasks: Task[]) =>
  commitInChunks(db(), [
    (batch) => batch.delete(ref(uid, 'areas', area.id)),
    ...projects
      .filter((project) => project.areaId === area.id)
      .map((project) => (batch: Batch) =>
        batch.update(ref(uid, 'projects', project.id), { areaId: deleteField() }),
      ),
    ...tasks
      .filter((task) => task.areaId === area.id)
      .map((task) => (batch: Batch) =>
        batch.update(ref(uid, 'tasks', task.id), { areaId: deleteField() }),
      ),
  ]).catch(report('delete area'))

// ─── Projects ───────────────────────────────────────────────

const projectFields = (draft: ProjectDraft) => ({
  title: draft.title,
  color: draft.color,
  notes: draft.notes || deleteField(),
  areaId: draft.areaId || deleteField(),
  emoji: draft.emoji || deleteField(),
})

export const addProject = (uid: string, draft: ProjectDraft) => {
  const id = newId()
  setDoc(ref(uid, 'projects', id), { ...draft, order: Date.now() }).catch(report('add project'))
  return id
}

export const updateProject = (uid: string, id: string, draft: ProjectDraft) =>
  updateDoc(ref(uid, 'projects', id), projectFields(draft)).catch(report('update project'))

/** Project done (or reopened): a finished project leaves the sidebar for the Logbook */
export const setProjectCompleted = (uid: string, id: string, completed: boolean) =>
  updateDoc(ref(uid, 'projects', id), { completedAt: completed ? now() : deleteField() }).catch(
    report('complete project'),
  )

/** Deletes the project and its headings; its tasks go to the Trash, as in Things */
export const deleteProject = (uid: string, project: Project, headings: Heading[], tasks: Task[]) =>
  commitInChunks(db(), [
    (batch) => batch.delete(ref(uid, 'projects', project.id)),
    ...headings
      .filter((heading) => heading.projectId === project.id)
      .map((heading) => (batch: Batch) => batch.delete(ref(uid, 'headings', heading.id))),
    ...tasks
      .filter((task) => task.projectId === project.id && !task.deletedAt)
      .map((task) => (batch: Batch) =>
        batch.update(ref(uid, 'tasks', task.id), { deletedAt: now(), headingId: deleteField() }),
      ),
  ]).catch(report('delete project'))

// ─── Notes ──────────────────────────────────────────────────

export type NoteList = Pick<Note, 'projectId' | 'areaId'>

/**
 * Makes an empty note in a project or area (neither: the Inbox); `onFailed`
 * hears if the cloud refuses it (it then vanishes from the cache too)
 */
export const addNote = (uid: string, list: NoteList, onFailed?: (error: unknown) => void) => {
  const id = newId()
  const fields = { title: '', body: '', ...list, createdAt: now(), updatedAt: now() }
  setDoc(ref(uid, 'notes', id), fields).catch((error) => {
    report('add note')(error)
    onFailed?.(error)
  })
  return id
}

/** Saves the note as it's typed (the title, the markdown body, or both), or its day (undefined takes it off) */
export const updateNote = (uid: string, id: string, fields: Partial<Pick<Note, 'title' | 'body' | 'when'>>) => {
  const { when, ...text } = fields
  return updateDoc(ref(uid, 'notes', id), {
    ...text,
    ...('when' in fields ? { when: when ?? deleteField() } : {}),
    updatedAt: now(),
  }).catch(report('update note'))
}

export const deleteNote = (uid: string, id: string) =>
  deleteDoc(ref(uid, 'notes', id)).catch(report('delete note'))
