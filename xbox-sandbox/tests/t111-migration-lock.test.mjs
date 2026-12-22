// T111-02: offline apply must share createV2Store's cross-process locks and
// hold them from before backup/planning through activation or rollback.
// Every fixture is synthetic, under a fresh OS temp directory.
import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fsp, existsSync } from 'node:fs'
import { tmpdir, hostname } from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { migrateV2 } from '../migrate-v2.js'
import { acquireV2WriteLease, createV2Store, atomicWriteJson } from '../store-v2.js'
import { NOW, TOKEN_A, TOKEN_B } from './helpers.mjs'

const sha = (value) => createHash('sha256').update(value).digest('hex')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const CHILD = fileURLToPath(new URL('./fixtures/t111-migrate-child.mjs', import.meta.url))
const CONFIG_MARKER = 'SYNTH-T111-CONFIG-ONLY-5f70'
const NAMES = ['Synthetic T111 Alpha', 'Synthetic T111 Beta']
const RAW_SECRETS = [TOKEN_A.trim(), TOKEN_B.trim(), CONFIG_MARKER, ...NAMES]

async function makeLegacy(base) {
  await fsp.mkdir(base, { recursive: true })
  const legacy = path.join(base, 'legacy')
  await fsp.mkdir(legacy, { mode: 0o700 })
  const profiles = {
    defaultId: 'syn-t111-profile-a',
    profiles: [
      { profileId: 'syn-t111-profile-a', name: NAMES[0], env: 'test', token: TOKEN_A, id: 'SYN-T111-APP-A', pin: 'SYN-T111-PIN-A' },
      { profileId: 'syn-t111-profile-b', name: NAMES[1], env: 'preview', token: TOKEN_B, id: 'SYN-T111-APP-B', pin: 'SYN-T111-PIN-B' },
    ],
  }
  const sandboxes = [
    { sandboxId: 'SYN-T111-SID-A', status: 'RUNNING', createdAt: NOW, updatedAt: NOW, profileId: 'syn-t111-profile-a' },
    { sandboxId: 'SYN-T111-SID-B', status: 'PAUSED', createdAt: NOW, updatedAt: NOW, profileId: 'syn-t111-profile-b' },
  ]
  const files = {
    'profiles.json': JSON.stringify(profiles, null, 2) + '\n',
    'sandboxes.json': JSON.stringify(sandboxes, null, 2) + '\n',
    'config.json': JSON.stringify({ token: CONFIG_MARKER, synthetic: true }, null, 2) + '\n',
  }
  for (const [name, text] of Object.entries(files)) {
    await fsp.writeFile(path.join(legacy, name), text, { mode: 0o600 })
  }
  const buffers = {}
  for (const name of Object.keys(files)) buffers[name] = await fsp.readFile(path.join(legacy, name))
  return { base, legacy, v2Root: path.join(base, 'v2'), backupRoot: path.join(base, 'backups'), buffers }
}

const removeBase = (base) => fsp.rm(base, { recursive: true, force: true })

function launchChild(spec) {
  const child = spawn(process.execPath, [CHILD, JSON.stringify(spec)], { stdio: ['ignore', 'pipe', 'pipe'] })
  let stdout = ''
  let stderr = ''
  child.stdout.on('data', (chunk) => { stdout += chunk })
  child.stderr.on('data', (chunk) => { stderr += chunk })
  const done = new Promise((resolve, reject) => {
    child.on('error', reject)
    child.on('close', (code, signal) => resolve({ code, signal, stdout, stderr }))
  })
  return { child, done }
}

async function waitForFiles(files, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs
  while (!files.every(existsSync)) {
    if (Date.now() > deadline) throw new Error('child barrier timeout: ' + files.join(','))
    await sleep(2)
  }
}

