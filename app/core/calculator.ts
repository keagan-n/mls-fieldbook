export type CalcState = {
  display: string
  left?: number
  op?: string
  replace?: boolean
  pending?: boolean
}
export const clear: CalcState = { display: '0' }
function format(value: number) {
  return Number.isFinite(value) ? String(Number(value.toPrecision(12))) : 'Undefined'
}
export function calculate(state: CalcState, key: string): CalcState {
  if (key === 'C' || (state.display === 'Undefined' && !/^[0-9.]$/.test(key))) return clear
  const { left, display, op, replace } = state
  if (/^[0-9.]$/.test(key)) {
    const base = replace || display === 'Undefined' ? '0' : display
    if (base.length >= 14 || (key === '.' && base.includes('.'))) return state
    return {
      ...state,
      replace: false,
      pending: false,
      display: base === '0' && key !== '.' ? key : base + key,
    }
  }
  if (key === '⌫') {
    if (replace || display.includes('e'))
      return { ...state, display: '0', replace: false, pending: false }
    return { ...state, display: display.slice(0, -1).replace(/^-(?=$)/, '') || '0' }
  }
  const n = Number(display)
  if (key === '±' || key === '√' || key === '%') {
    const result = format(key === '±' ? -n : key === '√' ? Math.sqrt(n) : n / 100)
    return result === 'Undefined'
      ? { display: result, replace: true }
      : { ...state, display: result, replace: key !== '±', pending: false }
  }
  if (!['+', '−', '×', '÷', '='].includes(key)) return state
  if (op && state.pending && key !== '=') return { ...state, op: key }
  const value =
    left === undefined
      ? n
      : op === '+'
        ? left + n
        : op === '−'
          ? left - n
          : op === '×'
            ? left * n
            : op === '÷'
              ? left / n
              : n
  if (key === '=' || !Number.isFinite(value)) return { display: format(value), replace: true }
  return { display: format(value), left: value, op: key, replace: true, pending: true }
}
