import { useContext, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useTranslation } from "react-i18next"
import type { FollowMedia } from "@turprep/models"
import { FollowError } from "./api"
import { PhotoComments, type PhotoProps } from "./PhotoComments"
import { PhotoViewerContext, photoButtonId } from "./photo-viewer-context"
import { PhotoSlide } from "./PhotoSlide"

type MediaProps = Pick<PhotoProps, "item" | "client" | "onDenied"> & {
  lazy: boolean
  book?: boolean
  cover?: boolean
}

export function MediaFrame({ item, client, onDenied, lazy, book, cover }: MediaProps) {
  const { t } = useTranslation()
  const frame = useRef<HTMLDivElement>(null)
  const [requested, setRequested] = useState(false)
  const [url, setUrl] = useState("")
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  const viewer = useContext(PhotoViewerContext)!
  const title = item.title.trim() || item.caption.trim()
  const selected = !cover && viewer.activeId === item.id
  const adjacent = viewer.previousId === item.id || viewer.nextId === item.id
  const load =
    !lazy || requested || selected || adjacent || typeof IntersectionObserver === "undefined"

  // Observe the reserved frame, since the password-protected blob is fetched before
  // an image or video element exists. Keep loaded media when scrolling back up.
  useEffect(() => {
    if (load) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect()
          setRequested(true)
        }
      },
      { rootMargin: "800px 0px" },
    )
    observer.observe(frame.current!)
    return () => observer.disconnect()
  }, [load])

  function restart() {
    setRequested(true)
    setFailed(false)
    setAttempt(0)
  }

  function retryDecode() {
    setUrl("")
    if (attempt < 2) setAttempt(attempt + 1)
    else setFailed(true)
  }

  useEffect(() => {
    if (!load || failed) return
    const controller = new AbortController()
    let src = ""
    async function download() {
      try {
        const blob = await client.media(item.id, controller.signal)
        if (controller.signal.aborted) return
        src = URL.createObjectURL(blob)
        setRequested(true)
        setUrl(src)
      } catch (reason) {
        if (controller.signal.aborted) return
        const status = reason instanceof FollowError ? reason.status : undefined
        const temporary = !status || status === 408 || status === 429 || status >= 500
        if (temporary && attempt < 2) {
          setAttempt(attempt + 1)
          return
        }
        setFailed(true)
        if (status === 403) onDenied()
      }
    }
    const timer = attempt ? window.setTimeout(download, attempt === 1 ? 750 : 2250) : undefined
    if (!attempt) void download()
    return () => {
      window.clearTimeout(timer)
      controller.abort()
      if (src) URL.revokeObjectURL(src)
    }
  }, [load, item.id, client, onDenied, attempt, failed])

  return (
    <div
      ref={frame}
      className={
        book && url
          ? "album-photo"
          : "relative grid aspect-[3/2] max-h-[72svh] w-full place-items-center overflow-hidden text-sm text-muted"
      }
    >
      {/* The feed owns the protected URL and its lifetime, even in fullscreen. */}
      {selected &&
        viewer.stage &&
        createPortal(
          <PhotoSlide item={item} url={url} failed={failed} onRetry={restart} />,
          viewer.stage,
        )}
      {failed ? (
        <div className="text-center">
          <p role="alert" className="text-error">
            {t("follow.mediaError")}
          </p>
          <button
            type="button"
            id={cover ? undefined : photoButtonId(item.id)}
            className="mt-2 rounded-xl border border-border px-3 py-2 font-semibold text-brand"
            onClick={restart}
          >
            {t("follow.retryMedia")}
          </button>
        </div>
      ) : item.kind === "photo" ? (
        <button
          id={cover ? undefined : photoButtonId(item.id)}
          type="button"
          aria-label={
            title
              ? t("follow.openPhoto", { title })
              : t("follow.openNumberedPhoto", {
                  number: viewer.photoNumbers.get(item.id),
                  total: viewer.photoNumbers.size,
                })
          }
          aria-haspopup="dialog"
          className={
            book && url
              ? "w-full cursor-zoom-in"
              : "absolute inset-0 grid cursor-zoom-in place-items-center focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand"
          }
          onClick={() => viewer.open(item.id)}
        >
          {url ? (
            <img
              src={url}
              alt={item.title || item.caption}
              onError={retryDecode}
              className={book ? undefined : "absolute inset-0 size-full object-contain"}
            />
          ) : (
            t("common.loading")
          )}
        </button>
      ) : !load || !url ? (
        <p>{t("common.loading")}</p>
      ) : (
        <video
          className={
            book
              ? undefined
              : "absolute inset-0 size-full rounded-2xl bg-surface-inset object-contain"
          }
          src={url}
          playsInline
          controls
          onError={retryDecode}
        />
      )}
    </div>
  )
}

export function PhotoAlbum({
  title,
  media,
  lazy,
  ...props
}: Omit<PhotoProps, "item"> & { title: string; media: FollowMedia[]; lazy: boolean }) {
  return (
    <section className="mt-5 border-t border-border-card pt-4">
      <h3 className="mb-4 text-xl font-semibold text-brand [overflow-wrap:anywhere]">{title}</h3>
      <div className="grid grid-cols-1 items-start gap-x-6 gap-y-8 lg:grid-cols-2">
        {media.map((item) => (
          <div key={item.id} className="flex min-w-0 flex-col gap-2">
            <figure className="min-w-0">
              <MediaFrame item={item} client={props.client} onDenied={props.onDenied} lazy={lazy} />
              {(item.title || item.caption) && (
                <figcaption className="mt-2 text-center [overflow-wrap:anywhere]">
                  {item.title && <h4 className="text-lg font-semibold text-brand">{item.title}</h4>}
                  {item.caption && (
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted">
                      {item.caption}
                    </p>
                  )}
                </figcaption>
              )}
            </figure>
            <PhotoComments item={item} {...props} />
          </div>
        ))}
      </div>
    </section>
  )
}
