import { formatRelative, toKey } from '@rumo/core/dates'
import { newId } from '@rumo/core/db'
import { isDate, SOMEDAY } from '@rumo/core/tasks'
import type { ChecklistItem, Task, TaskDraft } from '@rumo/core/types'
import { describeWhen } from '@rumo/core/when'
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import type { Library } from '../library'
import { colors, radius } from '../theme'
import { BuiltInIcon } from './BuiltInIcon'
import { CheckIcon, Icon, type IconName } from './Icons'
import { MoveSheet, RepeatSheet, WhenSheet } from './Sheets'
import { Text, TextInput } from './Text'

/** Where a new task starts: the list and date of the view it was created from */
export type TaskDefaults = Pick<TaskDraft, 'projectId' | 'headingId' | 'areaId' | 'when'>

type Sheet = 'when' | 'deadline' | 'move' | 'repeat' | null

/**
 * For the bar under an open to-do: Done saves, Discard and Delete close
 * without saving, Move and the … menu open the card's own sheets and read
 * what's typed so far
 */
export type TaskEditorHandle = {
  commit: () => void
  discard: () => void
  open: (sheet: Exclude<Sheet, null>) => void
  draft: () => TaskDraft
}

/** What the editor edits, from a task (or a new one's defaults); also used to save a single change */
export const draftOf = (task: Task | undefined, defaults: TaskDefaults = {}): TaskDraft => ({
  title: task?.title ?? '',
  notes: task?.notes,
  projectId: task ? task.projectId : defaults.projectId,
  headingId: task ? task.headingId : defaults.headingId,
  areaId: task ? task.areaId : defaults.areaId,
  when: task ? task.when : defaults.when,
  time: task?.time,
  duration: task?.duration,
  deadline: task?.deadline,
  checklist: task?.checklist,
  repeat: task?.repeat,
})

/**
 * A to-do opened in place, as Things does on iPhone: it grows into a card in
 * its list. Done at the top keeps it; leaving the list keeps it too.
 */
