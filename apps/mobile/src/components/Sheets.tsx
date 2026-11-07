import { addDays, MONTHS, toKey, WEEKDAYS, weekdayIndex } from '@rumo/core/dates'
import { areaColor, PROJECT_COLORS } from '@rumo/core/lists'
import { parseWhen } from '@rumo/core/parseWhen'
import { progressOf, search, SOMEDAY } from '@rumo/core/tasks'
import type { Note, Repeat, Task, View as ListView } from '@rumo/core/types'
import { useState, type ReactNode } from 'react'
import * as Haptics from 'expo-haptics'
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Library } from '../library'
import { colors, radius, tint } from '../theme'
import { BuiltInIcon, type BuiltIn } from './BuiltInIcon'
import { EmojiPicker } from './EmojiPicker'
import { Glass } from './Glass'
import { Icon, type IconName } from './Icons'
import { ListIcon } from './ListIcon'
import { Text, TextInput } from './Text'

/** Things' floating card over a dimmed list, with its title and a round close button */
function Sheet({
  title,
  onClose,
  top = false,
  header,
  children,
}: {
  title?: string
  onClose: () => void
  /** Quick Find sits at the top, under the keyboard's reach; the rest are centred */
  top?: boolean
  /** replaces the title row, e.g. Quick Find's search field */
  header?: ReactNode
  children: ReactNode
}) {
  const insets = useSafeAreaInsets()
  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible>
      <KeyboardAvoidingView behavior="padding" style={[styles.backdrop, top ? { justifyContent: 'flex-start', paddingTop: insets.top + 8 } : null]}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill} />
        <Glass style={styles.sheet}>
          <View aria-label={title} role="dialog" style={styles.sheetBody}>
            <View style={styles.sheetHead}>
              {header ?? (
                <>
                  <View style={styles.headSide} />
                  <Text role="heading" style={styles.sheetTitle}>
                    {title}
                  </Text>
                </>
              )}
              <Pressable accessibilityLabel="Close" hitSlop={6} onPress={onClose} role="button" style={styles.close}>
                <Icon color={colors.text2} name="close" size={20} strokeWidth={2.2} />
              </Pressable>
            </View>
            {children}
          </View>
        </Glass>
      </KeyboardAvoidingView>
    </Modal>
  )
}

function Row({
  icon,
  label,
  hint,
  checked,
  nested,
  color,
  strong,
  onPress,
}: {
  icon?: ReactNode
  label: string
  hint?: string
  checked?: boolean
  nested?: boolean
  color?: string
  strong?: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      aria-selected={checked}
      onPress={onPress}
      role="button"
      style={({ pressed }) => [styles.row, nested && styles.nested, pressed && styles.pressed]}
    >
      {icon ? <View style={styles.rowIcon}>{icon}</View> : null}
      <Text numberOfLines={1} style={[styles.rowLabel, color ? { color } : null, strong && styles.rowStrong]}>
        {label}
      </Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {checked ? <Icon color={colors.accent} name="check" size={20} strokeWidth={2.6} /> : null}
    </Pressable>
  )
}

const shortMonth = (index: number) => MONTHS[index].slice(0, 3)

/**
 * Things' "When?": Today, the next weeks as a calendar, Someday, a time,
 * and Clear. The same card picks a deadline, without Someday or a time.
 */
