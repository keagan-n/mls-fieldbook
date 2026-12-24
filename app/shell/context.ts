import { createContext, useContext, type Dispatch, type SetStateAction } from 'react'
import { type Case, type Credential } from '../core/library'
import type { Deck } from '../core/drills'
import { type Profile, type Mode, type Session } from '../core/profile'
import { type HistoryMap, type Filter } from '../core/schedule'

export type Page = 'Study' | 'Library' | 'Exams' | 'Progress' | 'Practice' | 'Tools' | 'Review'
export type Selection = {
  area: string
  level: string
  topics: string[]
  filter: Filter
  size: number
  mode: 'Study' | 'Timed'
  search: string
}
export const selection = (area = '', topic = ''): Selection => ({
  area,
  level: '',
  topics: topic ? [topic] : [],
  filter: 'All cases',
  mode: 'Study',
  size: 10,
  search: '',
})
export const pages: Page[] = ['Study', 'Library', 'Exams', 'Progress']
export type SaveIssue = 'conflict' | 'unverified' | 'unreadable'

export type Fieldbook = {
  temporary: boolean
  profile: Profile
  update: Dispatch<SetStateAction<Profile>>
  history: HistoryMap
  now: number
  go: (p: Page, focus?: 'library') => void
  start: (set: Case[], name: string, mode: Mode, adjustOrder?: boolean) => void
  showExam: (target?: Credential) => void
  focus: (area: string, topic?: string) => void
  learn: (id: string) => void
  showResults: (s: Session) => void
  toggleSave: (id: string) => void
  startFresh: () => SaveIssue | undefined
  restore: (p: Profile) => SaveIssue | undefined
  reopenProfile: () => void
  drill: (deck: Deck, area?: string) => void
  continuous: (subjects: string[], lessonId?: string) => void
  resume: () => void
  finish: () => void
  discard: () => void
  showGuide: () => void
  goal: () => void
}
export const Context = createContext<Fieldbook | null>(null)
export function useApp() {
  const app = useContext(Context)
  if (!app) throw Error('Missing fieldbook context')
  return app
}
