// T107 migration: real temporary files only. Synthetic legacy profiles and
// config.json are never read from ~/.dsh or any user directory.
import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fsp, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { migrateV2, writeSafeReport } from '../migrate-v2.js'
import { createV2Store, emptyTemplatesDoc, emptyStateDoc, initializeV2Store } from '../store-v2.js'
import { NOW, TOKEN_A, TOKEN_B, TOKEN_C } from './helpers.mjs'

const sha256 = (b) => createHash('sha256').update(b).digest('hex')
const LEGACY_CONFIG_TOKEN = 'SYNTH-T107-ONLY-LEGACY-config-TOKEN-44c1'
const SENSITIVE = [
  TOKEN_A, TOKEN_B, TOKEN_C, LEGACY_CONFIG_TOKEN,
  'SYNTHETIC ALPHA NAME', 'SYNTHETIC BETA NAME', 'SYNTHETIC GAMMA NAME', 'SYNTHETIC DELTA NAME',
  'SYN-LEGACY-PIN-ALPHA', 'SYN-LEGACY-PIN-BETA', 'SYN-LEGACY-APP-ALPHA', 'SYN-LEGACY-APP-BETA',
  'LEGACY-SID-ALPHA', 'LEGACY-SID-BETA', 'LEGACY-SID-DELTA',
]
const assertSafe = (value, label) => {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  for (const secret of SENSITIVE) assert.equal(text.includes(secret), false, label + ' leaked ' + secret)
}

async function makeLegacy() {
  const base = await fsp.mkdtemp(path.join(tmpdir(), 't107-migrate-test-'))
  const legacy = path.join(base, 'legacy')
  await fsp.mkdir(legacy)
  const profilesDoc = {
    defaultId: 'profile-alpha',
    profiles: [
      { profileId: 'profile-alpha', name: 'SYNTHETIC ALPHA NAME', env: 'test', token: TOKEN_A, id: 'SYN-LEGACY-APP-ALPHA', pin: 'SYN-LEGACY-PIN-ALPHA' },
      { profileId: 'profile-beta', name: 'SYNTHETIC BETA NAME', env: 'preview', token: TOKEN_B, id: 'SYN-LEGACY-APP-BETA', pin: 'SYN-LEGACY-PIN-BETA' },
      { profileId: 'profile-gamma', name: 'SYNTHETIC GAMMA NAME', env: 'production', token: TOKEN_C, id: 'APP-GAMMA', pin: 'PIN-GAMMA' },
      { profileId: 'profile-delta', name: 'SYNTHETIC DELTA NAME', env: 'test', token: '   ', id: 'APP-DELTA', pin: 'PIN-DELTA' },
    ],
  }
  const sandboxes = [
    { sandboxId: 'LEGACY-SID-ALPHA', status: 'RUNNING', createdAt: NOW, updatedAt: NOW, profileId: 'profile-alpha' },
    { sandboxId: 'LEGACY-SID-BETA', status: 'PAUSED', createdAt: NOW, updatedAt: NOW, profileId: 'SYN-LEGACY-APP-BETA' },
    { sandboxId: 'LEGACY-SID-UNBOUND', status: 'RUNNING', createdAt: NOW, updatedAt: NOW, profileId: '' },
    { sandboxId: 'LEGACY-SID-DELETED', status: 'RUNNING', createdAt: NOW, updatedAt: NOW, profileId: 'profile-alpha', profileLostReason: 'deleted' },
    { sandboxId: 'LEGACY-SID-AMBIGUOUS', status: 'RUNNING', createdAt: NOW, updatedAt: NOW, profileId: 'SYN-LEGACY-APP-BETA', profileLostReason: 'ambiguous' },
    { sandboxId: 'LEGACY-SID-INVALID', status: 'RUNNING', createdAt: NOW, updatedAt: NOW, profileId: 'not-any-template' },
    { sandboxId: 'LEGACY-SID-DELTA', status: 'PAUSED', createdAt: NOW, updatedAt: NOW, profileId: 'profile-delta' },
    { sandboxId: 'LEGACY-SID-UNBOUND-2', status: 'PENDING', createdAt: NOW, updatedAt: NOW, profileId: '' },
  ]
  const configText = JSON.stringify({ token: LEGACY_CONFIG_TOKEN, legacy: 'raw bytes must survive backup' }, null, 2) + '  \n'
  const files = {
    'profiles.json': JSON.stringify(profilesDoc, null, 2) + '\n',
    'sandboxes.json': JSON.stringify(sandboxes, null, 2) + '\n',
    'config.json': configText,
  }
  for (const [name, text] of Object.entries(files)) {
    await fsp.writeFile(path.join(legacy, name), text, { mode: 0o600 })
  }
  const buffers = {}
  for (const name of Object.keys(files)) buffers[name] = await fsp.readFile(path.join(legacy, name))
  return { base, legacy, v2Root: path.join(base, 'v2'), backupRoot: path.join(base, 'backups'), profilesDoc, sandboxes, buffers }
}

