import { it, expect, describe } from 'vitest'
import { saturation, remaining } from '../app/core/models'
import { lessonMap } from '../app/core/library'

describe('Lesson figures', () => {
  it('locates the halfway point of the oxygen curve and compares affinity at a fixed pressure', () => {
    for (const p of [18, 26, 32, 38]) {
      expect(saturation(p, p)).toBeCloseTo(50)
      expect(saturation(0, p)).toBe(0)
      expect(saturation(40, p)).toBeGreaterThan(saturation(30, p))
      expect(saturation(95, p)).toBeLessThan(100)
    }
    expect(saturation(32, 32)).toBeLessThan(saturation(32, 26))
    expect(saturation(32, 26)).toBeLessThan(saturation(32, 22))
  })
  it('models declining absolute removal for equal volume increments', () => {
    expect(remaining(0)).toBe(100)
    expect(remaining(1)).toBeCloseTo(36.788, 3)
    expect(remaining(2)).toBeCloseTo(13.534, 3)
    expect(remaining(2) / remaining(1)).toBeCloseTo(remaining(1) / 100)
    expect(remaining(1) - remaining(2)).toBeLessThan(remaining(0) - remaining(1))
  })
  it('links all interactive examples to existing lessons', () => {
    const examples = [
      'chem-acid',
      'chem-affinity',
      'heme-indices',
      'heme-separation',
      'blood-panels',
      'blood-plasma-exchange',
      'ops-qc',
    ]
    for (const id of examples) expect(lessonMap.get(id)?.sources.length).toBeGreaterThan(0)
  })
})
