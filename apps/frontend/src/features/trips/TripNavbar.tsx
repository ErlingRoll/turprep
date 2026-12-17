import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { Link, NavLink } from "react-router-dom"
import type { Trip } from "../../api"
import { Icon } from "../../components/Icon"
import { LanguageSwitcher } from "../../components/LanguageSwitcher"
import { ThemeToggle } from "../../components/ThemeToggle"
import { TurprepLogo } from "../../components/TurprepLogo"
import { PRODUCT_NAME } from "../../lib/brand"
import { formatDateRange } from "../../lib/date-format"
import { TripPresenceIndicator } from "./TripPresenceIndicator"
import type { TripPresenceViewer } from "./useTripPresence"

type AccountProps = { email?: string; onSignOut: () => void }

function AccountMenu({ email, onSignOut, inTrip }: AccountProps & { inTrip: boolean }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener("pointerdown", closeOutside)
    return () => document.removeEventListener("pointerdown", closeOutside)
  }, [open])
  return (
    <div
      ref={root}
      className="relative"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          setOpen(false)
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false)
          button.current?.focus()
        }
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label={t("dashboard.openOptions")}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-11 items-center gap-1 rounded-xl px-1 text-brand hover:bg-surface-soft"
      >
        <span className="grid size-9 place-items-center rounded-full bg-surface-muted font-bold uppercase">
          {email?.slice(0, 1) || "T"}
        </span>
        <Icon name="down" className="size-4" />
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-border-card bg-surface p-3 shadow-popover">
          {email && <p className="px-2 py-1 text-sm font-semibold wrap-anywhere">{email}</p>}
          <div
            className={`my-2 flex items-center justify-between border-y border-border-card py-3 ${inTrip ? "" : "sm:hidden"}`}
          >
            <ThemeToggle />
            <LanguageSwitcher />
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              onSignOut()
            }}
            className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-sm font-semibold text-brand hover:bg-surface-muted"
          >
            <Icon name="logout" />
            {t("dashboard.logOut")}
          </button>
        </div>
      )}
    </div>
  )
}

const modes = ["plan", "backup", "map", "travel"] as const
type TripNavbarProps = AccountProps & {
  tripId?: string
  trip: Trip | null
  presenceViewers: TripPresenceViewer[]
  showDetails: boolean
  onToggleDetails?: () => void
}

export function TripNavbar({
  email,
  onSignOut,
  tripId,
  trip,
  presenceViewers,
  showDetails,
  onToggleDetails,
}: TripNavbarProps) {
  const { t } = useTranslation()
  const detailsText = t(showDetails ? "dashboard.hideDetails" : "dashboard.showDetails")
  return (
    <header className="relative z-40 border-b border-border-card bg-surface lg:sticky lg:top-0">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 px-4 py-2 sm:px-8 lg:h-(--app-header-height) lg:flex-nowrap lg:gap-5 lg:py-0">
        <Link
          to="/"
          aria-label={tripId ? t("dashboard.backToTrips") : PRODUCT_NAME}
          title={tripId ? t("dashboard.backToTrips") : PRODUCT_NAME}
          className="flex shrink-0 items-center gap-2 rounded-lg text-xl font-bold tracking-tight text-brand"
        >
          {tripId ? (
            <>
              <Icon name="back" />
              <span className="hidden text-sm xl:block">{t("dashboard.myTrips")}</span>
            </>
          ) : (
            <>
              <TurprepLogo />
              {PRODUCT_NAME}
            </>
          )}
        </Link>
        {tripId && (
          <>
            <div className="min-w-0 flex-1 lg:border-l lg:border-border lg:pl-5">
              <h1 className="truncate font-bold text-brand" title={trip?.name}>
                {trip?.name ?? t("dashboard.myTrips")}
              </h1>
              {trip && <p className="truncate text-xs text-muted">{formatDateRange(trip)}</p>}
            </div>
            <nav
              aria-label={t("dashboard.modes")}
              className="order-last mt-2 flex w-full items-center gap-1 rounded-xl bg-surface-muted p-1 lg:order-none lg:mt-0 lg:w-auto"
            >
              {modes.map((mode) => (
                <NavLink
                  key={mode}
                  end
                  to={`/trips/${tripId}${mode === "plan" ? "" : "/" + mode}`}
                  className="flex min-h-10 flex-auto items-center justify-center gap-2 rounded-lg px-1 text-xs font-semibold text-muted transition hover:text-brand aria-[current=page]:bg-brand-surface aria-[current=page]:text-on-brand sm:px-4 sm:text-sm"
                >
                  <Icon name={mode} className="hidden size-4 sm:block" />
                  {t(`tripModes.${mode}`)}
                </NavLink>
              ))}
            </nav>
            <TripPresenceIndicator
              className="hidden max-w-32 overflow-x-auto py-1 lg:flex"
              viewers={presenceViewers}
            />
            {onToggleDetails && (
              <button
                type="button"
                title={detailsText}
                aria-label={detailsText}
                aria-pressed={showDetails}
                className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-brand hover:bg-surface-muted"
                onClick={onToggleDetails}
              >
                <Icon name={showDetails ? "view" : "hide"} />
                <span className="hidden xl:block">{detailsText}</span>
              </button>
            )}
          </>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-3">
          {!tripId && (
            <div className="hidden items-center gap-2 sm:flex">
              <ThemeToggle />
              <LanguageSwitcher />
            </div>
          )}
          <AccountMenu email={email} onSignOut={onSignOut} inTrip={Boolean(tripId)} />
        </div>
      </div>
    </header>
  )
}
