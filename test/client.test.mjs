import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
function loadClient() {
  let definition
  const sandbox = { window: { __ModuleLoader__: { load(value) { definition = value } } } }
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'client.js'), 'utf8'), sandbox, { filename: 'client.js' })
  const React = {
    createElement: () => null, useEffect() {}, useMemo() {}, useRef: () => ({ current: null }),
    useState: value => [value, () => {}], useSyncExternalStore: () => null,
  }
  return definition.factory(() => React)
}

const exported = loadClient()
const { languages, languageOf, makeT, apiErrorText, descendantIds, nodePath, answerForDisplay, chunkTitle } = exported.__test

test('generated browser module registers the expected id and exposes pure helpers', () => {
  assert.equal(exported.inject.includes('slots'), true)
  assert.deepEqual(Object.keys(languages).sort(), ['en', 'zh'])
  assert.equal(languageOf('zh-CN'), 'zh')
  assert.equal(languageOf({ active: 'en-US' }), 'en')
  assert.equal(makeT('zh')('library.due', { n: 4 }), '4 张待复习')
  assert.equal(makeT('en')('library.due', { n: 4 }), '4 due for review')
})

test('Chinese and English dictionaries have the same keys and no empty values', () => {
  assert.deepEqual(Object.keys(languages.zh).sort(), Object.keys(languages.en).sort())
  for (const [key, value] of Object.entries(languages.en)) {
    assert.ok(typeof value === 'string' && value.trim().length > 0, `English key ${key} is empty`)
    assert.ok(typeof languages.zh[key] === 'string' && languages.zh[key].trim().length > 0, `Chinese key ${key} is empty`)
  }
})

test('every literal t() key used by the interface exists in both locales', () => {
  const sourceDir = path.join(ROOT, 'client-src')
  const keys = new Set()
  for (const name of fs.readdirSync(sourceDir).filter(name => name.endsWith('.js'))) {
    const source = fs.readFileSync(path.join(sourceDir, name), 'utf8')
    for (const match of source.matchAll(/\bt\('([^']+)'/g)) keys.add(match[1])
  }
  const missing = [...keys].filter(key => !(key in languages.zh) || !(key in languages.en))
  assert.deepEqual(missing, [])
  assert.ok(keys.size > 100)
})

test('error codes become localized, actionable messages', () => {
  const t = makeT('zh')
  assert.match(apiErrorText(t, { code: 'ai-unavailable', message: 'raw' }), /没有可用模型/)
  assert.equal(apiErrorText(t, { code: 'unknown-code', message: 'raw text' }), 'raw text')
})

test('the subtracted tutor and progress dashboard stay out of the bundle while practice and review remain', () => {
  const bundle = fs.readFileSync(path.join(ROOT, 'client.js'), 'utf8')
  const host = fs.readFileSync(path.join(ROOT, 'index.js'), 'utf8')
  for (const removed of ['studyApi.tutor', 'TutorDrawer', 'ProgressPane', 'tabs.progress', 'sb-msgRole', 'sb-progressGrid']) {
    assert.equal(bundle.includes(removed), false, `${removed} should not return to the generated client`)
  }
  assert.equal(host.includes("register('/tutor'"), false, 'the tutor route should not be registered')
  assert.equal(host.includes("register('/course/update'"), false, 'the dashboard-only course update route should not be registered')
  assert.equal(bundle.includes('function PracticePane'), true)
  assert.equal(bundle.includes('function ReviewPane'), true)
  assert.equal(Object.keys(languages.zh).some(key => key.startsWith('tutor.') || key.startsWith('progress.')), false)
})

test('tree helpers support the hierarchy and display helpers never expose raw ids as answers', () => {
  const nodes = [{ id: 'root', parentId: null, title: 'Root' }, { id: 'child', parentId: 'root', title: 'Child' }, { id: 'leaf', parentId: 'child', title: 'Leaf' }]
  assert.deepEqual([...descendantIds({ nodes }, 'root')], ['root', 'child', 'leaf'])
  assert.deepEqual([...descendantIds({ nodes }, 'child')], ['child', 'leaf'])
  assert.equal(nodePath({ nodes }, nodes[2]), 'Root / Child / Leaf')
  const question = { type: 'single', options: [{ id: 'a', text: 'First' }, { id: 'b', text: 'Second' }] }
  assert.equal(answerForDisplay('b', question), 'Second')
  assert.equal(answerForDisplay(['a', 'b'], { type: 'multi', options: question.options }), 'First\nSecond')
  assert.equal(chunkTitle({ chunks: [{ id: 'src-1-c2', sourceId: 'src-1' }], sources: [{ id: 'src-1', name: 'notes.md' }] }, 'src-1-c2'), 'notes.md · src-1-c2')
})
