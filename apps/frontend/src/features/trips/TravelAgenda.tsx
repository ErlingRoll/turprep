import { useTranslation } from "react-i18next"
import type { TripItemDetailVisibility } from "@turprep/models"
import { GoogleMapsLinkButton } from "../../components/GoogleMapsLinkButton"
import { ItemDetailsDisplay } from "../../components/ItemDetails"
import { MapLocateButton } from "../../components/MapLocateButton"
import { getDateLocale } from "../../i18n"
import { formatDate } from "../../lib/date-format"
import { getTravelTitle, type TravelEntry } from "./travel-agenda"

type EntryProps = {
  entry: TravelEntry
  date: string
  visibility: TripItemDetailVisibility
  onLocate?: (entry: TravelEntry) => void
}

const icons = {
  activity: {
    color: "bg-activity-surface text-type-activity",
    path: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  },
  meal: {
    color: "bg-meal-surface text-type-meal",
    path: "M4 3v5a4 4 0 0 0 8 0V3M8 3v18M20 21V3c-3 1-4 5-4 11h4",
  },
  housing: {
    color: "bg-housing-surface text-type-housing",
    path: "M3 18V5M3 14h18v4M11 14V8h7a3 3 0 0 1 3 3v3M9 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  },
}

function EntrySummary({ entry, date }: Pick<EntryProps, "entry" | "date">) {
  const { t, i18n } = useTranslation()
  let label: string
  let time: string

  if (entry.type === "housing") {
    label =
      entry.checkOut === date
        ? t("tripDetails.checkOut")
        : entry.checkIn === date
          ? t("tripDetails.checkIn")
          : t("travelMode.housing")
    time =
      entry.checkIn && entry.checkOut
        ? `${formatDate(entry.checkIn)} – ${formatDate(entry.checkOut)}`
        : ""
  } else {
    label = entry.type === "activity" ? t("tripMap.activity") : t("travelMode.meal")
    const { startTime, endTime } = entry
    time = entry.allDay ? t("tripDetails.allDay") : t("tripDetails.timeNotSet")
    if (startTime || endTime) {
      const formatter = new Intl.DateTimeFormat(getDateLocale(i18n.language), {
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
        timeZone: "UTC",
      })
      // Use a fixed reference date so planned times remain local to the destination.
      const clock = (value: string) => formatter.format(new Date(`1970-01-01T${value}:00Z`))
      if (startTime && endTime) time = `${clock(startTime)}–${clock(endTime)}`
      else if (startTime) time = clock(startTime)
      else if (endTime) time = `${t("common.to")} ${clock(endTime)}`
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="text-sm font-semibold tabular-nums text-brand">{time}</span>
      <span className="text-xs font-medium text-muted">{label}</span>
    </div>
  )
}

export function TravelEntryDetails({ entry, date, visibility, onLocate }: EntryProps) {
  const { t } = useTranslation()
  const title = getTravelTitle(entry, t("tripDetails.untitledItem"))

  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <EntrySummary entry={entry} date={date} />
          <h3 className="mt-1 font-semibold leading-snug text-on-surface sm:text-lg">{title}</h3>
        </div>
        {onLocate && entry.latitude !== null && entry.longitude !== null && (
          <div className="shrink-0">
            <MapLocateButton
              label={`${t("tripMap.locate")} – ${title}`}
              onClick={() => onLocate(entry)}
            />
          </div>
        )}
      </div>
      {entry.placeAddress && <p className="mt-1 text-sm text-muted">{entry.placeAddress}</p>}
      {entry.notes?.trim() && (
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-on-surface">
          {entry.notes}
        </p>
      )}
      <ItemDetailsDisplay details={entry} {...visibility} />
      {entry.googleMapsUrl && (
        <GoogleMapsLinkButton href={entry.googleMapsUrl} label={t("tripDetails.openGoogleMaps")} />
      )}
    </div>
  )
}

type TravelAgendaProps = Omit<EntryProps, "entry"> & {
  entries: TravelEntry[]
  highlightedKey: string | null
}

export function TravelAgenda({ entries, highlightedKey, ...details }: TravelAgendaProps) {
  const { t } = useTranslation()
  if (!entries.length) {
    return (
      <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed border-border-dashed bg-surface py-12 text-center font-medium text-muted">
        <svg
          aria-hidden="true"
          className="size-8 text-brand"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        >
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M7 3v4M17 3v4M3 10h18M9 15h6" />
        </svg>
        {t("travelMode.emptyDay")}
      </div>
    )
  }

  return (
    <ol>
      {entries.map((entry) => {
        const key = `${entry.type}:${entry.id}`
        const icon = icons[entry.type]
        return (
          <li key={key} className="group flex gap-2 sm:gap-3">
            <div aria-hidden="true" className="mt-3 flex shrink-0 flex-col items-center">
              <div
                className={`grid size-8 place-items-center rounded-full sm:size-10 ${icon.color}`}
              >
                <svg className="size-5" fill="none" viewBox="0 0 24 24">
                  <path
                    d={icon.path}
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.8"
                  />
                </svg>
              </div>
              <div className="-mb-2 mt-1 w-px flex-1 bg-border-divider group-last:hidden" />
            </div>
            <article
              className={`mb-3 min-w-0 flex-1 scroll-mt-32 rounded-2xl border border-border-card bg-surface p-3.5 group-last:mb-0 sm:p-4 ${highlightedKey === key ? "trip-map-card-focus" : ""}`}
              data-trip-item-key={key}
            >
              <TravelEntryDetails entry={entry} {...details} />
            </article>
          </li>
        )
      })}
    </ol>
  )
}
