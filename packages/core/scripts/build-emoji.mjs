// Builds src/emoji-data.json, the emoji both apps pick from, from emojibase-data (MIT).
// The package is 52 MB and only needed here, so it isn't a dependency: unpack it anywhere, then
//   npm pack emojibase-data && tar xzf emojibase-data-*.tgz
//   node packages/core/scripts/build-emoji.mjs ./package
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = process.argv[2]
if (!source) throw new Error('Usage: build-emoji.mjs <unpacked emojibase-data folder>')
const read = (locale) => JSON.parse(readFileSync(join(source, locale, 'data.json'), 'utf8'))

// newer emoji than this show as an empty box on phones that haven't caught up
const NEWEST = 16

const GROUPS = [
  { id: 0, key: 'smileys', label: 'Smileys', icon: '😀' },
  { id: 1, key: 'people', label: 'People', icon: '👋' },
  { id: 3, key: 'nature', label: 'Nature', icon: '🐻' },
  { id: 4, key: 'food', label: 'Food', icon: '🍔' },
  { id: 5, key: 'travel', label: 'Travel', icon: '🚗' },
  { id: 6, key: 'activities', label: 'Activities', icon: '⚽' },
  { id: 7, key: 'objects', label: 'Objects', icon: '💡' },
  { id: 8, key: 'symbols', label: 'Symbols', icon: '🔣' },
  { id: 9, key: 'flags', label: 'Flags', icon: '🏁' },
]

const words = (...texts) =>
  texts
    .join(' ')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

const portuguese = new Map(read('pt').map((item) => [item.hexcode, item]))
const all = read('en').filter((item) => item.version <= NEWEST).sort((a, b) => a.order - b.order)

const groups = GROUPS.map(({ id, ...group }) => ({
  ...group,
  emojis: all
    .filter((item) => item.group === id)
    .map((item) => {
      const pt = portuguese.get(item.hexcode)
      // its names, then a bar, then the other words it's known by
      const names = new Set(words(item.label, pt?.label ?? ''))
      const others = new Set(words(...(item.tags ?? []), ...(pt?.tags ?? [])))
      const search = `${[...names].join(' ')} | ${[...others].filter((word) => !names.has(word)).join(' ')}`
      // the five single tones; those mixing two people's tones are left out
      const tones = (item.skins ?? []).filter((skin) => typeof skin.tone === 'number' && skin.version <= NEWEST).map((skin) => skin.emoji)
      return tones.length === 5 ? [item.emoji, search, tones] : [item.emoji, search]
    }),
}))

const target = join(dirname(fileURLToPath(import.meta.url)), '../src/emoji-data.json')
writeFileSync(target, `${JSON.stringify(groups)}\n`)
console.log(`${groups.reduce((sum, group) => sum + group.emojis.length, 0)} emoji`, groups.map((group) => `${group.key} ${group.emojis.length}`).join(', '))