async function runOneChild(f, tag, { holdMs } = {}) {
  const readyFile = path.join(f.base, `${tag}.ready`)
  const startFile = path.join(f.base, `${tag}.start`)
  const outFile = path.join(f.base, `${tag}.out.json`)
  const launched = launchChild({
    legacyDir: f.legacy, v2Root: f.v2Root, backupRoot: f.backupRoot,
    readyFile, startFile, outFile, holdMs,
  })
  await waitForFiles([readyFile])
  await fsp.writeFile(startFile, 'start\n')
  const proc = await launched.done
  assert.equal(proc.code, 0, `child ${tag} exit: ${proc.stderr}`)
  assert.equal(existsSync(outFile), true, `child ${tag} produced no result: ${proc.stderr}`)
  return JSON.parse(await fsp.readFile(outFile, 'utf8'))
}

async function readActive(f, backupDir) {
  const entries = await fsp.readdir(f.backupRoot)
  assert.deepEqual(entries, [path.basename(backupDir)], 'exactly one migration backup exists')
  assert.deepEqual((await fsp.readdir(backupDir)).sort(),
    ['config.json', 'manifest.json', 'profiles.json', 'report.json', 'sandboxes.json'])
  const manifest = JSON.parse(await fsp.readFile(path.join(backupDir, 'manifest.json'), 'utf8'))
  const report = JSON.parse(await fsp.readFile(path.join(backupDir, 'report.json'), 'utf8'))
  assert.equal(manifest.phase, 'active')
  assert.equal(report.phase, 'active')
  assert.equal(report.ok, true)
  assert.equal(report.applied, true)
  assert.equal(report.backupDir, backupDir)
  assert.equal(manifest.backupDir, backupDir)
  assert.equal(manifest.source.profilesSha256, sha(f.buffers['profiles.json']))
  assert.equal(manifest.source.sandboxesSha256, sha(f.buffers['sandboxes.json']))
  assert.equal(manifest.source.configSha256, sha(f.buffers['config.json']))
  const templatesBytes = await fsp.readFile(path.join(f.v2Root, 'templates.json'))
  const stateBytes = await fsp.readFile(path.join(f.v2Root, 'state.json'))
  assert.equal(manifest.v2.templatesSha256, sha(templatesBytes))
  assert.equal(manifest.v2.stateSha256, sha(stateBytes))
  assert.equal(manifest.legacyPlaceholdersSha256.profiles, sha(await fsp.readFile(path.join(f.legacy, 'profiles.json'))))
  assert.equal(manifest.legacyPlaceholdersSha256.sandboxes, sha(await fsp.readFile(path.join(f.legacy, 'sandboxes.json'))))
  assert.equal(manifest.legacyPlaceholdersSha256.config, sha(await fsp.readFile(path.join(f.legacy, 'config.json'))))
  assert.deepEqual(JSON.parse(await fsp.readFile(path.join(f.legacy, 'profiles.json'), 'utf8')), { profiles: [], defaultId: '' })
  assert.deepEqual(JSON.parse(await fsp.readFile(path.join(f.legacy, 'sandboxes.json'), 'utf8')), [])
  assert.deepEqual(JSON.parse(await fsp.readFile(path.join(f.legacy, 'config.json'), 'utf8')), {})
  for (const name of ['profiles.json', 'sandboxes.json', 'config.json']) {
    assert.equal(Buffer.compare(await fsp.readFile(path.join(backupDir, name)), f.buffers[name]), 0, `${name} backup exact`)
    assert.equal((await fsp.stat(path.join(backupDir, name))).mode & 0o777, 0o600)
  }
  assert.equal((await fsp.stat(backupDir)).mode & 0o777, 0o700)
  assert.equal((await fsp.stat(path.join(backupDir, 'manifest.json'))).mode & 0o777, 0o600)
  assert.equal((await fsp.stat(path.join(backupDir, 'report.json'))).mode & 0o777, 0o600)
  assert.equal((await fsp.stat(f.v2Root)).mode & 0o777, 0o700)
  assert.equal((await fsp.stat(path.join(f.v2Root, 'templates.json'))).mode & 0o777, 0o600)
  assert.equal((await fsp.stat(path.join(f.v2Root, 'state.json'))).mode & 0o777, 0o600)
  assert.deepEqual((await fsp.readdir(f.v2Root)).sort(), ['locks', 'state.json', 'templates.json'])
  assert.deepEqual(await fsp.readdir(path.join(f.v2Root, 'locks')), [], 'both lock dirs released after completion')
  const publicText = JSON.stringify(manifest) + JSON.stringify(report)
  for (const secret of RAW_SECRETS) assert.equal(publicText.includes(secret), false, 'manifest/report leaked ' + secret)
  return { manifest, report }
}

