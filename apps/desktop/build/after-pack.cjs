// Ad-hoc signs the packaged app (no Apple certificate needed). Without any
// signature, Apple Silicon Macs call a downloaded app "damaged" and won't open
// it at all; ad-hoc signed, it gets the usual "unidentified developer" prompt,
// which Privacy & Security lets the user allow once.
const { execFileSync } = require('node:child_process')
const path = require('node:path')

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return
  // a universal build packs each architecture first and merges them; only the merged app is shipped
  if (context.appOutDir.endsWith('-temp')) return

  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`)
  // Finder and iCloud Drive (this project lives in Documents) leave extended attributes codesign refuses
  execFileSync('xattr', ['-cr', app])
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' })
}
