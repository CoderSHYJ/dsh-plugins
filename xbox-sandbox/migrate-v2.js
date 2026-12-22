/**
 * Explicit, offline-only migration from the shared-profile files to v2.
 * No plugin startup path imports or invokes this module.
 *
 * Reports/manifests contain counts, booleans, hashes and paths only. They never
 * include names, tokens, PINs, app IDs or raw source JSON.
 */
import { promises as fsp, constants as fsConstants } from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import {
  SCHEMA_VERSION, ENV_URLS, isPlainObject, validateTemplatesDoc, validateStateDoc,
  initializeV2Store, atomicWriteJson, createV2Store, acquireV2WriteLease,
} from './store-v2.js'

const sha256 = (value) => createHash('sha256').update(value).digest('hex')
const jsonBytes = (doc) => Buffer.from(JSON.stringify(doc, null, 2) + '\n', 'utf8')

// Restore the exact backed-up bytes, not a re-serialized approximation. Used
// only by apply's failure path after the legacy source may have been replaced.
async function atomicRestoreOriginal(sourceFile, destination) {
  const bytes = await fsp.readFile(sourceFile)
  const tmp = path.join(path.dirname(destination), `.${path.basename(destination)}.rollback.${process.pid}.${randomUUID()}.tmp`)
  let handle = null
  let renamed = false
  try {
    handle = await fsp.open(tmp, 'wx', 0o600)
    await handle.writeFile(bytes)
    await handle.sync()
    await handle.close()
    handle = null
    await fsp.chmod(tmp, 0o600)
    await fsp.rename(tmp, destination)
    renamed = true
  } finally {
    if (handle) { try { await handle.close() } catch {} }
    if (!renamed) { try { await fsp.unlink(tmp) } catch {} }
  }
}

async function readOptional(file) {
  try { return await fsp.readFile(file) } catch (e) { if (e?.code === 'ENOENT') return null; throw e }
}

function addBlocking(blocking, code, at) { blocking.push({ code, at }) }

/**
 * Read, validate and plan only. Does not create directories, write a report,
 * inspect network resources, or expose config.json contents. The optional
 * legacy config is hashed so apply can verify its private backup byte-for-byte;
 * only its digest (never its values) reaches the report.
 */
