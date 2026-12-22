// T111-01: public masks must not reveal short tokens. Synthetic values only;
// explicit read/read-token/edit responses remain the only raw-token path.
import test from 'node:test'
import assert from 'node:assert/strict'
import { maskToken } from '../runtime.js'
import { emptyTemplatesDoc } from '../store-v2.js'
import { setupRuntime, NOW } from './helpers.mjs'

const FAMILY = '👨‍👩‍👧‍👦'
const COMBINING = 'e\u0301'

test('T111 maskToken: 1..8/Unicode/whitespace/mask-shaped tokens never reveal the full value', () => {
  const cases = [
    ['', ''],
    ['a', '****'],
    ['ab', '****'],
    ['abc', '****'],
    ['abcd', '****'],
    ['abcde', '****de'],
    ['abcdef', '****ef'],
    ['abcdefg', '****efg'],
    ['abcdefgh', '****fgh'],
    ['abcdefghi', '****fghi'],
    ['abcdefghij', '****ghij'],
    ['   ', '****'],
    [' \t\n ', '****'],
    ['  abcdef  ', '****ef'],
    ['😀', '****'],
    ['😀😀😀😀', '****'],
    ['😀😀😀😀😀', '****😀😀'],
    [COMBINING.repeat(4), '****'],
    [COMBINING.repeat(5), '****' + COMBINING.repeat(2)],
    [FAMILY.repeat(4), '****'],
    [FAMILY.repeat(5), '****' + FAMILY.repeat(2)],
    ['a😀' + COMBINING + FAMILY + 'z', '****' + FAMILY + 'z'],
    ['****', '••••'],
    ['••••', '****'],
    ['****a', '*****a'],
    ['****ab', '****b'],
    ['****abc', '****bc'],
    ['****abcd', '****bcd'],
    ['****abcde', '****bcde'],
    ['••••abcd', '****bcd'],
    ['  ****abc  ', '****bc'],
    ['**********', '********'],
  ]
  for (const [raw, expected] of cases) {
    const masked = maskToken(raw)
    assert.equal(masked, expected, JSON.stringify(raw))
    assert.equal(masked.isWellFormed(), true, 'mask must not split surrogate pairs: ' + JSON.stringify(raw))
    if (raw.length > 0) assert.notEqual(masked, raw, 'non-empty token must never mask to itself: ' + JSON.stringify(raw))
  }
  assert.equal(maskToken(null), '')
  assert.equal(maskToken(undefined), '')
  assert.equal(maskToken(1234), '')
})

test('T111 short tokens: list/save/errors mask, store keeps raw, explicit read/read-token returns raw', async () => {
  const h = await setupRuntime()
  try {
    const rawTokens = ['a', 'ab', 'abc', 'abcd', 'abcde', 'abcdef', 'abcdefg', 'abcdefgh', '😀😀😀😀😀']
    for (let i = 0; i < rawTokens.length; i++) {
      const raw = rawTokens[i]
      const input = { name: `Short token ${i}`, env: 'test', token: raw, id: `SHORT-ID-${i}`, pin: `SHORT-PIN-${i}` }
      const saved = await h.call('templates', { op: 'save', template: input })
      assert.equal(saved.status, 200, JSON.stringify(saved.data))
      const masked = maskToken(raw)
      assert.equal(saved.data.template.token, masked)
      assert.notEqual(saved.data.template.token, raw)
      assert.equal(saved.data.templates.find((x) => x.templateId === saved.data.template.templateId).token, masked)
      if (raw.length >= 4) assert.equal(saved.text.includes(raw), false, 'save response leaked ' + raw)
      const templateId = saved.data.template.templateId
      assert.equal((await h.store.readTemplates()).templates.find((x) => x.templateId === templateId).token, raw)

      const listed = await h.call('templates', {})
      assert.equal(listed.status, 200)
      assert.equal(listed.data.templates.find((x) => x.templateId === templateId).token, masked)
      if (raw.length >= 4) assert.equal(listed.text.includes(raw), false, 'list response leaked ' + raw)

      const tokenRead = await h.call('templates', { op: 'read-token', templateId })
      assert.equal(tokenRead.status, 200)
      assert.equal(tokenRead.data.template.token, raw, 'explicit read-token must stay raw')
      const read = await h.call('templates', { op: 'read', templateId })
      assert.equal(read.status, 200)
      assert.equal(read.data.template.token, raw, 'explicit edit read must stay raw')
    }

    // A short token's public mask is accepted as "keep existing raw".
    const shortId = (await h.call('templates', {})).data.templates.find((x) => x.name === 'Short token 2').templateId
    let r = await h.call('templates', {
      op: 'save', templateId: shortId, expectedTemplateRevision: 1,
      template: { name: 'Short token renamed', env: 'test', token: '****', id: 'SHORT-ID-2', pin: 'SHORT-PIN-2' },
    })
    assert.equal(r.status, 200)
    assert.equal(r.data.template.token, '****')
    assert.equal((await h.store.readTemplates()).templates.find((x) => x.templateId === shortId).token, 'abc')

    // Conflict and validation errors never echo the submitted raw token.
    const uniqueRaw = 'Q7z'
    r = await h.call('templates', {
      op: 'save', templateId: shortId, expectedTemplateRevision: 1,
      template: { name: 'Stale short', env: 'test', token: uniqueRaw, id: 'SHORT-ID-2', pin: 'SHORT-PIN-2' },
    })
    assert.equal(r.status, 409)
    assert.equal(r.data.code, 'TEMPLATE_CONFLICT')
    assert.equal(r.text.includes(uniqueRaw), false)
    r = await h.call('templates', { op: 'save', template: { name: 'Bad env', env: 'no-such-env', token: uniqueRaw, id: '', pin: '' } })
    assert.equal(r.status, 400)
    assert.equal(r.text.includes(uniqueRaw), false)
  } finally { await h.cleanup() }
})

