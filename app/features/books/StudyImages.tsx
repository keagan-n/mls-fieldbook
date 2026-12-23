import { useEffect, useState } from 'react'
import type { StudyImage } from '../../core/library'
import { loadIllustration } from '../../platform/localLibrary'

function Illustration({ image }: { image: StudyImage }) {
  const [large, enlarge] = useState(false)
  const [src, show] = useState<string | null>()
  useEffect(() => {
    let viewing = true
    void loadIllustration(image.id)
      .then((data) => {
        if (viewing) show(data ?? null)
      })
      .catch(() => {
        if (viewing) show(null)
      })
    return () => {
      viewing = false
    }
  }, [image.id])
  if (src === null)
    return <p role="alert">This figure is unavailable. Restore the local study library to view it.</p>
  return (
    <figure>
      {src ? (
        <button
          type="button"
          className="study-figure"
          aria-label={(large ? 'Fit image · ' : 'Enlarge image · ') + image.label}
          aria-pressed={large}
          onClick={() => enlarge(!large)}
        >
          <img src={src} alt={image.label} onError={() => show(null)} />
        </button>
      ) : (
        <small role="status">Loading figure…</small>
      )}
      {image.label !== 'Case figure' && <figcaption>{image.label}</figcaption>}
    </figure>
  )
}
export function StudyImages({ images }: { images: StudyImage[] }) {
  return images.length ? (
    <div className="study-figures">
      {images.map((image) => (
        <Illustration key={image.id} image={image} />
      ))}
    </div>
  ) : null
}
