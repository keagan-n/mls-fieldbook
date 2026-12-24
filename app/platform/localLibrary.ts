import {
  checkedFigures,
  installLocalLibrary,
  lessonRegions,
  withholdQuestions,
} from '../core/localLibrary'

interface LocalBridge {
  bank(): Promise<string | null>
  image(id: string): Promise<Uint8Array | null>
}
function library() {
  return (window as Window & { fieldbookLibrary?: LocalBridge }).fieldbookLibrary
}
export async function loadLocalLibrary(onBank?: () => void) {
  const bridge = library()
  if (!bridge) return
  try {
    const raw = await bridge.bank()
    if (raw !== null) {
      onBank?.()
      await installLocalLibrary(raw, (id) => bridge.image(id))
      return
    }
    // The desktop returns null both on a clean install and for a locked library.
    const transfer = (
      window as Window & {
        fieldbookTransfer?: {
          status(): Promise<{ locked?: boolean; error?: boolean; count?: number; encrypted?: boolean }>
        }
      }
    ).fieldbookTransfer
    const status = await transfer?.status()
    if (transfer && (!status || status.locked || status.error || status.count || status.encrypted))
      withholdQuestions()
  } catch {
    withholdQuestions()
    console.warn('Local study material unavailable. Check the selected study library.')
  }
}
export async function loadIllustration(id: string) {
  if (!/^[a-f0-9]{32}$/.test(id)) return
  const data = lessonRegions.has(id) ? await library()?.image(id) : checkedFigures.get(id)
  if (!data || !data.length) return
  const bytes = new Uint8Array(data)
  let result = ''
  for (let i = 0; i < bytes.length; i += 8192)
    result += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return 'data:image/webp;base64,' + btoa(result)
}
