import type { View as ListView } from '@rumo/core/types'
import { router } from 'expo-router'

/** Pushes a list over the current screen, as Things does; a new list opens with its name ready to type */
export const openList = (view: ListView, options: { fresh?: boolean } = {}) =>
  router.push({ pathname: '/list/[view]', params: options.fresh ? { view, fresh: '1' } : { view } })

/** Pushes a note over its list's notes */
export const openNote = (id: string) => router.push({ pathname: '/note/[id]', params: { id } })
