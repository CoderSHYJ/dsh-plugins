// T111 dual-process migration probe. Uses only the synthetic fixture paths in
// its JSON argument; waits on a file barrier so both processes race from the
// same point. Optional holdMs only slows the winner AFTER both locks are held
// (via its randomId callback) to make the contention window deterministic.
import { writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { migrateV2 } from '../../migrate-v2.js'

const spec = JSON.parse(process.argv[2])
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const sleeper = new Int32Array(new SharedArrayBuffer(4))

try {
  await writeFile(spec.readyFile, `${process.pid}\n`)
  while (!existsSync(spec.startFile)) await delay(1)
  let held = false
  const randomId = () => {
    if (spec.holdMs && !held &&
        existsSync(path.join(spec.v2Root, 'locks', 'templates.lock')) &&
        existsSync(path.join(spec.v2Root, 'locks', 'state.lock'))) {
      held = true
      Atomics.wait(sleeper, 0, 0, spec.holdMs)
    }
    return randomUUID()
  }
  const result = await migrateV2({
    legacyDir: spec.legacyDir, v2Root: spec.v2Root, backupRoot: spec.backupRoot,
    apply: true, randomId,
  })
  const out = result.ok
    ? { pid: process.pid, ok: true, phase: result.report.phase, applied: result.report.applied, backupDir: result.report.backupDir, manifest: result.manifest }
    : { pid: process.pid, ok: false, code: result.report.blocking?.[0]?.code, phase: result.report.phase, applied: result.report.applied }
  await writeFile(spec.outFile, JSON.stringify(out))
} catch (e) {
  await writeFile(spec.outFile, JSON.stringify({
    pid: process.pid, ok: false, code: e?.code || 'UNEXPECTED_ERROR', message: e?.message || String(e),
    rollback: e?.rollback, backupDir: e?.backupDir,
  }))
}
