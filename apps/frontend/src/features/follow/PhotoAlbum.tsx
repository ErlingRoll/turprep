import { useEffect, useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import type { FollowMedia } from "@turprep/models"
import { getDateLocale } from "../../i18n"
import { FollowError, type FollowClient } from "./api"

const nameKey = "turprep-follower-name"
const field =
  "w-full rounded-xl border border-border bg-input px-3 py-2 text-input-ink focus:border-brand"

function getName() {
  try {
    return localStorage.getItem(nameKey) ?? ""
  } catch {
    return ""
  }
}

type PhotoProps = {
  item: FollowMedia
  client: FollowClient
  onDenied: () => void
  onSent: () => void
}

function Photo({ item, client, onDenied, onSent }: PhotoProps) {
  const { t, i18n } = useTranslation()
  const [url, setUrl] = useState("")
  const [failed, setFailed] = useState(false)
  const [username, setUsername] = useState(getName)
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    let src = ""
    client
      .media(item.id, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return
        src = URL.createObjectURL(blob)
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
  }, [item.id, client, onDenied])

  async function send(event: FormEvent) {
    event.preventDefault()
    if (!message.trim() || !username.trim() || busy) return
    setBusy(true)
    setError(false)
    try {
      await client.comment(item.id, { username: username.trim(), message: message.trim() })
      try {
        localStorage.setItem(nameKey, username.trim())
      } catch {
        /* Storage may be disabled. */
      }
      setMessage("")
      onSent()
    } catch (reason) {
      if (reason instanceof FollowError && reason.status === 403) onDenied()
      else setError(true)
    } finally {
      setBusy(false)
    }
  }
  const time = new Intl.DateTimeFormat(getDateLocale(i18n.language), {
    dateStyle: "medium",
    timeStyle: "short",
  })
  return (
    <>
      <figure>
        <div className="grid min-h-40 place-items-center overflow-hidden rounded-2xl bg-surface-inset">
          {failed ? (
            <p role="alert" className="text-error">
              {t("follow.mediaError")}
            </p>
          ) : !url ? (
            <p>{t("common.loading")}</p>
          ) : item.kind === "photo" ? (
            <img
              src={url}
              alt={item.title || item.caption}
              onError={() => setFailed(true)}
              className="max-h-[70vh] w-full object-contain"
            />
          ) : (
            <video
              className="max-h-[70vh] w-full"
              src={url}
              playsInline
              controls
              onError={() => setFailed(true)}
            />
          )}
        </div>
        <figcaption className="mt-3 break-words text-center">
          {item.title && <h4 className="text-lg font-semibold text-brand">{item.title}</h4>}
          {item.caption && <p className="whitespace-pre-wrap text-muted">{item.caption}</p>}
        </figcaption>
      </figure>
      <section className="mt-5 grid gap-3 border-t border-border-card pt-4">
        <h4 className="font-semibold text-brand">
          {t("follow.comments")} ({item.comments.length})
        </h4>
        {item.comments.map((comment) => (
          <article
            className="rounded-xl bg-surface-soft px-4 py-3 [overflow-wrap:anywhere]"
            key={comment.id}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-1">
              <strong className="text-brand">{comment.username}</strong>
              <time className="text-xs text-muted" dateTime={comment.createdAt}>
                {time.format(new Date(comment.createdAt))}
              </time>
            </div>
            <p className="mt-1 whitespace-pre-wrap">{comment.message}</p>
          </article>
        ))}
        <form onSubmit={send} className="grid gap-2">
          <label className="text-sm font-semibold">
            {t("follow.name")}
            <input
              className={field + " mt-1"}
              required
              maxLength={40}
              autoComplete="nickname"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <p className="text-xs text-muted">{t("follow.remember")}</p>
          <textarea
            required
            aria-label={t("follow.message")}
            placeholder={t("follow.message")}
            className={field}
            maxLength={1000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          {error && (
            <p className="text-error" role="alert">
              {t("follow.failed")}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || !username.trim() || !message.trim()}
            className="justify-self-end rounded-xl bg-brand-surface px-4 py-2 font-semibold text-on-brand disabled:opacity-50"
          >
            {t("follow.send")}
          </button>
        </form>
      </section>
    </>
  )
}

export function PhotoAlbum({
  title,
  media,
  ...props
}: Omit<PhotoProps, "item"> & { title: string; media: FollowMedia[] }) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState(() =>
    Math.max(
      0,
      media.findIndex((item) => item.cover),
    ),
  )
  const index = selected < media.length ? selected : 0
  const item = media[index]
  return (
    <section className="mt-5 border-t border-border-card pt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="break-words text-lg font-semibold text-brand">{title}</h3>
        {media.length > 1 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={t("follow.prev")}
              className="size-10 rounded-full border border-border text-brand hover:bg-surface-muted"
              onClick={() => setSelected((index + media.length - 1) % media.length)}
            >
              ←
            </button>
            <span className="text-sm text-muted" aria-live="polite">
              {index + 1} {t("follow.of")} {media.length}
            </span>
            <button
              type="button"
              aria-label={t("follow.next")}
              className="size-10 rounded-full border border-border text-brand hover:bg-surface-muted"
              onClick={() => setSelected((index + 1) % media.length)}
            >
              →
            </button>
          </div>
        )}
      </div>
      <Photo key={item.id} item={item} {...props} />
    </section>
  )
}
