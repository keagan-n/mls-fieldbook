// Engine-only fixture for exercising the former full-size plans, slots and
// stream transitions. It never loads or reconstructs retired question prose.
import type fixture from '../content/history.json'
import { vi } from 'vitest'

vi.mock('../app/generated.json?raw', async (importOriginal) => {
  const { default: raw } = await importOriginal<{ default: string }>()
  const bundle = JSON.parse(raw)
  const { topics, cases, forms, amtForm } = bundle.history as typeof fixture
  const lessons = topics.map((t) => ({
    ...t,
    objective: 'Fixture ' + t.id,
    sections: [],
    sources: [],
    example: { prompt: 'Example ' + t.id, solution: 'Example solution' },
    walkthrough: {
      prompt: 'Walkthrough ' + t.id,
      steps: ['A first step', 'A second step', 'A final step'],
    },
    recall: { prompt: 'Recall this fixture ' + t.id, solution: 'Test recall ' + t.id },
  }))
  const bank = cases.map((q) => ({
    ...q,
    area: lessons.find((l) => l.id === q.lessonId)!.area,
    topic: q.lessonId,
    stem: 'Test ' + q.id,
    options: ['One', 'Two', 'Three', 'Four'],
    why: ['A', 'B', 'C', 'D'],
    sources: [],
  }))
  const amtAreas = [...new Set(cases.map((q) => q.amtArea).filter(Boolean))].map((name) => {
    const group = bank.filter((q) => q.amtArea === name)
    return { name, count: group.length, area: group[0].area }
  })
  return {
    default: JSON.stringify({
      ...bundle,
      mockCases: [],
      libraryExams: [],
      lessons,
      cases: bank,
      forms,
      amtForm,
      amtAreas,
    }),
  }
})
