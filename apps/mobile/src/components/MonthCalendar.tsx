import { addDays, fromKey, MONTHS, toKey, WEEKDAYS, weekdayIndex } from '@rumo/core/dates'
import type { Note, Task } from '@rumo/core/types'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View, type GestureResponderEvent } from 'react-native'
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { colors } from '../theme'
import { Glass } from './Glass'
import { Text } from './Text'

const firstOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1)
const mondayOf = (date: Date) => addDays(date, -weekdayIndex(date))

// at most this many list colours under a day in the month; more would just be noise
const MAX_DOTS = 4
// and this many to-dos as bars under a day in the week
const MAX_BARS = 5

// how far the pages reach either side of today: ten years, in months or in weeks
const MONTHS_AROUND = 120
const WEEKS_AROUND = 520

const SIDE_PADDING = 10
const ROW_HEIGHT = 56
// a day's number and the room around it, folded; its bars go under that
const FOLDED_DAY = 43
const FOLDED_END = 6
const BAR_HEIGHT = 4
const BAR_GAP = 3
const BARS_TOP = 6
const SLIDE_MS = 240
const ARRIVE_CHECK_MS = 120

const AnimatedFlatList = Animated.createAnimatedComponent(FlatList<number>)

const weeksIn = (month: Date) =>
  Math.ceil((weekdayIndex(month) + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7)

/**
 * The Calendar's top panel, up to the top of the screen, Fantastical-style: the
 * month and year beside back, each day with dots in the colours of the lists
 * it has to-dos from (red when something's due), the chosen week banded. Swipe
 * sideways to move a month, with the panel growing or shrinking to fit as the
 * pages pass. Drag the handle up (or tap it) to fold it into just that week,
 * its to-dos as coloured bars, swiping week by week; down opens the month again.
 */
export function MonthCalendar({
  today,
  selected,
  tasksByDate,
  deadlinesByDate,
  notesByDate,
  colorOf,
  onSelect,
  compact,
  start,
  end,
}: {
  today: Date
  /** the day shown in the agenda below, yyyy-mm-dd */
  selected: string
  tasksByDate: Map<string, Task[]>
  deadlinesByDate: Map<string, Task[]>
  notesByDate: Map<string, Note[]>
  colorOf: (task: Task) => string
  onSelect: (day: string) => void
  /** something's being edited under it: it folds to its week, to leave room over the keyboard */
  compact: boolean
  /** what sits before the month at the top, and after it: the page's own buttons */
  start: ReactNode
  end: ReactNode
}) {
  const insets = useSafeAreaInsets()
  const { width: screenWidth } = useWindowDimensions()
  const width = screenWidth - SIDE_PADDING * 2
  const todayKey = toKey(today)
  const selectedDate = fromKey(selected)

  const [foldedByHand, setFolded] = useState(false)
  const folded = foldedByHand || compact
  // pages are counted from today's month, or today's week, so they don't move as days go by
  const [baseMonth] = useState(() => firstOfMonth(today))
  const [baseMonday] = useState(() => mondayOf(today))
  const monthAt = (page: number) => new Date(baseMonth.getFullYear(), baseMonth.getMonth() + page - MONTHS_AROUND, 1)
  const mondayAt = (page: number) => addDays(baseMonday, (page - WEEKS_AROUND) * 7)
  const pageOfMonth = (date: Date) =>
    (date.getFullYear() - baseMonth.getFullYear()) * 12 + date.getMonth() - baseMonth.getMonth() + MONTHS_AROUND
  const pageOfWeek = (date: Date) => Math.round((mondayOf(date).getTime() - baseMonday.getTime()) / (7 * 86_400_000)) + WEEKS_AROUND

  const [monthPage, setMonthPage] = useState(() => pageOfMonth(selectedDate))
  const weekPage = pageOfWeek(selectedDate)
  // the week showing, while a swipe passes over it; it only becomes the chosen day's when the swipe lands
  const [passingWeek, setPassingWeek] = useState(weekPage)
  // folded or opened, it shows the chosen day's week or month
  const [wasFolded, setWasFolded] = useState(folded)
  if (folded !== wasFolded) {
    setWasFolded(folded)
    setPassingWeek(weekPage)
    setMonthPage(pageOfMonth(selectedDate))
  }
  const page = folded ? passingWeek : monthPage
  const pages = folded ? WEEKS_AROUND * 2 + 1 : MONTHS_AROUND * 2 + 1

  const list = useRef<FlatList<number>>(null)

  // ─── How tall each page is ──────────────────────────────

  const monthHeights = useMemo(
    () => Array.from({ length: MONTHS_AROUND * 2 + 1 }, (_, index) => weeksIn(new Date(baseMonth.getFullYear(), baseMonth.getMonth() + index - MONTHS_AROUND, 1)) * ROW_HEIGHT),
    [baseMonth],
  )
  const weekHeights = useMemo(
    () =>
      Array.from({ length: WEEKS_AROUND * 2 + 1 }, (_, index) => {
        const monday = addDays(baseMonday, (index - WEEKS_AROUND) * 7)
        let bars = 0
        for (let offset = 0; offset < 7; offset++) {
          const key = toKey(addDays(monday, offset))
          const count = Math.min(tasksByDate.get(key)?.length ?? 0, MAX_BARS) + (deadlinesByDate.has(key) ? 1 : 0)
          if (count > bars) bars = count
        }
        return FOLDED_DAY + FOLDED_END + (bars ? BARS_TOP + bars * BAR_HEIGHT + (bars - 1) * BAR_GAP : 0)
      }),
    [baseMonday, tasksByDate, deadlinesByDate],
  )
  const heights = folded ? weekHeights : monthHeights
  const tallest = useMemo(() => Math.max(...heights), [heights])

  const height = useSharedValue(heights[page])
  const shownPage = useSharedValue(page)
  // a finger is on the pages; a swipe, from that finger down until the pages come to rest
  const fingerDown = useSharedValue(false)
  const swiping = useSharedValue(false)
  const clipped = useAnimatedStyle(() => ({ height: height.get() }))

  // when it isn't a swipe bringing it there (folding, Today, a day of another month), the height eases over
  const target = heights[page]
  useEffect(() => {
    if (!swiping.get()) height.set(withTiming(target, { duration: SLIDE_MS }))
  }, [target, height, swiping])

  const goTo = (next: number, animated: boolean) => list.current?.scrollToOffset({ offset: next * width, animated })

  // Next door it slides there; further off it just goes, rather than racing past pages not yet drawn.
  // Pages far off may not be there to land on yet, so it checks where it ended up and goes again
  const arriving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(arriving.current), [])
  const arrive = (next: number) => {
    clearTimeout(arriving.current)
    const away = Math.abs(next - shownPage.get())
    if (away === 0) return
    goTo(next, away === 1)
    let tries = 0
    const check = () => {
      if (shownPage.get() === next || swiping.get() || ++tries > 4) return
      goTo(next, false)
      arriving.current = setTimeout(check, ARRIVE_CHECK_MS)
    }
    arriving.current = setTimeout(check, away === 1 ? SLIDE_MS + ARRIVE_CHECK_MS : ARRIVE_CHECK_MS)
  }

  // ─── Swiping ────────────────────────────────────────────

  const latest = useRef({ folded, selected, onSelect, weekPage, today })
  useEffect(() => {
    latest.current = { folded, selected, onSelect, weekPage, today }
  })

  // whatever chose the day (a tap, or the agenda scrolling under the panel), the pages go to it
  const selectedPage = folded ? weekPage : pageOfMonth(selectedDate)
  useEffect(() => {
    if (!swiping.get()) arrive(selectedPage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPage])
  // the title follows the page in the middle of the screen
  const [passed] = useState(() => (next: number) => {
    if (latest.current.folded) setPassingWeek(next)
    else setMonthPage(next)
  })
  // a swipe that lands takes the agenda with it. Folded, the chosen day moves by those weeks;
  // on another month, it's today if that's in it, or else the month's first day
  const [landed] = useState(() => (next: number) => {
    const { folded: isFolded, selected: day, onSelect: select, weekPage: from, today: now } = latest.current
    if (isFolded) {
      if (next !== from) select(toKey(addDays(fromKey(day), (next - from) * 7)))
      return
    }
    const month = new Date(baseMonth.getFullYear(), baseMonth.getMonth() + next - MONTHS_AROUND, 1)
    const chosen = fromKey(day)
    if (chosen.getFullYear() === month.getFullYear() && chosen.getMonth() === month.getMonth()) return
    select(toKey(now.getFullYear() === month.getFullYear() && now.getMonth() === month.getMonth() ? now : month))
  })

  const onScroll = useAnimatedScrollHandler(
    {
      onBeginDrag: () => {
        fingerDown.set(true)
        swiping.set(true)
      },
      onEndDrag: () => {
        fingerDown.set(false)
      },
      onScroll: (event) => {
        const x = event.contentOffset.x
        const position = x / width
        const nearest = Math.round(position)
        if (nearest !== shownPage.get()) {
          shownPage.set(nearest)
          scheduleOnRN(passed, nearest)
        }
        if (swiping.get()) {
          const before = Math.max(0, Math.floor(position))
          const after = Math.min(heights.length - 1, Math.ceil(position))
          height.set(heights[before] + (heights[after] - heights[before]) * (position - Math.floor(position)))
          if (Math.abs(x - nearest * width) < 0.5 && !fingerDown.get()) {
            swiping.set(false)
            scheduleOnRN(landed, nearest)
          }
        }
      },
    },
    [width, heights, passed, landed],
  )

  // ─── The handle ─────────────────────────────────────────

  // where the finger came down, to tell a drag from a tap
  const touch = useRef({ x: 0, y: 0 })
  const moved = (event: GestureResponderEvent) => ({
    dx: event.nativeEvent.pageX - touch.current.x,
    dy: event.nativeEvent.pageY - touch.current.y,
  })

  useEffect(() => {
    shownPage.set(page)
    // only as it folds or opens: otherwise the page's own scrolling sets this
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folded])

  // ─── What it shows ──────────────────────────────────────

  const shown = folded ? addDays(mondayAt(page), weekdayIndex(selectedDate)) : monthAt(page)
  const showingToday = folded ? page === WEEKS_AROUND : page === MONTHS_AROUND
  const selectedWeek = toKey(mondayOf(selectedDate))

  const goToday = () => {
    arrive(folded ? WEEKS_AROUND : MONTHS_AROUND)
    onSelect(todayKey)
  }

  const day = (date: Date, month: Date | null) => {
    const key = toKey(date)
    const inMonth = !month || date.getMonth() === month.getMonth()
    const isSelected = key === selected
    const isToday = key === todayKey
    const dayTasks = tasksByDate.get(key) ?? []
    const due = (deadlinesByDate.get(key) ?? []).length > 0
    return (
      <Pressable
        accessibilityLabel={`${date.toDateString()}${dayTasks.length ? `, ${dayTasks.length} to-dos` : ''}`}
        aria-selected={isSelected}
        key={key}
        onPress={() => onSelect(key)}
        role="button"
        style={[styles.cell, month ? styles.cellMonth : null]}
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
        {month ? (
          <View style={styles.dots}>
            {[...new Set(dayTasks.map(colorOf))].slice(0, MAX_DOTS).map((color) => (
              <View key={color} style={[styles.dot, { backgroundColor: color }, !inMonth && styles.out]} />
            ))}
            {due && <View style={[styles.dot, styles.due, !inMonth && styles.out]} />}
            {notesByDate.has(key) && <View style={[styles.dot, styles.note, !inMonth && styles.out]} />}
          </View>
        ) : dayTasks.length > 0 || due ? (
          <View style={styles.bars}>
            {dayTasks.slice(0, MAX_BARS).map((task) => (
              <View key={task.id} style={[styles.bar, { backgroundColor: colorOf(task) }]} />
            ))}
            {due && <View style={[styles.bar, styles.due]} />}
          </View>
        ) : null}
      </Pressable>
    )
  }

  const monthPageOf = (index: number) => {
    const month = monthAt(index)
    const first = mondayOf(month)
    return Array.from({ length: weeksIn(month) }, (_, week) => {
      const monday = addDays(first, week * 7)
      return (
        <View key={toKey(monday)} style={[styles.week, toKey(monday) === selectedWeek && styles.weekSelected]}>
          {Array.from({ length: 7 }, (__, offset) => day(addDays(monday, offset), month))}
        </View>
      )
    })
  }

  const weekPageOf = (index: number) => {
    const monday = mondayAt(index)
    return <View style={styles.week}>{Array.from({ length: 7 }, (_, offset) => day(addDays(monday, offset), null))}</View>
  }

  return (
    <View style={[styles.panel, { paddingTop: insets.top }]}>
      <View style={styles.head}>
        {start}
        <Text adjustsFontSizeToFit numberOfLines={1} role="heading" style={styles.month}>
          {MONTHS[shown.getMonth()]} <Text style={styles.year}>{shown.getFullYear()}</Text>
        </Text>
        {/* the only thing that ever comes at the end is Done, which needs the room */}
        {!end && (!showingToday || selected !== todayKey) && (
          <Pressable hitSlop={8} onPress={goToday} role="button" style={({ pressed }) => pressed && styles.pressed}>
            <Glass interactive style={styles.todayButton}>
              <Text style={styles.todayText}>Today</Text>
            </Glass>
          </Pressable>
        )}
        {end}
      </View>

      <View style={styles.week}>
        {WEEKDAYS.map((name) => (
          <Text key={name} style={styles.weekday}>
            {name.slice(0, 3).toUpperCase()}
          </Text>
        ))}
      </View>

      {/* the pages turn under the finger; the panel is cut to the height of the one showing */}
      <Animated.View style={[styles.clip, clipped]}>
        <AnimatedFlatList
          data={useMemo(() => Array.from({ length: pages }, (_, index) => index), [pages])}
          decelerationRate="fast"
          extraData={[selected, tasksByDate, deadlinesByDate, notesByDate, todayKey]}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          horizontal
          initialNumToRender={1}
          initialScrollIndex={page}
          key={folded ? 'weeks' : 'months'}
          keyExtractor={(item) => String(item)}
          maxToRenderPerBatch={2}
          onScroll={onScroll}
          pagingEnabled
          ref={list}
          renderItem={({ item }) => <View style={{ width }}>{folded ? weekPageOf(item) : monthPageOf(item)}</View>}
          scrollEventThrottle={16}
          showsHorizontalScrollIndicator={false}
          style={{ height: tallest }}
          windowSize={3}
        />
      </Animated.View>

      {/* the handle: dragged up it folds the month into a week, down it opens it; a tap flips it */}
      <View
        accessibilityLabel={folded ? 'Show the month' : 'Show just this week'}
        accessibilityRole="button"
        onResponderGrant={(event) => {
          touch.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY }
        }}
        onResponderRelease={(event) => {
          const { dx, dy } = moved(event)
          if (dy < -12) setFolded(true)
          else if (dy > 12) setFolded(false)
          else if (Math.abs(dx) < 8) setFolded(!folded)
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
    paddingHorizontal: SIDE_PADDING,
    backgroundColor: colors.panel,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    borderCurve: 'continuous',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 62, paddingHorizontal: 6 },
  month: { flex: 1, color: colors.textStrong, fontSize: 24, fontWeight: '700', letterSpacing: -0.4 },
  year: { color: colors.accent, fontWeight: '700' },
  todayButton: { justifyContent: 'center', height: 32, paddingHorizontal: 12, borderRadius: 16 },
  todayText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  pressed: { transform: [{ scale: 0.95 }] },
  week: { flexDirection: 'row', borderRadius: 14 },
  // the chosen day's week, banded across the month
  weekSelected: { backgroundColor: colors.chip },
  weekday: { flex: 1, textAlign: 'center', paddingBottom: 4, color: colors.muted, fontSize: 12, fontWeight: '600', letterSpacing: 0.4 },
  clip: { overflow: 'hidden' },
  cell: { flex: 1, alignItems: 'center', paddingTop: 3 },
  // the date is centred in its row, so in the band too; its dots lie under it without pushing it up
  cellMonth: { justifyContent: 'center', height: ROW_HEIGHT, paddingTop: 0 },
  day: { alignItems: 'center', justifyContent: 'center', width: 40, height: 40, borderRadius: 20 },
  dayToday: { backgroundColor: colors.accent },
  daySelected: { backgroundColor: colors.textStrong },
  number: { color: colors.text, fontSize: 21, fontWeight: '500' },
  numberOut: { color: colors.faint2 },
  numberSelected: { color: colors.background, fontWeight: '700' },
  numberToday: { color: colors.accentInk, fontWeight: '700' },
  dots: { position: 'absolute', bottom: 1, flexDirection: 'row', gap: 3, height: 5 },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  note: { backgroundColor: colors.text2 },
  bars: { gap: BAR_GAP, marginTop: BARS_TOP },
  bar: { width: 24, height: BAR_HEIGHT, borderRadius: 2 },
  due: { backgroundColor: colors.danger },
  out: { opacity: 0.4 },
  handleArea: { alignItems: 'center', justifyContent: 'center', height: 18 },
  handle: { width: 38, height: 5, borderRadius: 2.5, backgroundColor: colors.faint2 },
})
