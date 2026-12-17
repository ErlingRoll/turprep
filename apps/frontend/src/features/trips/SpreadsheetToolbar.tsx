import { useEffect, useId, useState } from "react"
import { useTranslation } from "react-i18next"
import type { HousingStay, TripDetail } from "../../api"
import { Icon } from "../../components/Icon"
import { SettingsIcon } from "../../components/SettingsIcon"
import { getDateLocale } from "../../i18n"
import { getDayItemTitle } from "../../lib/activity-format"
import { formatDate } from "../../lib/date-format"
import type { ItineraryRow } from "./spreadsheet-types"

type SpreadsheetToolbarProps = {
  itinerary: { day: TripDetail["days"][number]; rows: ItineraryRow[] }[]
  housingByDay: (HousingStay | undefined)[]
  today: string
  showSettings: boolean
  onToggleSettings: () => void
}

type Destination = {
  target: string
  label: string
  detail: string
}

export function SpreadsheetToolbar({
  itinerary,
  housingByDay,
  today,
  showSettings,
  onToggleSettings,
}: SpreadsheetToolbarProps) {
  const { i18n, t } = useTranslation()
  const locale = getDateLocale(i18n.language)
  const listId = useId()
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const search = query.trim().toLocaleLowerCase(locale)
  const matches = (...values: (string | null)[]) =>
    values.some((value) => value?.toLocaleLowerCase(locale).includes(search))
  const results: Destination[] = []

  // Start with a compact day index. Search the same planned rows the table shows,
  // leaving all day/drop targets in place while the user browses the results.
  if (open) {
    itinerary.forEach(({ day, rows }, dayIndex) => {
      const date = formatDate(day.date)
      const dayLabel = t("spreadsheet.day", { number: day.dayNumber })
      const detail = [
        day.date === today && t("spreadsheet.today"),
        day.title,
        !rows.length && t("spreadsheet.openDay"),
        search && matches(day.notes) && day.notes,
      ]
        .filter(Boolean)
        .join(" · ")
      if (!search || matches(dayLabel, date, day.date, detail)) {
        results.push({ target: `day-${day.date}`, label: `${dayLabel} · ${date}`, detail })
      }
      if (!search) return

      const stay = housingByDay[dayIndex]
      if (stay && stay.id !== housingByDay[dayIndex - 1]?.id && matches(stay.name, stay.notes)) {
        results.push({
          target: `housing-${stay.id}`,
          label: stay.name,
          detail: `${t("spreadsheet.housing")} · ${date}`,
        })
      }
      for (const { type, item } of rows) {
        const label = getDayItemTitle(item, t("tripDetails.untitledItem"))
        if (matches(label, item.placeName, item.placeAddress, item.notes)) {
          results.push({
            target: `${type}-${item.id}`,
            label,
            detail: `${t(`spreadsheet.${type}`)} · ${date}`,
          })
        }
      }
    })
  }

  const selectedIndex = Math.min(index, results.length - 1)
  const selectedId = selectedIndex < 0 ? undefined : `${listId}-${selectedIndex}`

  useEffect(() => {
    if (selectedId) {
      document.getElementById(selectedId)?.scrollIntoView({ block: "nearest" })
    }
  }, [selectedId, query])

  function close() {
    setOpen(false)
    setIndex(0)
    setQuery("")
  }

  function jump(target: string) {
    close()
    const element = document.getElementById(target)
    element?.focus({ preventScroll: true })
    element?.scrollIntoView({ block: "start", inline: "nearest" })
  }

  return (
    <div className="sticky top-(--app-header-height) z-20 flex items-center gap-3 bg-page py-3">
      <h2 className="font-display text-3xl font-normal text-brand">{t("spreadsheet.itinerary")}</h2>
      <p className="mr-auto text-sm text-muted">
        {t("spreadsheet.dayCount", { count: itinerary.length })}
        {" · "}
        {t("spreadsheet.itemCount", {
          count: itinerary.reduce((total, { rows }) => total + rows.length, 0),
        })}
      </p>
      {itinerary.some(({ day }) => day.date === today) && (
        <button
          className="h-10 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-brand hover:border-brand hover:bg-surface-soft"
          onClick={() => jump(`day-${today}`)}
          type="button"
        >
          {t("spreadsheet.today")}
        </button>
      )}
      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute left-3 top-3 size-4 text-muted" />
        <input
          aria-activedescendant={selectedId}
          aria-autocomplete="list"
          aria-controls={open ? listId : undefined}
          aria-expanded={open}
          aria-label={t("spreadsheet.find")}
          autoComplete="off"
          className="h-10 w-72 rounded-xl border border-border bg-surface pl-9 pr-3 text-sm placeholder:text-muted hover:border-brand focus:border-brand"
          onBlur={close}
          onChange={(event) => {
            setQuery(event.target.value)
            setOpen(true)
            setIndex(0)
          }}
          onClick={() => setOpen(true)}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === "Escape") {
              event.preventDefault()
              close()
            } else if (event.key === "Enter" && results[selectedIndex]) {
              event.preventDefault()
              jump(results[selectedIndex].target)
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault()
              setOpen(true)
              if (results.length) {
                const step = event.key === "ArrowDown" ? 1 : -1
                setIndex((selectedIndex + step + results.length) % results.length)
              }
            }
          }}
          placeholder={t("spreadsheet.find")}
          role="combobox"
          type="search"
          value={query}
        />
        {open && (
          <div
            className="absolute right-0 top-full mt-2 max-h-[min(24rem,55vh)] w-96 overflow-y-auto overscroll-contain rounded-xl border border-border bg-surface p-1.5 shadow-popover"
            onMouseDown={(event) => event.preventDefault()}
          >
            <div id={listId} role="listbox" aria-label={t("spreadsheet.find")}>
              {results.map(({ label, detail, target }, resultIndex) => (
                <div
                  aria-selected={resultIndex === selectedIndex}
                  className="cursor-pointer rounded-lg px-3 py-2 text-sm hover:bg-surface-soft aria-selected:bg-surface-muted"
                  id={`${listId}-${resultIndex}`}
                  key={target}
                  onClick={() => jump(target)}
                  role="option"
                >
                  <p className="truncate font-semibold text-brand">{label}</p>
                  {detail && <p className="truncate text-xs text-muted">{detail}</p>}
                </div>
              ))}
            </div>
            {!results.length && (
              <p className="p-3 text-sm text-muted" role="status">
                {t("spreadsheet.noMatches")}
              </p>
            )}
          </div>
        )}
      </div>
      <button
        aria-expanded={showSettings}
        aria-label={t("tripDetails.settings")}
        className="grid size-10 place-items-center rounded-xl border border-border bg-surface text-muted hover:border-brand hover:text-brand aria-expanded:bg-surface-muted aria-expanded:text-brand"
        onClick={onToggleSettings}
        title={t("tripDetails.settings")}
        type="button"
      >
        <SettingsIcon />
      </button>
    </div>
  )
}
