import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { getTripDurationInDays, type Trip } from "@turprep/models"
import { Icon } from "../../components/Icon"
import { getDateLocale } from "../../i18n"
import { formatDateRange } from "../../lib/date-format"
import { getLocalDate } from "../../lib/trip-dates"
import { TripForm } from "./TripForm"

function FeaturedTrip({ trip, today }: { trip?: Trip; today: string }) {
  const { t } = useTranslation()
  const active = trip && trip.startDate <= today
  return (
    <section className="relative isolate mt-6 overflow-hidden rounded-3xl bg-poster text-on-brand shadow-card">
      <img
        className="h-32 w-full object-cover object-[center_72%] sm:absolute sm:inset-y-0 sm:right-0 sm:-z-10 sm:h-full sm:w-3/5 sm:mask-l-from-60%"
        src="/fjord.svg"
        alt=""
      />
      <div className="flex flex-col items-start justify-center p-6 sm:min-h-60 sm:w-[57%] sm:p-9">
        {trip ? (
          <>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.14em] text-gold-light">
              <Icon name={active ? "travel" : "calendar"} className="size-4" />
              {t(active ? "dashboard.current" : "dashboard.next")}
            </p>
            <h2 className="my-2 font-display text-3xl leading-tight tracking-tight wrap-anywhere sm:text-4xl">
              {trip.name}
            </h2>
            <p className="text-sm text-on-brand/90">
              {formatDateRange(trip)} ·{" "}
              {t("tripForm.duration", {
                count: getTripDurationInDays(trip.startDate, trip.endDate),
              })}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link
                className="inline-flex min-h-11 items-center gap-3 rounded-xl bg-on-brand px-4 text-sm font-bold text-poster transition hover:bg-gold-light"
                to={`/trips/${trip.id}${active ? "/travel" : ""}`}
              >
                {t(active ? "dashboard.openAgenda" : "dashboard.openPlan")}{" "}
                <Icon name="arrow" className="size-4" />
              </Link>
              {active && (
                <Link
                  to={`/trips/${trip.id}`}
                  className="grid min-h-11 place-items-center rounded-xl border border-on-brand/40 px-4 text-sm font-semibold hover:bg-on-brand/10"
                >
                  {t("dashboard.openPlan")}
                </Link>
              )}
            </div>
          </>
        ) : (
          <>
            <h2 className="font-display text-3xl">{t("dashboard.noTrips")}</h2>
            <p className="mt-3 text-on-brand/90">{t("dashboard.intro")}</p>
          </>
        )}
      </div>
    </section>
  )
}

function TripList({ trips }: { trips: Trip[] }) {
  const { i18n, t } = useTranslation()
  const locale = getDateLocale(i18n.language)
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", timeZone: "UTC" })
  const month = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" })
  return (
    <ul className="mt-3 grid gap-3">
      {trips.map((trip) => (
        <li key={trip.id}>
          <Link
            className="group flex items-center gap-4 rounded-2xl border border-border-card bg-surface p-3 transition hover:border-brand hover:shadow-card sm:gap-5 sm:p-4"
            to={`/trips/${trip.id}`}
          >
            <time
              dateTime={trip.startDate}
              className="grid size-14 shrink-0 content-center justify-items-center rounded-xl bg-surface-muted text-brand"
            >
              <span className="text-xl leading-6 font-bold">
                {day.format(new Date(trip.startDate))}
              </span>
              <span className="text-xs font-bold uppercase">
                {month.format(new Date(trip.startDate))}
              </span>
            </time>
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-bold wrap-anywhere text-brand sm:text-lg">
                {trip.name}
              </h3>
              <p className="mt-0.5 text-sm text-muted">{formatDateRange(trip)}</p>
            </div>
            <span className="hidden text-sm text-muted sm:block">
              {t("tripForm.duration", {
                count: getTripDurationInDays(trip.startDate, trip.endDate),
              })}
            </span>
            <Icon
              name="arrow"
              className="mr-1 size-5 shrink-0 text-muted transition group-hover:translate-x-1 group-hover:text-brand"
            />
          </Link>
        </li>
      ))}
    </ul>
  )
}

