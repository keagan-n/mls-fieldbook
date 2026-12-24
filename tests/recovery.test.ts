import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { emptyProfile } from '../app/core/profile'
import { parseProfile, missingLibrary } from '../app/core/validateProfile'
import { prepareLocalLibrary } from '../app/core/localLibrary'
import { loadProfile, persist, updateSnapshot } from '../app/platform/storage'

const id = 'LX' + 'a'.repeat(20)
const item = { id, order: [2, 0, 3, 1] }
const session = { mode: 'Study', started: 5, title: 'Study', items: [item], phase: 'answer', index: 0 }
const attempt = { id, mode: 'Study', at: 5, unsure: false, pick: 1 }
const profile = { ...emptyProfile(), log: [attempt], session }
const original = JSON.stringify(profile, null, 2) + '\n'
let raw: string | null

beforeEach(() => {
  raw = original
  vi.stubGlobal('localStorage', {
    getItem: () => raw,
    setItem: (_key: string, next: string) => {
      raw = next
    },
  })
})
afterEach(() => vi.unstubAllGlobals())

it('protects the exact profile until all local cases are available', () => {
  const { recovery } = loadProfile()
  expect(recovery).toMatchObject({ raw: original, answers: 1, missing: 1 })
  expect(() => parseProfile(original)).toThrow()
  expect(updateSnapshot(emptyProfile(), recovery)).toBe(original)
  expect(raw).toBe(original)
  const records = prepareLocalLibrary(
    JSON.stringify({
      version: 1,
      figures: {},
      items: [
        {
          id,
          lessonId: 'chem-glucose',
          stem: 'Synthetic',
          options: ['one', 'two', 'three', 'four'],
          explanation: 'Example',
        },
      ],
    }),
  ).records
  expect(parseProfile(original, records)).toEqual(profile)
  expect(() => parseProfile(original, new Map())).toThrow()
  raw += ' '
  expect(updateSnapshot(emptyProfile(), recovery)).toBeUndefined()
  expect(() => persist(emptyProfile(), original)).toThrow()
  expect(raw).toBe(original + ' ')
})

it('recognizes every source of local references without relaxing normal validation', () => {
  for (const part of [
    { saved: [id] },
    { notes: { [id]: { rule: '', reason: '' } } },
    { log: [attempt] },
    { session },
    { recent: [{ ...session, phase: 'done', finished: 10, items: [{ ...item, pick: 0 }] }] },
  ])
    expect(missingLibrary(JSON.stringify({ ...emptyProfile(), ...part }))?.missing).toBe(1)
  for (const part of [
    { log: [{ ...attempt, pick: 4 }] },
    { saved: ['missing'] },
    { saved: [[id]] },
    { session: { ...session, index: 3 } },
    { notes: { [id]: null } },
  ]) {
    raw = JSON.stringify({ ...profile, ...part })
    expect(loadProfile().recovery).toBeUndefined()
    expect(loadProfile().warning).toBeTruthy()
  }
})

it('blocks updates during missing-library timed sessions, even after the deadline', () => {
  raw = JSON.stringify({ ...profile, session: { ...session, mode: 'Exam', deadline: 90005 } })
  const { recovery } = loadProfile()
  expect(recovery?.deadline).toBe(90005)
  expect(updateSnapshot(emptyProfile(), recovery)).toBeUndefined()
})

it('can start fresh from an unreadable profile with no export or storage-wide clear', () => {
  raw = '{'
  const initial = loadProfile()
  expect(initial.warning).toBeTruthy()
  persist(emptyProfile(), initial.raw)
  expect(loadProfile().warning).toBe('')
  expect(raw).toBe(JSON.stringify(emptyProfile()))
})

it('does not report a successful replacement if storage silently ignored it', () => {
  vi.spyOn(localStorage, 'setItem').mockImplementation(() => {})
  expect(() => persist(emptyProfile(), original)).toThrow()
  expect(raw).toBe(original)
})

it('leaves a newer snapshot and unrelated storage alone during a stale reset', () => {
  const set = vi.spyOn(localStorage, 'setItem')
  raw = original + ' '
  expect(() => persist(emptyProfile(), original)).toThrow()
  expect(() => persist(emptyProfile(), undefined)).toThrow()
  expect(set).not.toHaveBeenCalled()
})
