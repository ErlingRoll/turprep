import { useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import { BookReader } from "./BookReader"
import { useParams, useSearchParams } from "react-router-dom"
import { FollowPasswordSchema } from "@turprep/models"
import { LanguageSwitcher } from "../../components/LanguageSwitcher"
import { ThemeToggle } from "../../components/ThemeToggle"
import { TurprepLogo } from "../../components/TurprepLogo"
import { useFollowSession } from "./useFollowSession"
import { FollowerIdentity } from "./FollowerIdentity"
import { FollowerFeed } from "./FollowerFeed"
import { FollowerViews } from "./FollowerViews"

const heading = "font-['DM_Serif_Display'] text-brand"
function useFollowerPreference(key: string) {
  const [value, setValue] = useState(() => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  })
  function save(next: string) {
    setValue(next)
    try {
      localStorage.setItem(key, next)
    } catch {
      // Keep the choice for this view if browser storage is disabled.
    }
  }
  return [value, save] as const
}

function FollowView({ tripId }: { tripId: string }) {
  const { t } = useTranslation()
  const [password, setPassword] = useState("")
  const [remember, setRemember] = useState(true)
  const { view, busy, error, setError, restoring, open, close, retry } = useFollowSession(tripId)
  // null prompts for a choice. An empty saved name means read-only mode.
  const [name, chooseName] = useFollowerPreference("turprep-follower-name")
  const [loadingMode, setLoadingMode] = useFollowerPreference("turprep-follower-loading")
  const [params] = useSearchParams()
  const lazy = loadingMode !== "all"

  function submit(event: FormEvent) {
    event.preventDefault()
    const pass = FollowPasswordSchema.safeParse(password)
    if (!pass.success) {
      setError("follow.denied")
      return
    }
    setPassword("")
    void open(pass.data, remember)
  }
  const requested = params.get("view")
  if (view && (requested === "book" || (!requested && view.feed.bookFirst))) {
    return (
      <BookReader
        tripId={tripId}
        days={view.feed.days}
        title={view.feed.name}
        client={view.client}
        lazy={lazy}
        onDenied={retry}
      />
    )
  }
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-border-card bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:px-8">
          <span className={heading + " flex shrink-0 items-center gap-2 text-2xl sm:text-3xl"}>
            <TurprepLogo className="size-8 sm:size-9" />
            <span className="hidden min-[380px]:inline">Turprep</span>
          </span>
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <LanguageSwitcher compact />
            <ThemeToggle />
            {view && <FollowerIdentity name={name} onChoose={chooseName} />}
          </div>
        </div>
      </header>
      <main className="mx-auto min-h-screen max-w-7xl px-3 pb-[calc(5rem+env(safe-area-inset-bottom))] text-ink sm:px-8">
        {restoring ? (
          <div className="mx-auto mt-[12vh] grid max-w-md gap-4 text-center text-brand">
            {busy ? (
              <p role="status">{t("common.loadingTrip")}</p>
            ) : (
              <>
                <p role="alert" className="text-error">
                  {t(error)}
                </p>
                <button type="button" onClick={retry}>
                  {t("follow.refresh")}
                </button>
                <button type="button" onClick={close}>
                  {t("follow.forget")}
                </button>
              </>
            )}
          </div>
        ) : !view ? (
          <form
            className="mx-auto mt-[12vh] grid max-w-md gap-4 rounded-3xl border border-border-card bg-surface p-6 shadow-card sm:p-9"
            onSubmit={submit}
          >
            <div>
              <h1 className={heading + " text-4xl"}>{t("follow.heading")}</h1>
              <p className="mt-2 text-muted">{t("follow.prompt")}</p>
            </div>
            <label className="grid gap-1 text-sm font-semibold">
              {t("follow.password")}
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="rounded-xl border border-border bg-input p-3 text-input-ink"
                type="password"
                disabled={busy}
                required
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="off"
              />
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-brand">
              <input
                type="checkbox"
                className="size-4 accent-brand-surface"
                checked={remember}
                disabled={busy}
                onChange={(event) => setRemember(event.target.checked)}
              />
              {t("follow.rememberTrip")}
            </label>
            {error && (
              <p role="alert" className="text-error">
                {t(error)}
              </p>
            )}
            <button
              className="rounded-xl bg-brand-surface px-5 py-3 font-semibold text-on-brand hover:bg-brand-surface-hover disabled:opacity-50"
              disabled={busy}
              type="submit"
            >
              {t(busy ? "common.loading" : "follow.enter")}
            </button>
          </form>
        ) : (
          <>
            <div className="mb-5 mt-5 sm:mt-8 flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-widest text-accent-text">
                  {t("follow.heading")}
                </p>
                <h1 className={heading + " mt-2 break-words text-4xl sm:text-5xl"}>
                  {view.feed.name}
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:gap-x-4 text-sm font-semibold text-brand">
                <button type="button" disabled={busy} onClick={retry}>
                  ↻ {t("follow.refresh")}
                </button>
                <button type="button" onClick={close}>
                  {t(remember && view.client.token ? "follow.forget" : "follow.logout")}
                </button>
              </div>
            </div>
            {error && (
              <p role="alert" className="text-error">
                {t(error)}
              </p>
            )}
            <FollowerViews
              days={view.feed.days}
              lazy={lazy}
              onLazyChange={(enabled) => setLoadingMode(enabled ? "lazy" : "all")}
            >
              <FollowerFeed
                days={view.feed.days}
                lazy={lazy}
                username={name ?? ""}
                client={view.client}
                onDenied={retry}
                onSent={retry}
              />
            </FollowerViews>
          </>
        )}
      </main>
    </>
  )
}

export default function FollowPage() {
  const { tripId = "" } = useParams()
  return <FollowView key={tripId} tripId={tripId} />
}
