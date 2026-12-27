import { useContext, useEffect, useRef } from "react"
import { useTranslation } from "react-i18next"
import type { FollowMedia } from "@turprep/models"
import { PhotoViewerContext } from "./photo-viewer-context"

export function PhotoSlide({
  item,
  url,
  failed,
  onRetry,
}: {
  item: FollowMedia
  url: string
  failed: boolean
  onRetry: () => void
}) {
  const { t } = useTranslation()
  const viewer = useContext(PhotoViewerContext)!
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
      } else if (event.target === element && Math.hypot(dx, dy) < 10) {
        // A browser may suppress the click after a swipe. Handle the tap here
        // and prevent it from also clicking through to the feed.
        event.preventDefault()
        viewer.close()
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
      className="grid size-full touch-pan-y touch-pinch-zoom place-items-center select-none"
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
        <img
          draggable={false}
          alt={item.title || item.caption}
          src={url}
          className="max-h-dvh max-w-full object-contain"
          onLoad={({ currentTarget: image }) => {
            // Fit the actual image box to the viewport so the margins stay clickable.
            image.style.width = 100 * (image.naturalWidth / image.naturalHeight) + "dvh"
          }}
        />
      )}
    </div>
  )
}
