// Copyright 2026 The Khronos Group Inc.
// SPDX-License-Identifier: Apache-2.0
'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const { register, normalizeGroups, groupOf, splitManifest } = require('../lib/index.js')

const groups = normalizeGroups([
  { name: 'openxr', component_prefixes: ['openxr'] },
  { name: 'vulkan' },
])

const manifest = {
  version: 1,
  languages: ['en'],
  modules: [
    { id: 'spec-root', component: 'spec', docs: 3 },
    { id: 'openxr-root', component: 'openxr', docs: 2 },
    { id: 'refpages-root', component: 'refpages', docs: 5 },
  ],
}

describe('normalizeGroups', () => {
  it('rejects an empty or missing list', () => {
    assert.throws(() => normalizeGroups(undefined), /non-empty list/)
    assert.throws(() => normalizeGroups([]), /non-empty list/)
  })
  it('rejects bad and duplicate names', () => {
    assert.throws(() => normalizeGroups([{ name: 'Bad Name' }]), /invalid group name/)
    assert.throws(() => normalizeGroups([{ name: 'a', component_prefixes: ['x'] }, { name: 'a' }]), /duplicate/)
  })
  it('accepts the camelCased key Antora passes to extensions', () => {
    const g = normalizeGroups([{ name: 'openxr', componentPrefixes: ['openxr'] }, { name: 'vulkan' }])
    assert.deepEqual(g[0].prefixes, ['openxr'])
    assert.equal(groupOf('spec', g), 'vulkan')
  })
  it('allows at most one catch-all', () => {
    assert.throws(() => normalizeGroups([{ name: 'a' }, { name: 'b' }]), /at most one/)
  })
})

describe('groupOf', () => {
  it('uses the matching prefix, else the catch-all', () => {
    assert.equal(groupOf('openxr', groups), 'openxr')
    assert.equal(groupOf('openxr-refpages', groups), 'openxr')
    assert.equal(groupOf('spec', groups), 'vulkan')
  })
  it('is undefined with no catch-all and no match', () => {
    assert.equal(groupOf('spec', normalizeGroups([{ name: 'openxr', component_prefixes: ['openxr'] }])), undefined)
  })
})

describe('splitManifest', () => {
  it('keeps each group to its own modules and records the group', () => {
    const split = splitManifest(manifest, groups)
    assert.deepEqual(split.openxr.modules.map((m) => m.id), ['openxr-root'])
    assert.deepEqual(split.vulkan.modules.map((m) => m.id), ['spec-root', 'refpages-root'])
    assert.equal(split.openxr.group, 'openxr')
    assert.equal(split.vulkan.version, 1)
  })
  it('does not mutate the source manifest', () => {
    const before = JSON.stringify(manifest)
    splitManifest(manifest, groups)
    assert.equal(JSON.stringify(manifest), before)
  })
})

describe('register', () => {
  function run (files) {
    const added = []
    let listener
    register.call({ on: (name, fn) => { assert.equal(name, 'beforePublish'); listener = fn } }, {
      config: { groups: [{ name: 'openxr', component_prefixes: ['openxr'] }, { name: 'vulkan' }] },
    })
    listener({ siteCatalog: { getFiles: () => files, addFile: (f) => added.push(f) } })
    return added
  }
  it('adds one manifest per group next to the full one', () => {
    const added = run([
      { out: { path: 'index.html' }, contents: Buffer.from('x') },
      { out: { path: 'search-index/manifest.json' }, contents: Buffer.from(JSON.stringify(manifest)) },
    ])
    assert.deepEqual(added.map((f) => f.out.path).sort(), ['search-index/manifest-openxr.json', 'search-index/manifest-vulkan.json'])
    assert.equal(added[0].pub.url, `/${added[0].out.path}`)
    const openxr = JSON.parse(added.find((f) => f.out.path.endsWith('openxr.json')).contents)
    assert.deepEqual(openxr.modules.map((m) => m.id), ['openxr-root'])
  })
  it('does nothing without a manifest', () => {
    assert.deepEqual(run([{ out: { path: 'index.html' }, contents: Buffer.from('x') }]), [])
  })
})