const remove = (dir) => fsp.rm(dir, { recursive: true, force: true })

test('T107 migration dry-run is read-only and leaks no names, tokens, PINs, template/app IDs or config bytes', async () => {
  const f = await makeLegacy()
  try {
    const result = await migrateV2({ legacyDir: f.legacy, v2Root: f.v2Root, backupRoot: f.backupRoot, now: () => NOW })
    assert.equal(result.ok, true)
    assert.equal(result.report.mode, 'dry-run')
    assert.equal(result.report.phase, undefined)
    assert.equal(result.report.applied, undefined)
    assert.equal(result.report.source.configPresent, true)
    assert.equal(result.report.source.configSha256, sha256(f.buffers['config.json']))
    assert.equal(result.report.source.profilesSha256, sha256(f.buffers['profiles.json']))
    assert.deepEqual(result.report.counts, {
      profiles: 4, sandboxes: 8, templates: 4, snapshots: 3, needsConfig: 5,
      tokenMissing: 1, ambiguous: 1, deleted: 1, invalid: 1, unbound: 2,
      viaProfileId: 2, viaLegacyAppId: 1,
    })
    assert.deepEqual(result.report.sourceBreakdown, [1, 1, 0, 1])
    assert.deepEqual(result.report.blocking, [])
    assert.deepEqual(result.report.warnings.map((w) => w.code).sort(), ['SNAPSHOT_NEEDS_CONFIG', 'SNAPSHOT_NEEDS_CONFIG', 'SNAPSHOT_NEEDS_CONFIG', 'SNAPSHOT_NEEDS_CONFIG', 'SNAPSHOT_NEEDS_CONFIG', 'SNAPSHOT_TOKEN_MISSING'])
    assertSafe(result.report, 'dry-run report')
    assert.equal(existsSync(f.v2Root), false)
    assert.equal(existsSync(f.backupRoot), false)
    for (const [name, before] of Object.entries(f.buffers)) {
      assert.equal(Buffer.compare(await fsp.readFile(path.join(f.legacy, name)), before), 0, name + ' unchanged')
    }
    assert.equal(result.plan.templatesDoc.templates[0].token, TOKEN_A)
    assert.equal(result.plan.templatesDoc.templates[0].name, 'SYNTHETIC ALPHA NAME')
    const outReport = path.join(f.base, 'safe-dry-report.json')
    await writeSafeReport(outReport, result.report)
    assertSafe(await fsp.readFile(outReport, 'utf8'), 'written dry-run report')
  } finally { await remove(f.base) }
})

