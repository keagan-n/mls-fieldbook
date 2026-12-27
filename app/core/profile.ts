import type { Credential } from './library'

// These types are persisted in v1 profiles. Preserve IDs and original option
// indexes across releases, including cases whose choices were shuffled.
export type Plan = {
  examDate: string
  size: number
  subjects: string[]
  topics: string[]
  target?: Credential
}

export type Mode = 'Study' | 'Timed' | 'Exam'
export const reasons = [
  'New case',
  'Due review',
  'Topic review',
  'Delayed check',
  'Lesson practice',
  'Refresher',
] as const
export type Reason = (typeof reasons)[number]
export type Item = {
  id: string
  order: number[]
  pick?: number
  flagged?: boolean
  unsure?: boolean
  revealed?: boolean
  firstPick?: number
  elapsed?: number
  reason?: Reason
}
export type Stream = { subjects: string[]; topics?: string[]; lessonId?: string; lessonStart?: number }
export type Attempt = { id: string; pick: number; at: number; mode: Mode; unsure: boolean }
export type Session = {
  title: string
  mode: Mode
  items: Item[]
  phase: 'answer' | 'feedback' | 'check' | 'done'
  index: number
  started: number
  deadline?: number
  finished?: number
  expired?: boolean
  adjustOrder?: boolean
  target?: Credential
  entered?: number
  reviewStarted?: number
  stream?: Stream
}
export type Note = { reason: string; rule: string }
export type Profile = {
  version: 1
  plan?: Plan
  alternatePlan?: Plan
  log: Attempt[]
  session?: Session
  recent: Session[]
  saved: string[]
  read: string[]
  readingList?: string[]
  lastLesson?: string
  notes: Record<string, Note>
  drills?: DrillAttempt[]
  reading?: Record<string, number>
  recallFirst?: boolean
}
export type DrillAttempt = { id: string; at: number; success: boolean; unsure: boolean }
export const emptyProfile = (): Profile => ({
  version: 1,
  log: [],
  recent: [],
  saved: [],
  read: [],
  notes: {},
})
