// Copyright 2026 The Khronos Group Inc.
// SPDX-License-Identifier: Apache-2.0
//
// antora-search-groups — Antora site generator extension
//
// @antora/lunr-extension writes one search module per component/module plus
// search-index/manifest.json listing all of them. This site holds more than
// one API (Vulkan and OpenXR), and a visitor on an OpenXR page has no use for
// the Vulkan modules (or vice versa), so this extension writes one manifest
// per group next to the full one:
//
//   search-index/manifest-<group>.json   same format, `modules` limited to the
//                                         group's components, plus `group`
//
// The module files themselves are shared; only the lists differ. The search
// UI picks the manifest for the group of the page being viewed, so it only
// downloads that group's modules.
//
// Registration (antora-playbook.yml), after @antora/lunr-extension so that its
// manifest exists when this runs (listeners run in registration order):
//
//   antora:
//     extensions:
//       - require: '@antora/lunr-extension'
//       - require: ./extensions/antora-search-groups/lib/index.js
//         groups:
//           - name: openxr
//             component_prefixes: [openxr]
//           - name: vulkan        # no prefixes: takes every other component
//
// A module goes to the first group whose prefixes match its component. A group
// without prefixes takes the modules no other group claimed.

'use strict'

const MANIFEST_PATH = 'search-index/manifest.json'

function normalizeGroups (groups) {
  if (!Array.isArray(groups) || groups.length === 0) {
    throw new Error('antora-search-groups: `groups` must be a non-empty list')
  }
  const names = new Set()
  const normalized = groups.map((group) => {
    // Antora camelCases extension config keys, so the playbook's
    // component_prefixes arrives as componentPrefixes.
    const { name } = group || {}
    const prefixes = (group && (group.componentPrefixes || group.component_prefixes)) || []
    if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(name)) {
      throw new Error(`antora-search-groups: invalid group name ${JSON.stringify(name)} (lowercase letters, digits, dashes)`)
    }
    if (names.has(name)) throw new Error(`antora-search-groups: duplicate group name ${name}`)
    names.add(name)
    if (!Array.isArray(prefixes) || !prefixes.every((it) => typeof it === 'string' && it)) {
      throw new Error(`antora-search-groups: component_prefixes of ${name} must be a list of non-empty strings`)
    }
    return { name, prefixes }
  })
  if (normalized.filter((group) => group.prefixes.length === 0).length > 1) {
    throw new Error('antora-search-groups: at most one group may omit component_prefixes (the catch-all)')
  }
  return normalized
}

/**
 * Group name for a component: the first group with a matching prefix, else the
 * catch-all group, else undefined.
 */
function groupOf (component, groups) {
  const claimed = groups.find((group) => group.prefixes.some((prefix) => component.startsWith(prefix)))
  if (claimed) return claimed.name
  const catchAll = groups.find((group) => group.prefixes.length === 0)
  return catchAll && catchAll.name
}

/**
 * Splits a parsed manifest into { [groupName]: manifestObject }. Every group
 * gets a manifest, even when it ends up with no modules.
 */
function splitManifest (manifest, groups) {
  const result = {}
  for (const group of groups) result[group.name] = { ...manifest, group: group.name, modules: [] }
  for (const mod of manifest.modules || []) {
    const name = groupOf(mod.component || '', groups)
    if (name) result[name].modules.push(mod)
  }
  return result
}

function register ({ config: { groups } }) {
  const normalized = normalizeGroups(groups)
  this.on('beforePublish', ({ siteCatalog }) => {
    const file = siteCatalog.getFiles().find((it) => it.out && it.out.path === MANIFEST_PATH)
    // No manifest (e.g. search disabled): nothing to split.
    if (!file) return
    const split = splitManifest(JSON.parse(file.contents.toString()), normalized)
    for (const [name, manifest] of Object.entries(split)) {
      const outPath = `search-index/manifest-${name}.json`
      siteCatalog.addFile({
        contents: Buffer.from(JSON.stringify(manifest)),
        src: { stem: `search-index-manifest-${name}` },
        out: { path: outPath },
        pub: { url: `/${outPath}`, rootPath: '' },
      })
    }
  })
}

module.exports = { register, normalizeGroups, groupOf, splitManifest }