test('T107 migration apply copies exact raw snapshots, creates only v2 + private backups, and writes safe reports', async () => {
  const f = await makeLegacy()
  try {
    const result = await migrateV2({ legacyDir: f.legacy, v2Root: f.v2Root, backupRoot: f.backupRoot, apply: true, now: () => NOW })
    assert.equal(result.ok, true)
    assert.equal(result.report.mode, 'apply')
    assert.equal(result.report.applied, true)
    assert.equal(result.report.verified, true)
    assert.equal(result.report.phase, 'active')
    assert.equal(result.report.ok, true)
    const backupDir = result.report.backupDir
    assert.equal(path.dirname(backupDir), f.backupRoot)
    assert.equal((await fsp.stat(backupDir)).mode & 0o777, 0o700)
    const manifest = JSON.parse(await fsp.readFile(path.join(backupDir, 'manifest.json'), 'utf8'))
    const savedReport = JSON.parse(await fsp.readFile(path.join(backupDir, 'report.json'), 'utf8'))
    assert.equal(manifest.phase, 'active')
    assert.equal(manifest.migrationId, result.report.migrationId)
    assert.equal(manifest.source.configSha256, sha256(f.buffers['config.json']))
    assert.equal(savedReport.applied, true)
    assert.equal(savedReport.phase, 'active')
    assertSafe(result.report, 'apply result report')
    assertSafe(manifest, 'manifest')
    assertSafe(savedReport, 'saved report')
    for (const name of ['profiles.json', 'sandboxes.json', 'config.json']) {
      const copy = path.join(backupDir, name)
      assert.equal(Buffer.compare(await fsp.readFile(copy), f.buffers[name]), 0, name + ' backup exact bytes')
      assert.equal((await fsp.stat(copy)).mode & 0o777, 0o600)
    }
    assert.deepEqual(manifest.backedUpFiles, ['profiles.json', 'sandboxes.json', 'config.json'])
    assert.deepEqual(JSON.parse(await fsp.readFile(path.join(f.legacy, 'profiles.json'), 'utf8')), { profiles: [], defaultId: '' })
    assert.deepEqual(JSON.parse(await fsp.readFile(path.join(f.legacy, 'sandboxes.json'), 'utf8')), [])
    assert.deepEqual(JSON.parse(await fsp.readFile(path.join(f.legacy, 'config.json'), 'utf8')), {})
    for (const name of ['profiles', 'sandboxes', 'config']) {
      const actual = await fsp.readFile(path.join(f.legacy, name + '.json'))
      assert.equal(sha256(actual), manifest.legacyPlaceholdersSha256[name])
    }
    assert.equal((await fsp.stat(f.v2Root)).mode & 0o777, 0o700)
    for (const name of ['templates.json', 'state.json']) assert.equal((await fsp.stat(path.join(f.v2Root, name))).mode & 0o777, 0o600)

    const store = createV2Store({ rootDir: f.v2Root, now: () => NOW })
    const templateDoc = await store.readTemplates()
    const stateDoc = await store.readState()
    assert.equal(templateDoc.schemaVersion, 2)
    assert.equal(templateDoc.revision, 1)
    assert.equal(templateDoc.defaultTemplateId, 'profile-alpha')
    assert.deepEqual(templateDoc.templates.map((x) => [x.templateId, x.name, x.env, x.token, x.id, x.pin, x.revision]), [
      ['profile-alpha', 'SYNTHETIC ALPHA NAME', 'test', TOKEN_A, 'SYN-LEGACY-APP-ALPHA', 'SYN-LEGACY-PIN-ALPHA', 1],
      ['profile-beta', 'SYNTHETIC BETA NAME', 'preview', TOKEN_B, 'SYN-LEGACY-APP-BETA', 'SYN-LEGACY-PIN-BETA', 1],
      ['profile-gamma', 'SYNTHETIC GAMMA NAME', 'production', TOKEN_C, 'APP-GAMMA', 'PIN-GAMMA', 1],
      ['profile-delta', 'SYNTHETIC DELTA NAME', 'test', '   ', 'APP-DELTA', 'PIN-DELTA', 1],
    ])
    const byId = Object.fromEntries(stateDoc.sandboxes.map((s) => [s.sandboxId, s]))
    assert.equal(stateDoc.sandboxes.length, 8)
    assert.equal(new Set(stateDoc.sandboxes.map((s) => s.configId)).size, 8)
    assert.equal(byId['LEGACY-SID-ALPHA'].config.token, TOKEN_A)
    assert.equal(byId['LEGACY-SID-ALPHA'].configRevision, 1)
    assert.deepEqual(byId['LEGACY-SID-ALPHA'].configOrigin, { kind: 'legacy-profile', templateId: 'profile-alpha', templateRevision: 1, via: 'profileId' })
    assert.equal(byId['LEGACY-SID-BETA'].config.token, TOKEN_B)
    assert.deepEqual(byId['LEGACY-SID-BETA'].configOrigin, { kind: 'legacy-profile', templateId: 'profile-beta', templateRevision: 1, via: 'legacyAppId', legacyProfileRef: 'SYN-LEGACY-APP-BETA' })
    assert.equal(byId['LEGACY-SID-DELTA'].config.token, '   ')
    assert.equal(byId['LEGACY-SID-DELTA'].configRevision, 1)
    for (const [sid, reason] of [['LEGACY-SID-UNBOUND', 'unbound'], ['LEGACY-SID-UNBOUND-2', 'unbound'], ['LEGACY-SID-DELETED', 'deleted'], ['LEGACY-SID-AMBIGUOUS', 'ambiguous'], ['LEGACY-SID-INVALID', 'invalid']]) {
      assert.equal(byId[sid].config, null)
      assert.equal(byId[sid].configRevision, 0)
      assert.equal(byId[sid].configMissingReason, reason)
      assert.equal(byId[sid].configOrigin.kind, 'legacy-unresolved')
      assert.equal(byId[sid].configOrigin.reason, reason)
      assert.equal(byId[sid].configOrigin.templateId, undefined, 'null config must never carry a template link')
    }
  } finally { await remove(f.base) }
})