test('T111 whitespace and mask-shaped raw tokens are fully masked in list but explicit read stays raw', async () => {
  const templatesDoc = emptyTemplatesDoc(NOW)
  const raws = ['   ', '****abcd', '••••abcd']
  templatesDoc.templates = raws.map((token, i) => ({
    templateId: `SYN-RAW-${i}`, revision: 1, name: `Synthetic edge ${i}`,
    env: 'test', token, id: 'SYN-ID', pin: 'SYN-PIN',
  }))
  templatesDoc.defaultTemplateId = 'SYN-RAW-0'
  const h = await setupRuntime({ templatesDoc })
  try {
    const listed = await h.call('templates', {})
    assert.equal(listed.status, 200)
    assert.deepEqual(listed.data.templates.map((x) => x.token), raws.map(maskToken))
    assert.deepEqual(listed.data.templates.map((x) => x.token), ['****', '****bcd', '****bcd'])
    assert.equal(listed.text.includes('****abcd'), false)
    assert.equal(listed.text.includes('••••abcd'), false)
    for (let i = 0; i < raws.length; i++) {
      const explicit = await h.call('templates', { op: 'read-token', templateId: `SYN-RAW-${i}` })
      assert.equal(explicit.status, 200)
      assert.equal(explicit.data.template.token, raws[i])
    }
  } finally { await h.cleanup() }
})

test('T111 sandbox config save masks a short own token; public list has no token; explicit edit stays raw', async () => {
  const h = await setupRuntime()
  try {
    const saved = await h.call('templates', { op: 'save', template: { name: 'Mask source', env: 'test', token: 'abc', id: 'MASK-ID', pin: 'MASK-PIN' } })
    assert.equal(saved.status, 200)
    assert.equal(saved.data.template.token, '****')
    const created = await h.call('create', { templateId: saved.data.template.templateId })
    assert.equal(created.status, 200, JSON.stringify(created.data))
    const sid = created.data.sandbox.sandboxId
    const rec = (await h.store.readState()).sandboxes.find((x) => x.sandboxId === sid)
    assert.equal(rec.config.token, 'abc')

    const raw = 'Q7'
    const edited = await h.call('sandbox-config', {
      op: 'save', sandboxId: sid, configId: rec.configId, expectedConfigRevision: 1,
      config: { name: 'Own short', env: 'test', token: raw, id: 'MASK-ID', pin: 'MASK-PIN' },
    })
    assert.equal(edited.status, 200, JSON.stringify(edited.data))
    assert.equal(edited.data.config.token, '****')
    assert.notEqual(edited.data.config.token, raw)
    assert.equal(edited.text.includes(raw), false)
    assert.equal((await h.store.readState()).sandboxes.find((x) => x.sandboxId === sid).config.token, raw)

    const listed = await h.call('sandboxes', {})
    assert.equal(listed.status, 200)
    assert.equal(listed.text.includes(raw), false)
    assert.equal(Object.hasOwn(listed.data.sandboxes.find((x) => x.sandboxId === sid), 'config'), false)

    const explicit = await h.call('sandbox-config', { op: 'edit', sandboxId: sid })
    assert.equal(explicit.status, 200)
    assert.equal(explicit.data.config.token, raw)
    const tokenExplicit = await h.call('sandbox-config', { op: 'read-token', sandboxId: sid })
    assert.equal(tokenExplicit.status, 200)
    assert.equal(tokenExplicit.data.config.token, raw)

    const conflict = await h.call('sandbox-config', {
      op: 'save', sandboxId: sid, configId: rec.configId, expectedConfigRevision: 1,
      config: { name: 'Stale', env: 'test', token: raw, id: 'MASK-ID', pin: 'MASK-PIN' },
    })
    assert.equal(conflict.status, 409)
    assert.equal(conflict.text.includes(raw), false)
  } finally { await h.cleanup() }
})
