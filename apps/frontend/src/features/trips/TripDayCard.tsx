import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { formatDate } from "../../lib/date-format"
import type { TripDetail } from "../../api"

type TripDayCardProps = {
  day: TripDetail["days"][number]
  isSelected: boolean
  openDay: string | null
  editingItemId: string | null
  editingDayDate: string | null
  dayTitle: string
  dayNotes: string
  isSavingDayDetails: boolean
  onToggleActivityForm: (date: string) => void
  onEditDayDetails: (date: string, title: string | null, notes: string | null) => void
  onDayTitleChange: (value: string) => void
  onDayNotesChange: (value: string) => void
  onCancelDayDetails: () => void
  onSaveDayDetails: (date: string) => void
  renderItemForm: (date: string) => ReactNode
  children: ReactNode
  showDividerOnMobile: boolean
  showDividerOnDesktop: boolean
  isMobileSelected: boolean
}

export function TripDayCard({
  day,
  isSelected,
  openDay,
  editingItemId,
  editingDayDate,
  dayTitle,
  dayNotes,
  isSavingDayDetails,
  onToggleActivityForm,
  onEditDayDetails,
  onDayTitleChange,
  onDayNotesChange,
  onCancelDayDetails,
  onSaveDayDetails,
  renderItemForm,
  children,
  showDividerOnMobile,
  showDividerOnDesktop,
  isMobileSelected,
}: TripDayCardProps) {
  const { t } = useTranslation()
  const visibilityClass = isMobileSelected
    ? isSelected
      ? ""
      : "lg:hidden"
    : isSelected
      ? "hidden lg:block"
      : "hidden"

  return (
    <div
      className={`rounded-2xl bg-page py-3 wrap-anywhere ${
        showDividerOnMobile ? "border-t border-border-divider" : ""
      } ${showDividerOnDesktop ? "lg:border-t lg:border-border-divider" : "lg:border-t-0"} ${
        visibilityClass
      }`}
    >
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl tracking-tight text-brand">
            {formatDate(day.date)}
          </h2>
          {day.title?.trim() && <p className="mt-1 font-medium text-muted">{day.title}</p>}
          {day.notes?.trim() && (
            <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{day.notes}</p>
          )}
        </div>
        <div className="ml-auto flex shrink-0 flex-col items-end gap-1">
          <button
            className="min-h-10 rounded-xl bg-brand-surface px-4 text-sm font-semibold text-on-brand hover:bg-brand-surface-hover disabled:opacity-50"
            disabled={editingItemId !== null}
            onClick={() => {
              if (editingItemId !== null) {
                return
              }

              onToggleActivityForm(day.date)
            }}
            type="button"
          >
            {openDay === day.date && editingItemId === null
              ? t("common.close")
              : t("tripDetails.add")}
          </button>
          <button
            className="rounded-lg px-2 py-1 text-xs font-semibold text-muted hover:bg-surface-muted"
            onClick={() => onEditDayDetails(day.date, day.title, day.notes)}
            type="button"
          >
            {day.title?.trim() || day.notes?.trim()
              ? t("tripDetails.editDayDetails")
              : t("tripDetails.addDayDetails")}
          </button>
        </div>
      </div>

      {openDay === day.date && editingItemId === null && renderItemForm(day.date)}

      {editingDayDate === day.date && (
        <div className="mt-4 grid gap-3 border-t border-border-divider pt-4">
          <label className="grid gap-1.5 text-sm font-medium text-muted">
            {t("tripDetails.dayTitle")}
            <input
              className="rounded-xl border border-border bg-surface px-3 py-2.5 text-ink outline-none focus:border-brand"
              maxLength={200}
              onChange={(event) => onDayTitleChange(event.target.value)}
              placeholder={t("tripDetails.dayTitlePlaceholder")}
              type="text"
              value={dayTitle}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-muted">
            {t("tripDetails.dayNote")}
            <textarea
              className="min-h-20 resize-y rounded-xl border border-border bg-surface px-3 py-2.5 text-ink outline-none focus:border-brand"
              onChange={(event) => onDayNotesChange(event.target.value)}
              placeholder={t("tripDetails.notesPlaceholder")}
              value={dayNotes}
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              className="rounded-xl px-3 py-2 text-sm font-semibold text-muted hover:bg-surface-muted"
              onClick={onCancelDayDetails}
              type="button"
            >
              {t("common.cancel")}
            </button>
            <button
              className="rounded-xl bg-brand-surface px-3 py-2 text-sm font-semibold text-on-brand hover:bg-brand-surface-hover disabled:opacity-60"
              disabled={isSavingDayDetails}
              onClick={() => onSaveDayDetails(day.date)}
              type="button"
            >
              {isSavingDayDetails ? t("common.saving") : t("common.save")}
            </button>
          </div>
        </div>
      )}

      {children}
    </div>
  )
}