test('T107 migration refuses existing v2 and invalid source without touching source, v2 sentinel, or backups', async () => {
  const f = await makeLegacy()
  try {
    await initializeV2Store({ rootDir: f.v2Root, templatesDoc: emptyTemplatesDoc(NOW), stateDoc: emptyStateDoc(NOW) })
    const sentinelT = await fsp.readFile(path.join(f.v2Root, 'templates.json'))
    const refused = await migrateV2({ legacyDir: f.legacy, v2Root: f.v2Root, backupRoot: f.backupRoot, apply: true, now: () => NOW })
    assert.equal(refused.ok, false)
    assert.equal(refused.report.blocking[0].code, 'V2_STORE_EXISTS')
    assert.equal(Buffer.compare(await fsp.readFile(path.join(f.v2Root, 'templates.json')), sentinelT), 0)
    assert.equal(existsSync(f.backupRoot), false)
    for (const [name, before] of Object.entries(f.buffers)) assert.equal(Buffer.compare(await fsp.readFile(path.join(f.legacy, name)), before), 0)
  } finally { await remove(f.base) }

  const bad = await makeLegacy()
  try {
    const badProfiles = { ...bad.profilesDoc, unexpected: true }
    await fsp.writeFile(path.join(bad.legacy, 'profiles.json'), JSON.stringify(badProfiles), { mode: 0o600 })
    const beforeProfiles = await fsp.readFile(path.join(bad.legacy, 'profiles.json'))
    const beforeSandboxes = await fsp.readFile(path.join(bad.legacy, 'sandboxes.json'))
    const result = await migrateV2({ legacyDir: bad.legacy, v2Root: bad.v2Root, backupRoot: bad.backupRoot, apply: true, now: () => NOW })
    assert.equal(result.ok, false)
    assert.equal(result.report.blocking.some((b) => b.code === 'PROFILES_UNKNOWN_OR_MISSING_FIELD'), true)
    assertSafe(result.report, 'blocked report')
    assert.equal(existsSync(bad.v2Root), false)
    assert.equal(existsSync(bad.backupRoot), false)
    assert.equal(Buffer.compare(await fsp.readFile(path.join(bad.legacy, 'profiles.json')), beforeProfiles), 0)
    assert.equal(Buffer.compare(await fsp.readFile(path.join(bad.legacy, 'sandboxes.json')), beforeSandboxes), 0)
  } finally { await remove(bad.base) }
})

