import { lessonMap } from './library'

export type Problem = {
  prompt: string
  solution: string
  answer: number
  unit: string
  places: number
}
type Build = (seed: number) => Problem
export type Skill = { id: string; title: string; lessonId: string; area: string; build: Build }

function skill(key: string, title: string, lessonId: string, build: Build): Skill {
  const lesson = lessonMap.get(lessonId)
  if (!lesson) throw Error('Missing calculation lesson ' + lessonId)
  return { id: 'math-' + key, title, lessonId, area: lesson.area, build }
}
function problem(prompt: string, unit: string, value: number, working: string, places = 0): Problem {
  const scale = 10 ** places
  const answer = Math.round(value * scale + 1e-9) / scale
  return {
    prompt,
    unit,
    answer,
    places,
    solution: working + ' = ' + answer.toFixed(places) + ' ' + unit + '.',
  }
}
const dec = (value: number) => Number(value.toFixed(4))

// Vary the measurements, not the tested concept. All inputs are synthetic,
// and rounding is applied at the answer, never between calculation steps.
export const skills: Skill[] = [
  skill('iron', 'Transferrin saturation', 'heme-anemia', (s) => {
    const iron = 30 + 5 * s,
      tibc = 250 + 25 * (s % 5)
    return problem(
      `Serum iron is ${iron} µg/dL. Unsaturated iron-binding capacity is ${tibc - iron} µg/dL. What percentage of the total binding capacity is occupied by iron?`,
      '%',
      (100 * iron) / tibc,
      `TIBC is the sum of bound and unoccupied capacity, ${iron} + ${tibc - iron} = ${tibc} µg/dL. Saturation = 100 × ${iron} / ${tibc}`,
      1,
    )
  }),
  skill('uibc', 'Unused iron-binding capacity', 'heme-anemia', (s) => {
    const tibc = 360 + 5 * s,
      iron = 50 + 3 * s
    return problem(
      `Total iron-binding capacity is ${tibc} µg/dL and serum iron is ${iron} µg/dL. How much binding capacity remains unoccupied?`,
      'µg/dL',
      tibc - iron,
      `Subtract bound iron from total capacity. UIBC = ${tibc} − ${iron}`,
    )
  }),
  skill('bilirubin', 'Bilirubin fractions', 'chem-hepatic', (s) => {
    const total = 35 + 3 * s,
      direct = 8 + s
    return problem(
      `Total bilirubin is ${total / 10} mg/dL. Direct bilirubin is ${direct / 10} mg/dL. Estimate the indirect fraction as a concentration.`,
      'mg/dL',
      (total - direct) / 10,
      `Subtract direct from total. Indirect bilirubin = ${total / 10} − ${direct / 10}`,
      1,
    )
  }),
  skill('nonhdl', 'Non-HDL cholesterol', 'chem-cardiac', (s) => {
    const total = 184 + 4 * s,
      hdl = 38 + s
    return problem(
      `Total cholesterol is ${total} mg/dL, HDL-C is ${hdl} mg/dL and triglycerides are ${470 + s * 8} mg/dL. Calculate non-HDL cholesterol.`,
      'mg/dL',
      total - hdl,
      `Non-HDL-C does not require estimating VLDL. Subtract HDL-C from total cholesterol. ${total} − ${hdl}`,
    )
  }),
  skill('ldl', 'Calculated LDL cholesterol', 'chem-cardiac', (s) => {
    const total = 210 + 3 * s,
      hdl = 41 + s,
      tg = 85 + 5 * s
    return problem(
      `A fasting panel has total cholesterol ${total}, HDL-C ${hdl} and triglycerides ${tg}, all in mg/dL. The method meets the lab’s criteria for the Friedewald equation. Calculate LDL-C.`,
      'mg/dL',
      total - hdl - tg / 5,
      `Estimate VLDL-C as triglycerides divided by 5 in mg/dL. Calculated LDL-C = ${total} − ${hdl} − (${tg} / 5)`,
    )
  }),
  skill('ag', 'Albumin-to-globulin ratio', 'chem-protein', (s) => {
    const albumin = 32 + (s % 14),
      total = 65 + 2 * (s % 12),
      globulin = total - albumin
    return problem(
      `Total protein is ${total / 10} g/dL and albumin is ${albumin / 10} g/dL. Calculate the albumin-to-globulin ratio.`,
      'ratio',
      albumin / globulin,
      `Calculated globulins = ${total / 10} − ${albumin / 10} = ${globulin / 10} g/dL. A/G = ${albumin / 10} / ${globulin / 10}`,
      2,
    )
  }),
  skill('urine', 'Timed urine excretion', 'chem-nitrogen', (s) => {
    const vol = 1050 + 50 * s,
      protein = 9 + s
    return problem(
      `A complete 24-hour collection contains ${vol} mL of urine. Its protein concentration is ${protein} mg/dL. How much protein was excreted in 24 hours?`,
      'mg/24 h',
      (protein * vol) / 100,
      `Convert the full volume to dL. Total mass = ${protein} mg/dL × ${vol / 100} dL`,
      1,
    )
  }),
  skill('clearance', 'Creatinine clearance', 'chem-nitrogen', (s) => {
    const volume = 1152 + 72 * s,
      u = 80 + s,
      p = (9 + (s % 7)) / 10
    return problem(
      `A complete 24-hour collection contains ${volume} mL. Urine creatinine is ${u} mg/dL and stable plasma creatinine is ${p} mg/dL. Calculate clearance without a body surface area adjustment.`,
      'mL/min',
      (u * volume) / (1440 * p),
      `Flow = ${volume} / 1,440 = ${volume / 1440} mL/min. The two concentrations have matching units. Clearance = (${u} × ${volume / 1440}) / ${p}`,
      1,
    )
  }),
  skill('beer', 'Beer–Lambert proportionality', 'chem-enzymes', (s) => {
    const a = 225 + 15 * s,
      b = 375,
      c = 100
    return problem(
      `Blank-corrected absorbance is ${(a / 1000).toFixed(3)} for an unknown and 0.375 for a ${c} mg/dL standard. Both are in the linear range and use the same path and wavelength. Calculate the unknown concentration assuming a zero intercept.`,
      'mg/dL',
      (a * c) / b,
      `In a proportional assay the absorbance ratio equals the concentration ratio. (${a / 1000} / 0.375) × ${c}`,
    )
  }),
  skill('gap', 'Anion gap', 'chem-acid', (s) => {
    const na = 135 + (s % 9),
      cl = 96 + (s % 8),
      hco = 13 + (s % 10)
    return problem(
      `Sodium is ${na}, chloride is ${cl} and total CO₂ used to estimate bicarbonate is ${hco}, all in mmol/L. Calculate the anion gap without potassium.`,
      'mmol/L',
      na - cl - hco,
      `Subtract both measured anions from sodium. ${na} − (${cl} + ${hco})`,
    )
  }),
  skill('winter', 'Expected respiratory compensation', 'chem-acid', (s) => {
    const b = 8 + (s % 12)
    return problem(
      `In metabolic acidosis the bicarbonate concentration is ${b} mmol/L. What is the center of the expected PaCO₂ interval using Winter’s formula?`,
      'mm Hg',
      1.5 * b + 8,
      `The usual estimate has a ±2 mm Hg interval. Its center = 1.5 × ${b} + 8`,
      1,
    )
  }),
  skill('corrected', 'WBC correction for nucleated RBCs', 'heme-differential', (s) => {
    const nr = 12 + 2 * s,
      count = (137 + 3 * s) / 10
    return problem(
      `An analyzer includes nucleated red cells in a reported count of ${count} × 10⁹/L. The smear has ${nr} nucleated red cells per 100 leukocytes. What is the corrected leukocyte count?`,
      '× 10⁹/L',
      (count * 100) / (100 + nr),
      `Count only the leukocyte fraction of all nucleated cells. ${count} × 100 / (100 + ${nr})`,
      1,
    )
  }),
  skill('chamber', 'Counting chamber volume', 'heme-chamber', (s) => {
    const count = 68 + 4 * s
    return problem(
      `A counting chamber has a counted area of 4 mm² and a depth of 0.1 mm. In a sample with dilution factor 2, the total is ${count} cells. What is the original concentration?`,
      'cells/µL',
      (count * 2) / 0.4,
      `Area × depth = 0.4 mm³, or 0.4 µL. Multiply by the dilution factor and divide by the volume. ${count} × 2 / 0.4`,
    )
  }),
  ...(['MCV', 'MCH', 'MCHC'] as const).map((index) =>
    skill(index.toLowerCase(), index + ' from the CBC', 'heme-indices', (s) => {
      const hct = 33 + (s % 13),
        hb = (105 + 3 * s) / 10,
        rbc = (40 + (s % 12)) / 10
      const stem = `Hemoglobin is ${hb} g/dL, hematocrit is ${hct}% and the red cell count is ${rbc} × 10¹²/L. Calculate the ${index}.`
      if (index === 'MCV')
        return problem(
          stem,
          'fL',
          (hct * 10) / rbc,
          `Use hematocrit as a percentage. MCV = (${hct} × 10) / ${rbc}`,
          1,
        )
      if (index === 'MCH')
        return problem(
          stem,
          'pg',
          (hb * 10) / rbc,
          `Use hemoglobin and the red cell count. MCH = (${hb} × 10) / ${rbc}`,
          1,
        )
      return problem(
        stem,
        'g/dL',
        (hb * 100) / hct,
        `Use the packed cell fraction as the denominator. MCHC = (${hb} × 100) / ${hct}`,
        1,
      )
    }),
  ),
  skill('anc', 'Absolute neutrophil count', 'heme-differential', (s) => {
    const wbc = (34 + 3 * s) / 10,
      seg = 36 + s,
      band = 3 + (s % 4)
    return problem(
      `A differential shows ${seg}% segmented neutrophils and ${band}% bands. The WBC is ${wbc} × 10⁹/L. Calculate the absolute neutrophil count including bands.`,
      '× 10⁹/L',
      (wbc * (seg + band)) / 100,
      `Use the sum of both neutrophil fractions. ${wbc} × (${seg} + ${band}) / 100`,
      2,
    )
  }),
  skill('retic', 'Absolute reticulocyte count', 'heme-reticulocytes', (s) => {
    const rbc = (30 + s) / 10,
      pct = (8 + s) / 10
    return problem(
      `RBC count is ${rbc} × 10¹²/L and reticulocytes are ${pct}%. Calculate the absolute reticulocyte count in billions per liter.`,
      '× 10⁹/L',
      rbc * pct * 10,
      `Multiply the red cell count by the fraction and convert trillions to billions. ${rbc} × (${pct} / 100) × 1,000`,
      1,
    )
  }),
  skill('cci', 'Corrected count increment', 'blood-platelets', (s) => {
    const surface = (15 + (s % 6)) / 10,
      dose = 3,
      before = 7000 + 500 * s,
      rise = 9000 + 1500 * s
    return problem(
      `A patient with body surface area ${surface} m² receives ${dose}.0 × 10¹¹ platelets. The count rises from ${before} to ${before + rise}/µL at 45 minutes. Calculate the corrected count increment using dose units of 10¹¹ platelets.`,
      'CCI',
      (rise * surface) / dose,
      `The absolute increment is ${rise}/µL. CCI = increment × body surface area / dose = ${rise} × ${surface} / ${dose}`,
    )
  }),
  skill('inventory', 'Antigen-negative inventory', 'blood-compatibility', (s) => {
    const a = 40 + 5 * (s % 8),
      b = 65 + 5 * (s % 6),
      need = 2 + (s % 5)
    const frequency = dec((a * b) / 10000)
    return problem(
      `Among ABO-compatible units, ${a}% lack antigen X and ${b}% lack antigen Y. Assume independent expression. How many units must be screened for an expected yield of at least ${need} double-negative units? Round up. This is an estimate, not a guarantee.`,
      'units',
      Math.ceil((need * 10000) / (a * b)),
      `The double-negative frequency is ${a / 100} × ${b / 100} = ${frequency}. Divide ${need} by ${frequency} and round up. Minimum planned volume`,
    )
  }),
  skill('inheritance', 'Rh inheritance', 'blood-rh', (s) => {
    const maternal = s % 2 ? 'C/c' : 'C/C',
      paternal = s % 3 ? 'C/c' : 'c/c'
    const m = maternal === 'C/c' ? 0.5 : 0,
      f = paternal === 'C/c' ? 0.5 : 1
    return problem(
      `A parent with genotype ${maternal} and a parent with genotype ${paternal} have a child. In the conventional C/c model, what is the probability that the child expresses c?`,
      '%',
      (1 - (1 - m) * (1 - f)) * 100,
      `Calculate the complement of receiving C from both parents. [1 − (${1 - m} × ${1 - f})] × 100`,
    )
  }),
  skill('exchange', 'Circulating red cell volume', 'blood-exchange', (s) => {
    const volume = 3800 + s * 100,
      hct = 22 + (s % 14)
    return problem(
      `A red cell exchange exercise estimates a total circulating blood volume of ${volume} mL and hematocrit of ${hct}%. What is the circulating red cell volume before the procedure?`,
      'mL',
      (volume * hct) / 100,
      `Hematocrit is a volume fraction. Red cell volume = ${volume} × ${hct / 100}`,
    )
  }),
  skill('pool', 'Platelet product totals', 'blood-qc', (s) => {
    const volume = 230 + 10 * s,
      c = 950 + 25 * s
    return problem(
      `A platelet product measures ${volume} mL with a platelet concentration of ${c} × 10⁹/L. Express the total platelet content in units of 10¹¹ per bag.`,
      '× 10¹¹',
      (volume * c) / 100000,
      `Convert mL to L and then 10⁹ to 10¹¹. Total = ${c} × ${volume / 1000} / 100`,
      2,
    )
  }),
]
