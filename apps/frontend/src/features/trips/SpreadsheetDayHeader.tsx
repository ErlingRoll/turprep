import { useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import type { TripDay, UpdateTripDayInput } from "@turprep/models"
import { Icon } from "../../components/Icon"
import { formatDate } from "../../lib/date-format"
import { getErrorMessage } from "../../lib/errors"
import type { ItineraryRow } from "./spreadsheet-types"

type SpreadsheetDayHeaderProps = {
  day: TripDay
  dateLabel: string
  isToday: boolean
  isSaving: boolean
  onSave: (input: UpdateTripDayInput) => Promise<void>
  onAdd: (type: ItineraryRow["type"]) => void
}

export function SpreadsheetDayHeader({
  day,
  dateLabel,
  isToday,
  isSaving,
  onSave,
  onAdd,
}: SpreadsheetDayHeaderProps) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState(false)

  return (
    <div className="flex items-start gap-1">
      <time className="w-29 shrink-0" dateTime={day.date} title={formatDate(day.date)}>
        <span className="block text-xs font-medium text-muted">
          {isToday ? t("spreadsheet.today") : t("spreadsheet.day", { number: day.dayNumber })}
        </span>
        {dateLabel}
      </time>
      {editing ? (
        <DayDetailsForm day={day} onClose={() => setEditing(false)} onSave={onSave} />
      ) : (
        <>
          <button
            className="min-w-0 flex-1 self-center break-words rounded-lg py-1 text-left hover:text-brand"
            onClick={() => setEditing(true)}
            title={t("tripDetails.editDayDetails")}
            type="button"
          >
            <span
              className={
                day.title
                  ? "text-base font-semibold text-on-surface hover:underline hover:underline-offset-4"
                  : "text-sm font-medium text-muted hover:text-brand"
              }
            >
              {day.title || t("spreadsheet.addDayTitle")}
            </span>
            {day.notes && (
              <span className="mt-1 line-clamp-2 whitespace-pre-wrap text-sm font-normal text-muted">
                {day.notes}
              </span>
            )}
          </button>
          <span className="flex gap-2 self-center">
            {(["activity", "meal"] as const).map((type) => (
              <button
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-brand transition hover:border-brand hover:bg-surface-soft disabled:opacity-50"
                disabled={isSaving}
                key={type}
                onClick={() => onAdd(type)}
                type="button"
              >
                <Icon className="size-3.5" name="plus" />
                {type === "activity" ? t("spreadsheet.addActivity") : t("spreadsheet.addMeal")}
              </button>
            ))}
          </span>
        </>
      )}
    </div>
  )
}

function DayDetailsForm({
  day,
  onSave,
  onClose,
}: Pick<SpreadsheetDayHeaderProps, "day" | "onSave"> & { onClose: () => void }) {
  const { t } = useTranslation()
  const [initial] = useState({ title: day.title ?? "", notes: day.notes ?? "" })
  const [title, setTitle] = useState(initial.title)
  const [notes, setNotes] = useState(initial.notes)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const changes: UpdateTripDayInput = {}
    if (title.trim() !== initial.title) changes.title = title.trim() || null
    if (notes.trim() !== initial.notes) changes.notes = notes.trim() || null
    setSaving(true)
    setError(null)
    try {
      if (Object.keys(changes).length) await onSave(changes)
      onClose()
    } catch (reason) {
      setSaving(false)
      setError(getErrorMessage(reason))
    }
  }

  const fieldClass =
    "rounded-lg border border-border bg-surface px-3 py-2 text-sm font-normal text-on-surface focus:border-brand"
  return (
    <form
      className="grid min-w-0 flex-1 gap-2 py-1"
      onKeyDown={(event) => {
        if (!event.nativeEvent.isComposing && event.key === "Escape" && !saving) onClose()
      }}
      onSubmit={(event) => void submit(event)}
    >
      <input
        aria-label={t("tripDetails.dayTitle")}
        autoFocus
        className={fieldClass}
        disabled={saving}
        maxLength={200}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={t("tripDetails.dayTitlePlaceholder")}
        value={title}
      />
      <textarea
        aria-label={t("tripDetails.dayNote")}
        className={fieldClass}
        disabled={saving}
        maxLength={2000}
        onChange={(event) => setNotes(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }
        }}
        placeholder={t("tripDetails.dayNote")}
        value={notes}
      />
      {error && (
        <p className="text-sm font-normal text-error" role="alert">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          className="rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-surface-muted"
          disabled={saving}
          onClick={onClose}
          type="button"
        >
          {t("common.cancel")}
        </button>
        <button
          className="rounded-lg bg-brand-surface px-3 py-1.5 text-sm text-on-brand hover:bg-brand-surface-hover disabled:opacity-50"
          disabled={saving}
          type="submit"
        >
          {saving ? t("common.saving") : t("common.save")}
        </button>
      </div>
    </form>
  )
}