export function WhenSheet({
  title,
  today,
  value,
  time,
  allowSomeday,
  onPick,
  onClose,
}: {
  title: string
  today: Date
  value?: string
  time?: string
  allowSomeday: boolean
  /** undefined clears it */
  onPick: (when: string | undefined, time?: string) => void
  onClose: () => void
}) {
  const todayKey = toKey(today)
  // pages of four weeks, starting with this one
  const [page, setPage] = useState(0)
  const [timeOpen, setTimeOpen] = useState(Boolean(time))
  const [typedTime, setTypedTime] = useState(time ?? '')
  const start = addDays(today, -weekdayIndex(today) + page * 28)
  const days = Array.from({ length: 28 }, (_, index) => addDays(start, index))
  const pickedTime = () => (typedTime.trim() ? parseWhen(typedTime, today)?.time : undefined)

  const pick = (when: string) => onPick(when, when === SOMEDAY ? undefined : (pickedTime() ?? time))

  return (
    <Sheet onClose={onClose} title={title}>
      <Row icon={<BuiltInIcon list="today" size={26} />} label="Today" onPress={() => pick(todayKey)} strong />

      <View style={styles.calendar}>
        <View style={styles.week}>
          {WEEKDAYS.map((day) => (
            <Text key={day} style={styles.weekday}>
              {day}
            </Text>
          ))}
        </View>
        {[0, 1, 2, 3].map((week) => (
          <View key={week} style={styles.week}>
            {days.slice(week * 7, week * 7 + 7).map((date, index) => {
              const key = toKey(date)
              const past = key < todayKey
              const isLast = week === 3 && index === 6
              if (isLast) {
                return (
                  <View key="pages" style={styles.dayCell}>
                    <Pressable accessibilityLabel="Later weeks" hitSlop={6} onPress={() => setPage(page + 1)} role="button">
                      <Icon color={colors.text} name="chevron-right" size={22} strokeWidth={2.2} />
                    </Pressable>
                  </View>
                )
              }
              if (page > 0 && week === 0 && index === 0) {
                return (
                  <View key="back" style={styles.dayCell}>
                    <Pressable accessibilityLabel="Earlier weeks" hitSlop={6} onPress={() => setPage(page - 1)} role="button">
                      <Icon color={colors.text} name="chevron-left" size={22} strokeWidth={2.2} />
                    </Pressable>
                  </View>
                )
              }
              return (
                <View key={key} style={styles.dayCell}>
                  {past ? null : (
                    <Pressable
                      accessibilityLabel={date.toDateString()}
                      aria-selected={value === key}
                      onPress={() => pick(key)}
                      role="button"
                      style={[styles.day, value === key && styles.dayPicked]}
                    >
                      {key === todayKey ? (
                        <BuiltInIcon list="today" size={20} />
                      ) : date.getDate() === 1 ? (
                        <Text style={styles.dayMonth}>
                          {shortMonth(date.getMonth())}
                          {'\n'}
                          <Text style={styles.dayNumberSmall}>1</Text>
                        </Text>
                      ) : (
                        <Text style={styles.dayNumber}>{date.getDate()}</Text>
                      )}
                    </Pressable>
                  )}
                </View>
              )
            })}
          </View>
        ))}
      </View>

      {allowSomeday && <Row icon={<BuiltInIcon list="someday" size={26} />} label="Someday" onPress={() => pick(SOMEDAY)} strong />}

      {allowSomeday &&
        (timeOpen ? (
          <View style={styles.timeRow}>
            <Icon color={colors.muted} name="clock" size={20} />
            <TextInput
              accessibilityLabel="Time"
              autoFocus={!time}
              keyboardType="numbers-and-punctuation"
              onChangeText={setTypedTime}
              onSubmitEditing={() => value && value !== SOMEDAY && onPick(value, pickedTime())}
              placeholder="18:00, 9am"
              placeholderTextColor={colors.faint}
              returnKeyType="done"
              style={styles.timeInput}
              value={typedTime}
            />
          </View>
        ) : (
          <Row icon={<Icon color={colors.muted} name="plus" size={22} />} label="Add Time" onPress={() => setTimeOpen(true)} />
        ))}

      <Pressable onPress={() => onPick(undefined)} role="button" style={({ pressed }) => [styles.clear, pressed && styles.pressed]}>
        <Text style={styles.clearText}>Clear</Text>
      </Pressable>
    </Sheet>
  )
}

export type ListValue = { projectId?: string; areaId?: string }

