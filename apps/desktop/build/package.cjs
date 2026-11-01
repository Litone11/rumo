// Packages the Mac app outside the project, then copies the .dmg and .zip into release/.
// The project lives in Documents, which iCloud Drive syncs: it keeps tagging any .app
// folder made there with Finder info, and a signed app carrying that is "damaged" on
// another Mac. Single files like the .dmg are left alone, so only those come back.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const staging = path.join(os.tmpdir(), 'rumo-release')
const release = path.join(__dirname, '..', 'release')

fs.rmSync(staging, { recursive: true, force: true })
execFileSync('npx', ['electron-builder', '--mac', `--config.directories.output=${staging}`], {
  cwd: path.join(__dirname, '..'),
  stdio: 'inherit',
})

fs.mkdirSync(release, { recursive: true })
for (const file of fs.readdirSync(staging)) {
  if (!/\.(dmg|zip)$/.test(file)) continue
  fs.copyFileSync(path.join(staging, file), path.join(release, file))
  console.log(`  • ready  ${path.relative(process.cwd(), path.join(release, file))}`)
}