export async function planMigration({ legacyDir, now = () => new Date().toISOString(), randomId = randomUUID }) {
  if (typeof legacyDir !== 'string' || legacyDir.length === 0) throw new Error('legacyDir is required')
  const resolvedLegacy = path.resolve(legacyDir)
  const at = now()
  const blocking = []
  const warnings = []
  const profilesBytes = await readOptional(path.join(resolvedLegacy, 'profiles.json'))
  const sandboxesBytes = await readOptional(path.join(resolvedLegacy, 'sandboxes.json'))
  if (!profilesBytes) addBlocking(blocking, 'PROFILES_MISSING', 'profiles.json')
  if (!sandboxesBytes) addBlocking(blocking, 'SANDBOXES_MISSING', 'sandboxes.json')
  const configPath = path.join(resolvedLegacy, 'config.json')
  let configBytes = null
  try { configBytes = await fsp.readFile(configPath) } catch (e) { if (e?.code !== 'ENOENT') throw e }
  const configPresent = configBytes !== null

  const source = {
    profilesSha256: profilesBytes ? sha256(profilesBytes) : null,
    sandboxesSha256: sandboxesBytes ? sha256(sandboxesBytes) : null,
    configPresent,
    configSha256: configBytes ? sha256(configBytes) : null,
  }
  const emptyReport = () => ({
    toolVersion: 2, mode: 'dry-run', ok: false, checkedAt: at, source,
    counts: {
      profiles: 0, sandboxes: 0, templates: 0, snapshots: 0, needsConfig: 0,
      tokenMissing: 0, ambiguous: 0, deleted: 0, invalid: 0, unbound: 0,
      viaProfileId: 0, viaLegacyAppId: 0,
    },
    sourceBreakdown: [], warnings, blocking,
  })
  if (blocking.length) return { report: emptyReport(), blocking, profiles: null, sandboxes: null }

  let profileStore
  let sandboxStore
  try { profileStore = JSON.parse(profilesBytes.toString('utf8')) } catch {
    addBlocking(blocking, 'PROFILES_NOT_JSON', 'profiles.json'); return { report: emptyReport(), blocking, profiles: null, sandboxes: null }
  }
  try { sandboxStore = JSON.parse(sandboxesBytes.toString('utf8')) } catch {
    addBlocking(blocking, 'SANDBOXES_NOT_JSON', 'sandboxes.json'); return { report: emptyReport(), blocking, profiles: null, sandboxes: null }
  }

  if (!isPlainObject(profileStore)) {
    addBlocking(blocking, 'PROFILES_ROOT_INVALID', 'profiles.json')
  } else {
    const keys = Object.keys(profileStore).sort()
    if (keys.length !== 2 || keys[0] !== 'defaultId' || keys[1] !== 'profiles') {
      addBlocking(blocking, 'PROFILES_UNKNOWN_OR_MISSING_FIELD', 'profiles.json')
    }
    if (!Array.isArray(profileStore.profiles)) addBlocking(blocking, 'PROFILES_ARRAY_INVALID', 'profiles.json.profiles')
    if (typeof profileStore.defaultId !== 'string') addBlocking(blocking, 'DEFAULT_ID_INVALID', 'profiles.json.defaultId')
  }
  if (!Array.isArray(sandboxStore)) addBlocking(blocking, 'SANDBOXES_ARRAY_INVALID', 'sandboxes.json')
  if (blocking.length) return { report: emptyReport(), blocking, profiles: null, sandboxes: null }

  const profiles = profileStore.profiles
  const seenProfileIds = new Set()
  for (let i = 0; i < profiles.length; i++) {
    const p = profiles[i]
    const w = `profiles[${i}]`
    if (!isPlainObject(p)) { addBlocking(blocking, 'PROFILE_NOT_OBJECT', w); continue }
    const required = ['profileId', 'name', 'env', 'token', 'id', 'pin']
    const keys = Object.keys(p)
    if (!required.every((k) => Object.hasOwn(p, k))) addBlocking(blocking, 'PROFILE_FIELD_MISSING', w)
    if (!keys.every((k) => required.includes(k))) addBlocking(blocking, 'PROFILE_UNKNOWN_FIELD', w)
    for (const key of required) {
      if (Object.hasOwn(p, key) && typeof p[key] !== 'string') addBlocking(blocking, 'PROFILE_FIELD_TYPE', `${w}.${key}`)
    }
    if (typeof p.profileId === 'string' && p.profileId.length === 0) addBlocking(blocking, 'PROFILE_ID_EMPTY', `${w}.profileId`)
    if (typeof p.profileId === 'string') {
      if (seenProfileIds.has(p.profileId)) addBlocking(blocking, 'PROFILE_ID_DUPLICATE', `${w}.profileId`)
      seenProfileIds.add(p.profileId)
    }
    if (typeof p.env === 'string' && !Object.hasOwn(ENV_URLS, p.env)) addBlocking(blocking, 'PROFILE_ENV_INVALID', `${w}.env`)
  }
  if (typeof profileStore.defaultId === 'string' && profileStore.defaultId && !seenProfileIds.has(profileStore.defaultId)) {
    warnings.push({ code: 'DEFAULT_ID_NOT_FOUND_FALLBACK_EMPTY', at: 'profiles.json.defaultId' })
  }
  if (profiles.length === 0) warnings.push({ code: 'NO_TEMPLATES' })

  const seenSandboxIds = new Set()
  for (let i = 0; i < sandboxStore.length; i++) {
    const s = sandboxStore[i]
    const w = `sandboxes[${i}]`
    if (!isPlainObject(s)) { addBlocking(blocking, 'SANDBOX_NOT_OBJECT', w); continue }
    const required = ['sandboxId', 'status', 'createdAt', 'updatedAt', 'profileId']
    const allowed = [...required, 'profileLostReason']
    if (!required.every((k) => Object.hasOwn(s, k))) addBlocking(blocking, 'SANDBOX_FIELD_MISSING', w)
    if (!Object.keys(s).every((k) => allowed.includes(k))) addBlocking(blocking, 'SANDBOX_UNKNOWN_FIELD', w)
    for (const key of ['sandboxId', 'status', 'createdAt', 'updatedAt']) {
      if (Object.hasOwn(s, key) && (typeof s[key] !== 'string' || s[key].length === 0)) addBlocking(blocking, 'SANDBOX_FIELD_TYPE', `${w}.${key}`)
    }
    if (Object.hasOwn(s, 'profileId') && typeof s.profileId !== 'string') addBlocking(blocking, 'SANDBOX_PROFILE_TYPE', `${w}.profileId`)
    if (typeof s.sandboxId === 'string') {
      if (seenSandboxIds.has(s.sandboxId)) addBlocking(blocking, 'SANDBOX_ID_DUPLICATE', `${w}.sandboxId`)
      seenSandboxIds.add(s.sandboxId)
    }
    if (Object.hasOwn(s, 'profileLostReason') && !['deleted', 'ambiguous'].includes(s.profileLostReason)) {
      addBlocking(blocking, 'SANDBOX_LOST_REASON_INVALID', `${w}.profileLostReason`)
    }
  }
  if (blocking.length) return { report: emptyReport(), blocking, profiles: null, sandboxes: null }

  const counts = {
    profiles: profiles.length, sandboxes: sandboxStore.length, templates: profiles.length, snapshots: 0,
    needsConfig: 0, tokenMissing: 0, ambiguous: 0, deleted: 0, invalid: 0, unbound: 0,
    viaProfileId: 0, viaLegacyAppId: 0,
  }
  const bySource = new Map()
  const templatesDoc = {
    schemaVersion: SCHEMA_VERSION, revision: 1, updatedAt: at,
    defaultTemplateId: profileStore.defaultId && seenProfileIds.has(profileStore.defaultId) ? profileStore.defaultId : '',
    templates: profiles.map((p) => ({
      templateId: p.profileId, revision: 1, name: p.name, env: p.env, token: p.token, id: p.id, pin: p.pin,
    })),
  }
  const usedConfigIds = new Set()
  function freshConfigId() {
    let id
    do { id = randomId() } while (typeof id !== 'string' || id.length === 0 || usedConfigIds.has(id))
    usedConfigIds.add(id)
    return id
  }

  const sandboxes = sandboxStore.map((s, index) => {
    const rawRef = s.profileId
    const lost = s.profileLostReason
    let status
    let reason
    let via = ''
    let template = null
    if (lost === 'deleted' || lost === 'ambiguous') {
      status = lost; reason = lost
    } else if (rawRef.length === 0) {
      status = 'unbound'; reason = 'unbound'
    } else {
      const exact = profiles.find((p) => p.profileId === rawRef)
      if (exact) { status = 'bound'; template = exact; via = 'profileId' }
      else {
        const legacy = profiles.filter((p) => p.id.length > 0 && p.id === rawRef)
        if (legacy.length === 1) { status = 'bound'; template = legacy[0]; via = 'legacyAppId' }
        else if (legacy.length > 1) { status = 'ambiguous'; reason = 'ambiguous' }
        else { status = 'invalid'; reason = 'invalid' }
      }
    }
    const atConfig = at
    const base = {
      sandboxId: s.sandboxId, status: s.status, createdAt: s.createdAt, updatedAt: s.updatedAt,
      configId: freshConfigId(), configRevision: template ? 1 : 0,
      config: template ? {
        name: template.name, env: template.env, token: template.token, id: template.id, pin: template.pin,
      } : null,
      configUpdatedAt: atConfig,
    }
    if (template) {
      counts.snapshots += 1
      counts[via === 'profileId' ? 'viaProfileId' : 'viaLegacyAppId'] += 1
      base.configOrigin = {
        kind: 'legacy-profile', templateId: template.profileId, templateRevision: 1, via,
      }
      if (rawRef !== template.profileId) base.configOrigin.legacyProfileRef = rawRef
      if (template.token.trim().length === 0) {
        counts.tokenMissing += 1
        warnings.push({ code: 'SNAPSHOT_TOKEN_MISSING', at: `sandboxes[${index}]` })
      }
      const templateIndex = profiles.indexOf(template)
      bySource.set(templateIndex, (bySource.get(templateIndex) || 0) + 1)
    } else {
      counts.needsConfig += 1
      counts[reason] += 1
      base.configMissingReason = reason
      // Provenance only. No runtime code resolves a template from this.
      base.configOrigin = { kind: 'legacy-unresolved', legacyProfileRef: rawRef, reason }
      warnings.push({ code: 'SNAPSHOT_NEEDS_CONFIG', at: `sandboxes[${index}]`, reason })
    }
    return base
  })
  const stateDoc = {
    schemaVersion: SCHEMA_VERSION, revision: 1, updatedAt: at, sandboxes,
  }
  validateTemplatesDoc(templatesDoc)
  validateStateDoc(stateDoc)
  // Counts only, ordered by source profile index; no source IDs or names.
  const sourceBreakdown = profiles.map((_, i) => bySource.get(i) || 0)
  const report = {
    toolVersion: 2, mode: 'dry-run', ok: blocking.length === 0, checkedAt: at, source, counts,
    sourceBreakdown, warnings, blocking,
  }
  return { report, blocking, templatesDoc, stateDoc, profiles, sandboxes, legacyDir: resolvedLegacy }
}

