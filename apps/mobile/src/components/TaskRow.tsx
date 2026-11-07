import { formatRelative, fromKey } from '@rumo/core/dates'
import { isDate } from '@rumo/core/tasks'
import type { Task } from '@rumo/core/types'
import * as Haptics from 'expo-haptics'
import { memo, useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Swipeable, { SwipeDirection, type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable'
import { GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  Easing,
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { colors } from '../theme'
import { CheckIcon, Icon, StarIcon, type IconName } from './Icons'
import { useHoldToCarry, type RowCarry } from './MagicPlus'
import { Text } from './Text'

// ticked, a row shows it's done for this long, while it can still be unticked, and then folds away
const TICK_HOLD_MS = 550
const FOLD_MS = 260
// if the save never takes it off the list, it comes back
const SAVE_WAIT_MS = 2000

const shortDateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

/** "30 Nov": the tag before a title, and the deadline */
const shortDate = (key: string) => shortDateFormat.format(fromKey(key))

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

// the row's way back (and out): the Swipeable's own spring takes seconds to settle
const SWIPE_SPRING = { mass: 1, damping: 30, stiffness: 320, overshootClamping: true }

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
      // both tracks watch the row; the tick belongs to the one it's being pulled towards
      const towards = (distance: number | null) => (distance === null ? 0 : side === 'left' ? distance : -distance)
      const past = towards(value) >= THRESHOLD
      const was = towards(previous) >= THRESHOLD
      if (past !== was) scheduleOnRN(tick)
    },
  )

  // the icon rides in the middle of the gap the row opens up, as in Things
  const iconStyle = useAnimatedStyle(() => {
    const pulled = Math.max(0, side === 'left' ? translation.get() : -translation.get())
    const centre = Math.max(INSET + ICON / 2 + 6, INSET + pulled / 2) - ICON / 2
    return {
      opacity: interpolate(pulled, [0, THRESHOLD * 0.6, THRESHOLD], [0, 0.55, 1], 'clamp'),
      transform: [
        { translateX: side === 'left' ? centre : -centre },
        { scale: interpolate(pulled, [0, THRESHOLD - 1, THRESHOLD, TRAVEL], [0.6, 0.9, 1.15, 1.15], 'clamp') },
      ],
    }
  })

  // comes in as the row uncovers it, only on its own side: at rest, or pulled the other way, it shows nothing
  const trackStyle = useAnimatedStyle(() => ({
    opacity: interpolate(side === 'left' ? translation.get() : -translation.get(), [4, 14], [0, 1], 'clamp'),
  }))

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
  dateAlways = false,
  context,
  onToggle,
  onOpen,
  selected = false,
  onWhen,
  onSelect,
  onTouching,
  carry,
  lifted,
}: {
  task: Task
  todayKey: string
  /** off in Today, where every task is for today */
  showStar?: boolean
  /** off where the date is already the section, as under the agenda's next days */
  showDate?: boolean
  /** even a past day's: where rows are grouped by month, as in the Calendar's agenda */
  dateAlways?: boolean
  /** a small line under the title, e.g. its list in the Calendar */
  context?: string
  onToggle: (task: Task) => void
  onOpen?: (task: Task) => void
  /** picked for the action bar: it shows as a blue card */
  selected?: boolean
  onWhen?: (task: Task) => void
  onSelect?: (task: Task) => void
  /** a finger is on the row (or has left it): the page around the list must leave a sideways drag to the row */
  onTouching?: (touching: boolean) => void
  /** where it can be held and carried to a new place in the list */
  carry?: RowCarry
  /** drawn as the row being carried: at 1 its card shows, lifted off the list; at 0 it lies like any other row */
  lifted?: SharedValue<number>
}) {
  // Ticked, it's done at once on screen, but only saved once it has folded away: until then it can be
  // unticked, and the list doesn't redraw under the animation. Leaving the page saves it straight away
  const [ticked, setTicked] = useState(false)
  const pop = useSharedValue(1)
  const fold = useSharedValue(0)
  const fullHeight = useSharedValue(0)
  const waiting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const unsaved = useRef(false)
  const latest = useRef({ onToggle, task })
  useEffect(() => {
    latest.current = { onToggle, task }
  })
  const [save] = useState(() => () => {
    if (!unsaved.current) return
    unsaved.current = false
    latest.current.onToggle(latest.current.task)
    waiting.current = setTimeout(() => {
      fold.set(0)
      setTicked(false)
    }, SAVE_WAIT_MS)
  })
  useEffect(
    () => () => {
      clearTimeout(waiting.current)
      save()
      clearTimeout(waiting.current)
    },
    [save],
  )

  const tick = () => {
    // reopening, or putting back from the Trash, just happens
    if (task.completed || task.deletedAt) return onToggle(task)
    if (fold.get() > 0) return
    if (ticked) {
      clearTimeout(waiting.current)
      unsaved.current = false
      setTicked(false)
      return
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    unsaved.current = true
    setTicked(true)
    pop.set(withSequence(withTiming(0.72, { duration: 70 }), withSpring(1, { damping: 9, stiffness: 280 })))
    waiting.current = setTimeout(() => {
      fold.set(
        withTiming(1, { duration: FOLD_MS, easing: Easing.inOut(Easing.cubic) }, (finished) => {
          if (finished) scheduleOnRN(save)
        }),
      )
    }, TICK_HOLD_MS)
  }

  const popping = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }))
  const folding = useAnimatedStyle(() => {
    const folded = fold.get()
    if (folded === 0) return { opacity: 1, maxHeight: 9999, overflow: 'visible' as const }
    return { opacity: 1 - folded, maxHeight: fullHeight.get() * (1 - folded), overflow: 'hidden' as const }
  })

  const done = task.completed || ticked
  const hold = useHoldToCarry('task', task.id, ticked ? undefined : carry)
  const swipe = useRef<SwipeableMethods>(null)
  const offset = useSharedValue(0)
  const steps = task.checklist ?? []
  const late = task.deadline ? task.deadline <= todayKey : false
  const forToday = isDate(task.when) && task.when <= todayKey
  const dateTag = showDate && isDate(task.when) && (dateAlways || task.when > todayKey) ? shortDate(task.when) : undefined

  // the row's ground sits over a rounded card, always solid so the track never shows through it.
  // Pulled, the ground fades and the card is left, as in Things; selected, the card stays, in
  // Things' blue. Only opacity moves, so nothing in the row shifts as it's pulled.
  const resting = useAnimatedStyle(
    () => ({ opacity: lifted ? 1 - lifted.get() : selected ? 0 : 1 - Math.min(Math.abs(offset.get()), 12) / 12 }),
    [selected, lifted],
  )

  const content = (
    <View style={styles.row}>
      <View pointerEvents="none" style={[styles.card, { backgroundColor: selected ? colors.selectedRow : colors.raised }]} />
      <Animated.View pointerEvents="none" style={[styles.ground, resting]} />
      <View style={[styles.rowContent, task.completed && styles.done]}>
        <Pressable
          accessibilityLabel={task.completed ? 'Reopen task' : 'Complete task'}
          aria-checked={done}
          hitSlop={12}
          onPress={tick}
          role="checkbox"
        >
          <Animated.View style={[styles.check, done && styles.checkDone, popping]}>
            {done && <CheckIcon color={colors.background} size={12} />}
          </Animated.View>
        </Pressable>

        <Pressable
          accessibilityLabel={`Edit ${task.title}`}
          disabled={!onOpen}
          onPress={() => onOpen?.(task)}
          role="button"
          style={styles.body}
        >
          <View style={styles.titleLine}>
            {showStar && forToday && !task.completed && <StarIcon color={colors.today} size={17} />}
            {dateTag && (
              <View style={styles.tag}>
                <Text style={styles.tagText}>{dateTag}</Text>
              </View>
            )}
            <Text numberOfLines={1} style={[styles.title, done && styles.titleDone]}>
              {task.title}
            </Text>
            {(task.notes || steps.length > 0) && (
              <Icon color={colors.faint} name={steps.length ? 'checklist' : 'notes'} size={14} />
            )}
          </View>
          {context || task.time ? (
            <Text numberOfLines={1} style={styles.context}>
              {[timeRange(task), context].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
        </Pressable>

        {task.deadline && !task.completed && (
          <View style={styles.deadline}>
            <Icon color={late ? colors.dangerText : colors.text3} name="flag" size={15} strokeWidth={2.2} />
            <Text style={[styles.deadlineText, late && styles.deadlineLate]}>{shortDate(task.deadline)}</Text>
          </View>
        )}
      </View>
    </View>
  )

  if (task.deletedAt || (!onWhen && !onSelect)) return content

  return (
    <Animated.View
      onLayout={(event) => {
        if (fold.get() === 0) fullHeight.set(event.nativeEvent.layout.height)
      }}
      style={folding}
    >
      <GestureDetector gesture={hold}>
        <View collapsable={false} onTouchCancel={() => onTouching?.(false)} onTouchEnd={() => onTouching?.(false)} onTouchStart={() => onTouching?.(true)}>
          <Swipeable
            animationOptions={SWIPE_SPRING}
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
        </View>
      </GestureDetector>
    </Animated.View>
  )
})

const styles = StyleSheet.create({
  row: { minHeight: 52 },
  ground: { ...StyleSheet.absoluteFill, backgroundColor: colors.background },
  card: { position: 'absolute', top: 0, bottom: 0, left: INSET, right: INSET, borderRadius: 25, borderCurve: 'continuous' },
  rowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 52,
    paddingVertical: 8,
    paddingHorizontal: 22,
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
  deadline: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  deadlineText: { color: colors.text3, fontSize: 15 },
  deadlineLate: { color: colors.dangerText },
  // the area the row uncovers; the track runs just far enough under the row to fill behind its near
  // corners at full stretch, and no further: past the row's far end it would show through the far corners
  actionArea: { justifyContent: 'center', width: TRAVEL },
  actionLeft: { alignItems: 'flex-start' },
  actionRight: { alignItems: 'flex-end' },
  track: { position: 'absolute', top: 0, bottom: 0, width: TRAVEL + 60, borderRadius: 25, borderCurve: 'continuous' },
  trackLeft: { left: INSET },
  trackRight: { right: INSET },
})