test('T111 lease: same lock dirs/0600 owners, live contention, stale recovery, release then retry succeeds', async () => {
  const base = await fsp.mkdtemp(path.join(tmpdir(), 't111-lease-'))
  const f = await makeLegacy(base)
  try {
    const leaseRoot = f.v2Root
    const release = await acquireV2WriteLease({ rootDir: leaseRoot })
    for (const kind of ['templates', 'state']) {
      const lockDir = path.join(leaseRoot, 'locks', `${kind}.lock`)
      assert.equal((await fsp.stat(lockDir)).mode & 0o777, 0o700)
      const ownerPath = path.join(lockDir, 'owner.json')
      assert.equal((await fsp.stat(ownerPath)).mode & 0o777, 0o600)
      const owner = JSON.parse(await fsp.readFile(ownerPath, 'utf8'))
      assert.equal(owner.pid, process.pid)
      assert.equal(owner.hostname, hostname())
      assert.equal(typeof owner.nonce, 'string')
      assert.equal(owner.nonce.length > 0, true)
    }
    assert.equal((await fsp.stat(leaseRoot)).mode & 0o777, 0o700)
    assert.equal((await fsp.stat(path.join(leaseRoot, 'locks'))).mode & 0o777, 0o700)

    // This test process owns the live lock; the actual migration runs in a
    // second Node process and must fail fast with zero backup/state writes.
    const busy = await runOneChild(f, 'lock-busy')
    assert.equal(busy.ok, false)
    assert.equal(busy.code, 'STORE_BUSY')
    assert.notEqual(busy.code, 'ENOENT')
    assert.notEqual(busy.code, 'V2_VERIFY_FAILED')
    assert.equal(existsSync(f.backupRoot), false, 'loser must not create backup root')
    assert.deepEqual((await fsp.readdir(f.v2Root)).sort(), ['locks'])
    assert.deepEqual(await fsp.readdir(path.join(f.v2Root, 'locks')), ['state.lock', 'templates.lock'].sort())
    for (const name of ['profiles.json', 'sandboxes.json', 'config.json']) {
      assert.equal(Buffer.compare(await fsp.readFile(path.join(f.legacy, name)), f.buffers[name]), 0, 'loser left source unchanged: ' + name)
    }
    await release()
    await release() // idempotent
    assert.equal(existsSync(path.join(leaseRoot, 'locks', 'templates.lock')), false)
    assert.equal(existsSync(path.join(leaseRoot, 'locks', 'state.lock')), false)
    // The busy child only added the existing lock namespace, which is now
    // empty; no backup/v2 state was created by the losing process.
    await fsp.rm(leaseRoot, { recursive: true, force: true })
  } finally { await removeBase(base) }

  const base2 = await fsp.mkdtemp(path.join(tmpdir(), 't111-lock-retry-'))
  const f2 = await makeLegacy(base2)
  try {
    const held = await acquireV2WriteLease({ rootDir: f2.v2Root })
    const blocked = await runOneChild(f2, 'retry-busy')
    assert.equal(blocked.ok, false)
    assert.equal(blocked.code, 'STORE_BUSY')
    assert.equal(existsSync(f2.backupRoot), false)
    assert.equal(existsSync(path.join(f2.v2Root, 'templates.json')), false)
    assert.equal(existsSync(path.join(f2.v2Root, 'state.json')), false)
    await held()
    const retry = await migrateV2({
      legacyDir: f2.legacy, v2Root: f2.v2Root, backupRoot: f2.backupRoot,
      apply: true, now: () => NOW,
    })
    assert.equal(retry.ok, true)
    const { manifest } = await readActive(f2, retry.report.backupDir)
    assert.deepEqual(retry.manifest, manifest)
    assert.equal(retry.report.phase, 'active')
  } finally { await removeBase(base2) }

  const base3 = await fsp.mkdtemp(path.join(tmpdir(), 't111-lock-stale-'))
  try {
    const dead = spawnSync(process.execPath, ['-e', ''])
    assert.equal(dead.status, 0)
    assert.throws(() => process.kill(dead.pid, 0), (e) => e.code === 'ESRCH')
    const root = path.join(base3, 'v2-stale')
    for (const kind of ['templates', 'state']) {
      const lockDir = path.join(root, 'locks', `${kind}.lock`)
      await fsp.mkdir(lockDir, { recursive: true, mode: 0o700 })
      await fsp.writeFile(path.join(lockDir, 'owner.json'), JSON.stringify({
        pid: dead.pid, hostname: hostname(), nonce: `synthetic-stale-${kind}`, at: '2000-01-01T00:00:00.000Z',
      }), { mode: 0o600 })
    }
    const release = await acquireV2WriteLease({ rootDir: root, timeoutMs: 100 })
    for (const kind of ['templates', 'state']) {
      const owner = JSON.parse(await fsp.readFile(path.join(root, 'locks', `${kind}.lock`, 'owner.json'), 'utf8'))
      assert.equal(owner.pid, process.pid)
      assert.notEqual(owner.nonce, `synthetic-stale-${kind}`)
    }
    await release()
    assert.deepEqual(await fsp.readdir(path.join(root, 'locks')), [])
  } finally { await removeBase(base3) }
})

