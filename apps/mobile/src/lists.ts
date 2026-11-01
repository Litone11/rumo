import * as db from '@rumo/core/db'
import { areaColor, nextColor } from '@rumo/core/lists'
import type { Library } from './library'
import { openList } from './navigation'

/** Makes a project or an area, in the next colour no list uses, and opens it with its name ready to type */
export const createList = (uid: string, library: Library, kind: 'project' | 'area', areaId?: string) => {
  const color = nextColor([...library.projects.map((item) => item.color), ...library.areas.map(areaColor)])
  if (kind === 'area') return openList(`area:${db.addArea(uid, { title: 'New Area', color })}`, { fresh: true })
  openList(`project:${db.addProject(uid, { title: 'New Project', color, areaId })}`, { fresh: true })
}