export function TaskEditor({
  ref,
  task,
  defaults,
  today,
  library,
  onCommit,
}: {
  ref?: Ref<TaskEditorHandle>
  /** the task being edited; none to create one */
  task?: Task
  defaults: TaskDefaults
  today: Date
  library: Library
  /** saves (or, for a new task with no title, drops) and closes */
  onCommit: (draft: TaskDraft | null) => void
}) {
  const [draft, setDraft] = useState(() => draftOf(task, defaults))
  const [sheet, setSheet] = useState<Sheet>(null)
  const [focusStep, setFocusStep] = useState<string | null>(null)
  // closing it some other way (another list, another task) still keeps what was typed
  const draftRef = useRef(draft)
  const closed = useRef(false)
  useEffect(() => {
    draftRef.current = draft
  })

  const update = (changes: Partial<TaskDraft>) => setDraft((current) => ({ ...current, ...changes }))

  const commit = () => {
    if (closed.current) return
    closed.current = true
    const current = draftRef.current
    const title = current.title.trim()
    if (!title) return onCommit(null)
    const steps = (current.checklist ?? []).map((step) => ({ ...step, title: step.title.trim() })).filter((step) => step.title)
    const dated = isDate(current.when)
    onCommit({
      ...current,
      title,
      notes: current.notes?.trim() || undefined,
      checklist: steps.length ? steps : undefined,
      // a time, a duration and a repeat only make sense on a day
      time: dated ? current.time : undefined,
      duration: dated && current.time ? current.duration : undefined,
      repeat: dated ? current.repeat : undefined,
    })
  }

  useImperativeHandle(ref, () => ({
    commit,
    discard: () => {
      closed.current = true
    },
    open: setSheet,
    draft: () => draftRef.current,
  }))
  const commitRef = useRef(commit)
  useEffect(() => {
    commitRef.current = commit
  })
  useEffect(() => () => commitRef.current(), [])

  // ─── Checklist ───────────────────────────────────────────

  const steps = draft.checklist ?? []
  const setSteps = (next: ChecklistItem[]) => update({ checklist: next })

  const addStepAfter = (id?: string) => {
    const step = { id: newId(), title: '', done: false }
    setFocusStep(step.id)
    const index = id ? steps.findIndex((item) => item.id === id) + 1 : steps.length
    setSteps([...steps.slice(0, index), step, ...steps.slice(index)])
  }

  // ─── What's set ──────────────────────────────────────────

  const isToday = draft.when === toKey(today)
  const whenLabel = describeWhen({ when: draft.when, time: draft.time }, today)

  const chip = (which: Exclude<Sheet, null>, content: ReactNode) => (
    <Pressable onPress={() => setSheet(which)} role="button" style={({ pressed }) => [styles.chip, pressed && styles.pressed]}>
      {content}
    </Pressable>
  )

  const tool = (icon: IconName, label: string, onPress: () => void, on = false) => (
    <Pressable
      accessibilityLabel={label}
      hitSlop={4}
      onPress={onPress}
      role="button"
      style={({ pressed }) => [styles.tool, pressed && styles.pressed]}
    >
      <Icon color={on ? colors.accent : colors.text3} name={icon} size={21} strokeWidth={1.9} />
    </Pressable>
  )

  return (
    <View aria-label={task ? 'Edit task' : 'New task'} role="form" style={styles.card}>
      <View style={styles.titleLine}>
        <View style={styles.check}>{task?.completed && <CheckIcon color={colors.background} size={12} />}</View>
        <TextInput
          accessibilityLabel="Task title"
          autoFocus={!task}
          blurOnSubmit
          onChangeText={(title) => update({ title })}
          onSubmitEditing={commit}
          placeholder="New To-Do"
          placeholderTextColor={colors.faint}
          returnKeyType="done"
          style={styles.title}
          value={draft.title}
        />
      </View>

      <TextInput
        accessibilityLabel="Notes"
        multiline
        onChangeText={(notes) => update({ notes })}
        placeholder="Notes"
        placeholderTextColor={colors.faint}
        style={styles.notes}
        value={draft.notes ?? ''}
      />

      {steps.length > 0 && (
        <View aria-label="Checklist" style={styles.steps}>
          {steps.map((step) => (
            <View key={step.id} style={styles.step}>
              <Pressable
                accessibilityLabel={step.done ? 'Untick step' : 'Tick step'}
                aria-checked={step.done}
                hitSlop={10}
                onPress={() => setSteps(steps.map((item) => (item.id === step.id ? { ...item, done: !item.done } : item)))}
                role="checkbox"
                style={[styles.stepBox, step.done && styles.stepBoxDone]}
              >
                {step.done && <CheckIcon color={colors.raised} size={10} />}
              </Pressable>
              <TextInput
                accessibilityLabel="Step"
                autoFocus={focusStep === step.id}
                blurOnSubmit={false}
                onChangeText={(title) => setSteps(steps.map((item) => (item.id === step.id ? { ...item, title } : item)))}
                onKeyPress={(event) => {
                  // backspace in an empty step removes it
                  if (event.nativeEvent.key === 'Backspace' && !step.title) {
                    setSteps(steps.filter((item) => item.id !== step.id))
                  }
                }}
                onSubmitEditing={() => addStepAfter(step.id)}
                placeholder="Step"
                placeholderTextColor={colors.faint}
                returnKeyType="next"
                style={[styles.stepTitle, step.done && styles.stepTitleDone]}
                value={step.title}
              />
            </View>
          ))}
        </View>
      )}

      <View style={styles.bottom}>
        <View style={styles.chips}>
          {whenLabel
            ? chip(
                'when',
                <>
                  {draft.when === SOMEDAY ? (
                    <BuiltInIcon list="someday" size={16} />
                  ) : isToday ? (
                    <BuiltInIcon list="today" size={16} />
                  ) : (
                    <Icon color={colors.text2} name="calendar" size={16} />
                  )}
                  <Text style={styles.chipText}>{whenLabel}</Text>
                  {draft.repeat && <Icon color={colors.text3} name="repeat" size={13} />}
                </>,
              )
            : null}
          {draft.deadline
            ? chip(
                'deadline',
                <>
                  <Icon color={colors.dangerText} name="flag" size={14} strokeWidth={2.2} />
                  <Text style={[styles.chipText, styles.deadlineText]}>Deadline {formatRelative(draft.deadline, today)}</Text>
                </>,
              )
            : null}
        </View>
        <View style={styles.tools}>
          {!whenLabel && tool('calendar', 'When', () => setSheet('when'))}
          {tool('checklist', 'Add step', () => addStepAfter())}
          {!draft.deadline && tool('flag', 'Deadline', () => setSheet('deadline'))}
        </View>
      </View>

      {sheet === 'when' && (
        <WhenSheet
          allowSomeday
          onClose={() => setSheet(null)}
          onPick={(when, time) => {
            update(
              when === undefined || when === SOMEDAY
                ? { when, time: undefined, duration: undefined, repeat: undefined }
                : { when, time },
            )
            setSheet(null)
          }}
          time={draft.time}
          title="When?"
          today={today}
          value={draft.when}
        />
      )}
      {sheet === 'deadline' && (
        <WhenSheet
          allowSomeday={false}
          onClose={() => setSheet(null)}
          onPick={(deadline) => {
            update({ deadline })
            setSheet(null)
          }}
          title="Deadline"
          today={today}
          value={draft.deadline}
        />
      )}
      {sheet === 'move' && (
        <MoveSheet
          library={library}
          onClose={() => setSheet(null)}
          onPick={(value) => {
            update({ projectId: value.projectId, areaId: value.areaId, headingId: undefined })
            setSheet(null)
          }}
          value={{ projectId: draft.projectId, areaId: draft.areaId }}
        />
      )}
      {sheet === 'repeat' && (
        <RepeatSheet
          onClose={() => setSheet(null)}
          onPick={(repeat) => {
            // repeating needs a day to count from: today, if none is set yet
            update({ repeat, when: repeat && !isDate(draft.when) ? toKey(today) : draft.when })
            if (!repeat || repeat.from === draft.repeat?.from) setSheet(null)
          }}
          value={draft.repeat}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
    marginHorizontal: 10,
    marginVertical: 8,
    paddingTop: 16,
    paddingBottom: 10,
    paddingHorizontal: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    backgroundColor: colors.raised,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 8 },
  check: { width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: colors.checkbox },
  title: { flex: 1, minWidth: 0, padding: 0, outlineWidth: 0, color: colors.textStrong, fontSize: 18 },
  notes: { marginLeft: 42, padding: 0, outlineWidth: 0, minHeight: 22, color: colors.text2, fontSize: 16, lineHeight: 22 },
  steps: { marginLeft: 42, gap: 2 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 34 },
  stepBox: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.faint,
  },
  stepBoxDone: { backgroundColor: colors.text3, borderColor: colors.text3 },
  stepTitle: { flex: 1, padding: 0, outlineWidth: 0, color: colors.text, fontSize: 16 },
  stepTitleDone: { color: colors.muted, textDecorationLine: 'line-through' },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 4 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 200,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 9,
    backgroundColor: colors.chip,
  },
  chipText: { color: colors.textStrong, fontSize: 15 },
  deadlineText: { color: colors.dangerText },
  tools: { flexDirection: 'row', alignItems: 'center' },
  tool: { alignItems: 'center', justifyContent: 'center', width: 40, height: 40 },
  pressed: { opacity: 0.6 },
})
