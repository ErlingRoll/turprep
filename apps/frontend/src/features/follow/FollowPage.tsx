import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import { useParams } from "react-router-dom"
import { FollowPasswordSchema, type FollowTrip } from "@turprep/models"
import { LanguageSwitcher } from "../../components/LanguageSwitcher"
import { ThemeToggle } from "../../components/ThemeToggle"
import { TurprepLogo } from "../../components/TurprepLogo"
import { formatDate } from "../../lib/date-format"
import { getDateLocale } from "../../i18n"
import { followClient, FollowError, type FollowClient } from "./api"
import { PhotoAlbum } from "./PhotoAlbum"

const heading = "font-['DM_Serif_Display'] text-brand"
function FollowView({ tripId }: { tripId: string }) {
  const { t, i18n } = useTranslation()
  const [password, setPassword] = useState("")
  const [view, setView] = useState<{ client: FollowClient; feed: FollowTrip }>()
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [album, setAlbum] = useState<string>()
  const active = useRef<AbortController | null>(null)

  const close = useCallback((denied = false) => {
    active.current?.abort()
    setView(undefined)
    setError(denied ? "follow.denied" : "")
    setPassword("")
    setBusy(false)
    setAlbum(undefined)
  }, [])
  const denied = useCallback(() => close(true), [close])
  const refresh = useCallback(
    async (client: FollowClient, initial = false) => {
      active.current?.abort()
      const request = new AbortController()
      active.current = request
      setBusy(true)
      try {
        const feed = await client.feed(request.signal)
        if (request.signal.aborted) return
        setView({ feed, client })
        if (initial) setAlbum(feed.days.findLast((day) => day.media.length > 0)?.date)
        setPassword("")
        setError("")
      } catch (reason) {
        if (request.signal.aborted) return
        if (reason instanceof FollowError && reason.status === 403) denied()
        else setError("follow.failed")
      } finally {
        if (!request.signal.aborted) setBusy(false)
      }
    },
    [denied],
  )
  const client = view?.client
  useEffect(() => {
    if (!client) return
    function update() {
      if (client && !document.hidden) void refresh(client)
    }
    const timer = window.setInterval(update, 60000)
    document.addEventListener("visibilitychange", update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", update)
    }
  }, [client, refresh])
  useEffect(() => () => active.current?.abort(), [])
  function open(event: FormEvent) {
    event.preventDefault()
    const pass = FollowPasswordSchema.safeParse(password)
    if (!pass.success) {
      setError("follow.denied")
      return
    }
    void refresh(followClient(tripId, pass.data), true)
  }
  const timeFormat = new Intl.DateTimeFormat(getDateLocale(i18n.language), {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  })
  const clock = (value: string) => timeFormat.format(new Date("2000-01-01T" + value + ":00Z"))
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 pb-16 text-ink sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3 py-6">
        <span className={heading + " flex items-center gap-2 text-3xl"}>
          <TurprepLogo />
          Turprep
        </span>
        <div className="flex gap-2">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </header>
      {!view ? (
        <form
          className="mx-auto mt-[12vh] grid max-w-md gap-4 rounded-3xl border border-border-card bg-surface p-6 shadow-card sm:p-9"
          onSubmit={open}
        >
          <div>
            <h1 className={heading + " text-4xl"}>{t("follow.heading")}</h1>
            <p className="mt-2 text-muted">{t("follow.prompt")}</p>
          </div>
          <label className="grid gap-1 text-sm font-semibold">
            {t("follow.password")}
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rounded-xl border border-border bg-input p-3 text-input-ink"
              type="password"
              required
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="off"
            />
          </label>
          {error && (
            <p role="alert" className="text-error">
              {t(error)}
            </p>
          )}
          <button
            className="rounded-xl bg-brand-surface px-5 py-3 font-semibold text-on-brand hover:bg-brand-surface-hover disabled:opacity-50"
            disabled={busy}
            type="submit"
          >
            {t(busy ? "common.loading" : "follow.enter")}
          </button>
        </form>
      ) : (
        <>
          <div className="mb-6 mt-8 flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-widest text-accent-text">
                {t("follow.heading")}
              </p>
              <h1 className={heading + " mt-2 break-words text-4xl sm:text-5xl"}>
                {view.feed.name}
              </h1>
            </div>
            <div className="flex gap-4 text-sm font-semibold text-brand">
              <button type="button" disabled={busy} onClick={() => void refresh(view.client)}>
                ↻ {t("follow.refresh")}
              </button>
              <button type="button" onClick={() => close()}>
                {t("follow.logout")}
              </button>
            </div>
          </div>
          {error && (
            <p role="alert" className="text-error">
              {t(error)}
            </p>
          )}
          {!view.feed.days.length && <p className="text-muted">{t("follow.empty")}</p>}
          <div className="grid gap-5">
            {[...view.feed.days].reverse().map((day) => (
              <article
                key={day.date}
                className="min-w-0 rounded-3xl border border-border-card bg-surface p-5 shadow-card sm:p-7"
              >
                <time className="text-sm font-bold text-gold-text" dateTime={day.date}>
                  {formatDate(day.date)}
                </time>
                {day.title && (
                  <h2 className={heading + " mt-1 break-words text-3xl"}>{day.title}</h2>
                )}
                <ul className="mt-3 grid gap-2">
                  {day.activities.map((a, i) => (
                    <li key={i} className="flex flex-wrap gap-x-4 gap-y-1">
                      <span className="min-w-24 text-sm font-medium tabular-nums text-muted">
                        {a.allDay
                          ? t("follow.allDay")
                          : [a.startTime, a.endTime]
                              .filter((v): v is string => !!v)
                              .map(clock)
                              .join(" – ")}
                      </span>
                      <span className="break-words font-semibold">
                        {a.title || t("tripDetails.untitledItem")}
                      </span>
                    </li>
                  ))}
                </ul>
                {day.media.length > 0 &&
                  (album === day.date ? (
                    <PhotoAlbum
                      key={day.media[0].id}
                      client={view.client}
                      media={day.media}
                      title={day.albumTitle ?? "Fotofix"}
                      onDenied={denied}
                      onSent={() => {
                        if (!active.current?.signal.aborted) void refresh(view.client)
                      }}
                    />
                  ) : (
                    <button
                      className="mt-4 w-full rounded-xl bg-surface-muted p-3 text-left font-semibold text-brand hover:bg-surface-muted-hover"
                      onClick={() => setAlbum(day.date)}
                      type="button"
                    >
                      {t("follow.seeAlbum")} · {day.albumTitle} ({day.media.length}) →
                    </button>
                  ))}
              </article>
            ))}
          </div>
        </>
      )}
    </main>
  )
}

export default function FollowPage() {
  const { tripId = "" } = useParams()
  return <FollowView key={tripId} tripId={tripId} />
}
