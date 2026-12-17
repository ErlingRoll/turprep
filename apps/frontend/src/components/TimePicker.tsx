import { useLayoutEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { getDateLocale } from "../i18n"

type TimePickerProps = {
  label: string
  value: string
  onChange: (value: string) => void
  autoOpen?: boolean
  showLabel?: boolean
  onClose?: (reason: "commit" | "dismiss") => void
}

const hourPresets = Array.from({ length: 24 }, (_, hour) => hour)
const minutePresets = [0, 15, 30, 45]

function formatTimeValue(value: string, locale: string) {
  // Wall-clock times stay fixed at the destination regardless of the viewer's timezone.
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  }).format(new Date(`1970-01-01T${value}:00Z`))
}

export function TimePicker({
  label,
  value,
  onChange,
  autoOpen = false,
  showLabel = true,
  onClose,
}: TimePickerProps) {
  const { i18n, t } = useTranslation()
  const [isOpen, setIsOpen] = useState(autoOpen)
  const displayValue = value
    ? formatTimeValue(value, getDateLocale(i18n.language))
    : t("timePicker.chooseTime")

  return (
    <div className="grid min-w-0 gap-1.5 text-sm font-medium text-muted">
      {showLabel && label}
      <button
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={`${label}, ${displayValue}`}
        className={`flex items-center border border-border bg-surface font-normal text-ink tabular-nums transition hover:border-brand ${
          showLabel
            ? "min-h-12 justify-between rounded-xl px-3 text-left"
            : "min-h-9 justify-center rounded-lg text-xs"
        }`}
        onClick={() => setIsOpen(true)}
        type="button"
      >
        {showLabel || value ? displayValue : "–"}
        {showLabel && (
          <svg
            aria-hidden="true"
            className="size-5 shrink-0 text-brand"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
        )}
      </button>
      {isOpen && (
        <TimeDialog
          label={label}
          value={value}
          onFinish={(nextValue) => {
            setIsOpen(false)
            if (nextValue === undefined) {
              onClose?.("dismiss")
            } else {
              onChange(nextValue)
              onClose?.("commit")
            }
          }}
        />
      )}
    </div>
  )
}

type TimeDialogProps = {
  label: string
  value: string
  onFinish: (nextValue?: string) => void
}

function TimeDialog({ label, value, onFinish }: TimeDialogProps) {
  const { i18n, t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const hourInput = useRef<HTMLInputElement>(null)
  const minuteInput = useRef<HTMLInputElement>(null)
  const [hour, setHour] = useState(value.slice(0, 2))
  const [minute, setMinute] = useState(value.slice(3, 5))
  const invalidHour = hour !== "" && Number(hour) > 23
  const invalidMinute = minute !== "" && Number(minute) > 59
  const valid = hour !== "" && minute !== "" && !invalidHour && !invalidMinute
  const digits = new Intl.NumberFormat(getDateLocale(i18n.language), { minimumIntegerDigits: 2 })

  useLayoutEffect(() => {
    dialog.current?.showModal()
    if (window.matchMedia("(pointer: fine)").matches) hourInput.current?.focus()
  }, [])

  function close(nextValue?: string) {
    dialog.current?.close()
    onFinish(nextValue)
  }

  function save() {
    if (valid) close(`${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`)
  }

  const inputClass =
    "w-16 rounded-xl border border-border bg-page py-2 text-center text-2xl font-semibold tabular-nums text-brand aria-invalid:border-error"
  const presetClass =
    "min-h-10 rounded-lg border border-border text-sm font-semibold tabular-nums text-on-surface transition hover:border-brand aria-pressed:border-brand aria-pressed:bg-brand-surface aria-pressed:text-on-brand"

  return (
    <dialog
      aria-label={label}
      className="m-auto max-h-[calc(100dvh-1rem)] w-96 max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-surface p-0 text-ink shadow-popover backdrop:bg-ink/25"
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
      onKeyDown={(event) => {
        // This picker can be inside an item form. Enter commits only the time.
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
          event.preventDefault()
          save()
        }
      }}
      ref={dialog}
    >
      <div className="p-3 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-brand" tabIndex={-1}>
            {label}
          </h3>
          {value && (
            <button
              className="rounded-lg px-2 py-1 text-sm font-semibold text-muted hover:bg-surface-muted"
              onClick={() => close("")}
              type="button"
            >
              {t("timePicker.clearTime")}
            </button>
          )}
        </div>
        <div className="mt-2 flex items-center justify-center gap-2">
          <input
            aria-invalid={invalidHour}
            aria-label={t("timePicker.hour")}
            className={inputClass}
            inputMode="numeric"
            maxLength={2}
            onChange={(event) => {
              const nextHour = event.target.value
              if (!/^\d{0,2}$/.test(nextHour)) return
              setHour(nextHour)
              if (nextHour.length === 2 && Number(nextHour) < 24) minuteInput.current?.focus()
            }}
            onFocus={(event) => event.currentTarget.select()}
            placeholder="00"
            ref={hourInput}
            value={hour}
          />
          <span aria-hidden="true" className="text-2xl font-semibold text-brand">
            :
          </span>
          <input
            aria-invalid={invalidMinute}
            aria-label={t("timePicker.minute")}
            className={inputClass}
            inputMode="numeric"
            maxLength={2}
            onChange={(event) => {
              if (/^\d{0,2}$/.test(event.target.value)) setMinute(event.target.value)
            }}
            onFocus={(event) => event.currentTarget.select()}
            placeholder="00"
            ref={minuteInput}
            value={minute}
          />
        </div>
        {(invalidHour || invalidMinute) && (
          <p className="mt-2 text-center text-sm text-error" role="alert">
            {invalidHour ? t("timePicker.hourInvalid") : t("timePicker.minuteInvalid")}
          </p>
        )}
        <fieldset className="mt-4">
          <legend className="mb-2 text-sm font-semibold text-muted">{t("timePicker.hour")}</legend>
          <div className="grid grid-cols-6 gap-1">
            {hourPresets.map((number) => (
              <button
                aria-pressed={hour !== "" && Number(hour) === number}
                className={presetClass}
                key={number}
                onClick={() => setHour(digits.format(number))}
                type="button"
              >
                {digits.format(number)}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="mt-3">
          <legend className="mb-2 text-sm font-semibold text-muted">
            {t("timePicker.minute")}
          </legend>
          <div className="grid grid-cols-4 gap-1">
            {minutePresets.map((number) => (
              <button
                aria-pressed={minute !== "" && Number(minute) === number}
                className={presetClass}
                key={number}
                onClick={() => setMinute(digits.format(number))}
                type="button"
              >
                {digits.format(number)}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="mt-5 flex justify-end gap-2 border-t border-border-divider pt-4">
          <button
            className="rounded-xl px-3 py-2.5 text-sm font-semibold text-muted hover:bg-surface-muted"
            onClick={() => close()}
            type="button"
          >
            {t("common.cancel")}
          </button>
          <button
            className="rounded-xl bg-brand-surface px-4 py-2.5 text-sm font-semibold text-on-brand hover:bg-brand-surface-hover disabled:opacity-50"
            disabled={!valid}
            onClick={save}
            type="button"
          >
            {t("timePicker.done")}
          </button>
        </div>
      </div>
    </dialog>
  )
}
