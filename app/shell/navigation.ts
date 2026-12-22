import type { Page } from './context'

export const libraryPages: Page[] = ['Library', 'Tools', 'Practice']
export const navTitle = (p: Page) =>
  p === 'Library'
    ? 'Lessons'
    : p === 'Tools'
      ? 'Study tools'
      : p === 'Practice'
        ? 'Custom practice'
        : p === 'Progress'
          ? 'Overview'
          : 'Review & notes'
