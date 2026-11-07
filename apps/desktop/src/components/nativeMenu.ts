/** Something a native menu offers: its text, and what choosing it does */
export type MenuAction = { label: string; run: () => void }

/** A native menu at the pointer, with lines between the groups (empty ones are left out); resolves once it has closed */
export const showNativeMenu = async (groups: MenuAction[][]) => {
  const api = window.electronAPI
  // an older build of the window around it has no menus yet
  if (!api?.showMenu) return
  const shown = groups.filter((group) => group.length > 0)
  const actions = shown.flat()
  const items = shown.flatMap((group, index) => [
    ...(index > 0 ? [{ separator: true as const }] : []),
    ...group.map((action) => ({ id: String(actions.indexOf(action)), label: action.label })),
  ])
  const chosen = await api.showMenu(items)
  if (chosen !== null) actions[Number(chosen)].run()
}