test('T111 lease: store mutation and a second migration both get STORE_BUSY while first migration is paused', async () => {
  const base = await fsp.mkdtemp(path.join(tmpdir(), 't111-lock-shared-'))
  const f = await makeLegacy(base)
  let resume
  let migrating
  try {
    let pausedResolve
    const paused = new Promise((resolve) => { pausedResolve = resolve })
    const gate = new Promise((resolve) => { resume = resolve })
    let intercepted = false
    migrating = migrateV2({
      legacyDir: f.legacy, v2Root: f.v2Root, backupRoot: f.backupRoot,
      apply: true, now: () => NOW,
      writeJson: async (file, data) => {
        if (!intercepted && path.basename(file) === 'report.json' && data?.phase === 'v2-verified') {
          intercepted = true
          pausedResolve()
          await gate
        }
        return atomicWriteJson(file, data)
      },
    })
    await paused
    assert.equal(intercepted, true)
    const store = createV2Store({ rootDir: f.v2Root, now: () => NOW, lockTimeoutMs: 0, lockRetryMs: 1 })
    await assert.rejects(
      () => store.mutateTemplates((doc) => { doc.revision += 1; return { changed: true, value: doc } }),
      (e) => e.code === 'STORE_BUSY' && e.status === 503,
    )
    await assert.rejects(
      () => store.mutateState((doc) => { doc.revision += 1; return { changed: true, value: doc } }),
      (e) => e.code === 'STORE_BUSY' && e.status === 503,
    )
    await assert.rejects(
      () => migrateV2({ legacyDir: f.legacy, v2Root: f.v2Root, backupRoot: f.backupRoot, apply: true, now: () => NOW }),
      (e) => e.code === 'STORE_BUSY' && e.status === 503,
    )
    // Both store kinds failed without changing either file while the first
    // migration still owns the lease at its v2-verified pause point.
    assert.equal((await store.readTemplates()).revision, 1)
    assert.equal((await store.readState()).revision, 1)
    resume()
    const result = await migrating
    assert.equal(result.ok, true)
    assert.equal(result.report.phase, 'active')
    const { manifest } = await readActive(f, result.report.backupDir)
    assert.deepEqual(result.manifest, manifest)
  } finally {
    if (resume) resume()
    if (migrating) await migrating.catch(() => {})
    await removeBase(base)
  }
})