test('T107 migration: a placeholder-write failure restores exact legacy bytes and removes only v2 data files; retry succeeds', async () => {
  const f = await makeLegacy()
  try {
    let fail = true
    const writes = []
    const injectedWriter = async (file, doc) => {
      writes.push(file)
      if (fail && file === path.join(f.legacy, 'sandboxes.json')) {
        fail = false
        const e = new Error('injected sandbox placeholder write failure')
        e.code = 'EIO'
        throw e
      }
      return (await import('../store-v2.js')).atomicWriteJson(file, doc)
    }
    let failure
    try {
      await migrateV2({ legacyDir: f.legacy, v2Root: f.v2Root, backupRoot: f.backupRoot, apply: true, now: () => NOW, writeJson: injectedWriter })
    } catch (e) { failure = e }
    assert.ok(failure, 'apply rejects after injected failure')
    assert.equal(failure.code, 'EIO')
    assert.deepEqual(failure.rollback, { sourceRestored: true, v2Removed: true, errors: [] })
    assert.ok(failure.backupDir)
    assert.equal(writes.includes(path.join(f.legacy, 'profiles.json')), true)
    assert.equal(writes.includes(path.join(f.legacy, 'sandboxes.json')), true)
    for (const [name, before] of Object.entries(f.buffers)) {
      const actual = await fsp.readFile(path.join(f.legacy, name))
      assert.equal(Buffer.compare(actual, before), 0, name + ' restored byte-for-byte')
    }
    assert.equal(existsSync(path.join(f.v2Root, 'templates.json')), false)
    assert.equal(existsSync(path.join(f.v2Root, 'state.json')), false)
    const manifest = JSON.parse(await fsp.readFile(path.join(failure.backupDir, 'manifest.json'), 'utf8'))
    const report = JSON.parse(await fsp.readFile(path.join(failure.backupDir, 'report.json'), 'utf8'))
    assert.equal(manifest.phase, 'rolled-back')
    assert.equal(manifest.errorCode, 'EIO')
    assert.deepEqual(manifest.rollback, { sourceRestored: true, v2Removed: true, errors: [] })
    assert.equal(report.phase, 'rolled-back')
    assert.equal(report.applied, false)
    assert.equal(report.ok, false)
    assertSafe(manifest, 'rollback manifest')
    assertSafe(report, 'rollback report')
    for (const name of ['profiles.json', 'sandboxes.json', 'config.json']) {
      assert.equal(Buffer.compare(await fsp.readFile(path.join(failure.backupDir, name)), f.buffers[name]), 0, name + ' backup retained after rollback')
    }

    // The restored source is usable again. The residual empty v2 root/locks do
    // not block a fresh retry, and no half-active report is claimed.
    const retry = await migrateV2({ legacyDir: f.legacy, v2Root: f.v2Root, backupRoot: f.backupRoot, apply: true, now: () => NOW })
    assert.equal(retry.ok, true)
    assert.equal(retry.report.phase, 'active')
    assert.equal(retry.report.applied, true)
    assert.notEqual(retry.report.backupDir, failure.backupDir)
    const state = await createV2Store({ rootDir: f.v2Root, now: () => NOW }).readState()
    assert.equal(state.sandboxes.length, 8)
  } finally { await remove(f.base) }
})

