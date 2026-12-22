// T107-03 client VM: template list masking, explicit raw read/edit, CAS conflict
// preservation, explicit reload, and new-template payload shape.
import test from 'node:test'
import assert from 'node:assert/strict'
import { setupRuntime, saveTemplate, CONFIG_A, CONFIG_B, CONFIG_C, TOKEN_A, TOKEN_B, TOKEN_C } from './helpers.mjs'
import {
  mountClient, runtimeFetch, nodes, input, byAria, byText, alerts, textOf,
} from './client-harness.mjs'

const editTips = (tree) => nodes(tree).filter((n) => typeof n.type === 'function' && n.type.name === 'TipBtn' && n.props?.tip === 'config.edit')
const t = (key) => key
const TOKEN_NEW = 'SYNTHETIC-T107-UI-NEW-TOKEN-71b2'

test('T107 UI templates: masked list, explicit single read, plain editable token, conflict is not merged, reload is explicit', async () => {
  const h = await setupRuntime()
  let m
  try {
    const a = await saveTemplate(h.call, CONFIG_A)
    const b = await saveTemplate(h.call, CONFIG_B)
    const mock = runtimeFetch(h)
    let saved = 0
    m = mountClient('TemplateSection', { t, onSaved: () => { saved++ } }, mock.mockFetch)
    let tree = await m.settle((x) => editTips(x).length === 2, 'two template rows')
    assert.equal(mock.calls.length, 1)
    assert.deepEqual(mock.calls[0], { url: '/api/xbox-sandbox/templates', name: 'templates', method: 'POST', body: {} })
    assert.equal(JSON.stringify(tree).includes(TOKEN_A), false)
    assert.equal(JSON.stringify(tree).includes(TOKEN_B), false)
    assert.equal(textOf(tree).includes('****'), true)
    assert.equal(input(tree, 'config.token'), undefined)
    assert.equal(m.logs.join('\n').includes(TOKEN_A), false)

    const opener = editTips(tree)[0]
    await opener.props.onClick()
    tree = await m.settle((x) => !!input(x, 'config.token') && input(x, 'config.token').props.value === TOKEN_A, 'explicit raw read form')
    assert.equal(mock.calls.length, 2)
    assert.deepEqual(mock.calls[1].body, { op: 'read', templateId: a.templateId })
    assert.equal(JSON.stringify(mock.calls[1].body).includes(TOKEN_A), false)
    const tokenInput = input(tree, 'config.token')
    assert.equal(tokenInput.props.type, 'text')
    assert.equal(tokenInput.props.value, TOKEN_A)
    assert.equal(tokenInput.props.readOnly, undefined)
    assert.equal(tokenInput.props.disabled, false)
    assert.equal(tokenInput.props.autoComplete, 'off')
    assert.equal(tokenInput.props.spellCheck, false)
    assert.equal(typeof tokenInput.props.onChange, 'function')
    assert.equal(JSON.stringify(tree).includes(TOKEN_B), false)
    assert.equal(m.logs.join('\n').includes(TOKEN_A), false)

    // Edit name; blanking token means "keep existing raw" on the server.
    input(tree, 'config.name').props.onChange({ target: { value: 'Alpha edited in UI' } })
    input(tree, 'config.token').props.onChange({ target: { value: '' } })
    tree = await m.settle((x) => input(x, 'config.token').props.value === '' && input(x, 'config.name').props.value === 'Alpha edited in UI', 'edited inputs')
    await byAria(tree, 'config.save').props.onClick()
    tree = await m.settle((x) => !input(x, 'config.token'), 'save returns to masked list')
    const saveCall = mock.calls.filter((c) => c.body.op === 'save').at(-1)
    assert.deepEqual(saveCall.body, {
      op: 'save', templateId: a.templateId, expectedTemplateRevision: 1,
      template: { name: 'Alpha edited in UI', env: 'test', token: '', id: CONFIG_A.id, pin: CONFIG_A.pin },
    })
    assert.equal(saveCall.body.template.token, '')
    assert.equal(saved, 1)
    assert.equal(textOf(tree).includes('Alpha edited in UI'), true)
    assert.equal(JSON.stringify(tree).includes(TOKEN_A), false)
    let doc = await h.store.readTemplates()
    assert.equal(doc.templates.find((x) => x.templateId === a.templateId).token, TOKEN_A)
    assert.equal(doc.templates.find((x) => x.templateId === a.templateId).revision, 2)

    // Open at revision 2, then another writer advances the template to revision 3.
    await editTips(tree)[0].props.onClick()
    tree = await m.settle((x) => !!input(x, 'config.token') && input(x, 'config.token').props.value === TOKEN_A, 'second raw read')
    input(tree, 'config.name').props.onChange({ target: { value: 'LOCAL CONFLICT INPUT MUST STAY' } })
    input(tree, 'config.token').props.onChange({ target: { value: TOKEN_NEW } })
    const external = await h.call('templates', { op: 'save', templateId: a.templateId, expectedTemplateRevision: 2, template: { ...CONFIG_C, name: 'Server moved ahead' } })
    assert.equal(external.status, 200)
    const readsBefore = mock.calls.filter((c) => c.body.op === 'read').length
    await byAria(tree, 'config.save').props.onClick()
    tree = await m.settle((x) => alerts(x).some((a) => a.includes('修改') || a.includes('conflict') || a.includes('刷新')), 'conflict alert')
    assert.equal(input(tree, 'config.name').props.value, 'LOCAL CONFLICT INPUT MUST STAY')
    assert.equal(input(tree, 'config.token').props.value, TOKEN_NEW)
    assert.equal(mock.calls.filter((c) => c.body.op === 'read').length, readsBefore, '409 must not auto-read or overwrite')
    assert.equal(JSON.stringify(tree).includes(TOKEN_C), false)
    doc = await h.store.readTemplates()
    assert.equal(doc.templates.find((x) => x.templateId === a.templateId).name, 'Server moved ahead')
    assert.equal(doc.templates.find((x) => x.templateId === a.templateId).token, TOKEN_C)

    // Only this explicit action discards local input and reveals the new raw value.
    const reload = byText(tree, 'config.reload')
    assert.ok(reload, 'reload offered after conflict')
    await reload.props.onClick()
    tree = await m.settle((x) => input(x, 'config.token')?.props.value === TOKEN_C && input(x, 'config.name')?.props.value === 'Server moved ahead', 'explicit reload')
    assert.equal(mock.calls.filter((c) => c.body.op === 'read').length, readsBefore + 1)
    assert.equal(m.logs.join('\n').includes(TOKEN_C), false)
    await byAria(tree, 'config.cancel').props.onClick()
    tree = await m.settle((x) => !input(x, 'config.token'), 'cancel clears plaintext')
    assert.equal(JSON.stringify(tree).includes(TOKEN_C), false)
    assert.equal(JSON.stringify(tree).includes(TOKEN_NEW), false)
  } finally { m?.dispose(); await h.cleanup() }
})

