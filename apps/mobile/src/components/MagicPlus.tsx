import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewProps, type ViewStyle } from 'react-native'
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedKeyboard,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { colors } from '../theme'
import { BAR_HEIGHT, useBarBottom } from './ActionBar'
import { Glass } from './Glass'
import { Icon } from './Icons'

/** How wide the gap opens for the to-do being placed: one row */
export const GAP = 52

// the + rides this far above the finger, so the finger doesn't hide where it's going
export const LIFT = 34

// no bounce: rows settle, they don't wobble past the gap
const SETTLE = { damping: 26, stiffness: 300, mass: 0.9, overshootClamping: true }

type CellBox = { y: number; height: number }

/**
 * What the list shares while the + or a held row is dragged: the first cell
 * pushed down to open the +'s gap (-1 for none), where each cell is in the
 * list's content, the ghost row in the gap, and where the carried row's float
 * is: its place in the list at the lift, plus how far the finger has gone since.
 */
type Shift = {
  gapAt: SharedValue<number>
  ghostY: SharedValue<number>
  ghostOn: SharedValue<number>
  ghostHeight: SharedValue<number>
  floatY: SharedValue<number>
  floatStart: SharedValue<number>
  floatBase: SharedValue<number>
  /** 1 lifted off the list, 0 lying exactly as the row it stands in for */
  floatLift: SharedValue<number>
  cells: RefObject<Map<number, CellBox>>
}

/**
 * A held row's gap, which is real layout: its cells collapse and the cell at
 * `at` makes room. So when the list comes back in its new order, the gap goes
 * in the very same commit, and not a pixel of the rows around it moves.
 */
export type RowGap = {
  /** the cells being carried: a row, or a heading with its rows */
  from: number
  end: number
  at: number
  size: number
  /** the gap is after the last cell, so the one before `at` makes room instead */
  pastEnd: boolean
}

/** How wide the gap is open right now, by cell: `top5` above cell 5, `bottom5` under it. While it moves, two are part open */
type Openings = Record<string, number>

const RowGapContext = createContext<{ gap: RowGap; openings: Openings } | null>(null)

const NOT_OPEN: Openings = {}

// how long the rows take to slide out of the gap's way
const GAP_SLIDE_MS = 170

const openingOf = (gap: RowGap) => (gap.pastEnd ? `bottom${gap.at - 1}` : `top${gap.at}`)

/**
 * Slides the rows apart as the gap moves: the place it left closes as the new
 * one opens. It's real layout changed in React, a little each frame, so the
 * gap can still go in the very commit that redraws the list in its new order.
 */
