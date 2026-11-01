import { addDays, fromKey, MONTHS, toKey, WEEKDAYS, weekdayIndex } from '@rumo/core/dates'
import type { Task } from '@rumo/core/types'
import { useState } from 'react'
import { PanResponder, Pressable, StyleSheet, View } from 'react-native'
import { colors } from '../theme'
import { Glass } from './Glass'
import { Icon } from './Icons'
import { Text } from './Text'

const firstOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1)

// at most this many list colours under a day; more would just be noise
const MAX_DOTS = 3

/**
 * A month at a glance: each day shows dots in the colours of the lists it
 * has to-dos from, and a red one when something is due. Tap a day to see it
 * below; swipe sideways or use the arrows for other months.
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
  /** the day shown under the calendar, yyyy-mm-dd */
  selected: string
  tasksByDate: Map<string, Task[]>
  deadlinesByDate: Map<string, Task[]>
  colorOf: (task: Task) => string
  onSelect: (day: string) => void
}) {
  const todayKey = toKey(today)
  const [month, setMonth] = useState(() => firstOfMonth(fromKey(selected)))
  const shift = (months: number) => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + months, 1))

  // a sideways swipe over the grid turns the month; an upward or downward one still scrolls the list
  const [swipe] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, move) => Math.abs(move.dx) > 18 && Math.abs(move.dx) > Math.abs(move.dy) * 1.6,
      onPanResponderRelease: (_, move) => {
        if (move.dx < -50) shift(1)
        else if (move.dx > 50) shift(-1)
      },
    }),
  )

  const start = addDays(month, -weekdayIndex(month))
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const weeks = Math.ceil((weekdayIndex(month) + daysInMonth) / 7)
  const showingToday = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth()

  return (
    <View style={styles.calendar}>
      <View style={styles.head}>
        <Text style={styles.month}>
          {MONTHS[month.getMonth()]} <Text style={styles.year}>{month.getFullYear()}</Text>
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
        <Pressable accessibilityLabel="Previous month" hitSlop={8} onPress={() => shift(-1)} role="button" style={styles.arrow}>
          <Icon color={colors.text2} name="chevron-left" size={20} strokeWidth={2.2} />
        </Pressable>
        <Pressable accessibilityLabel="Next month" hitSlop={8} onPress={() => shift(1)} role="button" style={styles.arrow}>
          <Icon color={colors.text2} name="chevron-right" size={20} strokeWidth={2.2} />
        </Pressable>
      </View>

      <View style={styles.week}>
        {WEEKDAYS.map((day) => (
          <Text key={day} style={styles.weekday}>
            {day.slice(0, 1)}
          </Text>
        ))}
      </View>

      <View {...swipe.panHandlers}>
        {Array.from({ length: weeks }, (_, week) => (
          <View key={week} style={styles.week}>
            {Array.from({ length: 7 }, (_, index) => {
              const date = addDays(start, week * 7 + index)
              const key = toKey(date)
              const inMonth = date.getMonth() === month.getMonth()
              const isSelected = key === selected
              const isToday = key === todayKey
              const dayTasks = tasksByDate.get(key) ?? []
              const dots = [...new Set(dayTasks.map(colorOf))].slice(0, MAX_DOTS)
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
                  style={styles.cell}
                >
                  <View style={[styles.day, isSelected && styles.daySelected]}>
                    <Text
                      style={[
                        styles.number,
                        !inMonth && styles.numberOut,
                        isToday && styles.numberToday,
                        isSelected && styles.numberSelected,
                      ]}
                    >
                      {date.getDate()}
                    </Text>
                  </View>
                  <View style={styles.dots}>
                    {dots.map((color) => (
                      <View key={color} style={[styles.dot, { backgroundColor: color }, !inMonth && styles.dotOut]} />
                    ))}
                    {due && <View style={[styles.dot, styles.dotDue, !inMonth && styles.dotOut]} />}
                  </View>
                </Pressable>
              )
            })}
          </View>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  calendar: { paddingHorizontal: 14, paddingBottom: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingBottom: 10 },
  month: { flex: 1, color: colors.textStrong, fontSize: 21, fontWeight: '700' },
  year: { color: colors.muted, fontWeight: '500' },
  todayButton: { justifyContent: 'center', height: 32, paddingHorizontal: 12, borderRadius: 16 },
  todayText: { color: colors.text, fontSize: 15, fontWeight: '600' },
  arrow: { alignItems: 'center', justifyContent: 'center', width: 36, height: 36 },
  pressed: { transform: [{ scale: 0.95 }] },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', paddingBottom: 6, color: colors.muted, fontSize: 13, fontWeight: '600' },
  cell: { flex: 1, alignItems: 'center', height: 54, paddingTop: 2 },
  day: { alignItems: 'center', justifyContent: 'center', width: 36, height: 36, borderRadius: 18 },
  daySelected: { backgroundColor: colors.textStrong },
  number: { color: colors.text, fontSize: 18, fontWeight: '500' },
  numberOut: { color: colors.faint2 },
  numberToday: { color: colors.accent, fontWeight: '700' },
  numberSelected: { color: colors.background, fontWeight: '700' },
  dots: { flexDirection: 'row', gap: 3, height: 8, marginTop: 3 },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  dotDue: { backgroundColor: colors.danger },
  dotOut: { opacity: 0.4 },
})
