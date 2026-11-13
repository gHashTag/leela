import { existsSync, readFileSync } from 'fs'
import { join } from 'path'

import {
  CURRENT_RULESET_VERSION,
  FIXTURE_CORPUS,
  RULESET_VERSIONS,
  SPEC_VERSION_MARKER
} from './rulesetVersion'

/**
 * The versioned contract, held against the artefacts: the spec must carry
 * the version marker, both frozen corpora must exist and must declare
 * `lila_v1`, and no other version may exist until a product decision
 * creates one.
 */

const repoRoot = (() => {
  let dir = __dirname
  while (dir !== join(dir, '..')) {
    if (existsSync(join(dir, 'ios', 'storekit'))) return dir
    dir = join(dir, '..')
  }
  throw new Error('repository root not found')
})()

const specText = readFileSync(join(__dirname, 'lila.t27'), 'utf8')

describe('the ruleset version contract', () => {
  it('has exactly one frozen version: lila_v1', () => {
    expect(RULESET_VERSIONS).toEqual(['lila_v1'])
    expect(CURRENT_RULESET_VERSION).toBe('lila_v1')
  })

  it('is declared inside the T27 spec', () => {
    expect(specText).toContain(SPEC_VERSION_MARKER)
  })

  it('both frozen corpora declare lila_v1', () => {
    for (const corpus of Object.values(FIXTURE_CORPUS)) {
      const file = join(repoRoot, corpus)
      expect(existsSync(file)).toBe(true)
      const parsed = JSON.parse(readFileSync(file, 'utf8'))
      expect(parsed.rulesetVersion).toBe('lila_v1')
    }
  })

  it('carries no unreleased version', () => {
    expect(RULESET_VERSIONS).not.toContain('lila_v2')
  })
})
