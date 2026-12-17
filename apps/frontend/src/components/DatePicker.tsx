import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react"
import { useTranslation } from "react-i18next"
import { getDateLocale, getWeekdayLabels } from "../i18n"
import { getLocalDate } from "../lib/trip-dates"

type DatePickerProps = {
  label: string
  value: string
  onChange: (value: string) => void
  minDate?: string
  maxDate?: string
  clearable?: boolean
  error?: string | null
}

function parseDate(value: string) {
  return new Date(`${value}T00:00:00Z`)
}

function formatDateValue(date: Date) {
  return date.toISOString().slice(0, 10)
}

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
}

function getCalendarDays(year: number, month: number) {
  const firstDay = new Date(Date.UTC(year, month, 1))
  const firstWeekday = (firstDay.getUTCDay() + 6) % 7
  return Array.from({ length: firstWeekday + daysInMonth(year, month) }, (_, index) =>
    index < firstWeekday ? null : new Date(Date.UTC(year, month, index - firstWeekday + 1)),
  )
}

export function DatePicker(props: DatePickerProps) {
  const { label, value, error } = props
  const { i18n, t } = useTranslation()
  const errorId = useId()
  const [isOpen, setIsOpen] = useState(false)
  const formatter = new Intl.DateTimeFormat(getDateLocale(i18n.language), {
    dateStyle: "long",
    timeZone: "UTC",
  })
  const displayValue = value ? formatter.format(parseDate(value)) : t("datePicker.chooseDate")

  return (
    <div className="grid min-w-0 gap-2 text-sm font-semibold text-on-surface">
      {label}
      <button
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-describedby={error ? errorId : undefined}
        aria-invalid={Boolean(error)}
        aria-label={`${label}, ${displayValue}`}
        className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 text-left font-normal transition hover:border-brand focus:border-brand aria-invalid:border-error"
        onClick={() => setIsOpen(true)}
        type="button"
      >
        <span className={value ? "text-ink" : "text-muted"}>{displayValue}</span>
        <svg
          aria-hidden="true"
          className="size-5 shrink-0 text-brand"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="1.7"
          viewBox="0 0 24 24"
        >
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M7.5 3v4m9-4v4M3 10h18" />
        </svg>
      </button>
      {error && (
        <p className="text-xs font-normal text-error" id={errorId} role="alert">
          {error}
        </p>
      )}
      {isOpen && (
        <CalendarDialog {...props} formatter={formatter} onClose={() => setIsOpen(false)} />
      )}
    </div>
  )
}

