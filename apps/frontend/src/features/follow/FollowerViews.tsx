import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import type { FollowTrip } from "@turprep/models"
import { FollowOverview } from "./FollowOverview"
import { goToDay } from "./follow-day"

type FollowerViewsProps = {
  days: FollowTrip["days"]
  lazy: boolean
  onLazyChange: (lazy: boolean) => void
  children: ReactNode
}

export function FollowerViews({ days, lazy, onLazyChange, children }: FollowerViewsProps) {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const startInAlbum = params.get("view") === "album"
  const [overview, setOverview] = useState(!startInAlbum)
  const [albumOpened, setAlbumOpened] = useState(startInAlbum)
  const feed = useRef<HTMLDivElement>(null)
  const targetDay = useRef<string | null>(null)

  function switchView(showOverview: boolean) {
    if (showOverview) {
      feed.current?.querySelectorAll("video").forEach((video) => video.pause())
    } else {
      setAlbumOpened(true)
    }
    setOverview(showOverview)
  }

  useLayoutEffect(() => {
    if (!overview && targetDay.current) {
      goToDay(targetDay.current, true)
      targetDay.current = null
    }
  }, [overview])

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-sm font-semibold text-brand">
        <div className="grid w-full max-w-3xl grid-cols-2 rounded-2xl border border-border-card bg-surface p-1 shadow-card min-[360px]:text-base">
          {(["overview", "feed"] as const).map((mode) => (
            <button
              type="button"
              key={mode}
              aria-pressed={overview === (mode === "overview")}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl px-2 hover:bg-surface-muted aria-pressed:bg-brand-surface aria-pressed:text-on-brand"
              onClick={() => switchView(mode === "overview")}
            >
              <svg
                aria-hidden="true"
                className="size-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
              >
                {mode === "overview" ? (
                  <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15" />
                ) : (
                  <>
                    <rect x="3" y="4" width="18" height="16" rx="3" />
                    <circle cx="8" cy="9" r="1.5" />
                    <path d="m4 18 5-5 3 3 4-5 5 5" />
                  </>
                )}
              </svg>
              {t("follow." + mode)}
            </button>
          ))}
        </div>
        {days.some((day) => day.media.length > 0) && (
          <button
            type="button"
            className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-3 hover:bg-surface-muted"
            onClick={() => setParams({ view: "book" })}
          >
            <svg
              aria-hidden="true"
              className="size-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            >
              <path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14" />
            </svg>
            {i18n.language.startsWith("en") ? "Photo book" : "Fotobok"}
          </button>
        )}
        {!overview && days.some((day) => day.media.length > 0) && (
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-brand-surface"
              checked={lazy}
              onChange={(event) => onLazyChange(event.target.checked)}
            />
            {t("follow.lazy")}
          </label>
        )}
      </div>
      <div hidden={!overview}>
        <FollowOverview
          days={days}
          onSelect={(date) => {
            targetDay.current = date
            switchView(false)
          }}
        />
      </div>
      {/* Defer photo downloads until the first visit, then keep them across switches. */}
      {albumOpened && (
        <div ref={feed} hidden={overview}>
          {children}
        </div>
      )}
    </>
  )
}
