import { areaColor } from '@rumo/core/lists'
import { progressOf } from '@rumo/core/tasks'
import type { Project, View as ListView } from '@rumo/core/types'
import { signOut } from 'firebase/auth'
import { useState, type ReactNode } from 'react'
import { Alert, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { firebase } from '../firebase'
import type { Library } from '../library'
import { useSession } from '../session'
import { colors, radius, tint } from '../theme'
import { BuiltInIcon, type BuiltIn } from './BuiltInIcon'
import { Glass } from './Glass'
import { Icon } from './Icons'
import { ListIcon, ProgressRing } from './ListIcon'
import { Text } from './Text'

// Grouped as in Things: Inbox on its own, the day-to-day lists, then the archive
const BUILT_IN_GROUPS: { view: BuiltIn; label: string }[][] = [
  [{ view: 'inbox', label: 'Inbox' }],
  [
    { view: 'today', label: 'Today' },
    { view: 'upcoming', label: 'Upcoming' },
    { view: 'calendar', label: 'Calendar' },
    { view: 'anytime', label: 'Anytime' },
    { view: 'someday', label: 'Someday' },
  ],
  [
    { view: 'logbook', label: 'Logbook' },
    { view: 'trash', label: 'Trash' },
  ],
]

/** Sign out, after asking: the tasks stay in the account */
const confirmSignOut = (email: string) => {
  const leave = () => firebase && signOut(firebase.auth)
  if (Platform.OS === 'web') {
    if (window.confirm(`Sign out of ${email}?`)) leave()
    return
  }
  Alert.alert('Sign out?', email, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign out', style: 'destructive', onPress: leave },
  ])
}

