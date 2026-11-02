import { addDays, fromKey, MONTHS, toKey, WEEKDAYS, weekdayIndex } from '@rumo/core/dates'
import type { Task } from '@rumo/core/types'
import { useRef, useState } from 'react'
import { LayoutAnimation, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native'
import { colors } from '../theme'
import { Glass } from './Glass'
import { Icon } from './Icons'
import { Text } from './Text'

const firstOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1)
const mondayOf = (date: Date) => addDays(date, -weekdayIndex(date))

// at most this many list colours under a day in the month; more would just be noise
const MAX_DOTS = 4
// and this many to-dos as bars under a day in the week
const MAX_BARS = 5

const fold = () => LayoutAnimation.configureNext(LayoutAnimation.create(260, 'easeInEaseOut', 'opacity'))

/**
 * The Calendar's top panel, Fantastical-style: the month, each day with dots
 * in the colours of the lists it has to-dos from (red when something's due),
 * the chosen week banded. Drag the handle up (or tap it) to fold it into just
 * that week, its to-dos as coloured bars; down to open the month again.
 * Sideways swipes and the arrows move a month, or a week while folded.
 */
export function MonthCalendar({
  today,
  selected,
  tasksByDate,
  deadlinesByDate,
  colorOf,
  onSelect,
}: {
  today: Date
  /** the day shown in the agenda below, yyyy-mm-dd */
  selected: string
  tasksByDate: Map<string, Task[]>
  deadlinesByDate: Map<string, Task[]>
  colorOf: (task: Task) => string
  onSelect: (day: string) => void
}) {
  const todayKey = toKey(today)
  const [month, setMonth] = useState(() => firstOfMonth(fromKey(selected)))
  const [folded, setFolded] = useState(false)

  // where the finger came down, to tell a swipe or a drag from a tap
  const touch = useRef({ x: 0, y: 0 })
  const moved = (event: GestureResponderEvent) => ({
    dx: event.nativeEvent.pageX - touch.current.x,
    dy: event.nativeEvent.pageY - touch.current.y,
  })
  const startTouch = (event: GestureResponderEvent) => {
    touch.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY }
  }

  const shift = (amount: number) => {
    if (folded) {
      // folded, the arrows and swipes move the chosen day a week, and the month follows it
      const day = addDays(fromKey(selected), amount * 7)
      setMonth(firstOfMonth(day))
      onSelect(toKey(day))
    } else {
      setMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1))
    }
  }

  const setFold = (next: boolean) => {
    if (next === folded) return
    fold()
    if (next) setMonth(firstOfMonth(fromKey(selected)))
    setFolded(next)
  }

  const selectedDate = fromKey(selected)
  const shown = folded ? firstOfMonth(selectedDate) : month
  const showingToday = folded
    ? toKey(mondayOf(selectedDate)) === toKey(mondayOf(today))
    : month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth()
  const selectedWeek = toKey(mondayOf(selectedDate))

  const start = mondayOf(month)
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const weeks = Math.ceil((weekdayIndex(month) + daysInMonth) / 7)
  const weekStarts = folded
    ? [mondayOf(selectedDate)]
    : Array.from({ length: weeks }, (_, week) => addDays(start, week * 7))

  const day = (date: Date) => {
    const key = toKey(date)
    const inMonth = folded || date.getMonth() === month.getMonth()
    const isSelected = key === selected
    const isToday = key === todayKey
    const dayTasks = tasksByDate.get(key) ?? []
    const due = (deadlinesByDate.get(key) ?? []).length > 0
    return (
      <Pressable
        accessibilityLabel={`${date.toDateString()}${dayTasks.length ? `, ${dayTasks.length} to-dos` : ''}`}
        aria-selected={isSelected}
        key={key}
        onPress={() => {
          onSelect(key)
          if (!inMonth) setMonth(firstOfMonth(date))
        }}
        role="button"
        style={[styles.cell, folded && styles.cellFolded]}
      >
        <View style={[styles.day, isToday && styles.dayToday, isSelected && !isToday && styles.daySelected]}>
          <Text
            style={[
              styles.number,
              !inMonth && styles.numberOut,
              isSelected && styles.numberSelected,
              isToday && styles.numberToday,
            ]}
          >
            {date.getDate()}
          </Text>
        </View>
        {folded ? (
          <View style={styles.bars}>
            {dayTasks.slice(0, MAX_BARS).map((task) => (
              <View key={task.id} style={[styles.bar, { backgroundColor: colorOf(task) }]} />
            ))}
            {due && <View style={[styles.bar, styles.due]} />}
          </View>
        ) : (
          <View style={styles.dots}>
            {[...new Set(dayTasks.map(colorOf))].slice(0, MAX_DOTS).map((color) => (
              <View key={color} style={[styles.dot, { backgroundColor: color }, !inMonth && styles.out]} />
            ))}
            {due && <View style={[styles.dot, styles.due, !inMonth && styles.out]} />}
          </View>
        )}
      </Pressable>
    )
  }

  return (
    <View style={styles.panel}>
      <View style={styles.head}>
        <Text adjustsFontSizeToFit numberOfLines={1} style={styles.month}>
          {MONTHS[shown.getMonth()]} <Text style={styles.year}>{shown.getFullYear()}</Text>
        </Text>
        {(!showingToday || selected !== todayKey) && (
          <Pressable
            onPress={() => {
              setMonth(firstOfMonth(today))
              onSelect(todayKey)
            }}
            role="button"
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Glass interactive style={styles.todayButton}>
              <Text style={styles.todayText}>Today</Text>
            </Glass>
          </Pressable>
        )}
        <Pressable
          accessibilityLabel={folded ? 'Previous week' : 'Previous month'}
          hitSlop={8}
          onPress={() => shift(-1)}
          role="button"
          style={styles.arrow}
        >
          <Icon color={colors.text2} name="chevron-left" size={20} strokeWidth={2.2} />
        </Pressable>
        <Pressable
          accessibilityLabel={folded ? 'Next week' : 'Next month'}
          hitSlop={8}
          onPress={() => shift(1)}
          role="button"
          style={styles.arrow}
        >
          <Icon color={colors.text2} name="chevron-right" size={20} strokeWidth={2.2} />
        </Pressable>
      </View>

      <View style={styles.week}>
        {WEEKDAYS.map((name) => (
          <Text key={name} style={styles.weekday}>
            {name.slice(0, 3).toUpperCase()}
          </Text>
        ))}
      </View>

      {/* a sideways swipe over the days turns the page; an upward or downward one still scrolls the agenda */}
      <View
        onMoveShouldSetResponderCapture={(event) => {
          const { dx, dy } = moved(event)
          return Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy) * 1.6
        }}
        onResponderRelease={(event) => {
          const { dx } = moved(event)
          if (dx < -50) shift(1)
          else if (dx > 50) shift(-1)
        }}
        onTouchStart={startTouch}
      >
        {weekStarts.map((monday) => (
          <View
            key={toKey(monday)}
            style={[styles.week, !folded && toKey(monday) === selectedWeek && styles.weekSelected]}
          >
            {Array.from({ length: 7 }, (_, index) => day(addDays(monday, index)))}
          </View>
        ))}
      </View>

      {/* the handle: dragged up it folds the month into a week, down it opens it; a tap flips it */}
      <View
        accessibilityLabel={folded ? 'Show the month' : 'Show just this week'}
        accessibilityRole="button"
        onResponderGrant={startTouch}
        onResponderRelease={(event) => {
          const { dx, dy } = moved(event)
          if (dy < -12) setFold(true)
          else if (dy > 12) setFold(false)
          else if (Math.abs(dx) < 8) setFold(!folded)
        }}
        onStartShouldSetResponder={() => true}
        style={styles.handleArea}
      >
        <View style={styles.handle} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  panel: {
    paddingHorizontal: 10,
    backgroundColor: 'rgba(214, 224, 240, 0.045)',
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    borderCurve: 'continuous',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 4, paddingHorizontal: 10, paddingBottom: 12 },
  month: { flex: 1, color: colors.textStrong, fontSize: 24, fontWeight: '700', letterSpacing: -0.4 },
  year: { color: colors.accent, fontWeight: '700' },
  todayButton: { justifyContent: 'center', height: 32, paddingHorizontal: 12, borderRadius: 16 },
  todayText: { color: colors.text, fontSize: 15, fontWeight: '600' },
  arrow: { alignItems: 'center', justifyContent: 'center', width: 30, height: 36 },
  pressed: { transform: [{ scale: 0.95 }] },
  week: { flexDirection: 'row', borderRadius: 14 },
  // the chosen day's week, banded across the month
  weekSelected: { backgroundColor: colors.chip },
  weekday: { flex: 1, textAlign: 'center', paddingBottom: 6, color: colors.muted, fontSize: 11, fontWeight: '600', letterSpacing: 0.4 },
  cell: { flex: 1, alignItems: 'center', height: 52, paddingTop: 3 },
  cellFolded: { height: 'auto', minHeight: 74, paddingBottom: 6 },
  day: { alignItems: 'center', justifyContent: 'center', width: 34, height: 34, borderRadius: 17 },
  dayToday: { backgroundColor: colors.accent },
  daySelected: { backgroundColor: colors.textStrong },
  number: { color: colors.text, fontSize: 17, fontWeight: '500' },
  numberOut: { color: colors.faint2 },
  numberSelected: { color: colors.background, fontWeight: '700' },
  numberToday: { color: colors.accentInk, fontWeight: '700' },
  dots: { flexDirection: 'row', gap: 3, height: 8, marginTop: 3 },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  bars: { gap: 3, marginTop: 6 },
  bar: { width: 24, height: 4, borderRadius: 2 },
  due: { backgroundColor: colors.danger },
  out: { opacity: 0.4 },
  handleArea: { alignItems: 'center', justifyContent: 'center', height: 24 },
  handle: { width: 38, height: 5, borderRadius: 2.5, backgroundColor: colors.faint2 },
})
