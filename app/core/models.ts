// Idealized teaching models. Inputs come from bounded lesson controls.
// See the references in the corresponding lesson for assumptions.
export function saturation(pressure: number, midpoint: number) {
  const p = pressure ** 2.7
  return (100 * p) / (p + midpoint ** 2.7)
}

export function remaining(volumes: number) {
  return 100 * Math.exp(-volumes)
}