/** Things' home on iPhone: Quick Find, then every list; a tap pushes the list over it */
export function SidebarPage({
  library,
  counts,
  onNavigate,
  onSearch,
  onNewList,
}: {
  library: Library
  counts: Partial<Record<ListView, number>>
  onNavigate: (view: ListView) => void
  /** opens Quick Find */
  onSearch: () => void
  /** asks whether it's a project or an area */
  onNewList: () => void
}) {
  const user = useSession()
  const insets = useSafeAreaInsets()
  const { areas, projects, areaById, tasks } = library
  const looseProjects = projects.filter((project) => !project.areaId || !areaById.has(project.areaId))
  // areas can be folded to hide their projects, for as long as the app is open
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  const toggleArea = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const item = (
    target: ListView,
    icon: ReactNode,
    label: string,
    options: {
      nested?: boolean
      count?: number
      area?: boolean
      color?: string
      trailing?: ReactNode
      /** a button of its own beside the row, e.g. an area's fold */
      after?: ReactNode
    } = {},
  ) => {
    const row = (
      <Pressable
        key={target}
        onPress={() => onNavigate(target)}
        role="button"
        style={({ pressed }) => [
          styles.item,
          options.nested && styles.nested,
          pressed && styles.pressed,
        ]}
      >
        <View style={options.nested ? styles.iconSmall : styles.icon}>{icon}</View>
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            options.color ? { color: options.color } : null,
            options.area && styles.labelArea,
          ]}
        >
          {label}
        </Text>
        {options.trailing}
        {options.count ? <Text style={styles.count}>{options.count}</Text> : null}
      </Pressable>
    )
    return options.after ? (
      <View key={target} style={styles.itemRow}>
        <View style={styles.itemMain}>{row}</View>
        {options.after}
      </View>
    ) : (
      row
    )
  }

  const projectItem = (project: Project, nested: boolean) => {
    const progress = progressOf(tasks, project.id)
    return item(
      `project:${project.id}`,
      <ListIcon color={tint(project.color)} emoji={project.emoji} kind="project" progress={progress} size={nested ? 18 : 22} />,
      project.title,
      {
        nested,
        color: tint(project.color),
        // with an emoji for its icon, the progress ring moves to the end
        trailing: project.emoji ? <ProgressRing color={tint(project.color)} size={13} value={progress} /> : undefined,
      },
    )
  }

  return (
    <View style={[styles.screen, { paddingTop: Math.max(insets.top, 12) + 4 }]}>
      <View style={styles.bar}>
        <Pressable
          accessibilityLabel="Quick Find"
          onPress={onSearch}
          role="button"
          style={({ pressed }) => [styles.findPlace, pressed && styles.pressedScale]}
        >
          <Glass interactive style={styles.find}>
            <Icon color={colors.muted} name="search" size={19} />
            <Text style={styles.findText}>Quick Find</Text>
          </Glass>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {BUILT_IN_GROUPS.map((group) => (
          <View key={group[0].view} style={styles.group}>
            {group.map((entry) => item(entry.view, <BuiltInIcon list={entry.view} size={22} />, entry.label, { count: counts[entry.view] }))}
          </View>
        ))}

        {looseProjects.length > 0 && <View style={styles.group}>{looseProjects.map((project) => projectItem(project, false))}</View>}

        {areas.map((area) => {
          const areaProjects = projects.filter((project) => project.areaId === area.id)
          const folded = collapsed.has(area.id)
          const color = tint(areaColor(area))
          return (
            <View key={area.id} style={styles.group}>
              {item(`area:${area.id}`, <ListIcon color={color} emoji={area.emoji} kind="area" size={22} />, area.title, {
                area: true,
                color,
                count: folded ? areaProjects.length : undefined,
                after:
                  areaProjects.length > 0 ? (
                    <Pressable
                      accessibilityLabel={folded ? `Show ${area.title}'s projects` : `Hide ${area.title}'s projects`}
                      aria-expanded={!folded}
                      hitSlop={10}
                      onPress={() => toggleArea(area.id)}
                      role="button"
                      style={styles.fold}
                    >
                      <Icon color={colors.faint} name={folded ? 'chevron-right' : 'chevron-down'} size={12} strokeWidth={2.4} />
                    </Pressable>
                  ) : undefined,
              })}
              {!folded && areaProjects.map((project) => projectItem(project, true))}
            </View>
          )
        })}

      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pressable onPress={onNewList} role="button" style={({ pressed }) => [styles.newList, pressed && styles.pressed]}>
          <Icon color={colors.text2} name="plus" size={18} />
          <Text style={styles.newListText}>New List</Text>
        </Pressable>
        <Pressable
          accessibilityLabel={`Account: ${user.email ?? ''}. Sign out`}
          onPress={() => confirmSignOut(user.email ?? '')}
          role="button"
          style={({ pressed }) => [styles.round, styles.account, pressed && styles.pressed]}
        >
          <Icon color={colors.muted} name="account" size={21} strokeWidth={1.8} />
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  bar: { flexDirection: 'row', alignItems: 'center', height: 64, paddingHorizontal: 16 },
  findPlace: { flex: 1 },
  find: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 23,
  },
  pressedScale: { transform: [{ scale: 0.98 }] },
  findText: { color: colors.muted, fontSize: 18 },
  round: { alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 22 },
  content: { paddingHorizontal: 10, paddingTop: 8, paddingBottom: 24 },
  group: { marginBottom: 18 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: radius.md,
  },
  nested: { paddingLeft: 40 },
  current: { backgroundColor: colors.selected },
  pressed: { opacity: 0.6 },
  icon: { width: 22, alignItems: 'center' },
  iconSmall: { width: 18, alignItems: 'center' },
  label: { flex: 1, color: colors.text, fontSize: 18 },
  labelArea: { fontWeight: '600' },
  count: { color: colors.muted, fontSize: 17 },
  itemRow: { flexDirection: 'row', alignItems: 'center' },
  itemMain: { flex: 1 },
  fold: { alignItems: 'center', justifyContent: 'center', width: 44, height: 44 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8 },
  newList: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 12, borderRadius: radius.md },
  newListText: { color: colors.text2, fontSize: 16 },
  account: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'transparent' },
})
