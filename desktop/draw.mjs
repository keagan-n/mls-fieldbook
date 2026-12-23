// Runs only in the isolated figure session. Do not execute PDF scripts, follow
// links, fetch references or draw annotations. Render just the approved area.
import './pdf.worker.min.mjs'
import { getDocument, AnnotationMode } from './pdf.min.mjs'

globalThis.draw = async ({ page, x, y, width, height }) => {
  const task = getDocument({
    data: new Uint8Array(await (await fetch('./input')).arrayBuffer()),
    useWorkerFetch: false,
    useWasm: false,
    isEvalSupported: false,
    disableFontFace: true,
    maxImageSize: 32_000_000,
    verbosity: 0,
  })
  try {
    const pdf = await task.promise
    const source = await pdf.getPage(page)
    const size = source.getViewport({ scale: 1 })
    if (x + width > size.width + 0.1 || y + height > size.height + 0.1) throw Error('Out of bounds')
    const scale = Math.min(3, 2048 / Math.max(width, height))
    const canvas = globalThis.document.createElement('canvas')
    canvas.width = Math.ceil(width * scale)
    canvas.height = Math.ceil(height * scale)
    await source.render({
      intent: 'print',
      canvas,
      viewport: source.getViewport({ scale, offsetX: -x * scale, offsetY: -y * scale }),
      annotationMode: AnnotationMode.DISABLE,
    }).promise
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.98))
    return new Uint8Array(await blob.arrayBuffer())
  } finally {
    await task.destroy()
  }
}