test('T107 UI templates: new template requires raw token and never sends edit-only fields', async () => {
  const h = await setupRuntime()
  let m
  try {
    const mock = runtimeFetch(h)
    m = mountClient('TemplateSection', { t }, mock.mockFetch)
    let tree = await m.settle((x) => textOf(x).includes('config.empty'), 'empty template list')
    assert.equal(editTips(tree).length, 0)
    assert.ok(byAria(tree, 'template.addTitle'))
    await byAria(tree, 'template.addTitle').props.onClick()
    tree = await m.settle((x) => !!input(x, 'config.token') && input(x, 'config.token').props.value === '', 'new empty form')
    assert.equal(input(tree, 'config.token').props.type, 'text')
    input(tree, 'config.name').props.onChange({ target: { value: 'UI-created template' } })
    input(tree, 'config.token').props.onChange({ target: { value: TOKEN_NEW } })
    input(tree, 'config.id').props.onChange({ target: { value: 'UI-APP' } })
    input(tree, 'config.pin').props.onChange({ target: { value: 'UI-PIN' } })
    tree = await m.settle((x) => input(x, 'config.token').props.value === TOKEN_NEW, 'new form filled')
    await byAria(tree, 'config.save').props.onClick()
    tree = await m.settle((x) => !input(x, 'config.token') && textOf(x).includes('UI-created template'), 'new template saved and masked')
    const save = mock.calls.find((c) => c.body.op === 'save')
    assert.deepEqual(save.body, { op: 'save', template: { name: 'UI-created template', env: 'test', token: TOKEN_NEW, id: 'UI-APP', pin: 'UI-PIN' } })
    assert.equal('templateId' in save.body, false)
    assert.equal('expectedTemplateRevision' in save.body, false)
    assert.equal(JSON.stringify(tree).includes(TOKEN_NEW), false)
    const doc = await h.store.readTemplates()
    assert.equal(doc.templates.length, 1)
    assert.equal(doc.templates[0].token, TOKEN_NEW)
    assert.equal(doc.defaultTemplateId, doc.templates[0].templateId)
  } finally { m?.dispose(); await h.cleanup() }
})
