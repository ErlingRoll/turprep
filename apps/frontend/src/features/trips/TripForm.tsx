import { useState, type FormEvent } from "react"
import { getTripDurationInDays, MAX_TRIP_DAYS } from "@turprep/models"
import { useTranslation } from "react-i18next"
import { createTrip, type Trip } from "../../api"
import { DatePicker } from "../../components/DatePicker"
import { getErrorMessage } from "../../lib/errors"
import { getDefaultCurrency } from "../../lib/currency"
import { getTripDurationMessage, shiftDate } from "../../lib/trip-dates"

type TripFormProps = {
  accessToken: string
  onCreated: (trip: Trip) => void
  onCancel: () => void
}

export function TripForm({ accessToken, onCreated, onCancel }: TripFormProps) {
  const { t } = useTranslation()
  const [name, setName] = useState("")
  const [notes, setNotes] = useState("")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [showErrors, setShowErrors] = useState(false)

  const duration = getTripDurationInDays(startDate, endDate)
  const nameError = !name.trim() ? t("tripForm.nameRequired") : null
  const startDateError = !startDate ? t("tripForm.startDateRequired") : null
  const endDateError = !endDate
    ? t("tripForm.endDateRequired")
    : endDate < startDate
      ? t("errors.tripDatesInvalid")
      : getTripDurationMessage(startDate, endDate)

  function selectStart(date: string) {
    setStartDate(date)
    // Keep the chosen end when possible. Moving outside that window shifts the whole trip.
    if (!endDate || endDate < date || endDate > shiftDate(date, MAX_TRIP_DAYS - 1)) {
      setEndDate(shiftDate(date, (duration ?? 1) - 1))
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSaving) return

    if (nameError || startDateError || endDateError) {
      setShowErrors(true)
      const form = event.currentTarget
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }

    setIsSaving(true)
    setError(null)

    try {
      const trip = await createTrip(accessToken, {
        name,
        startDate,
        endDate,
        notes,
        acceptedCurrencies: [getDefaultCurrency()],
      })
      onCreated(trip)
    } catch (reason: unknown) {
      setError(getErrorMessage(reason))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <form
      aria-labelledby="trip-form-title"
      className="mt-6 max-w-[46rem] rounded-2xl border border-border-card bg-surface p-5 shadow-card sm:p-7"
      noValidate
      onSubmit={(event) => void handleSubmit(event)}
    >
      <h2 className="font-display text-3xl font-normal text-brand" id="trip-form-title">
        {t("tripForm.title")}
      </h2>
      <fieldset className="mt-5 grid min-w-0 gap-5" disabled={isSaving}>
        <label className="grid gap-2 text-sm font-semibold text-on-surface">
          {t("tripForm.name")}
          <input
            aria-describedby={showErrors && nameError ? "trip-name-error" : undefined}
            aria-invalid={showErrors && Boolean(nameError)}
            autoFocus
            className="min-h-12 w-full rounded-xl border border-border bg-surface px-3 text-base font-normal text-ink transition placeholder:text-muted focus:border-brand aria-invalid:border-error"
            maxLength={200}
            onChange={(event) => setName(event.target.value)}
            placeholder={t("tripForm.namePlaceholder")}
            required
            value={name}
          />
          {showErrors && nameError && (
            <span className="text-xs font-normal text-error" id="trip-name-error" role="alert">
              {nameError}
            </span>
          )}
        </label>
        <div>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <DatePicker
              error={showErrors ? startDateError : null}
              label={t("tripForm.startDate")}
              maxDate={!startDate && endDate ? endDate : undefined}
              minDate={!startDate && endDate ? shiftDate(endDate, 1 - MAX_TRIP_DAYS) : undefined}
              onChange={selectStart}
              value={startDate}
            />
            <DatePicker
              error={showErrors ? endDateError : null}
              label={t("tripForm.endDate")}
              maxDate={startDate ? shiftDate(startDate, MAX_TRIP_DAYS - 1) : undefined}
              minDate={startDate}
              onChange={setEndDate}
              value={endDate}
            />
          </div>
          <p className="mt-2 flex gap-2 text-sm text-muted" role="status">
            {duration && (
              <>
                <strong className="font-semibold text-brand">
                  {t("tripForm.duration", { count: duration })}
                </strong>
                <span aria-hidden="true">·</span>
              </>
            )}
            {t("tripForm.limit", { maxDays: MAX_TRIP_DAYS })}
          </p>
        </div>
        <label className="grid gap-2 text-sm font-semibold text-on-surface">
          {t("tripForm.notes")}
          <textarea
            className="w-full resize-y rounded-xl border border-border bg-surface px-3 py-2.5 text-base font-normal text-ink transition placeholder:text-muted focus:border-brand"
            maxLength={2000}
            onChange={(event) => setNotes(event.target.value)}
            placeholder={t("tripForm.notesPlaceholder")}
            rows={2}
            value={notes}
          />
        </label>
        {error && (
          <p className="text-sm text-error" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t border-border-card pt-4">
          <button
            className="min-h-11 rounded-xl px-4 text-sm font-semibold text-muted transition hover:bg-surface-muted"
            onClick={onCancel}
            type="button"
          >
            {t("tripForm.cancel")}
          </button>
          <button
            className="min-h-11 flex-1 rounded-xl bg-brand-surface px-4 text-sm font-semibold text-on-brand transition hover:bg-brand-surface-hover disabled:opacity-60 sm:flex-none"
            type="submit"
          >
            {isSaving ? t("tripForm.creating") : t("tripForm.create")}
          </button>
        </div>
      </fieldset>
    </form>
  )
}
