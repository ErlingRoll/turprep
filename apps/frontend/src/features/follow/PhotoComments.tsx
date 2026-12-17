import { useId, useRef, useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import type { FollowMedia } from "@turprep/models"
import { getDateLocale } from "../../i18n"
import { FollowError, type FollowClient } from "./api"

export type PhotoProps = {
  item: FollowMedia
  client: FollowClient
  username: string
  onDenied: () => void
  onSent: () => void
}

export function PhotoComments({ item, client, username, onDenied, onSent }: PhotoProps) {
  const { t, i18n } = useTranslation()
  const panelId = useId()
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const postedId = useRef<string | null>(null)

  async function send(event: FormEvent) {
    event.preventDefault()
    if (!message.trim() || !username || busy) return
    setBusy(true)
    setError(false)
    try {
      const posted = await client.comment(item.id, { username, message: message.trim() })
      postedId.current = posted.id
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
  const label = t("follow.comments") + " (" + item.comments.length + ")"
  return (
    <>
      <button
        type="button"
        className="flex w-full items-center justify-between rounded-xl bg-surface-muted px-4 py-3 text-sm font-semibold text-brand lg:hidden"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        <span className="flex items-center gap-2">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
            fill="none"
          >
            <path d="M8 18 3 22V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3Z" />
          </svg>
          {label}
        </span>
        <span aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      <section
        id={panelId}
        aria-label={label}
        className={
          (open ? "flex" : "hidden") +
          " min-w-0 flex-col gap-3 lg:col-start-2 lg:row-start-1 lg:flex lg:h-0 lg:min-h-full lg:border-l lg:border-border-card lg:pl-5"
        }
      >
        <h4 className="hidden font-semibold text-brand lg:block">{label}</h4>
        <div className="min-h-0 flex-1 space-y-3 lg:overflow-y-auto lg:pr-2">
          {!item.comments.length && <p className="text-sm text-muted">{t("follow.noComments")}</p>}
          {item.comments.map((comment) => (
            <article
              className="rounded-xl bg-surface-soft px-4 py-3 text-sm [overflow-wrap:anywhere]"
              key={comment.id}
              ref={(node) => {
                if (node && comment.id === postedId.current && node.parentElement) {
                  node.parentElement.scrollTop = node.parentElement.scrollHeight
                  postedId.current = null
                }
              }}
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
        </div>
        {username && (
          <form onSubmit={send} className="grid gap-2">
            <textarea
              required
              aria-label={t("follow.message")}
              placeholder={t("follow.message")}
              className="w-full resize-none rounded-xl border border-border bg-input px-3 py-2 text-input-ink focus:border-brand"
              maxLength={1000}
              value={message}
              disabled={busy}
              onChange={(e) => setMessage(e.target.value)}
            />
            {error && (
              <p className="text-error" role="alert">
                {t("follow.failed")}
              </p>
            )}
            <button
              type="submit"
              disabled={busy || !message.trim()}
              className="justify-self-end rounded-xl bg-brand-surface px-4 py-2 text-sm font-semibold text-on-brand disabled:opacity-50"
            >
              {t("follow.send")}
            </button>
          </form>
        )}
      </section>
    </>
  )
}