function useOpenings(gap: RowGap | null) {
  const opening = gap ? openingOf(gap) : null
  const size = gap?.size ?? 0
  const [openings, setOpenings] = useState<Openings>(gap && opening ? { [opening]: size } : NOT_OPEN)

  // lifted, it opens at once (it's the row's own place, so nothing moves); gone, it goes at once
  const [was, setWas] = useState(opening)
  if (opening !== was) {
    setWas(opening)
    if (!was && opening) setOpenings({ [opening]: size })
    if (!opening) setOpenings(NOT_OPEN)
  }

  const latest = useRef(openings)
  useEffect(() => {
    latest.current = openings
  })

  useEffect(() => {
    if (!opening) return
    const from = latest.current
    if (from[opening] === size && Object.keys(from).length === 1) return
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min(1, Math.max(0, now - start) / GAP_SLIDE_MS)
      const eased = 1 - (1 - progress) ** 3
      const next: Openings = {}
      for (const key of new Set([...Object.keys(from), opening])) {
        const was = from[key] ?? 0
        const value = was + ((key === opening ? size : 0) - was) * eased
        if (value > 0.5) next[key] = value
      }
      setOpenings(next)
      if (progress < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [opening, size])

  return gap ? openings : NOT_OPEN
}

const ShiftContext = createContext<Shift | null>(null)

const useShift = () => {
  const shift = useContext(ShiftContext)
  if (!shift) throw new Error('useShift must be used inside a ShiftProvider')
  return shift
}

export function useDragShift(): Shift {
  const gapAt = useSharedValue(-1)
  const ghostY = useSharedValue(0)
  const ghostOn = useSharedValue(0)
  const ghostHeight = useSharedValue(GAP - 6)
  const floatY = useSharedValue(0)
  const floatStart = useSharedValue(0)
  const floatBase = useSharedValue(0)
  const floatLift = useSharedValue(0)
  const cells = useRef(new Map<number, CellBox>())
  return useMemo(
    () => ({ gapAt, ghostY, ghostOn, ghostHeight, floatY, floatStart, floatBase, floatLift, cells }),
    [gapAt, ghostY, ghostOn, ghostHeight, floatY, floatStart, floatBase, floatLift],
  )
}

export function ShiftProvider({ shift, rowGap, children }: { shift: Shift; rowGap: RowGap | null; children: ReactNode }) {
  const openings = useOpenings(rowGap)
  const value = useMemo(() => (rowGap ? { gap: rowGap, openings } : null), [rowGap, openings])
  return (
    <ShiftContext.Provider value={shift}>
      <RowGapContext.Provider value={value}>{children}</RowGapContext.Provider>
    </ShiftContext.Provider>
  )
}

/** Moves down out of the way when the +'s gap opens at or above this position; no layout changes, so nothing jumps */
function useShiftStyle(position: number) {
  const { gapAt } = useShift()
  return useAnimatedStyle(() => {
    const at = gapAt.get()
    return { transform: [{ translateY: withSpring(at >= 0 && position >= at ? GAP : 0, SETTLE) }] }
  }, [position])
}

/** Every cell of the list (rows, section headers and footers): remembers where it is and makes way for the gap */
export function ListCell({
  index,
  style,
  onLayout,
  onFocusCapture,
  children,
}: {
  cellKey: string
  index: number
  item: unknown
  style: StyleProp<ViewStyle> | undefined
  onLayout?: (event: LayoutChangeEvent) => void
  onFocusCapture?: ViewProps['onFocusCapture']
  children: ReactNode
}) {
  const { cells } = useShift()
  const shift = useShiftStyle(index)
  const held = useContext(RowGapContext)
  const carried = held && index >= held.gap.from && index <= held.gap.end
  const above = held?.openings[`top${index}`]
  const under = held?.openings[`bottom${index}`]
  return (
    <Animated.View
      onFocusCapture={onFocusCapture}
      onLayout={(event) => {
        const { y, height } = event.nativeEvent.layout
        cells.current.set(index, { y, height })
        onLayout?.(event)
      }}
      style={[
        style,
        shift,
        carried && styles.carriedCell,
        above ? { marginTop: above } : null,
        under ? { marginBottom: under } : null,
      ]}
    >
      {children}
    </Animated.View>
  )
}

/** What's outside the cells (the list's footer, its empty text): makes way too */
export function Shifted({ position = Number.MAX_SAFE_INTEGER, children }: { position?: number; children: ReactNode }) {
  const shift = useShiftStyle(position)
  return <Animated.View style={shift}>{children}</Animated.View>
}

/** The to-do about to be: a soft blue row in the gap, gliding from slot to slot */
export function DropGhost() {
  const { ghostY, ghostOn, ghostHeight } = useShift()
  const style = useAnimatedStyle(() => ({ height: ghostHeight.get(), opacity: ghostOn.get(), transform: [{ translateY: ghostY.get() }] }))
  return (
    <Animated.View pointerEvents="none" style={[styles.ghost, style]}>
      <View style={styles.ghostCheck} />
    </Animated.View>
  )
}

/** Puts the ghost on a slot: gliding there if it's showing, appearing there if not */
export function moveGhost(shift: Shift, y: number, height = GAP) {
  const target = y + 3
  shift.ghostHeight.set(height - 6)
  shift.ghostY.set(shift.ghostOn.get() > 0.5 ? withSpring(target, SETTLE) : target)
  shift.ghostOn.set(withTiming(1, { duration: 120 }))
}

export function hideGhost(shift: Shift) {
  shift.ghostOn.set(withTiming(0, { duration: 120 }))
}

// ─── Where a to-do can land ───────────────────────────────

/** A place in the list: the to-do would be row `index` of that section; `cell` is the first cell pushed down */
export type DropSlot = { sectionKey: string; index: number; cell: number; y: number }

/**
 * Every place the + can drop, top to bottom, from where the cells are. A
 * section list's cells go header, rows, footer for each section in turn.
 */
export const dropSlots = (
  sections: { key: string; data: unknown[] }[],
  cells: Map<number, CellBox>,
  top: number,
  options: {
    /** a section that may not be there yet, offered at the very top (Today's to-dos in no list) */
    looseKey?: string
    /** where nothing can be dropped (the Logbook's items, what's merely due that day) */
    skip?: string[]
    /** the section for the only slot of an empty list */
    emptyKey: string
  },
): DropSlot[] => {
  if (sections.length === 0) return [{ sectionKey: options.emptyKey, index: 0, cell: 0, y: top }]
  const slots: DropSlot[] = []
  if (options.looseKey && sections[0].key !== options.looseKey) {
    slots.push({ sectionKey: options.looseKey, index: 0, cell: 0, y: top })
  }
  let base = 0
  for (const section of sections) {
    if (!options.skip?.includes(section.key)) {
      for (let index = 0; index <= section.data.length; index++) {
        const cell = base + 1 + index
        const box = cells.get(cell)
        if (box) slots.push({ sectionKey: section.key, index, cell, y: box.y })
      }
    }
    base += section.data.length + 2
  }
  return slots
}

/**
 * The slot nearest a point in the content, judged as the list looks now: rows
 * under the open gap are a gap lower, and the gap itself is measured at its
 * middle. That leaves a dead zone between two slots, so the gap doesn't flicker.
 */
export const nearestSlot = (slots: DropSlot[], y: number, current: DropSlot | null, gap = GAP): DropSlot | null => {
  const at = current ? slots.findIndex((slot) => slot.cell === current.cell && slot.sectionKey === current.sectionKey) : -1
  let best: DropSlot | null = null
  let bestDistance = Infinity
  slots.forEach((slot, index) => {
    const shown = at < 0 || index < at ? slot.y : index === at ? slot.y + gap / 2 : slot.y + gap
    const distance = Math.abs(y - shown)
    if (distance < bestDistance) {
      best = slot
      bestDistance = distance
    }
  })
  return best
}

/** Where a heading (with its to-dos) can go: before any other heading, or after the last */
export const headingSlots = (sections: { key: string; variant?: string; data: unknown[] }[], cells: Map<number, CellBox>): DropSlot[] => {
  const slots: DropSlot[] = []
  let base = 0
  let bottom = 0
  for (const section of sections) {
    if (section.key === 'logged') break
    const box = cells.get(base)
    if (section.variant === 'heading' && box) slots.push({ sectionKey: section.key, index: 0, cell: base, y: box.y })
    const last = cells.get(base + section.data.length + 1)
    if (last) bottom = last.y + last.height
    base += section.data.length + 2
  }
  slots.push({ sectionKey: '', index: 0, cell: base, y: bottom })
  return slots
}

// ─── Holding a row to carry it ────────────────────────────

/** What a held row calls: stable functions, as they reach back from the gesture's thread */
export type RowCarry = {
  lift: (kind: 'task' | 'heading', id: string, y: number) => void
  move: (y: number) => void
  drop: (finished: boolean) => void
}

const NO_CARRY: RowCarry = { lift: () => {}, move: () => {}, drop: () => {} }

// held this long without moving, a row lifts; moving sooner is a swipe or a scroll instead
const HOLD_MS = 350

/** The gesture that lifts a row or heading: wrap it in a GestureDetector */
export function useHoldToCarry(kind: 'task' | 'heading', id: string, carry: RowCarry | undefined) {
  const { floatY } = useShift()
  const { lift, move, drop } = carry ?? NO_CARRY
  return usePanGesture({
    enabled: Boolean(carry),
    activateAfterLongPress: HOLD_MS,
    onActivate: (event) => {
      'worklet'
      scheduleOnRN(lift, kind, id, event.absoluteY)
    },
    onUpdate: (event) => {
      'worklet'
      floatY.set(event.absoluteY)
      scheduleOnRN(move, event.absoluteY)
    },
    onDeactivate: (event) => {
      'worklet'
      scheduleOnRN(drop, !event.canceled)
    },
  })
}

/**
 * The row being carried, over the list. It draws the row itself, so once it has
 * landed in the gap it's the same pixels as the row that replaces it. It's only
 * there as long as the gap is, so the two swap in one commit.
 */
export function CarriedRow({ children }: { children: ReactNode }) {
  const { floatY, floatStart, floatBase, floatLift } = useShift()
  const place = useAnimatedStyle(() => ({
    transform: [{ translateY: floatBase.get() + floatY.get() - floatStart.get() }, { scale: 1 + floatLift.get() * 0.03 }],
  }))
  const card = useAnimatedStyle(() => ({ opacity: floatLift.get() }))
  return (
    <Animated.View pointerEvents="none" style={[styles.float, place]}>
      <Animated.View style={[styles.floatCard, card]} />
      {children}
    </Animated.View>
  )
}

// ─── The button ───────────────────────────────────────────

/**
 * Things' Magic Plus: tap for a new to-do at the end, or drag it to the place
 * in the list where the to-do should be, and let go. It lifts above the finger
 * as it comes away; let go back at the corner and nothing happens.
 */
export function MagicPlus({
  visible,
  onTap,
  onLift,
  onMove,
  onDrop,
}: {
  visible: boolean
  onTap: () => void
  onLift: () => void
  /** where the finger is on screen, and how far it's come from the corner */
  onMove: (y: number, distance: number) => void
  /** let go (or interrupted, when `finished` is false); true if a to-do is being made */
  onDrop: (finished: boolean) => boolean
}) {
  const bottom = useBarBottom()
  const keyboard = useAnimatedKeyboard()
  const lift = useAnimatedStyle(() => ({ bottom: Math.max(bottom, keyboard.height.get() + 10) }))

  const x = useSharedValue(0)
  const y = useSharedValue(0)
  const lifted = useSharedValue(0)
  const pressed = useSharedValue(0)
  const shown = useSharedValue(visible ? 1 : 0)
  // gone into the list as a new to-do; it comes back to the corner when that closes
  const placed = useSharedValue(0)

  useEffect(() => {
    if (visible) {
      x.set(0)
      y.set(0)
      lifted.set(0)
      placed.set(0)
    }
    shown.set(withTiming(visible ? 1 : 0, { duration: visible ? 220 : 130 }))
  }, [visible, x, y, lifted, placed, shown])

  // the gestures run off the JS thread; these reach back to the latest handlers
  const handlers = useRef({ onTap, onLift, onMove, onDrop })
  useEffect(() => {
    handlers.current = { onTap, onLift, onMove, onDrop }
  })
  const [tapped] = useState(() => () => handlers.current.onTap())
  const [came] = useState(() => () => handlers.current.onLift())
  const [moved] = useState(() => (fingerY: number, distance: number) => handlers.current.onMove(fingerY, distance))
  const [released] = useState(() => (finished: boolean) => {
    if (handlers.current.onDrop(finished)) {
      placed.set(withTiming(1, { duration: 160 }))
      return
    }
    x.set(withSpring(0, SETTLE))
    y.set(withSpring(0, SETTLE))
    lifted.set(withSpring(0, SETTLE))
  })

  const pan = usePanGesture({
    minDistance: 10,
    onActivate: (event) => {
      'worklet'
      lifted.set(withSpring(1, SETTLE))
      x.set(event.translationX)
      y.set(event.translationY)
      scheduleOnRN(came)
    },
    onUpdate: (event) => {
      'worklet'
      x.set(event.translationX)
      y.set(event.translationY)
      scheduleOnRN(moved, event.absoluteY - LIFT, Math.hypot(event.translationX, event.translationY))
    },
    onDeactivate: (event) => {
      'worklet'
      scheduleOnRN(released, !event.canceled)
    },
  })

  const tap = useTapGesture({
    maxDistance: 10,
    onBegin: () => {
      'worklet'
      pressed.set(withTiming(1, { duration: 80 }))
    },
    onActivate: () => {
      'worklet'
      scheduleOnRN(tapped)
    },
    onFinalize: () => {
      'worklet'
      pressed.set(withTiming(0, { duration: 140 }))
    },
  })

  const gesture = useCompetingGestures(pan, tap)

  const moving = useAnimatedStyle(() => {
    const gone = 1 - placed.get()
    return {
      opacity: shown.get() * gone,
      transform: [
        { translateX: x.get() },
        { translateY: y.get() - lifted.get() * LIFT },
        { scale: (1 + lifted.get() * 0.08 - pressed.get() * 0.08) * (0.72 + 0.28 * shown.get() * gone) },
      ],
    }
  })

  return (
    <Animated.View pointerEvents={visible ? 'box-none' : 'none'} style={[styles.place, lift]}>
      <GestureDetector gesture={gesture} touchAction="none">
        <Animated.View
          accessibilityHint="Tap for a new to-do at the end of the list, or drag it to where the to-do should go"
          accessibilityLabel="New To-Do"
          accessibilityRole="button"
          accessible
          collapsable={false}
          onAccessibilityTap={onTap}
          style={moving}
        >
          <Glass style={styles.bar}>
            <View style={styles.action}>
              <Icon color={colors.text2} name="plus" size={24} strokeWidth={1.9} />
            </View>
          </Glass>
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 0, right: 0, alignItems: 'flex-end', paddingHorizontal: 16 },
  bar: { justifyContent: 'center', height: BAR_HEIGHT, paddingHorizontal: 8, borderRadius: BAR_HEIGHT / 2, borderCurve: 'continuous' },
  action: { alignItems: 'center', justifyContent: 'center', width: 52, height: 50 },
  ghost: {
    position: 'absolute',
    top: 0,
    left: 10,
    right: 10,
    justifyContent: 'center',
    height: GAP - 6,
    paddingLeft: 12,
    borderRadius: 23,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(61, 139, 253, 0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(61, 139, 253, 0.55)',
  },
  carriedCell: { height: 0, overflow: 'hidden', opacity: 0 },
  float: { position: 'absolute', top: 0, left: 0, right: 0 },
  floatCard: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 10,
    right: 10,
    borderRadius: 25,
    borderCurve: 'continuous',
    backgroundColor: colors.raised,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  ghostCheck: { width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: 'rgba(140, 186, 255, 0.8)' },
})