function CalendarDialog({
  label,
  value,
  onChange,
  minDate,
  maxDate,
  clearable,
  formatter,
  onClose,
}: DatePickerProps & { formatter: Intl.DateTimeFormat; onClose: () => void }) {
  const { i18n, t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const activeButton = useRef<HTMLButtonElement>(null)
  const instructionsId = useId()
  const today = getLocalDate()

  function clampDate(date: string) {
    if (minDate && date < minDate) return minDate
    if (maxDate && date > maxDate) return maxDate
    return date
  }

  // A single roving tab stop lets keyboard users cross month boundaries without committing.
  const [cursor, setCursor] = useState(() => clampDate(value || today))
  const activeDate = parseDate(cursor)
  const year = activeDate.getUTCFullYear()
  const month = activeDate.getUTCMonth()
  const day = activeDate.getUTCDate()
  const firstYear = Math.max(year - 10, minDate ? parseDate(minDate).getUTCFullYear() : 100)
  const lastYear = Math.min(year + 10, maxDate ? parseDate(maxDate).getUTCFullYear() : 9999)
  const locale = getDateLocale(i18n.language)
  const monthFormatter = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" })
  const dayFormatter = new Intl.DateTimeFormat(locale, { day: "numeric", timeZone: "UTC" })
  const weekdayLabels = getWeekdayLabels(i18n.language === "en" ? "en" : "nb")

  useLayoutEffect(() => {
    dialog.current?.showModal()
    activeButton.current?.focus()
  }, [])

  function changeMonth(targetYear: number, targetMonth: number) {
    const targetDay = Math.min(day, daysInMonth(targetYear, targetMonth))
    const date = new Date(Date.UTC(targetYear, targetMonth, targetDay))
    if (date.getUTCFullYear() < 100 || date.getUTCFullYear() > 9999) return
    setCursor(clampDate(formatDateValue(date)))
  }

  function monthDisabled(targetMonth: number) {
    const first = new Date(Date.UTC(year, targetMonth, 1))
    const last = new Date(Date.UTC(year, targetMonth + 1, 0))
    return Boolean(
      first.getUTCFullYear() < 100 ||
      first.getUTCFullYear() > 9999 ||
      (minDate && formatDateValue(last) < minDate) ||
      (maxDate && formatDateValue(first) > maxDate),
    )
  }

  function handleDayKey(event: KeyboardEvent<HTMLButtonElement>) {
    const weekday = (activeDate.getUTCDay() + 6) % 7
    const offsets: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -weekday,
      End: 6 - weekday,
    }
    if (event.key === "PageUp" || event.key === "PageDown") {
      const offset = event.key === "PageUp" ? -1 : 1
      changeMonth(year, month + offset * (event.shiftKey ? 12 : 1))
    } else if (Object.hasOwn(offsets, event.key)) {
      const nextDate = new Date(Date.UTC(year, month, day + offsets[event.key]))
      if (nextDate.getUTCFullYear() >= 100 && nextDate.getUTCFullYear() <= 9999) {
        setCursor(clampDate(formatDateValue(nextDate)))
      }
    } else {
      return
    }
    event.preventDefault()
    requestAnimationFrame(() => activeButton.current?.focus())
  }

  function selectDate(date: string) {
    dialog.current?.close()
    onChange(date)
  }

  const arrowClass =
    "grid size-10 shrink-0 place-items-center rounded-xl text-brand transition enabled:hover:bg-surface-muted disabled:text-disabled"
  const selectClass =
    "min-h-10 min-w-0 cursor-pointer rounded-lg bg-surface px-1 text-base font-semibold text-brand capitalize hover:bg-surface-muted"

  return (
    <dialog
      aria-label={label}
      aria-describedby={instructionsId}
      className="m-auto max-h-[calc(100dvh-1rem)] w-96 max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-surface p-0 text-ink shadow-popover backdrop:bg-ink/25"
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close()
      }}
      onClose={onClose}
      ref={dialog}
    >
      <div className="p-3 sm:p-5">
        <p className="px-2 text-sm font-semibold text-brand">{label}</p>
        {minDate && maxDate && (
          <p className="mt-1 px-2 text-sm font-normal text-muted">
            {t("datePicker.range", {
              range: formatter.formatRange(parseDate(minDate), parseDate(maxDate)),
            })}
          </p>
        )}
        <p className="sr-only" id={instructionsId}>
          {t("datePicker.navigation")}
        </p>
        <div className="mt-3 flex items-center justify-between gap-1">
          <button
            aria-label={t("common.previousMonth")}
            className={arrowClass}
            disabled={monthDisabled(month - 1)}
            onClick={() => changeMonth(year, month - 1)}
            type="button"
          >
            <svg
              aria-hidden="true"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path d="m15 6-6 6 6 6" />
            </svg>
          </button>
          <select
            aria-label={t("datePicker.month")}
            className={selectClass}
            onChange={(event) => changeMonth(year, Number(event.target.value))}
            value={month}
          >
            {Array.from({ length: 12 }, (_, index) => (
              <option disabled={monthDisabled(index)} key={index} value={index}>
                {monthFormatter.format(new Date(Date.UTC(year, index)))}
              </option>
            ))}
          </select>
          <select
            aria-label={t("datePicker.year")}
            className={selectClass}
            onChange={(event) => changeMonth(Number(event.target.value), month)}
            value={year}
          >
            {Array.from({ length: lastYear - firstYear + 1 }, (_, index) => (
              <option key={firstYear + index} value={firstYear + index}>
                {firstYear + index}
              </option>
            ))}
          </select>
          <button
            aria-label={t("common.nextMonth")}
            className={arrowClass}
            disabled={monthDisabled(month + 1)}
            onClick={() => changeMonth(year, month + 1)}
            type="button"
          >
            <svg
              aria-hidden="true"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path d="m9 6 6 6-6 6" />
            </svg>
          </button>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs font-semibold uppercase text-muted">
          {weekdayLabels.map((weekday) => (
            <span key={weekday}>{weekday}</span>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-7 gap-1">
          {getCalendarDays(year, month).map((date, index) => {
            if (!date) return <span aria-hidden="true" key={index} />

            const dateValue = formatDateValue(date)
            const isActive = dateValue === cursor
            const isDisabled = dateValue !== clampDate(dateValue)
            const isSelected = value === dateValue

            return (
              <button
                aria-current={dateValue === today ? "date" : undefined}
                aria-label={formatter.format(date)}
                aria-pressed={isSelected}
                className={`min-h-11 rounded-xl text-sm font-medium tabular-nums transition ${
                  isDisabled
                    ? "text-disabled"
                    : isSelected
                      ? "bg-brand-surface text-on-brand"
                      : dateValue === today
                        ? "text-brand ring-1 ring-brand ring-inset hover:bg-surface-muted"
                        : "text-ink hover:bg-surface-muted"
                }`}
                disabled={isDisabled}
                key={dateValue}
                onClick={() => selectDate(dateValue)}
                onKeyDown={handleDayKey}
                ref={isActive ? activeButton : undefined}
                tabIndex={isActive ? 0 : -1}
                type="button"
              >
                {dayFormatter.format(date)}
              </button>
            )
          })}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-border-divider pt-2 text-sm font-semibold">
          {today === clampDate(today) && (
            <button
              className="min-h-11 rounded-xl px-3 text-brand hover:bg-surface-muted"
              onClick={() => selectDate(today)}
              type="button"
            >
              {t("datePicker.today")}
            </button>
          )}
          {clearable && value && (
            <button
              className="min-h-11 rounded-xl px-3 text-muted hover:bg-surface-muted"
              onClick={() => selectDate("")}
              type="button"
            >
              {t("datePicker.clear")}
            </button>
          )}
          <button
            className="ml-auto min-h-11 rounded-xl px-3 text-muted hover:bg-surface-muted"
            onClick={() => dialog.current?.close()}
            type="button"
          >
            {t("common.cancel")}
          </button>
        </div>
      </div>
    </dialog>
  )
}
