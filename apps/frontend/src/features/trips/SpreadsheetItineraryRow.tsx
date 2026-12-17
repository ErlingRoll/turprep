import type { DragEvent, Dispatch, SetStateAction } from "react"
import { Fragment } from "react"
import { useTranslation } from "react-i18next"
import type { Activity, Meal, TripDetail } from "../../api"
import { TimePicker } from "../../components/TimePicker"
import {
  TripItemPreference,
  TripItemPreferenceDistribution,
} from "../../components/TripItemPreference"
import { getDateLocale } from "../../i18n"
import { formatDate } from "../../lib/date-format"
import { getDayItemTitle } from "../../lib/activity-format"
import type { TripItemPreferenceValue, TripItemType } from "@turprep/models"
import { SpreadsheetCell, SpreadsheetColumns } from "./SpreadsheetCell"
import { SpreadsheetItemActions } from "./SpreadsheetItemActions"
import type { EditableField, ItemDraft, ItineraryRow } from "./spreadsheet-types"

type SpreadsheetItineraryRowProps = {
  item: Activity | Meal
  type: ItineraryRow["type"]
  dayDate: string
  dateLabel?: string
  itemIndex: number
  draft: ItemDraft | null
  activeField: EditableField | null
  isSaving: boolean
  saveError: string | null
  showPrice: boolean
  showWebsite: boolean
  isHousingEditing: boolean
  savingPreferenceKey: string | null
  userId: string
  preferences: TripDetail["preferences"]
  itineraryColumnCount: number
  onStartEditing: (type: ItineraryRow["type"], item: Activity | Meal, field: EditableField) => void
  onUpdateDraft: Dispatch<SetStateAction<ItemDraft | null>>
  onSaveField: (
    type: ItineraryRow["type"],
    item: Activity | Meal,
    field: EditableField,
    nextDraft?: ItemDraft,
  ) => void
  onCancelEditing: () => void
  onSetPendingDeletion: (deletion: { item: Activity | Meal; type: ItineraryRow["type"] }) => void
  onSaveGoogleMapsUrl: (
    type: ItineraryRow["type"],
    item: Activity | Meal,
    url: string | null,
  ) => Promise<string | null>
  onMoveToBackup: (type: ItineraryRow["type"], item: Activity | Meal) => void
  moveActionLabel?: string
  onOpenMap?: (type: "activity" | "meal", itemId: string) => void
  onPreferenceChange: (
    itemType: TripItemType,
    itemId: string,
    value: TripItemPreferenceValue | null,
  ) => void
  onDragStart: (event: DragEvent<HTMLTableRowElement>, dayDate: string, row: ItineraryRow) => void
  onDragOver: (event: DragEvent<HTMLTableRowElement>, dayDate: string) => void
  onDragEnd: () => void
  onDrop: (event: DragEvent<HTMLTableRowElement>) => Promise<void>
}

