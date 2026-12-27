import { useEffect, useEffectEvent, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import {
  CaptionTransferSchema,
  compareCaptions,
  type CaptionTransfer,
  type CaptionChange,
} from "@turprep/models"
import { getTrips, type Trip } from "../../api"
import { LanguageSwitcher } from "../../components/LanguageSwitcher"
import { TurprepLogo } from "../../components/TurprepLogo"
import { formatDate, formatDateRange } from "../../lib/date-format"
import { FollowError, saveCaption, tripCaptions } from "./api"

function useTransfer() {
  const [transfer, setTransfer] = useState<CaptionTransfer>()
  const [failed, setFailed] = useState(() => !window.opener)
  useEffect(() => {
    const source = window.opener
    if (!source) return
    function receive(event: MessageEvent) {
      if (
        event.source !== source ||
        !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(event.origin)
      )
        return
      const result = CaptionTransferSchema.safeParse(event.data)
      window.removeEventListener("message", receive)
      window.clearTimeout(timer)
      if (!result.success) return setFailed(true)
      setTransfer(result.data)
      source.postMessage("turprep:captions-received", event.origin)
    }
    const timer = window.setTimeout(() => setFailed(true), 20000)
    window.addEventListener("message", receive)
    // Only a public readiness signal leaves Turprep. No trip data or session keys.
    source.postMessage("turprep:request-captions", "*")
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener("message", receive)
    }
  }, [])
  return { transfer, failed }
}

function Diff({ change }: { change: CaptionChange }) {
  const { t } = useTranslation()
  return (
    <div className="mt-3 grid gap-4 sm:grid-cols-2">
      {(["before", "after"] as const).map((side) => (
        <div key={side} className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">
            {side === "before" ? "Turprep" : "Fotofiks"}
          </p>
          {change.before.title !== change.after.title && (
            <p className="font-semibold">{change[side].title || t("follow.blankTitle")}</p>
          )}
          {change.before.caption !== change.after.caption && (
            <p>{change[side].caption || t("follow.blankCaption")}</p>
          )}
        </div>
      ))}
    </div>
  )
}

