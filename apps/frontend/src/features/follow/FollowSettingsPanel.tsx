import { useEffect, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import type { FollowSettings, TripDetail } from "@turprep/models"
import { ConfirmDialog } from "../../components/ConfirmDialog"
import { formatDate } from "../../lib/date-format"
import { PRODUCT_DOMAIN } from "../../lib/brand"
import { FollowError, manageFollow } from "./api"

const button =
  "rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold text-brand hover:bg-surface-muted disabled:opacity-50"
const primary =
  "rounded-xl bg-brand-surface px-4 py-2 text-sm font-semibold text-on-brand hover:bg-brand-surface-hover disabled:opacity-50"

function Copy({ value }: { value: string }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])
  return (
    <button
      type="button"
      className={button}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setCopied(true)
        } catch {
          window.prompt(t("follow.copy"), value)
        }
      }}
    >
      {t(copied ? "follow.copied" : "follow.copy")}
    </button>
  )
}

type Confirmation = { title: string; message: string; run: () => Promise<FollowSettings> }

export function FollowSettingsPanel({
  trip,
  accessToken,
}: {
  trip: TripDetail
  accessToken: string
}) {
  const { t } = useTranslation()
  const api = useMemo(() => manageFollow(trip.id, accessToken), [trip.id, accessToken])
  const [settings, setSettings] = useState<FollowSettings>()
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [date, setDate] = useState(trip.startDate)
  const [pending, setPending] = useState<Confirmation>()
  const input = useRef<HTMLInputElement>(null)
  const path = "/follow/" + trip.id
  const hostedFromLocal =
    ["localhost", "127.0.0.1"].includes(window.location.hostname) &&
    new URL(import.meta.env.VITE_SUPABASE_URL).hostname.endsWith(".supabase.co")
  const origin =
    import.meta.env.VITE_APP_URL?.trim() ||
    (hostedFromLocal ? "https://" + PRODUCT_DOMAIN : window.location.origin)
  const url = new URL(path, origin).href
  const day = settings?.days.find((x) => x.date === date)

  useEffect(() => {
    let active = true
    api
      .settings()
      .then((data) => {
        if (active) setSettings(data)
      })
      .catch(() => {
        if (active) setError("follow.failed")
      })
    return () => {
      active = false
    }
  }, [api])

  async function update(run: () => Promise<FollowSettings>) {
    setBusy(true)
    setError("")
    try {
      setSettings(await run())
    } catch (reason) {
      setError(
        reason instanceof FollowError && [400, 413, 415].includes(reason.status)
          ? "follow.badFile"
          : "follow.failed",
      )
    } finally {
      setBusy(false)
      setPending(undefined)
    }
  }
  function importZip(file: File) {
    if (file.size > 128 * 1024 * 1024) {
      setError("follow.badFile")
      return
    }
    const run = () => api.album(date, file)
    if (day?.albumTitle)
      setPending({ title: t("follow.replace"), message: t("follow.replaceText"), run })
    else void update(run)
  }

  return (
    <section className="mt-5 grid min-w-0 gap-3 border-t border-border-card pt-5">
      <div>
        <h4 className="font-semibold text-brand">{t("follow.heading")}</h4>
        <p className="mt-1 text-sm text-muted">{t("follow.description")}</p>
      </div>
      {settings && (
        <fieldset disabled={busy} className="grid min-w-0 gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label={t("follow.link")}
              className="min-w-0 flex-1 rounded-xl border border-border bg-input p-2 text-sm text-input-ink"
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
            />
            <Copy value={url} />
            <a
              className="text-sm font-semibold text-brand underline"
              href={path}
              target="_blank"
              rel="noreferrer"
            >
              {t("follow.open")} ↗
            </a>
          </div>
          <div className="grid gap-2 rounded-2xl bg-surface-soft p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h5 className="font-semibold text-brand">{t("follow.passwords")}</h5>
              <button type="button" className={primary} onClick={() => void update(api.generate)}>
                + {t("follow.generate")}
              </button>
            </div>
            <p className="text-sm text-muted">{t("follow.plaintext")}</p>
            {settings.passwords.map(({ id, password }) => (
              <div
                key={id}
                className="flex flex-wrap items-center gap-2 border-t border-border-soft pt-2"
              >
                <code className="mr-auto select-all font-bold tracking-wider text-ink">
                  {password}
                </code>
                <Copy value={password} />
                <button
                  type="button"
                  className="text-sm font-semibold text-error"
                  onClick={() =>
                    setPending({
                      title: t("follow.revoke"),
                      message: t("follow.revokeText"),
                      run: () => api.revoke(id),
                    })
                  }
                >
                  {t("follow.revoke")}
                </button>
              </div>
            ))}
          </div>
          <div>
            <h5 className="font-semibold text-brand">{t("follow.days")}</h5>
            <p className="mt-1 text-sm text-muted">{t("follow.dayInfo")}</p>
          </div>
          <div className="grid gap-3 rounded-2xl border border-border-card p-4">
            <select
              aria-label={t("follow.days")}
              className="w-full min-w-0 rounded-xl border border-border bg-input p-2 text-input-ink"
              value={date}
              onChange={(e) => {
                setDate(e.target.value)
                setError("")
              }}
            >
              {trip.days.map((d) => (
                <option value={d.date} key={d.date}>
                  {settings.days.some((x) => x.date === d.date && x.published) ? "✓ " : ""}
                  {formatDate(d.date)} {d.title}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-brand">
                {t(day?.published ? "follow.published" : "follow.hidden")}
              </span>
              <button
                type="button"
                className={day?.published ? button : primary}
                onClick={() =>
                  void update(() =>
                    api.visibility(date, { published: !day?.published, albumPublished: false }),
                  )
                }
              >
                {t(day?.published ? "follow.hide" : "follow.publish")}
              </button>
            </div>
            <div className="border-t border-border-card pt-3">
              <input
                hidden
                ref={input}
                type="file"
                accept=".zip,application/zip"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ""
                  if (file) importZip(file)
                }}
              />
              {day?.albumTitle && (
                <div className="mb-3 grid gap-2">
                  <strong className="break-words text-brand">
                    {day.albumTitle} ({day.count})
                  </strong>
                  <span className="text-sm text-muted">
                    {t(day.albumPublished ? "follow.albumVisible" : "follow.albumHidden")}{" "}
                    {!day.published && t("follow.publishFirst")}
                  </span>
                  <button
                    type="button"
                    className={day.albumPublished ? button : primary}
                    disabled={!day.published}
                    onClick={() =>
                      void update(() =>
                        api.visibility(date, {
                          published: true,
                          albumPublished: !day.albumPublished,
                        }),
                      )
                    }
                  >
                    {t(day.albumPublished ? "follow.hideAlbum" : "follow.publishAlbum")}
                  </button>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className={button} onClick={() => input.current?.click()}>
                  {t(day?.albumTitle ? "follow.replace" : "follow.import")}
                </button>
                {day?.albumTitle && (
                  <button
                    type="button"
                    className="text-sm font-semibold text-error"
                    onClick={() =>
                      setPending({
                        title: t("follow.remove"),
                        message: t("follow.removeText"),
                        run: () => api.album(date),
                      })
                    }
                  >
                    {t("follow.remove")}
                  </button>
                )}
              </div>
              <p className="mt-2 text-sm text-muted">{t("follow.instructions")}</p>
            </div>
          </div>
        </fieldset>
      )}
      {busy && <p role="status">{t("follow.busy")}</p>}
      {error && (
        <p role="alert" className="text-sm text-error">
          {t(error)}
        </p>
      )}
      {pending && (
        <ConfirmDialog
          isOpen
          title={pending.title}
          message={pending.message}
          confirmLabel={pending.title}
          cancelLabel={t("common.cancel")}
          isConfirming={busy}
          onCancel={() => setPending(undefined)}
          onConfirm={() => void update(pending.run)}
        />
      )}
    </section>
  )
}
