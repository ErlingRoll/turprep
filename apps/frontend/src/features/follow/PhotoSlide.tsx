import { useContext, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import type { FollowMedia } from "@turprep/models"
import { FollowError, type FollowClient } from "./api"
import { PhotoViewerContext } from "./photo-viewer-context"

export function PhotoSlide({
  item,
  url,
  failed,
  onRetry,
  original,
  onDenied,
}: {
  item: FollowMedia
  url: string
  failed: boolean
  onRetry: () => void
  original?: FollowClient
  onDenied: () => void
}) {
  const { t } = useTranslation()
  const viewer = useContext(PhotoViewerContext)!
  const [full, setFull] = useState<{ preview: string; src: string }>()
  // Show the already decoded page while fetching the original. A failed
  // upgrade must not blank a usable image, even on a slow connection.
  useEffect(() => {
    if (!original || !url) return
    const controller = new AbortController()
    let src = ""
    async function upgrade(client: FollowClient) {
      try {
        const blob = await client.media(item.id, controller.signal, false, () => 4)
        if (controller.signal.aborted) return
        src = URL.createObjectURL(blob)
        const image = new Image()
        image.src = src
        await image.decode()
        if (!controller.signal.aborted) setFull({ preview: url, src })
      } catch (error) {
        if (!controller.signal.aborted && error instanceof FollowError && error.status === 403)
          onDenied()
      }
    }
    void upgrade(original)
    return () => {
      controller.abort()
      if (src) URL.revokeObjectURL(src)
    }
  }, [original, item.id, url, onDenied])
  const photo = useRef<HTMLButtonElement>(null)
  const surface = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = surface.current!
    let start: Touch | undefined
    function begin(event: TouchEvent) {
      start = event.touches.length === 1 ? event.touches[0] : undefined
    }
    function end(event: TouchEvent) {
      if (!start || event.touches.length) return
      const last = event.changedTouches[0]
      const dx = last.clientX - start.clientX
      const dy = last.clientY - start.clientY
      start = undefined
      if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        event.preventDefault()
        viewer.move(dx < 0 ? 1 : -1)
      } else if (Math.hypot(dx, dy) < 10) {
        // A browser may suppress the click after a swipe. Handle the tap here
        // and prevent it from also clicking through to the feed.
        if (event.target === element) {
          event.preventDefault()
          viewer.close()
        } else if (event.target instanceof Node && photo.current?.contains(event.target)) {
          event.preventDefault()
          photo.current.focus({ preventScroll: true })
          viewer.toggleControls()
        }
      }
    }
    element.addEventListener("touchstart", begin, { passive: true })
    element.addEventListener("touchend", end, { passive: false })
    return () => {
      element.removeEventListener("touchstart", begin)
      element.removeEventListener("touchend", end)
    }
  }, [viewer])

  return (
    <div
      ref={surface}
      className="absolute inset-0 grid touch-pan-y touch-pinch-zoom place-items-center select-none [container-type:size]"
      onClick={(event) => {
        if (event.target === event.currentTarget) viewer.close()
      }}
    >
      {failed ? (
        <div className="text-center">
          <p role="alert">{t("follow.mediaError")}</p>
          <button
            type="button"
            className="mt-2 rounded-xl border px-3 py-2 font-semibold"
            onClick={onRetry}
          >
            {t("follow.retryMedia")}
          </button>
        </div>
      ) : !url ? (
        <p role="status">{t("common.loading")}</p>
      ) : (
        <button
          type="button"
          ref={photo}
          aria-label={t(viewer.controlsVisible ? "follow.hideControls" : "follow.showControls")}
          onClick={viewer.toggleControls}
          className="min-w-0 max-w-full focus-visible:outline-2 focus-visible:-outline-offset-2"
        >
          <img
            draggable={false}
            alt={item.title || item.caption}
            src={full?.preview === url ? full.src : url}
            className="max-h-[100cqh]! min-h-0! max-w-full object-contain"
            onLoad={({ currentTarget: image }) => {
              // Fit the button to the image, excluding the caption and clickable margins.
              image.style.width = 100 * (image.naturalWidth / image.naturalHeight) + "cqh"
            }}
          />
        </button>
      )}
    </div>
  )
}