/** Things' Move: the Inbox, every project and area */
export function MoveSheet({
  library,
  value,
  onPick,
  onClose,
}: {
  library: Library
  value: ListValue
  onPick: (value: ListValue) => void
  onClose: () => void
}) {
  const { areas, projects, areaById, tasks } = library
  const loose = projects.filter((project) => !project.areaId || !areaById.has(project.areaId))
  const project = (id: string, nested: boolean) => {
    const item = library.projectById.get(id)!
    return (
      <Row
        checked={value.projectId === id}
        icon={<ListIcon color={tint(item.color)} emoji={item.emoji} kind="project" progress={progressOf(tasks, id)} size={22} />}
        key={id}
        label={item.title}
        nested={nested}
        onPress={() => onPick({ projectId: id })}
      />
    )
  }

  return (
    <Sheet onClose={onClose} title="Move">
      <ScrollView style={styles.scroll}>
        <Row
          checked={!value.projectId && !value.areaId}
          icon={<BuiltInIcon list="inbox" size={24} />}
          label="Inbox"
          onPress={() => onPick({})}
        />
        {loose.map((item) => project(item.id, false))}
        {areas.map((area) => (
          <View key={area.id}>
            <Row
              checked={value.areaId === area.id && !value.projectId}
              icon={<ListIcon color={tint(areaColor(area))} emoji={area.emoji} kind="area" size={22} />}
              label={area.title}
              onPress={() => onPick({ areaId: area.id })}
              strong
            />
            {projects.filter((item) => item.areaId === area.id).map((item) => project(item.id, true))}
          </View>
        ))}
      </ScrollView>
    </Sheet>
  )
}

const UNITS: [Repeat['unit'], string][] = [
  ['day', 'Every day'],
  ['week', 'Every week'],
  ['month', 'Every month'],
  ['year', 'Every year'],
]

/** How often it comes back; counted from its date, or from when it's done */
export function RepeatSheet({
  value,
  onPick,
  onClose,
}: {
  value?: Repeat
  onPick: (repeat?: Repeat) => void
  onClose: () => void
}) {
  return (
    <Sheet onClose={onClose} title="Repeat">
      <Row checked={!value} label="Never" onPress={() => onPick(undefined)} />
      {UNITS.map(([unit, label]) => (
        <Row
          checked={value?.unit === unit && value.every === 1}
          key={unit}
          label={label}
          onPress={() => onPick({ every: 1, unit, from: value?.from ?? 'when' })}
        />
      ))}
      {value && (
        <Row
          checked={value.from === 'completion'}
          label="Count from completion"
          onPress={() => onPick({ ...value, from: value.from === 'completion' ? 'when' : 'completion' })}
        />
      )}
    </Sheet>
  )
}

export type SheetAction = { label: string; icon?: IconName; destructive?: boolean; onPress: () => void }

/** The "…" menu of a list or heading */
export function ActionsSheet({ title, actions, onClose }: { title: string; actions: SheetAction[]; onClose: () => void }) {
  return (
    <Sheet onClose={onClose} title={title}>
      {actions.map((action) => (
        <Row
          color={action.destructive ? colors.dangerText : undefined}
          icon={action.icon ? <Icon color={action.destructive ? colors.dangerText : colors.text2} name={action.icon} size={22} /> : undefined}
          key={action.label}
          label={action.label}
          onPress={() => {
            onClose()
            action.onPress()
          }}
        />
      ))}
    </Sheet>
  )
}

/**
 * A menu that opens from a button near the bottom of the screen, as Things'
 * … in the selection bar does: a frosted card with groups of actions.
 */
