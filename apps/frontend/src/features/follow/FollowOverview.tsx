import { useState } from "react"
import { DayActivities } from "./DayActivities"
import { useTranslation } from "react-i18next"
import type { FollowTrip } from "@turprep/models"
import { getDateLocale } from "../../i18n"
import { FollowRouteMap, type RouteStop } from "./FollowRouteMap"

type OverviewProps = {
  days: FollowTrip["days"]
  onSelect: (date: string) => void
}

export function FollowOverview({ days, onSelect }: OverviewProps) {
  const { t, i18n } = useTranslation()
  const [expanded, setExpanded] = useState<string>()
  if (!days.length) return <p className="text-muted">{t("follow.empty")}</p>

  const locale = getDateLocale(i18n.language)
  const number = new Intl.NumberFormat(locale)
  const range = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" })
  const shortDate = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
  const stops: RouteStop[] = []
  const useStays = days.some((day) => day.stayLocation)
  for (const [index, day] of days.entries()) {
    const dayNumber = number.format(index + 1)
    if (useStays) {
      if (day.stayLocation) {
        const { latitude, longitude, name } = day.stayLocation
        stops.push({ lat: latitude, lng: longitude, day: dayNumber, name })
      }
      continue
    }
    for (const { location } of day.activities) {
      if (!location) continue
      const last = stops.at(-1)
      if (last?.lat === location.latitude && last.lng === location.longitude) continue
      stops.push({ lat: location.latitude, lng: location.longitude, day: dayNumber })
    }
  }

  return (
    <div className={stops.length ? "grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]" : ""}>
      {stops.length > 0 && <FollowRouteMap stops={stops} useStays={useStays} />}
      <section className="min-w-0 rounded-3xl border border-border-card bg-surface p-4 shadow-card sm:p-6">
        <h2 className="font-['DM_Serif_Display'] text-3xl text-brand">{t("follow.itinerary")}</h2>
        <p className="mt-1 text-sm text-muted">
          {range.formatRange(new Date(days[0].date), new Date(days[days.length - 1].date))}
        </p>
        <ol className="mt-4">
          {days.map((day, index) => (
            <li className="group relative" key={day.date}>
              <button
                type="button"
                aria-expanded={day.media.length ? undefined : expanded === day.date}
                onClick={() => {
                  if (day.media.length) onSelect(day.date)
                  else setExpanded(expanded === day.date ? undefined : day.date)
                }}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left hover:bg-surface-muted"
              >
                <span className="relative grid size-8 shrink-0 place-items-center rounded-full bg-brand-surface text-sm font-bold text-on-brand before:absolute before:bottom-full before:h-6 before:w-px before:bg-border-soft group-first:before:hidden after:absolute after:top-full after:h-6 after:w-px after:bg-border-soft group-last:after:hidden group-last:bg-accent group-last:text-on-accent">
                  {number.format(index + 1)}
                </span>
                <span className="min-w-0 flex-1">
                  <time
                    className="block text-sm text-muted first-letter:uppercase"
                    dateTime={day.date}
                  >
                    {shortDate.format(new Date(day.date))}
                  </time>
                  <span className="block truncate font-semibold text-brand">
                    {day.title ||
                      day.activities.find((a) => a.title)?.title ||
                      day.albumTitle ||
                      (day.activities.length
                        ? t("tripDetails.untitledItem")
                        : t("tripDetails.noPlans"))}
                  </span>
                </span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className={
                    day.media.length
                      ? "size-5 text-muted"
                      : expanded === day.date
                        ? "size-5 -rotate-90 text-muted"
                        : "size-5 rotate-90 text-muted"
                  }
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </button>
              {!day.media.length && expanded === day.date && (
                <div className="pb-4 pl-12 text-sm">
                  {day.activities.length ? (
                    <DayActivities day={day} />
                  ) : (
                    <p className="text-muted">{t("tripDetails.noPlans")}</p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
