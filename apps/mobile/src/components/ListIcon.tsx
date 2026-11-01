import { Text } from './Text'
import { StyleSheet, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'

/** Things-style project icon: a ring that fills in as tasks get done */
export function ProgressRing({ color, value, size = 16 }: { color: string; value: number; size?: number }) {
  const radius = 6
  const circumference = 2 * Math.PI * radius
  return (
    <Svg height={size} viewBox="0 0 16 16" width={size}>
      <Circle cx={8} cy={8} fill="none" r={7} stroke={color} strokeWidth={1.5} />
      {value > 0 && (
        <Circle
          cx={8}
          cy={8}
          fill="none"
          r={radius / 2}
          stroke={color}
          strokeDasharray={`${(circumference / 2) * value} ${circumference}`}
          strokeWidth={radius}
          transform="rotate(-90 8 8)"
        />
      )}
    </Svg>
  )
}

/** A list's badge, as on the Mac: its emoji, else a project's progress ring or an area's box */
export function ListIcon({
  kind,
  color,
  emoji,
  progress = 0,
  size = 20,
}: {
  kind: 'area' | 'project'
  color: string
  emoji?: string
  progress?: number
  size?: number
}) {
  return (
    <View style={[styles.box, { width: size, height: size }]}>
      {emoji ? (
        <Text style={{ fontSize: size * 0.8, lineHeight: size }}>{emoji}</Text>
      ) : kind === 'project' ? (
        <ProgressRing color={color} size={size * 0.8} value={progress} />
      ) : (
        <Svg
          fill="none"
          height={size}
          stroke={color}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.8}
          viewBox="0 0 24 24"
          width={size}
        >
          <Path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z" />
          <Path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
        </Svg>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
})
