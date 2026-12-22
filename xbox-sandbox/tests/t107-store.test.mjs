// T107-01 store invariants: strict schema, private files, no implicit init, and
// read-modify-write preservation across independent store instances.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, chmod, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  createV2Store, initializeV2Store, emptyTemplatesDoc, emptyStateDoc,
} from '../store-v2.js'
import { NOW } from './helpers.mjs'

const mode = async (p) => (await stat(p)).mode & 0o777

test('T107 store initializes privately, refuses overwrite, and never creates data on read', async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), 'shyj-t107-store-init-'))
  try {
    const missing = path.join(parent, 'not-created')
    const unready = createV2Store({ rootDir: missing, now: () => NOW })
    await assert.rejects(() => unready.readTemplates(), (e) => e.status === 503 && e.code === 'STORE_NOT_READY')
    await assert.rejects(() => unready.readState(), (e) => e.status === 503 && e.code === 'STORE_NOT_READY')
    await assert.rejects(() => stat(missing), (e) => e.code === 'ENOENT')

    const root = path.join(parent, 'v2')
    await initializeV2Store({ rootDir: root, templatesDoc: emptyTemplatesDoc(NOW), stateDoc: emptyStateDoc(NOW) })
    assert.equal(await mode(root), 0o700)
    assert.equal(await mode(path.join(root, 'templates.json')), 0o600)
    assert.equal(await mode(path.join(root, 'state.json')), 0o600)
    const before = await readFile(path.join(root, 'templates.json'))
    const beforeState = await readFile(path.join(root, 'state.json'))
    await assert.rejects(
      () => initializeV2Store({ rootDir: root, templatesDoc: emptyTemplatesDoc(NOW), stateDoc: emptyStateDoc(NOW) }),
      (e) => e.status === 409 && e.code === 'STORE_EXISTS',
    )
    assert.deepEqual(await readFile(path.join(root, 'templates.json')), before)
    assert.deepEqual(await readFile(path.join(root, 'state.json')), beforeState)
    const store = createV2Store({ rootDir: root, now: () => NOW })
    assert.deepEqual(await store.readTemplates(), emptyTemplatesDoc(NOW))
  } finally { await rm(parent, { recursive: true, force: true }) }
})

test('T107 corrupt or wrong-version files fail closed and are not repaired', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'shyj-t107-store-corrupt-'))
  try {
    const templatesPath = path.join(root, 'templates.json')
    const statePath = path.join(root, 'state.json')
    const bad = '{"schemaVersion":1,"revision":0}\n'
    await writeFile(templatesPath, bad, { mode: 0o600 })
    await writeFile(statePath, JSON.stringify(emptyStateDoc(NOW)), { mode: 0o600 })
    const store = createV2Store({ rootDir: root })
    await assert.rejects(() => store.readTemplates(), (e) => e.status === 503 && e.code === 'STORE_CORRUPT')
    assert.equal(await readFile(templatesPath, 'utf8'), bad)
    await writeFile(templatesPath, '{not json', { mode: 0o600 })
    await assert.rejects(() => store.readTemplates(), (e) => e.status === 503 && e.code === 'STORE_CORRUPT')
    assert.equal(await readFile(templatesPath, 'utf8'), '{not json')
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('T107 concurrent independent store instances serialize and keep every revision', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'shyj-t107-store-lock-'))
  try {
    await initializeV2Store({ rootDir: root, templatesDoc: emptyTemplatesDoc(NOW), stateDoc: emptyStateDoc(NOW) })
    const stores = Array.from({ length: 4 }, () => createV2Store({ rootDir: root, now: () => NOW }))
    const writes = 20
    await Promise.all(Array.from({ length: writes }, (_, i) => stores[i % stores.length].mutateTemplates((doc) => {
      doc.templates.push({ templateId: `concurrent-${String(i).padStart(2, '0')}`, revision: 1, name: `N${i}`, env: 'test', token: `synthetic-${i}`, id: `I${i}`, pin: `P${i}` })
      return { changed: true, value: doc }
    })))
    const doc = await stores[0].readTemplates()
    assert.equal(doc.revision, writes)
    assert.equal(doc.templates.length, writes)
    assert.deepEqual(new Set(doc.templates.map((x) => x.templateId)).size, writes)
    const leftovers = await readdir(root)
    assert.equal(leftovers.some((x) => x.endsWith('.tmp') || x === '.templates.json.tmp'), false)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('T107 a live lock is respected, returns STORE_BUSY, and leaves the document untouched', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'shyj-t107-store-busy-'))
  try {
    await initializeV2Store({ rootDir: root, templatesDoc: emptyTemplatesDoc(NOW), stateDoc: emptyStateDoc(NOW) })
    const store = createV2Store({ rootDir: root, lockTimeoutMs: 80, lockRetryMs: 10 })
    const lock = path.join(store.locksDir, 'templates.lock')
    await mkdir(lock, { recursive: true, mode: 0o700 })
    await writeFile(path.join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, host: os.hostname(), nonce: 'synthetic-live-owner', at: new Date().toISOString() }), { mode: 0o600 })
    const before = await readFile(path.join(root, 'templates.json'))
    await assert.rejects(
      () => store.mutateTemplates((doc) => { doc.revision += 100; return { changed: true, value: doc } }),
      (e) => e.status === 503 && e.code === 'STORE_BUSY',
    )
    assert.deepEqual(await readFile(path.join(root, 'templates.json')), before)
    assert.equal(JSON.parse(before).revision, 0)
    await chmod(lock, 0o700) // still owned; only the test removes its synthetic lock below
    await rm(lock, { recursive: true, force: true })
    await store.mutateTemplates((doc) => { doc.revision += 1; return { changed: true, value: doc } })
    assert.equal((await store.readTemplates()).revision, 1)
  } finally { await rm(root, { recursive: true, force: true }) }
})
