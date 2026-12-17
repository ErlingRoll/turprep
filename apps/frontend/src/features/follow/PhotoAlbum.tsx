import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import type { FollowMedia } from "@turprep/models"
import { FollowError } from "./api"
import { PhotoComments, type PhotoProps } from "./PhotoComments"

type MediaProps = Pick<PhotoProps, "item" | "client" | "onDenied"> & { lazy: boolean }

function MediaFrame({ item, client, onDenied, lazy }: MediaProps) {
  const { t } = useTranslation()
  const frame = useRef<HTMLDivElement>(null)
  const [requested, setRequested] = useState(false)
  const [url, setUrl] = useState("")
  const [failed, setFailed] = useState(false)
  const load = !lazy || requested || typeof IntersectionObserver === "undefined"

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

  useEffect(() => {
    if (!load) return
    const controller = new AbortController()
    let src = ""
    client
      .media(item.id, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return
        src = URL.createObjectURL(blob)
        setRequested(true)
        setUrl(src)
      })
      .catch((reason) => {
        if (controller.signal.aborted) return
        if (reason instanceof FollowError && reason.status === 403) onDenied()
        else setFailed(true)
      })
    return () => {
      controller.abort()
      if (src) URL.revokeObjectURL(src)
    }
  }, [load, item.id, client, onDenied])

  return (
    <div
      ref={frame}
      className="relative grid aspect-[3/2] max-h-[72svh] w-full place-items-center overflow-hidden rounded-2xl bg-surface-inset text-sm text-muted lg:min-h-72"
    >
      {failed ? (
        <p role="alert" className="text-error">
          {t("follow.mediaError")}
        </p>
      ) : !load || !url ? (
        <p>{t("common.loading")}</p>
      ) : item.kind === "photo" ? (
        <img
          src={url}
          alt={item.title || item.caption}
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-contain"
        />
      ) : (
        <video
          className="absolute inset-0 size-full object-contain"
          src={url}
          playsInline
          controls
          onError={() => setFailed(true)}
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
      <div className="grid gap-8">
        {media.map((item) => (
          <div
            key={item.id}
            className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-3 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]"
          >
            <figure className="min-w-0 lg:contents">
              <MediaFrame item={item} client={props.client} onDenied={props.onDenied} lazy={lazy} />
              {(item.title || item.caption) && (
                <figcaption className="mt-3 text-center [overflow-wrap:anywhere] lg:col-start-1 lg:row-start-2 lg:mt-0">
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
