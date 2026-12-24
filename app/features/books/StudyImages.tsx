import { useEffect, useState } from 'react'
import type { StudyImage } from '../../core/library'
import { Busy } from '../../components/Status'
import { loadIllustration } from '../../platform/localLibrary'

function Illustration({ image }: { image: StudyImage }) {
  const [marked, mark] = useState(false)
  const [large, enlarge] = useState(false)
  const [src, show] = useState<string | null>()
  const [attempt, retry] = useState(0)
  const [ready, setReady] = useState(false)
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
  }, [image.id, attempt])
  if (src === null)
    return (
      <div className="figure-unavailable">
        <span role="alert">Couldn’t open this figure. Check your study library.</span>
        <button
          className="secondary"
          onClick={() => {
            show(undefined)
            setReady(false)
            retry((n) => n + 1)
          }}
        >
          Retry figure
        </button>
      </div>
    )
  return (
    <figure>
      {!ready && (
        <div className="figure-loading">
          <Busy>Loading figure…</Busy>
        </div>
      )}
      {src && (
        <button
          hidden={!ready}
          type="button"
          className="study-figure"
          aria-label={(large ? 'Fit image · ' : 'Enlarge image · ') + image.label}
          aria-pressed={large}
          onClick={() => enlarge(!large)}
        >
          <span className="figure-frame">
            <img src={src} alt={image.label} onLoad={() => setReady(true)} onError={() => show(null)} />
            {marked &&
              image.pointers?.map(([x, y], i) => (
                <svg
                  key={i}
                  aria-hidden="true"
                  className="study-pointer"
                  viewBox="0 0 36 16"
                  style={{ left: x * 100 + '%', top: y * 100 + '%' }}
                >
                  <path d="M1 8 14 1v4h20v6H14v4Z" />
                </svg>
              ))}
          </span>
        </button>
      )}
      {image.label !== 'Case figure' && (
        <figcaption>
          {image.label}
          {ready && image.pointers && (
            <button
              type="button"
              className="text pointer-toggle"
              aria-pressed={marked}
              onClick={() => mark(!marked)}
            >
              {marked ? 'Hide arrows' : 'Show arrows'}
            </button>
          )}
        </figcaption>
      )}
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