type Review = ReturnType<typeof compareCaptions>
export default function CaptionSync({ token }: { token: string }) {
  const { t } = useTranslation()
  const { transfer, failed } = useTransfer()
  const [trips, setTrips] = useState<Trip[]>()
  const [trip, setTrip] = useState("")
  const [review, setReview] = useState<Review>()
  const [selected, setSelected] = useState(new Set<string>())
  const [error, setError] = useState("")
  const [retry, setRetry] = useState(0)
  const currentToken = useEffectEvent(() => token)
  const saving = useRef<AbortController | null>(null)
  useEffect(() => () => saving.current?.abort(), [])
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(0)
  useEffect(() => {
    if (!transfer) return
    const accessToken = currentToken()
    let active = true
    const controller = new AbortController()
    async function load(source: CaptionTransfer) {
      try {
        if (!trip) {
          const list = await getTrips(accessToken)
          if (active) setTrips(list)
          return
        }
        const result = compareCaptions(
          source,
          await tripCaptions(trip, accessToken, controller.signal),
        )
        if (active) {
          setReview(result)
          // After a conflict the text may have changed. Require a fresh selection.
          setSelected(new Set(retry ? [] : result.changes.map((c) => c.before.id)))
        }
      } catch (e) {
        if (active)
          setError(
            e instanceof FollowError && e.status === 403 ? "follow.ownerOnly" : "follow.syncFailed",
          )
      }
    }
    void load(transfer)
    return () => {
      active = false
      controller.abort()
    }
  }, [transfer, trip, retry])

  function choose(id: string) {
    setTrip(id)
    setSaved(0)
    setReview(undefined)
    setError("")
    setRetry((a) => (id === trip ? a + 1 : 0))
  }

  async function apply() {
    if (busy || !review || !selected.size || error) return
    const controller = new AbortController()
    saving.current = controller
    setBusy(true)
    setSaved(0)
    try {
      for (const change of review.changes) {
        if (!selected.has(change.before.id)) continue
        await saveCaption(trip, token, change, controller.signal)
        setReview(
          (prev) =>
            prev && {
              ...prev,
              changes: prev.changes.filter((c) => c.before.id !== change.before.id),
            },
        )
        setSelected((prev) => {
          const next = new Set(prev)
          next.delete(change.before.id)
          return next
        })
        setSaved((n) => n + 1)
      }
    } catch (e) {
      setError(
        e instanceof FollowError && e.status === 409 ? "follow.staleCaption" : "follow.syncFailed",
      )
    } finally {
      saving.current = null
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 pb-12 text-ink sm:px-8">
      <header className="flex items-center justify-between py-6">
        <Link to="/" className="flex items-center gap-2 text-xl font-bold text-brand">
          <TurprepLogo />
          Turprep
        </Link>
        <LanguageSwitcher compact />
      </header>
      <h1 className="font-['DM_Serif_Display'] text-3xl text-brand sm:text-4xl">
        {t("follow.syncHeading")}
      </h1>
      <p className="mt-2 text-sm text-muted">{t("follow.syncInfo")}</p>
      {!transfer ? (
        <p className="mt-6" role="status">
          {t(failed ? "follow.openFromFotofiks" : "common.loading")}
        </p>
      ) : (
        <>
          {trips && (
            <label className="my-6 grid gap-2 font-semibold">
              {t("follow.pickTrip")}
              <select
                className="min-w-0 w-full rounded-xl border border-border bg-input p-3 text-input-ink"
                value={trip}
                disabled={busy}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">{t(trips.length ? "follow.pickTrip" : "follow.noTrips")}</option>
                {trips.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {formatDateRange(item)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {error && (
            <div role="alert" className="my-4 rounded-xl bg-error-surface p-4 text-error">
              {t(error)}{" "}
              <button className="font-semibold underline" onClick={() => choose(trip)}>
                {t("follow.refresh")}
              </button>
            </div>
          )}
          {!error && (!trips || (trip && !review)) && <p role="status">{t("common.loading")}</p>}
          {review && (
            <>
              <div role="status" className="mb-4 grid gap-2 text-sm">
                <p>
                  {t("follow.syncMatches", {
                    matched: transfer.items.length - review.skipped,
                    total: transfer.items.length,
                  })}
                </p>
                {!!review.skipped && (
                  <p className="text-muted">{t("follow.skippedCaptions", { n: review.skipped })}</p>
                )}
                {!!saved && (
                  <p className="font-semibold text-brand">
                    {t("follow.savedCaptions", { n: saved })}
                  </p>
                )}
                {!review.changes.length && review.skipped < transfer.items.length && (
                  <p>{t("follow.inSync")}</p>
                )}
              </div>
              {!!review.changes.length && (
                <fieldset disabled={busy || !!error} className="grid min-w-0 gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      className="py-2 text-sm font-semibold text-brand underline"
                      onClick={() =>
                        setSelected(
                          selected.size === review.changes.length
                            ? new Set()
                            : new Set(review.changes.map((c) => c.before.id)),
                        )
                      }
                    >
                      {t(
                        selected.size === review.changes.length
                          ? "follow.selectNone"
                          : "follow.selectAll",
                      )}
                    </button>
                    <button
                      className="rounded-xl bg-brand-surface px-4 py-3 font-semibold text-on-brand disabled:opacity-50"
                      disabled={!selected.size}
                      onClick={apply}
                    >
                      {busy ? t("follow.busy") : t("follow.applyCaptions", { n: selected.size })}
                    </button>
                  </div>
                  {review.changes.map((change) => {
                    const { id, date, position } = change.before
                    return (
                      <label
                        key={id}
                        className="block min-w-0 cursor-pointer rounded-2xl border border-border-card bg-surface p-4 shadow-card"
                      >
                        <span className="flex items-center gap-3 font-semibold text-brand">
                          <input
                            type="checkbox"
                            className="size-5 accent-brand-surface"
                            checked={selected.has(id)}
                            onChange={(e) => {
                              const next = new Set(selected)
                              if (e.target.checked) next.add(id)
                              else next.delete(id)
                              setSelected(next)
                            }}
                          />
                          {formatDate(date)} · {t("follow.photoNumber", { n: position })}
                        </span>
                        <Diff change={change} />
                      </label>
                    )
                  })}
                </fieldset>
              )}
              {!!saved && !busy && (
                <Link
                  className="mt-5 inline-block font-semibold text-brand underline"
                  to={"/trips/" + trip}
                >
                  {t("follow.toTrip")}
                </Link>
              )}
            </>
          )}
        </>
      )}
    </main>
  )
}
