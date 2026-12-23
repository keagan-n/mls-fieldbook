import { installLocalLibrary } from '../core/localLibrary'

interface LocalBridge {
  bank(): Promise<string | null>
  image(id: string): Promise<Uint8Array | null>
}
function library() {
  return (window as Window & { fieldbookLibrary?: LocalBridge }).fieldbookLibrary
}
export async function loadLocalLibrary() {
  try {
    const raw = await library()?.bank()
    if (raw) installLocalLibrary(raw)
  } catch {
    // Never overwrite progress when a referenced local case is missing. loadProfile protects it.
    console.warn('Local study material unavailable. Using the included cases.')
  }
}
export async function loadIllustration(id: string) {
  if (!/^[a-f0-9]{32}$/.test(id)) return
  const data = await library()?.image(id)
  if (!data || !data.length) return
  const bytes = new Uint8Array(data)
  let result = ''
  for (let i = 0; i < bytes.length; i += 8192)
    result += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return 'data:image/webp;base64,' + btoa(result)
}
