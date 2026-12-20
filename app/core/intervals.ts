import { lessonMap } from './library'

// Exam-only numeric study targets checked against the BOC MLS guideline,
// revision 2026-06-09, pp. 14–17. No patient-specific interpretation.
type Band = [unit: string, low: number, high: number]
type Limit = [unit: string, threshold: number, sign: '<' | '>' | '≤' | '=']
export type Interval = Band | Limit
function range(key: string, lessonId: string, title: string, first: Interval, second?: Interval) {
  const lesson = lessonMap.get(lessonId)
  if (!lesson) throw Error('Missing range lesson ' + lessonId)
  const units: Interval[] = second ? [first, second] : [first]
  return { id: 'range-' + key, lessonId, area: lesson.area, title, units }
}
export const intervals = [
  range('sodium', 'chem-water', 'Sodium', ['mmol/L', 136, 145]),
  range('potassium', 'chem-minerals', 'Potassium', ['mmol/L', 3.5, 5.1]),
  range('chloride', 'chem-acid', 'Chloride', ['mmol/L', 98, 107]),
  range('co2', 'chem-acid', 'Total CO₂', ['mmol/L', 22, 33]),
  range('creatinine', 'chem-nitrogen', 'Creatinine', ['mg/dL', 0.8, 1.2], ['µmol/L', 71, 106]),
  range('bun', 'chem-nitrogen', 'Blood urea nitrogen', ['mg/dL', 6, 20], ['mmol/L', 2.1, 7.1]),
  range('glucose', 'chem-glucose', 'Fasting glucose', ['mg/dL', 74, 100], ['mmol/L', 4.1, 5.6]),
  range('a1c', 'chem-glucose', 'HbA1c', ['%', 5.7, '<'], ['mmol/mol', 39, '<']),
  range('haptoglobin', 'chem-protein', 'Haptoglobin', ['mg/dL', 30, 200], ['g/L', 0.3, 2]),
  range('ph', 'chem-acid', 'Arterial pH', ['', 7.35, 7.45]),
  range('pco2', 'chem-acid', 'Arterial PCO₂', ['mm Hg', 35, 44], ['kPa', 4.7, 5.9]),
  range('po2', 'chem-integrity', 'Arterial PO₂', ['mm Hg', 80, '>'], ['kPa', 10.6, '>']),
  range('saturation', 'chem-integrity', 'Arterial oxygen saturation', ['%', 95, '>']),
  range('bicarbonate', 'chem-acid', 'Arterial bicarbonate', ['mmol/L', 23, 29]),
  range('rbc', 'heme-indices', 'Red cell count', ['× 10⁶/µL', 4, 6], ['× 10¹²/L', 4, 6]),
  range('hgb', 'heme-indices', 'Hemoglobin', ['g/dL', 12, 18], ['g/L', 120, 180]),
  range('hct', 'heme-indices', 'Hematocrit', ['%', 35, 50], ['L/L', 0.35, 0.5]),
  range('mcv', 'heme-indices', 'Mean corpuscular volume', ['fL', 76, 100]),
  range('mch', 'heme-indices', 'Mean corpuscular hemoglobin', ['pg', 26, 34]),
  range(
    'mchc',
    'heme-indices',
    'Mean corpuscular hemoglobin concentration',
    ['g/dL', 32, 36],
    ['g/L', 320, 360],
  ),
  range(
    'rdw',
    'heme-indices',
    'Red cell distribution width (CV)',
    ['%', 11.5, 14.5],
    ['fraction', 0.115, 0.145],
  ),
  range(
    'reticulocytes',
    'heme-reticulocytes',
    'Absolute reticulocyte count',
    ['× 10³/µL', 20, 115],
    ['× 10⁹/L', 20, 115],
  ),
  range(
    'reticpct',
    'heme-reticulocytes',
    'Relative reticulocyte count',
    ['%', 0.5, 2.5],
    ['fraction', 0.005, 0.025],
  ),
  range('nrbc', 'heme-differential', 'Circulating nucleated red cells', ['nRBC per 100 WBC', 0, '=']),
  range('platelets', 'heme-platelets', 'Platelet count', ['× 10³/µL', 150, 450], ['× 10⁹/L', 150, 450]),
  range(
    'wbc',
    'heme-differential',
    'Total white cell count',
    ['× 10³/µL', 3.6, 10.6],
    ['× 10⁹/L', 3.6, 10.6],
  ),
  ...(
    [
      ['Neutrophil', 1.7, 7.5, 50, 70],
      ['Lymphocyte', 1, 3.2, 18, 42],
      ['Monocyte', 0.1, 1.3, 2, 11],
      ['Eosinophil', 0, 0.3, 1, 3],
      ['Basophil', 0, 0.2, 0, 2],
    ] as const
  ).flatMap(([type, low, high, a, b]) => [
    range(
      type.toLowerCase(),
      'heme-differential',
      type + ' count',
      ['× 10³/µL', low, high],
      ['× 10⁹/L', low, high],
    ),
    range(
      type.toLowerCase() + 'pct',
      'heme-differential',
      type + ' proportion',
      ['%', a, b],
      ['fraction', a / 100, b / 100],
    ),
  ]),
  range('csf-glucose', 'urine-csf', 'CSF glucose', ['mg/dL', 50, 80], ['mmol/L', 2.8, 4.4]),
  range('csf-protein', 'urine-csf', 'CSF protein', ['mg/dL', 15, 45], ['mg/L', 150, 450]),
  range('csf-rbc', 'urine-csf', 'CSF red cells', ['cells/µL', 0, 5], ['× 10⁶/L', 0, 5]),
  range('csf-wbc', 'urine-csf', 'CSF white cells', ['cells/µL', 0, 5], ['× 10⁶/L', 0, 5]),
  range('specific-gravity', 'urine-chemistry', 'Urine specific gravity', ['', 1.003, 1.035]),
  range('urine-ph', 'urine-chemistry', 'Urine pH', ['', 4.5, 8]),
  range(
    'urine-protein',
    'urine-chemistry',
    'Urine protein, quantitative',
    ['mg/dL', 10, '<'],
    ['g/L', 0.1, '<'],
  ),
  range(
    'urine-glucose',
    'urine-chemistry',
    'Urine glucose, quantitative',
    ['mg/dL', 15, '≤'],
    ['mmol/L', 0.8, '≤'],
  ),
  range(
    'urine-urobilinogen',
    'urine-chemistry',
    'Urine urobilinogen',
    ['EU', 1, '<'],
    ['µmol/L', 17, '<'],
  ),
  range(
    'urine-ketones',
    'urine-chemistry',
    'Urine ketones, quantitative',
    ['mg/dL', 5, '<'],
    ['mmol/L', 0.5, '<'],
  ),
  range('urine-rbc', 'urine-sediment', 'Urine red cells', ['per HPF', 0, 3]),
  range('urine-wbc', 'urine-sediment', 'Urine white cells', ['per HPF', 0, 8]),
  range('urine-hyaline', 'urine-sediment', 'Hyaline casts', ['per LPF', 0, 2]),
  range('urine-epithelial', 'urine-sediment', 'Urine epithelial cells', ['per HPF', 0, 5]),
  range('semen-ph', 'urine-special', 'Seminal fluid pH', ['', 7.2, 8]),
  range('semen-volume', 'urine-special', 'Seminal fluid volume', ['mL', 2, 5]),
  range(
    'semen-wbc',
    'urine-special',
    'Seminal fluid white cells',
    ['× 10⁶/mL', 1, '<'],
    ['× 10⁹/L', 1, '<'],
  ),
  range('liquefaction', 'urine-special', 'Seminal fluid liquefaction time', ['minutes', 30, 60]),
  range('motility', 'urine-special', 'Motile sperm within one hour', ['%', 50, '>']),
  range(
    'concentration',
    'urine-special',
    'Sperm concentration',
    ['× 10⁶/mL', 20, '>'],
    ['× 10⁹/L', 20, '>'],
  ),
  range('morphology', 'urine-special', 'Sperm with normal morphology', ['%', 30, '>']),
]

export function formatInterval([unit, a, b]: Interval) {
  return (typeof b === 'number' ? a + '–' + b : b + ' ' + a) + (unit ? ' ' + unit : '')
}