test('T107 migration CLI: dry-run default, apply requires --confirm-stopped, safe stdout/report and real exit codes', async () => {
  const f = await makeLegacy()
  const cli = fileURLToPath(new URL('../scripts/migrate-v2.mjs', import.meta.url))
  const cwd = fileURLToPath(new URL('..', import.meta.url))
  try {
    const reportPath = path.join(f.base, 'cli-report.json')
    let run = spawnSync(process.execPath, [cli, 'dry-run', '--root', f.legacy, '--v2-root', f.v2Root, '--backup-root', f.backupRoot, '--report', reportPath], { cwd, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    let out = JSON.parse(run.stdout)
    assert.equal(out.mode, 'dry-run'); assert.equal(out.ok, true)
    assertSafe(run.stdout, 'CLI dry-run stdout')
    assertSafe(await fsp.readFile(reportPath, 'utf8'), 'CLI dry-run report')
    assert.equal(existsSync(f.v2Root), false); assert.equal(existsSync(f.backupRoot), false)
    assert.equal((await fsp.stat(reportPath)).mode & 0o777, 0o600)

    run = spawnSync(process.execPath, [cli, 'apply', '--root', f.legacy, '--v2-root', f.v2Root, '--backup-root', f.backupRoot], { cwd, encoding: 'utf8' })
    assert.equal(run.status, 1)
    assert.deepEqual(JSON.parse(run.stdout), { ok: false, code: 'CONFIRM_STOPPED_REQUIRED' })
    assert.equal(existsSync(f.v2Root), false); assert.equal(existsSync(f.backupRoot), false)
    for (const [name, before] of Object.entries(f.buffers)) assert.equal(Buffer.compare(await fsp.readFile(path.join(f.legacy, name)), before), 0)

    run = spawnSync(process.execPath, [cli, '--apply', '--confirm-stopped', '--root', f.legacy, '--v2-root', f.v2Root, '--backup-root', f.backupRoot, '--report', reportPath], { cwd, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr || run.stdout)
    out = JSON.parse(run.stdout)
    assert.equal(out.mode, 'apply'); assert.equal(out.ok, true); assert.equal(out.phase, 'active'); assert.equal(out.applied, true)
    assertSafe(run.stdout, 'CLI apply stdout')
    assertSafe(await fsp.readFile(reportPath, 'utf8'), 'CLI apply report')
    assert.equal((await createV2Store({ rootDir: f.v2Root, now: () => NOW }).readState()).sandboxes.length, 8)

    run = spawnSync(process.execPath, [cli, '--not-an-option'], { cwd, encoding: 'utf8' })
    assert.equal(run.status, 1)
    assert.deepEqual(JSON.parse(run.stdout), { ok: false, code: 'BAD_ARGUMENT' })
  } finally { await remove(f.base) }
})

test('T107 migration reports rollback-failed honestly when the source directory cannot be restored', async () => {
  const f = await makeLegacy()
  try {
    let fail = true
    const injectedWriter = async (file, doc) => {
      const out = await (await import('../store-v2.js')).atomicWriteJson(file, doc)
      if (fail && file === path.join(f.legacy, 'sandboxes.json')) {
        fail = false
        // The placeholders succeeded, but make the following atomic restore
        // fail before it can create its restore temp file.
        await fsp.chmod(f.legacy, 0o500)
        const e = new Error('injected failure after making source read-only')
        e.code = 'EIO'
        throw e
      }
      return out
    }
    let failure
    try {
      await migrateV2({ legacyDir: f.legacy, v2Root: f.v2Root, backupRoot: f.backupRoot, apply: true, now: () => NOW, writeJson: injectedWriter })
    } catch (e) { failure = e }
    assert.ok(failure)
    assert.equal(failure.code, 'EIO')
    assert.equal(failure.rollback.sourceRestored, false)
    assert.equal(failure.rollback.v2Removed, true)
    assert.equal(failure.rollback.errors.length, 1)
    assert.equal(failure.rollback.errors[0], 'EACCES')
    const manifest = JSON.parse(await fsp.readFile(path.join(failure.backupDir, 'manifest.json'), 'utf8'))
    const report = JSON.parse(await fsp.readFile(path.join(failure.backupDir, 'report.json'), 'utf8'))
    assert.equal(manifest.phase, 'rollback-failed')
    assert.deepEqual(manifest.rollback, failure.rollback)
    assert.equal(report.phase, 'rollback-failed')
    assert.equal(report.applied, false)
    assert.equal(report.ok, false)
    assert.equal(existsSync(path.join(f.v2Root, 'templates.json')), false)
    assert.equal(existsSync(path.join(f.v2Root, 'state.json')), false)
    for (const name of ['profiles.json', 'sandboxes.json', 'config.json']) {
      assert.equal(Buffer.compare(await fsp.readFile(path.join(failure.backupDir, name)), f.buffers[name]), 0, name + ' backup remains recoverable')
    }
    assert.deepEqual(JSON.parse(await fsp.readFile(path.join(f.legacy, 'profiles.json'), 'utf8')), { profiles: [], defaultId: '' })
    assert.deepEqual(JSON.parse(await fsp.readFile(path.join(f.legacy, 'sandboxes.json'), 'utf8')), [])
  } finally {
    await fsp.chmod(f.legacy, 0o700).catch(() => {})
    await remove(f.base)
  }
})