function TripCollection({ trips }: { trips: Trip[] }) {
  const { t, i18n } = useTranslation()
  const [search, setSearch] = useState("")
  const searchRef = useRef<HTMLInputElement>(null)
  const [today, setToday] = useState(getLocalDate)
  useEffect(() => {
    const refresh = () => setToday(getLocalDate())
    window.addEventListener("focus", refresh)
    const timer = window.setInterval(refresh, 60000)
    return () => {
      window.removeEventListener("focus", refresh)
      window.clearInterval(timer)
    }
  }, [])
  const locale = getDateLocale(i18n.language)
  const query = search.trim().toLocaleLowerCase(locale)
  const sorted = trips.slice().sort((a, b) => a.startDate.localeCompare(b.startDate))
  const upcoming = sorted.filter((trip) => trip.endDate >= today)
  const past = sorted.filter((trip) => trip.endDate < today).reverse()
  const [featured, ...rest] = upcoming
  const matches = query
    ? [...upcoming, ...past].filter((trip) => trip.name.toLocaleLowerCase(locale).includes(query))
    : []
  function clearSearch() {
    setSearch("")
    searchRef.current?.focus()
  }
  const listed = query ? matches : rest.length ? rest : past
  return (
    <>
      {(featured || !trips.length) && <FeaturedTrip today={today} trip={featured} />}
      {(listed.length > 0 || trips.length > 1) && (
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-brand" aria-live="polite">
            {query
              ? t("dashboard.results")
              : rest.length
                ? t("dashboard.upcoming")
                : t("dashboard.past")}
          </h2>
          {trips.length > 1 && (
            <div className="relative w-full sm:w-64">
              <Icon
                name="search"
                className="pointer-events-none absolute top-3 left-3 size-5 text-muted"
              />
              <input
                aria-label={t("dashboard.searchTrips")}
                className="h-11 w-full rounded-xl border border-border bg-surface px-10 placeholder:text-muted focus:border-brand sm:text-sm"
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") clearSearch()
                }}
                placeholder={t("dashboard.searchTrips")}
                value={search}
                ref={searchRef}
              />
              {search && (
                <button
                  className="absolute top-0 right-0 grid size-11 place-items-center rounded-xl text-muted hover:text-brand"
                  type="button"
                  aria-label={t("dashboard.clearSearch")}
                  onClick={clearSearch}
                >
                  <Icon name="close" />
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {listed.length > 0 && <TripList trips={listed} />}
      {query && !matches.length && (
        <div
          className="mt-4 rounded-2xl border border-dashed border-border-dashed p-6 text-center text-muted"
          role="status"
        >
          {t("dashboard.noMatches")}{" "}
          <button
            className="ml-2 font-bold text-brand underline"
            type="button"
            onClick={clearSearch}
          >
            {t("dashboard.clearSearch")}
          </button>
        </div>
      )}
      {!query && rest.length > 0 && past.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer rounded-lg py-2 font-bold text-brand">
            {t("dashboard.past")} ({past.length})
          </summary>
          <TripList trips={past} />
        </details>
      )}
    </>
  )
}

type TripOverviewProps = {
  trips: Trip[]
  accessToken: string
  loading: boolean
  error: string | null
  onRetry: () => void
  onCreated: (trip: Trip) => void
}

export function TripOverview({
  trips,
  accessToken,
  loading,
  error,
  onRetry,
  onCreated,
}: TripOverviewProps) {
  const { t } = useTranslation()
  const [creating, setCreating] = useState(false)
  const createRef = useRef<HTMLButtonElement>(null)
  return (
    <section className="mx-auto w-full max-w-4xl flex-1 px-4 pt-7 pb-12 sm:px-8 sm:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-4xl tracking-tight text-brand sm:text-5xl">
          {t("dashboard.myTrips")}
        </h1>
        {!creating && (
          <button
            type="button"
            ref={createRef}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-surface px-4 text-sm font-semibold text-on-brand transition hover:bg-brand-surface-hover sm:px-5"
            onClick={() => setCreating(true)}
          >
            <Icon name="plus" />
            {t("dashboard.newTrip")}
          </button>
        )}
      </div>
      {creating ? (
        <TripForm
          accessToken={accessToken}
          onCreated={onCreated}
          onCancel={() => {
            setCreating(false)
            requestAnimationFrame(() => createRef.current?.focus())
          }}
        />
      ) : error ? (
        <div
          role="alert"
          className="mt-6 rounded-2xl border border-danger-border bg-error-surface p-5 text-error"
        >
          {error}
          <button className="ml-3 font-semibold underline" onClick={onRetry} type="button">
            {t("dashboard.retry")}
          </button>
        </div>
      ) : loading ? (
        <div role="status" className="mt-6 grid gap-4 motion-safe:animate-pulse">
          <span className="sr-only">{t("common.loading")}</span>
          <div className="h-60 rounded-3xl bg-surface-inset" />
          <div className="h-20 rounded-2xl bg-surface-inset" />
        </div>
      ) : (
        <TripCollection trips={trips} />
      )}
    </section>
  )
}
