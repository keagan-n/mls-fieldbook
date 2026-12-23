import { areas, type Lesson } from './library'

// Keep stable lesson IDs separate from presentation and from learners' ordered lists.
export const topicGroups: [string, string[]][] = [
  ['Glucose and metabolism', ['chem-glucose', 'chem-fuels', 'chem-gestational', 'chem-pathways']],
  [
    'Acid–base balance and kidney function',
    ['chem-acid', 'chem-kidney', 'chem-buffer', 'chem-tubular', 'chem-nitrogen', 'chem-affinity'],
  ],
  ['Electrolytes and nutrition', ['chem-water', 'chem-minerals', 'chem-vitamins', 'chem-trace']],
  [
    'Hormones and pregnancy',
    ['chem-calcium', 'chem-pituitary', 'chem-dynamic', 'chem-prenatal', 'chem-newborn'],
  ],
  ['Lipids and cardiac markers', ['chem-cardiac', 'chem-lipoproteins', 'chem-heart']],
  [
    'Proteins, enzymes and organ function',
    ['chem-protein', 'chem-enzymes', 'chem-isoenzymes', 'chem-hepatic', 'chem-markers'],
  ],
  ['Specimens, drugs and toxicology', ['chem-integrity', 'chem-tdm', 'chem-toxicology']],
  [
    'Blood counts and microscopy',
    ['heme-indices', 'heme-analyzer', 'heme-chamber', 'heme-differential', 'heme-film'],
  ],
  [
    'Red cells and anemia',
    [
      'heme-reticulocytes',
      'heme-anemia',
      'heme-hemolysis',
      'heme-membrane',
      'heme-enzymes',
      'heme-globin',
      'heme-separation',
    ],
  ],
  ['White cells and bone marrow', ['heme-leukocytes', 'heme-subsets', 'heme-marrow', 'heme-aplasia']],
  ['Leukemia and lymphoma', ['heme-acute', 'heme-mpn', 'heme-lymphoid', 'heme-nodal']],
  [
    'Platelets and clot formation',
    ['heme-platelets', 'heme-itp', 'heme-consumption', 'heme-viscoelastic'],
  ],
  [
    'Coagulation tests and thrombosis',
    [
      'heme-coagulation',
      'heme-citrate',
      'heme-factor-assays',
      'heme-monitor',
      'heme-fibrinolysis',
      'heme-thrombosis',
    ],
  ],
  [
    'Blood groups and inheritance',
    ['blood-grouping', 'blood-rh', 'blood-carbohydrates', 'blood-antigens', 'blood-mns', 'blood-rare'],
  ],
  [
    'Antibody testing and compatibility',
    [
      'blood-panels',
      'blood-compatibility',
      'blood-ahg',
      'blood-enzymes',
      'blood-rouleaux',
      'blood-interference',
      'blood-aiha',
    ],
  ],
  ['Donation and eligibility', ['blood-donation', 'blood-deferrals', 'blood-phlebotomy']],
  [
    'Components, storage and transport',
    ['blood-components', 'blood-dating', 'blood-shipping', 'blood-qc', 'blood-platelets'],
  ],
  ['Pregnancy and newborns', ['blood-pregnancy', 'blood-neonatal']],
  [
    'Transfusion decisions and exchange',
    ['blood-pbm', 'blood-scd', 'blood-graft', 'blood-exchange', 'blood-plasma-exchange'],
  ],
  ['Transfusion reactions', ['blood-reactions', 'blood-surveillance']],
  [
    'Clinical presentations',
    ['micro-infection', 'micro-respiratory', 'micro-pregnancy', 'micro-postinfectious', 'micro-course'],
  ],
  [
    'Organism groups',
    ['micro-viruses', 'micro-hepatitis', 'micro-spirochetes', 'micro-parasites', 'micro-fungi'],
  ],
  ['Results and quality', ['micro-reporting', 'micro-susceptibility', 'micro-quality']],
  ['Urine chemistry and microscopy', ['urine-chemistry', 'urine-sediment', 'urine-stones']],
  ['Renal function', ['urine-protein', 'urine-polyuria', 'urine-tubules']],
  ['Other body fluids', ['urine-serous', 'urine-csf', 'urine-barrier', 'urine-special']],
  [
    'Immune cells and antibodies',
    ['immune-function', 'immune-presentation', 'immune-antibodies', 'immune-binding'],
  ],
  ['Serology and autoimmunity', ['immune-timing', 'immune-signals', 'immune-rheumatic', 'immune-organ']],
  [
    'Immune disorders and transplantation',
    ['immune-hypersensitivity', 'immune-scid', 'immune-transplant'],
  ],
  ['Quality and performance', ['ops-qc', 'ops-quality', 'ops-methods', 'ops-statistics', 'ops-waiver']],
  [
    'People, safety and specimens',
    ['ops-management', 'ops-privacy', 'ops-identity', 'ops-collection', 'ops-safety'],
  ],
  ['Calculations and calibration', ['ops-units', 'ops-curves']],
  [
    'Instruments and measurement',
    ['ops-microscope', 'ops-optics', 'ops-electrochemistry', 'ops-separation'],
  ],
]
const index = new Map(topicGroups.flatMap(([name, ids]) => ids.map((id) => [id, name] as const)))
const order = new Map([...index.keys()].map((id, i) => [id, i]))
export const topicGroup = (id: string) => index.get(id) ?? 'Other topics'
export function curriculumOrder(items: Lesson[]) {
  return items.slice().sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity))
}
export function groupLessons(items: Lesson[], ranked = false, priority: string[] = []) {
  const grouped = new Map<string, Map<string, Lesson[]>>()
  for (const item of items) {
    if (!grouped.has(item.area)) grouped.set(item.area, new Map())
    const section = grouped.get(item.area)!
    const name = topicGroup(item.id)
    if (!section.has(name)) section.set(name, [])
    section.get(name)!.push(item)
  }
  const subjects = [...grouped]
  const sequence = [...priority, ...areas]
  if (!ranked) subjects.sort(([a], [b]) => sequence.indexOf(a) - sequence.indexOf(b))
  return subjects.map(([area, section]) => {
    const groups = [...section].map(([name, rows]) => ({
      name,
      rows: ranked ? rows : curriculumOrder(rows),
    }))
    if (!ranked)
      groups.sort(
        (a, b) => (order.get(a.rows[0].id) ?? Infinity) - (order.get(b.rows[0].id) ?? Infinity),
      )
    return { area, groups, count: groups.reduce((s, g) => s + g.rows.length, 0) }
  })
}
