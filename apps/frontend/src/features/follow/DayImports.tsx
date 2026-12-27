import { useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  maxDailyBytes,
  albumPartBytes,
  readDayExport,
  zipTailLength,
  type FollowSettings,
  type TripDetail,
} from "@turprep/models"
import { formatDate } from "../../lib/date-format"
import { FollowError } from "./api"

type Day = { date: string; file: File; count: number }

async function review(files: File[], trip: TripDetail) {
  const dates = new Set<string>(),
    ids = new Set<string>()
  let batch: string | undefined
  const result: Day[] = []
  if (files.length > trip.days.length) throw new Error()
  for (const file of files) {
    if (file.size > maxDailyBytes) throw new Error()
    const day = readDayExport(new Uint8Array(await file.slice(-zipTailLength).arrayBuffer()))
    if (
      !day ||
      (batch && day.batch !== batch) ||
      dates.has(day.date) ||
      !trip.days.some((d) => d.date === day.date)
    )
      throw new Error()
    batch = day.batch
    dates.add(day.date)
    for (const id of day.ids) {
      if (ids.has(id)) throw new Error()
      ids.add(id)
    }
    result.push({ date: day.date, file, count: day.ids.length })
  }
  return result.sort((a, b) => a.date.localeCompare(b.date))
}

export function DayImports({
  trip,
  settings,
  upload,
  onSaved,
  setBusy,
}: {
  trip: TripDetail
  settings: FollowSettings
  upload: (
    date: string,
    file: File,
    progress: (received: number) => void,
  ) => Promise<FollowSettings>
  onSaved: (settings: FollowSettings) => void
  setBusy: (value: boolean) => void
}) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [days, setDays] = useState<Day[]>([])
  const [progress, setProgress] = useState("")
  const [done, setDone] = useState(0)
  const [error, setError] = useState("")
  const remaining = days.slice(done)
  const existing = (date: string) => settings.days.find((d) => d.date === date)?.albumTitle
  async function choose(files: File[]) {
    setBusy(true)
    setError("")
    setDone(0)
    setDays([])
    try {
      if (!settings.multipart && files.some((file) => file.size > albumPartBytes)) {
        setError("follow.multipartUnavailable")
        return
      }
      setDays(await review(files, trip))
    } catch {
      setError("follow.invalidBatch")
    } finally {
      setBusy(false)
    }
  }
  async function start() {
    setBusy(true)
    setError("")
    try {
      for (const day of remaining) {
        const result = await upload(day.date, day.file, (bytes) =>
          setProgress(
            formatDate(day.date) +
              " · " +
              (bytes === day.file.size
                ? t("follow.checkingDay")
                : t("follow.uploadPart", {
                    part: 1 + Math.floor(bytes / albumPartBytes),
                    total: Math.ceil(day.file.size / albumPartBytes),
                  })),
          ),
        )
        setProgress("")
        const saved = result.days.find((d) => d.date === day.date)
        onSaved(result)
        if (!saved || saved.count !== day.count || saved.albumPublished) throw new Error()
        setDone((n) => n + 1)
      }
    } catch (e) {
      setProgress("")
      setError(
        e instanceof FollowError && e.status === 409 ? "follow.dayConflict" : "follow.batchFailed",
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="grid min-w-0 gap-3 rounded-2xl border border-border-card p-4">
      <input
        type="file"
        hidden
        multiple
        accept=".zip,application/zip"
        ref={input}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ""
          if (files.length) void choose(files)
        }}
      />
      <p className="text-sm text-muted">
        {t(settings.multipart ? "follow.batchHelp" : "follow.multipartUnavailable")}
      </p>
      <button
        type="button"
        className="rounded-xl border border-border px-3 py-2 text-sm font-semibold text-brand disabled:opacity-50"
        onClick={() => input.current?.click()}
      >
        {t("follow.chooseDays")}
      </button>
      {days.length > 0 && (
        <>
          <strong>{t("follow.dayTotal", { count: days.reduce((n, d) => n + d.count, 0) })}</strong>
          <ul className="grid gap-2 text-sm">
            {days.map((day, i) => (
              <li key={day.date} className="flex flex-wrap justify-between gap-1">
                <span>
                  {formatDate(day.date)} · {day.count}
                </span>
                <span className="font-semibold">
                  {i < done ? "✓" : existing(day.date) ? t("follow.replace") : t("follow.newAlbum")}
                </span>
              </li>
            ))}
          </ul>
          <p role="status">{t("follow.batchProgress", { done, total: days.length })}</p>
          {progress && (
            <p role="status" className="font-semibold text-brand">
              {progress}
            </p>
          )}
          {remaining.length > 0 && (
            <>
              {remaining.some((day) => existing(day.date)) && (
                <p className="text-sm text-muted">{t("follow.updateDays")}</p>
              )}
              <button
                type="button"
                className="rounded-xl bg-brand-surface px-4 py-2 text-sm font-semibold text-on-brand disabled:opacity-50"
                onClick={() => void start()}
              >
                {t("follow.uploadDays", { count: remaining.length })}
              </button>
            </>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-error">
          {t(error)}
        </p>
      )}
    </div>
  )
}
