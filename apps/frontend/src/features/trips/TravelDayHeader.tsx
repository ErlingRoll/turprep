import { useTranslation } from "react-i18next"
import type { TripDay } from "@turprep/models"
import { getDateLocale } from "../../i18n"
import { DayChevron } from "./MobileDayPager"

type TravelDayHeaderProps = {
  days: TripDay[]
  index: number
  today: string
  onSelect: (date: string) => void
}

export function TravelDayHeader({ days, index, today, onSelect }: TravelDayHeaderProps) {
  const { i18n, t } = useTranslation()
  const selected = days[index]
  const dateFormatter = new Intl.DateTimeFormat(getDateLocale(i18n.language), {
    dateStyle: "full",
    timeZone: "UTC",
  })
  const dateLabel = (date: string) => dateFormatter.format(new Date(date))
  const arrowClass =
    "hidden size-11 shrink-0 items-center justify-center rounded-xl text-brand transition hover:bg-surface-muted disabled:opacity-30 lg:flex [&>svg]:size-5"

  return (
    <header className="mb-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div aria-atomic="true" aria-live="polite" className="min-w-0">
        <h2 className="font-display text-2xl font-normal leading-tight tracking-tight text-brand first-letter:uppercase sm:text-3xl">
          <time dateTime={selected.date}>{dateLabel(selected.date)}</time>
        </h2>
        {selected.title?.trim() && (
          <p className="mt-1 text-base font-medium text-muted [overflow-wrap:anywhere]">
            {selected.title}
          </p>
        )}
      </div>
      <nav
        aria-label={t("travelMode.chooseDay")}
        className="flex shrink-0 flex-wrap items-center justify-between gap-2 sm:justify-end"
      >
        {days.some((day) => day.date === today) &&
          (selected.date === today ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-3 py-1 text-sm font-semibold text-brand">
              <span className="size-2 rounded-full bg-success" />
              {t("travelMode.today")}
            </span>
          ) : (
            <button
              className="min-h-11 rounded-xl px-2 text-sm font-semibold text-brand transition hover:bg-surface-muted"
              type="button"
              onClick={() => onSelect(today)}
            >
              {t("travelMode.goToToday")}
            </button>
          ))}
        <div className="flex items-center rounded-xl border border-border bg-surface text-brand">
          <button
            aria-label={t("travelMode.previousDay")}
            className={arrowClass}
            disabled={index === 0}
            onClick={() => onSelect(days[index - 1].date)}
            type="button"
          >
            <DayChevron direction="previous" />
          </button>
          <label className="relative flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition focus-within:ring-2 focus-within:ring-brand hover:bg-surface-muted">
            {t("travelMode.dayPosition", { day: selected.dayNumber, total: days.length })}
            {days.length > 1 && (
              <>
                <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 24 24">
                  <path
                    d="m6 9 6 6 6-6"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <select
                  aria-label={t("travelMode.chooseDay")}
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                  onChange={(event) => onSelect(event.target.value)}
                  value={selected.date}
                >
                  {days.map((day) => (
                    <option key={day.date} value={day.date}>
                      {[
                        t("travelMode.day", { day: day.dayNumber }),
                        dateLabel(day.date),
                        day.date === today ? t("travelMode.today") : null,
                        day.title,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </option>
                  ))}
                </select>
              </>
            )}
          </label>
          <button
            aria-label={t("travelMode.nextDay")}
            className={arrowClass}
            disabled={index === days.length - 1}
            onClick={() => onSelect(days[index + 1].date)}
            type="button"
          >
            <DayChevron direction="next" />
          </button>
        </div>
      </nav>
    </header>
  )
}