test('T111 dual Node migration: 30 barrier rounds, exactly one active winner, one STORE_BUSY loser, zero residual', { timeout: 180000 }, async () => {
  const work = await fsp.mkdtemp(path.join(tmpdir(), 't111-race-'))
  const summaries = []
  try {
    for (let round = 1; round <= 30; round++) {
      const base = path.join(work, `round-${String(round).padStart(2, '0')}`)
      const f = await makeLegacy(base)
      const jobs = ['a', 'b'].map((role) => {
        const readyFile = path.join(base, `${role}.ready`)
        const startFile = path.join(base, `${role}.start`)
        const outFile = path.join(base, `${role}.out.json`)
        const launched = launchChild({
          legacyDir: f.legacy, v2Root: f.v2Root, backupRoot: f.backupRoot,
          readyFile, startFile, outFile, holdMs: 200,
        })
        return { role, readyFile, startFile, outFile, ...launched }
      })
      await waitForFiles(jobs.map((job) => job.readyFile))
      await fsp.writeFile(jobs[0].startFile, 'start\n')
      await fsp.writeFile(jobs[1].startFile, 'start\n')
      const procs = await Promise.all(jobs.map((job) => job.done))
      for (let i = 0; i < 2; i++) {
        assert.equal(procs[i].code, 0, `round ${round} ${jobs[i].role}: ${procs[i].stderr}`)
        assert.equal(existsSync(jobs[i].outFile), true, `round ${round} ${jobs[i].role} no output`)
      }
      const outs = await Promise.all(jobs.map(async (job) => JSON.parse(await fsp.readFile(job.outFile, 'utf8'))))
      assert.equal(outs.some((o) => o.code === 'ENOENT'), false, `round ${round}: ${JSON.stringify(outs)}`)
      assert.equal(outs.some((o) => o.code === 'V2_VERIFY_FAILED'), false, `round ${round}: ${JSON.stringify(outs)}`)
      const winners = outs.filter((o) => o.ok === true)
      const busy = outs.filter((o) => o.ok === false && o.code === 'STORE_BUSY')
      assert.equal(winners.length, 1, `round ${round} winners: ${JSON.stringify(outs)}`)
      assert.equal(busy.length, 1, `round ${round} busy: ${JSON.stringify(outs)}`)
      assert.equal(winners[0].phase, 'active')
      assert.equal(winners[0].applied, true)
      const { manifest, report } = await readActive(f, winners[0].backupDir)
      assert.deepEqual(winners[0].manifest, manifest)
      assert.equal(report.migrationId, manifest.migrationId)
      assert.deepEqual((await fsp.readdir(base)).sort(),
        ['a.out.json', 'a.ready', 'a.start', 'b.out.json', 'b.ready', 'b.start', 'backups', 'legacy', 'v2'],
        'winner/loser leave no temp or unexpected files')
      summaries.push({
        round,
        winnerPid: winners[0].pid,
        loserPid: busy[0].pid,
        loserCode: busy[0].code,
        manifestPhase: manifest.phase,
        backup: path.basename(winners[0].backupDir),
      })
      await removeBase(base)
    }
    assert.equal(summaries.length, 30)
    if (process.env.T111_EVIDENCE) {
      await fsp.mkdir(path.dirname(process.env.T111_EVIDENCE), { recursive: true })
      await fsp.writeFile(process.env.T111_EVIDENCE, JSON.stringify({ rounds: summaries }, null, 2) + '\n')
    }
  } finally { await fsp.rm(work, { recursive: true, force: true }) }
})