export function SpreadsheetItineraryRow({
  item,
  type,
  dayDate,
  dateLabel,
  itemIndex,
  draft,
  activeField,
  isSaving,
  saveError,
  showPrice,
  showWebsite,
  isHousingEditing,
  savingPreferenceKey,
  userId,
  preferences,
  itineraryColumnCount,
  onStartEditing,
  onUpdateDraft,
  onSaveField,
  onCancelEditing,
  onSetPendingDeletion,
  onSaveGoogleMapsUrl,
  onMoveToBackup,
  moveActionLabel,
  onOpenMap,
  onPreferenceChange,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDrop,
}: SpreadsheetItineraryRowProps) {
  const { t, i18n } = useTranslation()
  const locale = getDateLocale(i18n.language)
  const timeDisplay = item.startTime ?? (item.endTime ? "–" : t("spreadsheet.allDay"))
  const date = dateLabel === undefined ? dayDate : item.tripDate
  const shortDate = date
    ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(
        new Date(date),
      )
    : dateLabel

  function renderActions(field: EditableField) {
    return (
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          className="rounded-lg bg-brand-surface px-2 py-1 text-xs font-semibold text-on-brand disabled:opacity-50"
          disabled={isSaving}
          onClick={() => onSaveField(type, item, field)}
          type="button"
        >
          {isSaving ? t("common.saving") : t("common.save")}
        </button>
        <button
          className="rounded-lg border border-border px-2 py-1 text-xs font-semibold text-on-surface disabled:opacity-50"
          disabled={isSaving}
          onClick={onCancelEditing}
          type="button"
        >
          {t("common.cancel")}
        </button>
        {saveError && <p className="basis-full text-xs text-error">{saveError}</p>}
      </div>
    )
  }

  function updateDraftAndSave(
    field: "startTime" | "endTime",
    update: (current: ItemDraft) => ItemDraft,
  ) {
    if (!draft) {
      return
    }

    const nextDraft = update(draft)

    onUpdateDraft(nextDraft)
    void onSaveField(type, item, field, nextDraft)
  }

  return (
    <Fragment>
      <tr
        className="group scroll-mt-22 bg-surface hover:bg-surface-soft focus:bg-surface-muted focus:outline-2 focus:-outline-offset-2 focus:outline-brand"
        id={`${type}-${item.id}`}
        tabIndex={-1}
        data-drop-day={dayDate}
        data-drop-item-index={itemIndex}
        draggable={!activeField && !isHousingEditing}
        onDragOver={(event) => onDragOver(event, dayDate)}
        onDragEnd={onDragEnd}
        onDragStart={(event) => onDragStart(event, dayDate, { item, type })}
        onDrop={(event) => void onDrop(event)}
      >
        <td className="relative border-b-0 p-0" colSpan={itineraryColumnCount}>
          <table className="w-full table-fixed border-collapse text-left">
            <SpreadsheetColumns details={showPrice || showWebsite} />
            <tbody>
              <tr>
                <SpreadsheetCell>
                  <div
                    className="flex cursor-grab items-center gap-2 active:cursor-grabbing"
                    title={t("spreadsheet.drag")}
                  >
                    <svg
                      aria-hidden="true"
                      className="size-4 shrink-0 text-faint group-hover:text-brand"
                      viewBox="0 0 16 16"
                      fill="currentColor"
                    >
                      <circle cx="5" cy="3" r="1.4" />
                      <circle cx="11" cy="3" r="1.4" />
                      <circle cx="5" cy="8" r="1.4" />
                      <circle cx="11" cy="8" r="1.4" />
                      <circle cx="5" cy="13" r="1.4" />
                      <circle cx="11" cy="13" r="1.4" />
                    </svg>
                    <div className="min-w-0 text-xs">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <span
                          aria-hidden="true"
                          className={`size-2 shrink-0 rounded-full ${type === "activity" ? "bg-type-activity" : "bg-type-meal"}`}
                        />
                        {t(`spreadsheet.${type}`)}
                      </p>
                      <p className="mt-0.5 text-muted" title={dateLabel ?? formatDate(dayDate)}>
                        {shortDate}
                      </p>
                    </div>
                  </div>
                </SpreadsheetCell>
                <SpreadsheetCell className="font-semibold">
                  {activeField === "title" && draft ? (
                    <>
                      <input
                        aria-label={t("spreadsheet.title")}
                        autoFocus
                        className="w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-on-surface outline-none focus:border-brand"
                        onChange={(event) =>
                          onUpdateDraft((current) =>
                            current ? { ...current, title: event.target.value } : current,
                          )
                        }
                        maxLength={200}
                        onKeyDown={(event) => {
                          if (event.nativeEvent.isComposing || isSaving) return
                          if (event.key === "Escape") onCancelEditing()
                          if (event.key === "Enter") onSaveField(type, item, "title")
                        }}
                        value={draft.title}
                      />
                      {renderActions("title")}
                    </>
                  ) : (
                    <button
                      className="w-full cursor-text break-words text-left font-semibold text-on-surface transition hover:text-brand hover:underline hover:underline-offset-4"
                      onClick={() => onStartEditing(type, item, "title")}
                      type="button"
                    >
                      {getDayItemTitle(item, t("tripDetails.untitledItem"))}
                    </button>
                  )}
                </SpreadsheetCell>
                <SpreadsheetCell className="tabular-nums">
                  {activeField === "startTime" && draft ? (
                    <>
                      <TimePicker
                        autoOpen
                        label={t("spreadsheet.start")}
                        onClose={(reason) => {
                          if (reason === "dismiss") {
                            onCancelEditing()
                          }
                        }}
                        onChange={(value) =>
                          updateDraftAndSave("startTime", (current) => ({
                            ...current,
                            allDay: value === "",
                            endTime: value === "" ? "" : current.endTime,
                            startTime: value,
                          }))
                        }
                        showLabel={false}
                        value={draft.startTime}
                      />
                      {saveError && <p className="mt-2 text-xs text-error">{saveError}</p>}
                    </>
                  ) : (
                    <button
                      aria-label={`${t("spreadsheet.start")} ${timeDisplay}`}
                      className="w-full rounded text-left text-sm text-muted hover:bg-surface-muted hover:text-brand"
                      onClick={() => onStartEditing(type, item, "startTime")}
                      type="button"
                    >
                      {timeDisplay}
                    </button>
                  )}
                </SpreadsheetCell>
                <SpreadsheetCell className="tabular-nums">
                  {activeField === "endTime" && draft ? (
                    <>
                      {!draft.allDay && (
                        <TimePicker
                          autoOpen
                          label={t("spreadsheet.end")}
                          onClose={(reason) => {
                            if (reason === "dismiss") {
                              onCancelEditing()
                            }
                          }}
                          showLabel={false}
                          onChange={(value) =>
                            updateDraftAndSave("endTime", (current) => ({
                              ...current,
                              endTime: value,
                            }))
                          }
                          value={draft.endTime}
                        />
                      )}
                      {saveError && <p className="mt-2 text-xs text-error">{saveError}</p>}
                    </>
                  ) : item.startTime || item.endTime ? (
                    <button
                      aria-label={`${t("spreadsheet.end")} ${item.endTime ?? ""}`}
                      className="w-full rounded text-left text-muted hover:bg-surface-muted hover:text-brand"
                      onClick={() => onStartEditing(type, item, "endTime")}
                      type="button"
                    >
                      {item.endTime ?? "–"}
                    </button>
                  ) : null}
                </SpreadsheetCell>
                {(showPrice || showWebsite) && (
                  <SpreadsheetCell className="text-xs text-muted">
                    {showPrice && item.priceAmount !== null && item.priceCurrency && (
                      <p className="break-words tabular-nums">
                        {new Intl.NumberFormat(locale, {
                          style: "currency",
                          currency: item.priceCurrency,
                          currencyDisplay: "code",
                        }).format(item.priceAmount)}
                      </p>
                    )}
                    {showWebsite && item.website && (
                      <p className="line-clamp-2 break-all" title={item.website}>
                        {item.website}
                      </p>
                    )}
                  </SpreadsheetCell>
                )}
                <SpreadsheetCell>
                  <div className="flex items-start justify-end gap-2 pr-2">
                    <TripItemPreference
                      compact
                      disabled={savingPreferenceKey === `${type}:${item.id}`}
                      itemId={item.id}
                      itemType={type}
                      onChange={(value) => onPreferenceChange(type, item.id, value)}
                      preferences={preferences}
                      userId={userId}
                    />
                    <SpreadsheetItemActions
                      isBusy={isSaving}
                      item={item}
                      moveActionLabel={moveActionLabel}
                      onChangeGoogleMapsUrl={(url) => onSaveGoogleMapsUrl(type, item, url)}
                      onDelete={() => onSetPendingDeletion({ item, type })}
                      onMoveToBackup={() => onMoveToBackup(type, item)}
                      onOpenMap={onOpenMap ? () => onOpenMap(type, item.id) : undefined}
                    />
                  </div>
                </SpreadsheetCell>
              </tr>
              <tr>
                <td
                  className="border-b border-border-divider px-3 pb-2 pt-0 text-sm"
                  colSpan={itineraryColumnCount}
                >
                  {activeField === "notes" && draft ? (
                    <>
                      <textarea
                        aria-label={t("spreadsheet.notes")}
                        autoFocus
                        className="min-h-20 w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-on-surface outline-none focus:border-brand"
                        onChange={(event) =>
                          onUpdateDraft((current) =>
                            current ? { ...current, notes: event.target.value } : current,
                          )
                        }
                        maxLength={2000}
                        onKeyDown={(event) => {
                          if (event.nativeEvent.isComposing || isSaving) return
                          if (event.key === "Escape") onCancelEditing()
                          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                            event.preventDefault()
                            onSaveField(type, item, "notes")
                          }
                        }}
                        value={draft.notes}
                      />
                      {renderActions("notes")}
                    </>
                  ) : (
                    <button
                      aria-label={t("spreadsheet.notes")}
                      className={`inline-block max-w-full min-h-5 cursor-text whitespace-pre-wrap break-words text-left text-sm transition hover:text-brand hover:underline hover:underline-offset-4 ${
                        item.notes?.trim() ? "text-on-surface" : "text-muted"
                      }`}
                      onClick={() => onStartEditing(type, item, "notes")}
                      type="button"
                    >
                      {item.notes?.trim() ? item.notes : t("spreadsheet.addNote")}
                    </button>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
          <div className="pointer-events-none absolute inset-y-0 right-0">
            <TripItemPreferenceDistribution
              itemId={item.id}
              itemType={type}
              orientation="vertical"
              preferences={preferences}
            />
          </div>
        </td>
      </tr>
    </Fragment>
  )
}
