// T111-03 regression: the inline "取消编辑" button cancels the editor only.
// The row's real delete control remains a × TipBtn labelled "删除模板" and
// sends the CAS delete. Dynamic VM handlers, requests and store state checked
// for both Chinese and English inline/locale-JSON wording.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setupRuntime, saveTemplate, CONFIG_A, TOKEN_A } from './helpers.mjs'
import {
  mountClient, runtimeFetch, nodes, input, byText, byTip, textOf,
} from './client-harness.mjs'

const UNSAVED_NAME = 'SYNTHETIC T111 UNSAVED NAME'
const UNSAVED_TOKEN = 'SYNTHETIC-T111-UNSAVED-TOKEN-f7a2'
const EXPECTED = {
  zh: { cancelEdit: '取消编辑', remove: '删除模板' },
  en: { cancelEdit: 'Cancel editing', remove: 'Delete this template' },
}

test('T111 template editor: cancel-edit wording does not issue delete; row × sends real CAS delete (zh/en inline + JSON)', async () => {
  for (const lang of ['zh', 'en']) {
    const h = await setupRuntime()
    let m
    try {
      const saved = await saveTemplate(h.call, CONFIG_A)
      const mock = runtimeFetch(h)
      const t = (key) => m?.locales?.[lang]?.[key] ?? key
      m = mountClient('TemplateSection', { t }, mock.mockFetch)
      let tree = await m.settle(
        (x) => !!byTip(x, t('config.edit')) && !!byTip(x, t('config.remove')),
        'translated template row',
      )

      const inline = m.locales?.[lang]
      assert.ok(inline, `inline ${lang} table exposed in VM`)
      const disk = JSON.parse(readFileSync(new URL(`../locale/${lang}.json`, import.meta.url), 'utf8'))
      for (const [key, value] of Object.entries(inline)) {
        assert.equal(disk[key], value, `${lang} locale JSON matches inline ${key}`)
      }
      assert.equal(inline['config.cancelEdit'], EXPECTED[lang].cancelEdit)
      assert.equal(inline['config.remove'], EXPECTED[lang].remove)
      assert.notEqual(inline['config.cancelEdit'], inline['config.remove'], 'cancel-edit cannot use delete wording')
      assert.equal(byTip(tree, EXPECTED[lang].remove)?.props?.danger, true, 'row × keeps the real delete tip')

      await byTip(tree, t('config.edit')).props.onClick()
      tree = await m.settle(
        (x) => input(x, 'config.token')?.props?.value === TOKEN_A,
        'explicit raw template edit form',
      )
      assert.equal(input(tree, 'config.token').props.value, TOKEN_A)
      const callsBeforeEdit = mock.calls.length
      assert.equal(mock.calls.at(-1).body.op, 'read')

      input(tree, 'config.name').props.onChange({ target: { value: UNSAVED_NAME } })
      input(tree, 'config.token').props.onChange({ target: { value: UNSAVED_TOKEN } })
      tree = await m.settle(
        (x) => input(x, 'config.name').props.value === UNSAVED_NAME &&
          input(x, 'config.token').props.value === UNSAVED_TOKEN,
        'unsaved local edits in form',
      )
      const cancel = byText(tree, EXPECTED[lang].cancelEdit)
      assert.ok(cancel, `editor has the ${lang} cancel-edit button`)
      assert.equal(cancel.props.type, 'button')
      assert.equal(cancel.props['aria-label'], EXPECTED[lang].cancelEdit)
      assert.notEqual(textOf(cancel), EXPECTED[lang].remove)
      const docBeforeCancel = await h.store.readTemplates()
      await cancel.props.onClick()
      tree = await m.settle((x) => !input(x, 'config.token'), 'cancel-edit closes editor without deletion')
      assert.equal(mock.calls.length, callsBeforeEdit, 'cancel-edit makes no request at all')
      assert.deepEqual(mock.calls.slice(callsBeforeEdit).map((c) => c.body.op), [])
      assert.deepEqual(await h.store.readTemplates(), docBeforeCancel, 'cancel-edit changed no template state')
      assert.equal(textOf(tree).includes(UNSAVED_NAME), false, 'unsaved name discarded')
      assert.equal(JSON.stringify(tree).includes(UNSAVED_TOKEN), false, 'unsaved raw token discarded')
      assert.equal(JSON.stringify(tree).includes(TOKEN_A), false, 'raw token cleared from closed form')
      assert.ok(byTip(tree, EXPECTED[lang].remove), 'template still listed after cancel-edit')

      // The actual row × handler must still call the runtime delete with the
      // template id and the optimistic-concurrency revision.
      const rowDeletes = nodes(tree).filter((n) => typeof n.type === 'function' &&
        n.type.name === 'TipBtn' && n.props?.tip === EXPECTED[lang].remove)
      assert.equal(rowDeletes.length, 1)
      await rowDeletes[0].props.onClick()
      tree = await m.settle(
        (x) => byTip(x, EXPECTED[lang].remove) === undefined && textOf(x).includes(t('config.empty')),
        'row × deletes template and returns to empty list',
      )
      const deleteCalls = mock.calls.filter((c) => c.body.op === 'delete')
      assert.equal(deleteCalls.length, 1, 'exactly one real delete request')
      assert.deepEqual(deleteCalls[0].body, {
        op: 'delete', templateId: saved.templateId, expectedTemplateRevision: saved.revision,
      })
      const afterDelete = await h.store.readTemplates()
      assert.equal(afterDelete.templates.length, 0)
      assert.equal(afterDelete.defaultTemplateId, '')
      assert.equal(JSON.stringify(tree).includes(UNSAVED_TOKEN), false)
    } finally {
      m?.dispose()
      await h.cleanup()
    }
  }
})