export function PopoverMenu({
  groups,
  bottom,
  top,
  right = 20,
  left,
  onClose,
}: {
  groups: SheetAction[][]
  /** how far above the screen's bottom edge the card sits (a menu opening up from a bar) */
  bottom?: number
  /** or how far below the top edge (a menu dropping down from a button at the top) */
  top?: number
  /** how far in from the right edge, to line up with the button that opened it */
  right?: number
  /** or from the left edge, for a button on that side */
  left?: number
  onClose: () => void
}) {
  const place = {
    ...(top !== undefined ? { top } : { bottom }),
    ...(left !== undefined ? { left } : { right }),
  }
  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, styles.menuBackdrop]} />
      <Glass style={[styles.menu, place]}>
        <View aria-label="More actions" role="menu">
          {groups
            .filter((group) => group.length)
            .map((group, index) => (
              <View key={group[0].label} style={index > 0 && styles.menuGroup}>
                {group.map((action) => (
                  <Pressable
                    key={action.label}
                    onPress={() => {
                      onClose()
                      action.onPress()
                    }}
                    role="menuitem"
                    style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
                  >
                    {action.icon && (
                      <Icon color={action.destructive ? colors.dangerText : colors.accent} name={action.icon} size={22} strokeWidth={1.9} />
                    )}
                    <Text style={[styles.menuLabel, action.destructive && { color: colors.dangerText }]}>{action.label}</Text>
                  </Pressable>
                ))}
              </View>
            ))}
        </View>
      </Glass>
    </Modal>
  )
}

/** Things' New List: a project to finish, or an area to keep things in */
export function NewListSheet({ onPick, onClose }: { onPick: (kind: 'project' | 'area') => void; onClose: () => void }) {
  const option = (kind: 'project' | 'area', title: string, text: string) => (
    <Pressable onPress={() => onPick(kind)} role="button" style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
      <View style={styles.optionIcon}>
        <ListIcon color={colors.accent} kind={kind} size={26} />
      </View>
      <View style={styles.optionBody}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionText}>{text}</Text>
      </View>
    </Pressable>
  )
  return (
    <Sheet onClose={onClose} title="New List">
      {option('project', 'New Project', 'Define a goal, then work towards it one to-do at a time.')}
      {option('area', 'New Area', 'Group your projects and to-dos by responsibility, such as Family or Work.')}
    </Sheet>
  )
}

/**
 * A project's or area's emoji and colour. Each pick is saved as it's made and
 * the sheet stays open, so both can be chosen and seen together.
 */
export function ListLookSheet({
  kind,
  title,
  color,
  emoji,
  progress,
  onChange,
  onClose,
}: {
  kind: 'project' | 'area'
  title: string
  color: string
  emoji?: string
  progress?: number
  onChange: (look: { color: string; emoji: string | undefined }) => void
  onClose: () => void
}) {
  const pick = (look: { color: string; emoji: string | undefined }) => {
    Haptics.selectionAsync()
    onChange(look)
  }
  return (
    <Sheet
      header={
        <View style={styles.lookHead}>
          <ListIcon color={tint(color)} emoji={emoji} kind={kind} progress={progress} size={30} />
          <Text numberOfLines={1} role="heading" style={styles.lookTitle}>
            {title}
          </Text>
        </View>
      }
      onClose={onClose}
      title="Icon & Colour"
    >
      <View aria-label="Colour" role="radiogroup" style={styles.swatches}>
        {PROJECT_COLORS.map((swatch) => (
          <Pressable
            accessibilityLabel={`Colour ${swatch}`}
            accessibilityState={{ checked: swatch === color }}
            key={swatch}
            onPress={() => pick({ color: swatch, emoji })}
            role="radio"
            style={({ pressed }) => [styles.swatchCell, pressed && styles.pressed]}
          >
            <View style={[styles.swatchRing, swatch === color && { borderColor: tint(swatch) }]}>
              <View style={[styles.swatch, { backgroundColor: tint(swatch) }]} />
            </View>
          </Pressable>
        ))}
      </View>

      <EmojiPicker
        none={<ListIcon color={tint(color)} kind={kind} progress={progress} size={26} />}
        onPick={(choice) => pick({ color, emoji: choice })}
        value={emoji}
      />
    </Sheet>
  )
}

