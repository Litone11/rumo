import type { View as ListView } from '@rumo/core/types'
import { useLocalSearchParams } from 'expo-router'
import { ListPager } from '../../components/ListPager'

/** One list, pushed over the lists as in Things: its to-dos, and its notes beside them */
export default function ListScreen() {
  const { view, fresh } = useLocalSearchParams<{ view: ListView; fresh?: string }>()
  return <ListPager fresh={fresh === '1'} view={view} />
}