async function exists(file) {
  try { await fsp.access(file); return true } catch (e) { if (e?.code === 'ENOENT') return false; throw e }
}

async function hashFile(file) {
  return sha256(await fsp.readFile(file))
}

/**
 * Dry-run is the default. Apply creates a private source backup, writes and
 * verifies v2, and only then replaces legacy files with read-only-meaning
 * placeholders (kept on disk, no shared data). Refuses to run with v2 present.
 */
export async function migrateV2({
  legacyDir, v2Root, backupRoot, apply = false,
  now = () => new Date().toISOString(), randomId = randomUUID,
  // Injectable only so failure/rollback tests can stop the first source
  // placeholder write without changing permissions on a real filesystem.
  writeJson = atomicWriteJson,
}) {
  async function run() {
  const plan = await planMigration({ legacyDir, now, randomId })
  const report = { ...plan.report, mode: apply ? 'apply' : 'dry-run' }
  if (plan.blocking.length) return { ok: false, report, plan }
  const resolvedV2 = v2Root ? path.resolve(v2Root) : path.join(plan.legacyDir, 'v2')
  const resolvedBackup = backupRoot ? path.resolve(backupRoot) : path.join(plan.legacyDir, 'backups')
  const v2Templates = path.join(resolvedV2, 'templates.json')
  const v2State = path.join(resolvedV2, 'state.json')
  if (await exists(v2Templates) || await exists(v2State)) {
    report.ok = false
    report.blocking = [{ code: 'V2_STORE_EXISTS', at: 'v2' }]
    return { ok: false, report, plan }
  }
  if (!apply) return { ok: true, report, plan }

  const migrationId = `${now().replace(/[-:.TZ]/g, '').slice(0, 14)}-${String(randomId()).slice(0, 8)}`
  const backupDir = path.join(resolvedBackup, migrationId)
  await fsp.mkdir(resolvedBackup, { recursive: true, mode: 0o700 })
  await fsp.mkdir(backupDir, { mode: 0o700 })
  await fsp.chmod(backupDir, 0o700)
  const sourceDir = plan.legacyDir
  const sourceFiles = ['profiles.json', 'sandboxes.json']
  if (report.source.configPresent) sourceFiles.push('config.json')
  for (const name of sourceFiles) {
    const dst = path.join(backupDir, name)
    await fsp.copyFile(path.join(sourceDir, name), dst, fsConstants.COPYFILE_EXCL)
    await fsp.chmod(dst, 0o600)
  }
  const sourceStillMatches = async () =>
    await hashFile(path.join(sourceDir, 'profiles.json')) === report.source.profilesSha256 &&
    await hashFile(path.join(sourceDir, 'sandboxes.json')) === report.source.sandboxesSha256 &&
    (!report.source.configPresent ||
      await hashFile(path.join(sourceDir, 'config.json')) === report.source.configSha256)
  // Backup bytes must match the bytes we planned from before any activation.
  if (!(await sourceStillMatches()) ||
      await hashFile(path.join(backupDir, 'profiles.json')) !== report.source.profilesSha256 ||
      await hashFile(path.join(backupDir, 'sandboxes.json')) !== report.source.sandboxesSha256 ||
      (report.source.configPresent &&
        await hashFile(path.join(backupDir, 'config.json')) !== report.source.configSha256)) {
    const e = new Error('legacy source changed during migration')
    e.code = 'SOURCE_CHANGED'; e.backupDir = backupDir
    throw e
  }
  const templatesBytes = jsonBytes(plan.templatesDoc)
  const stateBytes = jsonBytes(plan.stateDoc)
  const manifestPath = path.join(backupDir, 'manifest.json')
  const reportPath = path.join(backupDir, 'report.json')
  const manifest = {
    schemaVersion: 1, migrationId, createdAt: now(), phase: 'prepared',
    source: { ...report.source, legacyDir: sourceDir }, backupDir,
    backedUpFiles: sourceFiles,
    v2: { rootDir: resolvedV2, templatesSha256: sha256(templatesBytes), stateSha256: sha256(stateBytes) },
    counts: report.counts, warnings: report.warnings,
  }
  report.backupDir = backupDir
  report.migrationId = migrationId
  report.phase = 'prepared'
  await writeJson(manifestPath, manifest)

  // A second source check closes the gap between copying the backup and the
  // first mutating operation. Any failure below rolls back to these copies.
  if (!(await sourceStillMatches())) {
    const e = new Error('legacy source changed before v2 initialization')
    e.code = 'SOURCE_CHANGED'; e.backupDir = backupDir
    throw e
  }

  let v2Created = false
  let sourceTouched = false
  try {
    await initializeV2Store({ rootDir: resolvedV2, templatesDoc: plan.templatesDoc, stateDoc: plan.stateDoc })
    v2Created = true
    // Verify the exact bytes and strict schema through the same reader runtime uses.
    if (await hashFile(v2Templates) !== manifest.v2.templatesSha256 || await hashFile(v2State) !== manifest.v2.stateSha256) {
      const e = new Error('v2 file verification failed'); e.code = 'V2_VERIFY_FAILED'; throw e
    }
    const verifyStore = createV2Store({ rootDir: resolvedV2, now })
    if (!isDeepStrictEqual(await verifyStore.readTemplates(), plan.templatesDoc) ||
        !isDeepStrictEqual(await verifyStore.readState(), plan.stateDoc)) {
      const e = new Error('v2 semantic verification failed'); e.code = 'V2_VERIFY_FAILED'; throw e
    }
    const rootStat = await fsp.stat(resolvedV2)
    const fileStats = [await fsp.stat(v2Templates), await fsp.stat(v2State)]
    if ((rootStat.mode & 0o777) !== 0o700 || fileStats.some((s) => (s.mode & 0o777) !== 0o600)) {
      const e = new Error('v2 permissions are not private'); e.code = 'V2_PERMISSIONS_INVALID'; throw e
    }

    report.phase = 'v2-verified'
    report.verified = true
    await writeJson(reportPath, report)
    // Only now neutralize shared source files. Originals remain in private backup.
    sourceTouched = true
    await writeJson(path.join(sourceDir, 'profiles.json'), { profiles: [], defaultId: '' })
    await writeJson(path.join(sourceDir, 'sandboxes.json'), [])
    if (report.source.configPresent) await writeJson(path.join(sourceDir, 'config.json'), {})
    manifest.legacyPlaceholdersSha256 = {
      profiles: await hashFile(path.join(sourceDir, 'profiles.json')),
      sandboxes: await hashFile(path.join(sourceDir, 'sandboxes.json')),
      ...(report.source.configPresent ? { config: await hashFile(path.join(sourceDir, 'config.json')) } : {}),
    }
    manifest.phase = 'active'
    manifest.completedAt = now()
    await writeJson(manifestPath, manifest)
    report.phase = 'active'
    report.applied = true
    await writeJson(reportPath, report)
    return { ok: true, report, plan, manifest }
  } catch (cause) {
    // The v2 files are new and were verified as ours. Restore exact originals
    // first, then remove only those two files; unrelated files stay untouched.
    const rollback = { sourceRestored: !sourceTouched, v2Removed: !v2Created, errors: [] }
    if (sourceTouched) {
      try {
        for (const name of sourceFiles) {
          await atomicRestoreOriginal(path.join(backupDir, name), path.join(sourceDir, name))
        }
        rollback.sourceRestored = true
      } catch (restoreError) {
        rollback.sourceRestored = false
        rollback.errors.push(restoreError?.code || 'SOURCE_RESTORE_FAILED')
      }
    }
    if (v2Created) {
      let allRemoved = true
      for (const file of [v2Templates, v2State]) {
        try { await fsp.unlink(file) } catch (unlinkError) {
          if (unlinkError?.code !== 'ENOENT') { allRemoved = false; rollback.errors.push(unlinkError?.code || 'V2_REMOVE_FAILED') }
        }
      }
      rollback.v2Removed = allRemoved
    }
    manifest.errorCode = cause?.code || 'MIGRATION_FAILED'
    manifest.phase = rollback.sourceRestored && rollback.v2Removed ? 'rolled-back' : 'rollback-failed'
    manifest.rollback = rollback
    try { await writeJson(manifestPath, manifest) } catch { rollback.errors.push('MANIFEST_UPDATE_FAILED') }
    try {
      report.phase = manifest.phase; report.applied = false; report.ok = false
      await writeJson(reportPath, report)
    } catch { /* the manifest and thrown error still carry the durable result */ }
    cause.backupDir = backupDir
    cause.rollback = rollback
    throw cause
  }
  }

  // Dry-run never creates lock dirs or any other files. Every apply preflights
  // read-only first so an invalid/missing source still has zero filesystem
  // effects. A valid source then races for the SAME cross-process lock dirs
  // createV2Store uses, fail-fast (timeout 0), before the locked plan, any
  // backup, any v2 write, or any legacy change. Both locks are held until run()
  // succeeds, returns a blocking result, or throws (including rollback).
  if (!apply) return run()
  const preflight = await planMigration({ legacyDir, now, randomId })
  if (preflight.blocking.length) {
    return { ok: false, report: { ...preflight.report, mode: 'apply' }, plan: preflight }
  }
  const resolvedV2 = v2Root ? path.resolve(v2Root) : path.join(preflight.legacyDir, 'v2')
  const release = await acquireV2WriteLease({ rootDir: resolvedV2, timeoutMs: 0 })
  try {
    return await run()
  } finally {
    await release()
  }
}

export async function writeSafeReport(file, report) {
  await atomicWriteJson(path.resolve(file), report)
}