const BUILT_INS: { view: BuiltIn; label: string }[] = [
  { view: 'inbox', label: 'Inbox' },
  { view: 'today', label: 'Today' },
  { view: 'calendar', label: 'Calendar' },
  { view: 'anytime', label: 'Anytime' },
  { view: 'someday', label: 'Someday' },
  { view: 'logbook', label: 'Logbook' },
  { view: 'trash', label: 'Trash' },
]

// the lists opened lately, newest first, for as long as the app is open
const recent: ListView[] = []
export const rememberList = (view: ListView) => {
  const at = recent.indexOf(view)
  if (at >= 0) recent.splice(at, 1)
  recent.unshift(view)
  recent.length = Math.min(recent.length, 5)
}

/** Things' Quick Find: search lists, to-dos, and notes */
export function QuickFind({
  library,
  current,
  onOpenList,
  onOpenTask,
  onOpenNote,
  onClose,
}: {
  library: Library
  current?: ListView
  onOpenList: (view: ListView) => void
  onOpenTask: (task: Task) => void
  onOpenNote: (note: Note) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const { projects, areas, projectById, areaById, tasks, notes } = library

  const listRow = (view: ListView) => {
    const builtIn = BUILT_INS.find((item) => item.view === view)
    const project = view.startsWith('project:') ? projectById.get(view.slice(8)) : undefined
    const area = view.startsWith('area:') ? areaById.get(view.slice(5)) : undefined
    if (!builtIn && !project && !area) return null
    return (
      <Row
        checked={view === current}
        icon={
          builtIn ? (
            <BuiltInIcon list={builtIn.view} size={24} />
          ) : project ? (
            <ListIcon color={tint(project.color)} emoji={project.emoji} kind="project" progress={progressOf(tasks, project.id)} size={22} />
          ) : (
            <ListIcon color={tint(areaColor(area!))} emoji={area!.emoji} kind="area" size={22} />
          )
        }
        key={view}
        label={builtIn?.label ?? project?.title ?? area!.title}
        onPress={() => onOpenList(view)}
      />
    )
  }

  const lists: ListView[] = q
    ? [
        ...BUILT_INS.filter((item) => item.label.toLowerCase().includes(q)).map((item) => item.view),
        ...projects.filter((item) => item.title.toLowerCase().includes(q)).map((item): ListView => `project:${item.id}`),
        ...areas.filter((item) => item.title.toLowerCase().includes(q)).map((item): ListView => `area:${item.id}`),
      ]
    : recent
  const found = q ? search(tasks, query).slice(0, 20) : []
  const foundNotes = q
    ? notes.filter((note) => `${note.title}\n${note.body}`.toLowerCase().includes(q)).slice(0, 20)
    : []

  return (
    <Sheet
      header={
        <View style={styles.findField}>
          <Icon color={colors.muted} name="search" size={20} />
          <TextInput
            accessibilityLabel="Quick Find"
            autoCorrect={false}
            autoFocus
            onChangeText={setQuery}
            placeholder="Quick Find"
            placeholderTextColor={colors.faint}
            returnKeyType="search"
            style={styles.findInput}
            value={query}
          />
        </View>
      }
      onClose={onClose}
      top
    >
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll}>
        {lists.length > 0 && (
          <>
            <Text style={styles.section}>{q ? 'Lists' : 'Recent'}</Text>
            {lists.map(listRow)}
          </>
        )}
        {found.length > 0 && (
          <>
            <Text style={styles.section}>To-Dos</Text>
            {found.map((task) => (
              <Row
                icon={<View style={[styles.box, task.completed && styles.boxDone]} />}
                key={task.id}
                label={task.title}
                onPress={() => onOpenTask(task)}
              />
            ))}
          </>
        )}
        {foundNotes.length > 0 && (
          <>
            <Text style={styles.section}>Notes</Text>
            {foundNotes.map((note) => (
              <Row
                icon={<Icon color={colors.muted} name="notes" size={22} />}
                key={note.id}
                label={note.title.trim() || 'Untitled'}
                onPress={() => onOpenNote(note)}
              />
            ))}
          </>
        )}
        {lists.length === 0 && found.length === 0 && foundNotes.length === 0 && (
          <Text style={styles.empty}>{q ? 'No matches.' : 'Find lists, to-dos, and notes.'}</Text>
        )}
      </ScrollView>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: colors.backdrop },
  sheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '86%',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 16,
    borderRadius: 30,
    borderCurve: 'continuous',
  },
  sheetBody: { flexShrink: 1 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  headSide: { width: 46 },
  sheetTitle: { flex: 1, textAlign: 'center', color: colors.textStrong, fontSize: 18, fontWeight: '700' },
  close: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.control,
  },
  scroll: { flexGrow: 0 },
  lookHead: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 6 },
  lookTitle: { flexShrink: 1, color: colors.textStrong, fontSize: 18, fontWeight: '700' },
  swatches: { flexDirection: 'row', paddingBottom: 8 },
  // a whole column to tap, though the colour itself is smaller
  swatchCell: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 46 },
  swatchRing: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatch: { width: 26, height: 26, borderRadius: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50, paddingHorizontal: 12, borderRadius: radius.md },
  nested: { paddingLeft: 40 },
  pressed: { opacity: 0.6 },
  rowIcon: { width: 26, alignItems: 'center' },
  rowLabel: { flex: 1, color: colors.text, fontSize: 18 },
  rowStrong: { fontWeight: '500', color: colors.textStrong },
  hint: { color: colors.muted, fontSize: 14 },
  calendar: { paddingHorizontal: 4, paddingVertical: 4 },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', paddingVertical: 8, color: colors.muted, fontSize: 14 },
  dayCell: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 50 },
  day: { alignItems: 'center', justifyContent: 'center', width: 46, height: 46, borderRadius: 23 },
  dayPicked: { borderWidth: 2, borderColor: colors.accent },
  dayNumber: { color: colors.textStrong, fontSize: 18 },
  dayMonth: { textAlign: 'center', color: colors.textStrong, fontSize: 12, lineHeight: 14 },
  dayNumberSmall: { fontSize: 14 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50, paddingHorizontal: 14 },
  timeInput: { flex: 1, padding: 0, outlineWidth: 0, color: colors.textStrong, fontSize: 18 },
  clear: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    marginTop: 14,
    marginHorizontal: 4,
    borderRadius: 25,
    backgroundColor: colors.danger,
  },
  clearText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  findField: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 23,
    backgroundColor: colors.control,
  },
  findInput: { flex: 1, minWidth: 0, padding: 0, outlineWidth: 0, color: colors.textStrong, fontSize: 18 },
  section: {
    marginTop: 8,
    marginHorizontal: 12,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    color: colors.muted,
    fontSize: 15,
    fontWeight: '600',
  },
  box: { width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: colors.checkbox },
  boxDone: { backgroundColor: colors.checkbox },
  option: { flexDirection: 'row', gap: 14, paddingVertical: 14, paddingHorizontal: 12, borderRadius: radius.md },
  optionIcon: { width: 28, alignItems: 'center', paddingTop: 2 },
  optionBody: { flex: 1, gap: 4 },
  optionTitle: { color: colors.textStrong, fontSize: 18, fontWeight: '600' },
  optionText: { color: colors.muted, fontSize: 15, lineHeight: 20 },
  menuBackdrop: { backgroundColor: 'rgba(8, 10, 14, 0.35)' },
  menu: {
    position: 'absolute',
    minWidth: 260,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 28,
    borderCurve: 'continuous',
  },
  menuGroup: { marginTop: 6, paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50, paddingHorizontal: 12, borderRadius: radius.md },
  menuLabel: { color: colors.textStrong, fontSize: 18 },
  empty: { paddingVertical: 24, paddingHorizontal: 20, textAlign: 'center', color: colors.muted, fontSize: 15, lineHeight: 21 },
})
