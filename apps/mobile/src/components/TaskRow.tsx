import { formatRelative, fromKey } from '@rumo/core/dates'
import { isDate } from '@rumo/core/tasks'
import type { Task } from '@rumo/core/types'
import * as Haptics from 'expo-haptics'
import { memo, useRef } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Swipeable, { SwipeDirection, type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable'
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { colors } from '../theme'
import { CheckIcon, Icon, StarIcon, type IconName } from './Icons'
import { Text } from './Text'

/** "30/10": Things' short date, for the tag before a title and the deadline */
const shortDate = (key: string) => {
  const date = fromKey(key)
  return `${date.getDate()}/${date.getMonth() + 1}`
}

/** "09:00 – 09:45" for a task with a time and a duration, just "09:00" without one */
const timeRange = (task: Task) => {
  if (!task.time) return undefined
  if (!task.duration) return task.time
  const [hours, minutes] = task.time.split(':').map(Number)
  const end = (hours * 60 + minutes + task.duration) % (24 * 60)
  return `${task.time} – ${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`
}

/** Where a Today task comes from, and since when when it's overdue */
export const todayContext = (task: Task, today: Date, todayKey: string, listName?: string) =>
  [task.when && isDate(task.when) && task.when < todayKey ? formatRelative(task.when, today) : undefined, listName]
    .filter(Boolean)
    .join(' · ') || undefined

// pulled this far, a swipe does its action when let go
const THRESHOLD = 76
// how far the row can travel: a little past the threshold, then it resists
const TRAVEL = 120
// how far a lifted row tucks in from the screen's sides
const INSET = 10
const ICON = 24

const tick = () => Haptics.selectionAsync()

/**
 * What shows behind a row as it's pulled: a rounded track in the action's
 * colour, its icon growing until the pull is far enough, with a tick then.
 */
function SwipeTrack({
  side,
  icon,
  color,
  iconColor,
  translation,
  offset,
}: {
  side: 'left' | 'right'
  icon: IconName
  color: string
  iconColor: string
  translation: SharedValue<number>
  /** shared with the row, which lifts into a card while it's pulled */
  offset: SharedValue<number>
}) {
  useAnimatedReaction(
    () => translation.get(),
    (value, previous) => {
      offset.set(value)
      const past = Math.abs(value) >= THRESHOLD
      const was = previous !== null && Math.abs(previous) >= THRESHOLD
      if (past !== was) scheduleOnRN(tick)
    },
  )

  // the icon rides in the middle of the gap the row opens up, as in Things
  const iconStyle = useAnimatedStyle(() => {
    const pulled = Math.abs(translation.get())
    const centre = Math.max(INSET + ICON / 2 + 6, INSET + pulled / 2) - ICON / 2
    return {
      opacity: interpolate(pulled, [0, THRESHOLD * 0.6, THRESHOLD], [0, 0.55, 1], 'clamp'),
      transform: [
        { translateX: side === 'left' ? centre : -centre },
        { scale: interpolate(pulled, [0, THRESHOLD - 1, THRESHOLD, TRAVEL], [0.6, 0.9, 1.15, 1.15], 'clamp') },
      ],
    }
  })

  // only there while the row is being pulled, so a resting card shows nothing at its ends
  const trackStyle = useAnimatedStyle(() => ({ opacity: translation.get() === 0 ? 0 : 1 }))

  return (
    <View style={[styles.actionArea, side === 'left' ? styles.actionLeft : styles.actionRight]}>
      <Animated.View
        style={[styles.track, side === 'left' ? styles.trackLeft : styles.trackRight, { backgroundColor: color }, trackStyle]}
      />
      <Animated.View style={iconStyle}>
        <Icon color={iconColor} name={icon} size={ICON} strokeWidth={2.2} />
      </Animated.View>
    </View>
  )
}

/**
 * A to-do as in Things on iPhone: a square checkbox, the star when it's for
 * today, its date as a tag, the deadline at the end. Swipe right for When,
 * left to select it (and get the When, Move, Delete bar); tap to open it in place.
 */
export const TaskRow = memo(function TaskRow({
  task,
  todayKey,
  showStar = true,
  showDate = true,
  context,
  agendaColor,
  onToggle,
  onOpen,
  selected = false,
  onWhen,
  onSelect,
}: {
  task: Task
  todayKey: string
  /** off in Today, where every task is for today */
  showStar?: boolean
  /** off where the date is already the section, as in Upcoming */
  showDate?: boolean
  /** a small line under the title, e.g. its list in Upcoming */
  context?: string
  /** in the Calendar's agenda: its list's colour, as a dot before its times, which go above the title */
  agendaColor?: string
  onToggle: (task: Task) => void
  onOpen?: (task: Task) => void
  /** picked for the action bar: it shows as a blue card */
  selected?: boolean
  onWhen?: (task: Task) => void
  onSelect?: (task: Task) => void
}) {
  const swipe = useRef<SwipeableMethods>(null)
  const offset = useSharedValue(0)
  const steps = task.checklist ?? []
  const late = task.deadline ? task.deadline <= todayKey : false
  const forToday = isDate(task.when) && task.when <= todayKey
  const dateTag = showDate && isDate(task.when) && task.when > todayKey ? shortDate(task.when) : undefined

  // while pulled, the row lifts into a rounded card over the track, as in Things
  // selected, it stays a card, in Things' blue
  const lifted = useAnimatedStyle(() => {
    const pulled = selected ? 1 : Math.min(Math.abs(offset.get()), 12) / 12
    return {
      marginHorizontal: pulled * INSET,
      paddingHorizontal: 22 - pulled * INSET,
      borderRadius: pulled * 25,
      backgroundColor: selected
        ? colors.selectedRow
        : interpolateColor(pulled, [0, 1], [colors.background, colors.raised]),
    }
  }, [selected])

  const content = (
    <Animated.View style={[styles.row, lifted, task.completed && styles.done]}>
      <Pressable
        accessibilityLabel={task.completed ? 'Reopen task' : 'Complete task'}
        aria-checked={task.completed}
        hitSlop={12}
        onPress={() => onToggle(task)}
        role="checkbox"
        style={[styles.check, task.completed && styles.checkDone]}
      >
        {task.completed && <CheckIcon color={colors.background} size={12} />}
      </Pressable>

      <Pressable
        accessibilityLabel={`Edit ${task.title}`}
        disabled={!onOpen}
        onPress={() => onOpen?.(task)}
        role="button"
        style={styles.body}
      >
        {agendaColor && (
          <View style={styles.agendaLine}>
            <View style={[styles.agendaDot, { backgroundColor: agendaColor }]} />
            <Text numberOfLines={1} style={styles.agendaText}>
              {[timeRange(task), context].filter(Boolean).join(' · ') || 'Any time'}
            </Text>
          </View>
        )}
        <View style={styles.titleLine}>
          {showStar && forToday && !task.completed && <StarIcon color={colors.today} size={17} />}
          {dateTag && (
            <View style={styles.tag}>
              <Text style={styles.tagText}>{dateTag}</Text>
            </View>
          )}
          <Text numberOfLines={1} style={[styles.title, task.completed && styles.titleDone]}>
            {task.title}
          </Text>
          {(task.notes || steps.length > 0) && (
            <Icon color={colors.faint} name={steps.length ? 'checklist' : 'notes'} size={14} />
          )}
        </View>
        {!agendaColor && (context || task.time) ? (
          <Text numberOfLines={1} style={styles.context}>
            {[task.time, context].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
      </Pressable>

      {task.deadline && !task.completed && (
        <View style={styles.deadline}>
          <Icon color={late ? colors.dangerText : colors.text3} name="flag" size={15} strokeWidth={2.2} />
          <Text style={[styles.deadlineText, late && styles.deadlineLate]}>{shortDate(task.deadline)}</Text>
        </View>
      )}
    </Animated.View>
  )

  if (task.deletedAt || (!onWhen && !onSelect)) return content

  return (
    <Swipeable
      dragOffsetFromLeft={10}
      dragOffsetFromRight={-10}
      friction={1.4}
      // a touch that starts at the very left edge is the system's back swipe, not this
      hitSlop={{ left: -28 }}
      leftThreshold={THRESHOLD}
      onSwipeableWillOpen={(direction) => {
        // the action happens on letting go past the threshold, and the row springs back
        // the direction the row moved: right uncovers When, left uncovers Select
        if (direction === SwipeDirection.RIGHT) onWhen?.(task)
        else onSelect?.(task)
        swipe.current?.close()
      }}
      overshootFriction={6}
      ref={swipe}
      renderLeftActions={(_progress, translation) =>
        onWhen ? (
          <SwipeTrack
            color={colors.when}
            icon="calendar"
            iconColor={colors.background}
            offset={offset}
            side="left"
            translation={translation}
          />
        ) : null
      }
      renderRightActions={(_progress, translation) =>
        onSelect ? (
          <SwipeTrack
            color={colors.accent}
            icon="select"
            iconColor={colors.accentInk}
            offset={offset}
            side="right"
            translation={translation}
          />
        ) : null
      }
      rightThreshold={THRESHOLD}
    >
      {content}
    </Swipeable>
  )
})

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 52,
    paddingVertical: 8,
    paddingHorizontal: 22,
    backgroundColor: colors.background,
  },
  done: { opacity: 0.5 },
  check: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.checkbox,
  },
  checkDone: { backgroundColor: colors.accent, borderColor: colors.accent },
  body: { flex: 1, minWidth: 0, gap: 2 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flexShrink: 1, color: colors.text, fontSize: 18 },
  titleDone: { color: colors.muted, textDecorationLine: 'line-through' },
  tag: { height: 26, justifyContent: 'center', paddingHorizontal: 7, borderRadius: 6, backgroundColor: colors.pill },
  tagText: { color: colors.text2, fontSize: 15 },
  context: { color: colors.muted, fontSize: 14 },
  agendaLine: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  agendaDot: { width: 9, height: 9, borderRadius: 4.5 },
  agendaText: { flexShrink: 1, color: colors.text3, fontSize: 14, fontWeight: '600' },
  deadline: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  deadlineText: { color: colors.text3, fontSize: 15 },
  deadlineLate: { color: colors.dangerText },
  // the area the row uncovers; the track runs on under the row so it shows as one rounded bar
  actionArea: { justifyContent: 'center', width: TRAVEL },
  actionLeft: { alignItems: 'flex-start' },
  actionRight: { alignItems: 'flex-end' },
  track: { position: 'absolute', top: 2, bottom: 2, width: 1200, borderRadius: 25, borderCurve: 'continuous' },
  trackLeft: { left: INSET },
  trackRight: { right: INSET },
})
