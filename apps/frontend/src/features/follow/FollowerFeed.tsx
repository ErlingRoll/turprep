import { useLayoutEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import type { FollowTrip } from "@turprep/models"
import { formatDate } from "../../lib/date-format"
import { getDateLocale } from "../../i18n"
import { DayChevron } from "../trips/MobileDayPager"
import { PhotoAlbum } from "./PhotoAlbum"
import { PhotoViewer } from "./PhotoViewer"
import { dayId, goToDay } from "./follow-day"
import type { PhotoProps } from "./PhotoComments"

type FollowerFeedProps = Omit<PhotoProps, "item"> & {
  days: FollowTrip["days"]
  lazy: boolean
}

export function FollowerFeed({ days, ...albumProps }: FollowerFeedProps) {
  const { t, i18n } = useTranslation()
  const timeFormat = new Intl.DateTimeFormat(getDateLocale(i18n.language), {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  })
  const clock = (value: string) => timeFormat.format(new Date("2000-01-01T" + value + ":00Z"))

  const [oldest, setOldest] = useState(false)
  if (!days.length) return <p className="text-muted">{t("follow.empty")}</p>
  const feedDays = oldest ? days : [...days].reverse()
  return (
    <>
      <button
        type="button"
        className="mb-3 rounded-xl border border-border px-3 py-2 text-sm font-semibold text-brand"
        onClick={() => setOldest((v) => !v)}
      >
        {t(oldest ? "follow.newest" : "follow.oldest")}
      </button>
      <FollowerDayNav days={days} oldest={oldest} />
      <PhotoViewer days={feedDays}>
        <div className="grid gap-6">
          {feedDays.map((day) => (
            <div key={day.date} className="min-w-0 last:min-h-[calc(100dvh-10rem)]">
              <article
                id={dayId(day.date)}
                tabIndex={-1}
                className="min-w-0 scroll-mt-20 rounded-3xl border border-border-card bg-surface p-4 shadow-card sm:p-7 lg:scroll-mt-2"
              >
                <time className="text-sm font-bold text-gold-text" dateTime={day.date}>
                  {formatDate(day.date)}
                </time>
                {day.title && (
                  <h2 className="mt-1 font-['DM_Serif_Display'] text-3xl text-brand [overflow-wrap:anywhere]">
                    {day.title}
                  </h2>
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
                      <span className="font-semibold [overflow-wrap:anywhere]">
                        {a.title || t("tripDetails.untitledItem")}
                      </span>
                    </li>
                  ))}
                </ul>
                {day.media.length > 0 && (
                  <PhotoAlbum
                    {...albumProps}
                    media={day.media}
                    title={day.albumTitle ?? "Fotofix"}
                  />
                )}
              </article>
            </div>
          ))}
        </div>
      </PhotoViewer>
    </>
  )
}

function FollowerDayNav({ days, oldest }: { days: FollowTrip["days"]; oldest: boolean }) {
  const { t } = useTranslation()
  const [date, setDate] = useState(days.at(-1)?.date)
  const index = days.findIndex((day) => day.date === date)

  useLayoutEffect(() => {
    // Previous and next always follow calendar order.
    const sections = days.map((day) => document.getElementById(dayId(day.date))!)
    if (!sections.length) return
    function trackDay() {
      // Match scrollIntoView: the desktop page already reserves the sticky header.
      const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
      const top = padding + parseFloat(getComputedStyle(sections[0]).scrollMarginTop) + 1
      const visible = (section: HTMLElement) => section.getBoundingClientRect().top <= top
      const current = oldest ? sections.findLastIndex(visible) : sections.findIndex(visible)
      setDate((days[current] ?? (oldest ? days[0] : days.at(-1)))?.date)
    }
    const resize = new ResizeObserver(trackDay)
    for (const section of sections) resize.observe(section)
    trackDay()
    window.addEventListener("scroll", trackDay, { passive: true })
    window.addEventListener("resize", trackDay)
    return () => {
      window.removeEventListener("scroll", trackDay)
      window.removeEventListener("resize", trackDay)
      resize.disconnect()
    }
  }, [days, oldest])

  if (index < 0) return null
  const arrow =
    "grid size-11 shrink-0 place-items-center rounded-xl text-on-surface hover:enabled:bg-surface-muted disabled:opacity-30"
  return (
    <nav
      aria-label={t("tripDetails.dayNavigator")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border-card bg-surface/95 px-3 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-card backdrop-blur"
    >
      <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
        <button
          type="button"
          className={arrow}
          disabled={index === 0}
          aria-label={t("travelMode.previousDay")}
          onClick={() => goToDay(days[index - 1].date)}
        >
          <DayChevron direction="previous" />
        </button>
        <select
          className="min-w-0 cursor-pointer rounded-xl bg-surface px-2 py-2 text-center text-sm font-semibold text-brand hover:bg-surface-muted"
          aria-label={t("tripDetails.dayNavigator")}
          value={date}
          onChange={(event) => goToDay(event.target.value)}
        >
          {days.map((day) => (
            <option key={day.date} value={day.date}>
              {formatDate(day.date)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={arrow}
          disabled={index === days.length - 1}
          aria-label={t("travelMode.nextDay")}
          onClick={() => goToDay(days[index + 1].date)}
        >
          <DayChevron direction="next" />
        </button>
      </div>
    </nav>
  )
}
