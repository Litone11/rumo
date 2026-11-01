import type { View as ListView } from '@rumo/core/types'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect } from 'react'
import { ListPage } from '../../components/ListPage'
import { rememberList } from '../../components/Sheets'
import { useShared } from '../../library'
import { useSession } from '../../session'
import { openList } from '../../navigation'

/** One list, pushed over the lists as in Things */
export default function ListScreen() {
  const { view, fresh } = useLocalSearchParams<{ view: ListView; fresh?: string }>()
  const user = useSession()
  const { library, today } = useShared()

  useEffect(() => rememberList(view), [view])

  return (
    <ListPage
      fresh={fresh === '1'}
      library={library}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      onNavigate={openList}
      today={today}
      uid={user.uid}
      view={view}
    />
  )
}
