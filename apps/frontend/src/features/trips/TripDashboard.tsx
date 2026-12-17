import { lazy, Suspense, useEffect, useState } from "react"
import type { Session } from "@supabase/supabase-js"
import { useLocation, useNavigate, useParams } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { deleteTrip, getTrip, getTrips, type Trip, type TripDetail } from "../../api"
import { getErrorMessage } from "../../lib/errors"
import { getSupabaseClient } from "../../lib/supabase"
import { TripOverview } from "./TripOverview"
import { useTripRealtime } from "./useTripRealtime"
import { useTripDaySelection } from "./useTripDaySelection"
import { TripNavbar } from "./TripNavbar"
import { useTripPresence } from "./useTripPresence"
import { BuildInfoFooter } from "../../components/BuildInfoFooter"
import { LoadingCover } from "../../components/LoadingCover"
import { storageKeys } from "../../lib/brand"

const TripDetails = lazy(() =>
  import("./TripDetails").then((module) => ({ default: module.TripDetails })),
)
const TripBackupPage = lazy(() =>
  import("./TripBackupPage").then((module) => ({ default: module.TripBackupPage })),
)
const TripMapPage = lazy(() =>
  import("./TripMapPage").then((module) => ({ default: module.TripMapPage })),
)
const TripSpreadsheetPage = lazy(() =>
  import("./TripSpreadsheetPage").then((module) => ({ default: module.TripSpreadsheetPage })),
)
const TravelMode = lazy(() =>
  import("./TravelMode").then((module) => ({ default: module.TravelMode })),
)

type TripDashboardProps = {
  session: Session
}

function getInitialShowItemDetails() {
  return window.localStorage.getItem(storageKeys.showItemDetails) !== "false"
}

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches,
  )

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1024px)")
    const updateDesktopState = () => setIsDesktop(mediaQuery.matches)

    updateDesktopState()
    mediaQuery.addEventListener("change", updateDesktopState)

    return () => mediaQuery.removeEventListener("change", updateDesktopState)
  }, [])

  return isDesktop
}

export function TripDashboard({ session }: TripDashboardProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const { tripId } = useParams<{ tripId: string }>()
  const isTravelMode = location.pathname.endsWith("/travel")
  const isBackupMode = location.pathname.endsWith("/backup")
  const isMapMode = location.pathname.endsWith("/map")
  const isPlanMode = !isTravelMode && !isBackupMode && !isMapMode
  const hasValidTripId = Boolean(tripId && tripId !== ":tripId")
  const isDesktop = useIsDesktop()
  const presenceViewers = useTripPresence(hasValidTripId ? tripId : undefined, session.access_token)
  const [trips, setTrips] = useState<Trip[]>([])
  const [loadedTrip, setLoadedTrip] = useState<TripDetail | null>(null)
  const selectedTrip = loadedTrip?.id === tripId ? loadedTrip : null
  const [retry, setRetry] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [detailsError, setDetailsError] = useState<string | null>(null)
  const [showItemDetails, setShowItemDetails] = useState(getInitialShowItemDetails)
  const [isDesktopReordering, setIsDesktopReordering] = useState(false)
  const [isPreferenceSaving, setIsPreferenceSaving] = useState(false)
  const daySelection = useTripDaySelection(selectedTrip)

  useEffect(() => {
    window.localStorage.setItem(storageKeys.showItemDetails, String(showItemDetails))
  }, [showItemDetails])

  useEffect(() => {
    let isMounted = true

    getTrips(session.access_token)
      .then((loadedTrips) => {
        if (!isMounted) {
          return
        }
        setError(null)
        setTrips(loadedTrips)
      })
      .catch((reason: unknown) => {
        if (isMounted) {
          setError(getErrorMessage(reason))
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [session.access_token, retry])

  useEffect(() => {
    if (!tripId || tripId === ":tripId") {
      setLoadedTrip(null)
      setDetailsError(null)
      return
    }

    let isMounted = true
    setDetailsError(null)

    getTrip(session.access_token, tripId)
      .then((trip) => {
        if (isMounted) {
          setLoadedTrip(trip)
        }
      })
      .catch((reason: unknown) => {
        if (isMounted) {
          setDetailsError(getErrorMessage(reason))
        }
      })

    return () => {
      isMounted = false
    }
  }, [hasValidTripId, tripId, session.access_token, retry])

  useEffect(() => {
    if (tripId === ":tripId") {
      navigate("/", { replace: true })
    }
  }, [navigate, tripId])

  useTripRealtime({
    accessToken: session.access_token,
    isPaused: () => isDesktopReordering || isPreferenceSaving,
    onError: setDetailsError,
    onTripUpdated: handleTripUpdated,
    tripId:
      hasValidTripId && (isTravelMode || isBackupMode || isMapMode || (isPlanMode && isDesktop))
        ? tripId
        : undefined,
  })

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])
  function retryLoading() {
    setError(null)
    setDetailsError(null)
    if (!tripId) setIsLoading(true)
    setRetry((current) => current + 1)
  }
  async function signOut() {
    const { error: signOutError } = await getSupabaseClient().auth.signOut()

    if (signOutError) {
      setError(getErrorMessage(signOutError))
    }
  }

  function handleCreated(trip: Trip) {
    setTrips((currentTrips) => [trip, ...currentTrips])
    navigate(`/trips/${trip.id}`)
  }

  function handleOpenMap(itemType: "activity" | "meal", itemId: string) {
    navigate(`/trips/${tripId}/map?focus=${itemType}:${itemId}`)
  }

  function handleTripUpdated(updatedTrip: TripDetail) {
    setDetailsError(null)
    setLoadedTrip(updatedTrip)
    setTrips((currentTrips) =>
      currentTrips.map((trip) =>
        trip.id === updatedTrip.id
          ? {
              id: updatedTrip.id,
              name: updatedTrip.name,
              startDate: updatedTrip.startDate,
              endDate: updatedTrip.endDate,
              notes: updatedTrip.notes,
            }
          : trip,
      ),
    )
  }

  async function handleDeleteTrip(trip: TripDetail) {
    setError(null)

    try {
      await deleteTrip(session.access_token, trip.id)
      setTrips((currentTrips) => currentTrips.filter((currentTrip) => currentTrip.id !== trip.id))

      if (tripId === trip.id) {
        setLoadedTrip(null)
        navigate("/", { replace: true })
      }
    } catch (reason: unknown) {
      setError(getErrorMessage(reason))
    }
  }

  const loadingTrip = <LoadingCover message={t("common.loadingTrip")} />
  const message = detailsError ?? (tripId ? error : null)
  const failure = message && (
    <div
      role="alert"
      className="mx-auto my-4 max-w-xl rounded-xl border border-danger-border bg-error-surface p-4 text-sm text-error"
    >
      {message}{" "}
      <button type="button" className="font-semibold underline" onClick={retryLoading}>
        {t("dashboard.retry")}
      </button>
    </div>
  )
  if (isMapMode && selectedTrip) {
    return (
      <main className="h-dvh overflow-hidden bg-page text-ink">
        <Suspense fallback={loadingTrip}>
          <TripMapPage
            accessToken={session.access_token}
            fullScreen
            onTripUpdated={handleTripUpdated}
            trip={selectedTrip}
          />
        </Suspense>
      </main>
    )
  }

  return (
    <main className="flex min-h-dvh flex-col bg-page text-ink">
      <TripNavbar
        email={session.user.email}
        onSignOut={() => void signOut()}
        presenceViewers={presenceViewers}
        tripId={hasValidTripId ? tripId : undefined}
        trip={selectedTrip}
        showDetails={showItemDetails}
        onToggleDetails={
          selectedTrip &&
          (selectedTrip.itemDetailVisibility.showPrice ||
            selectedTrip.itemDetailVisibility.showWebsite)
            ? () => setShowItemDetails((current) => !current)
            : undefined
        }
      />
      {hasValidTripId ? (
        <section className="mx-auto w-full max-w-7xl flex-1 px-4 pb-12 sm:px-8">
          {failure}
          <Suspense fallback={loadingTrip}>
            {!selectedTrip ? (
              failure ? null : (
                loadingTrip
              )
            ) : isTravelMode ? (
              <TravelMode
                accessToken={session.access_token}
                showDetails={showItemDetails}
                trip={selectedTrip}
              />
            ) : isBackupMode ? (
              <TripBackupPage
                accessToken={session.access_token}
                daySelection={daySelection}
                onReorderPendingChange={setIsDesktopReordering}
                onTripUpdated={handleTripUpdated}
                showDetails={showItemDetails}
                trip={selectedTrip}
                userId={session.user.id}
              />
            ) : isDesktop ? (
              <TripSpreadsheetPage
                accessToken={session.access_token}
                onTripDeleted={handleDeleteTrip}
                onOpenMap={handleOpenMap}
                onPreferencePendingChange={setIsPreferenceSaving}
                onReorderPendingChange={setIsDesktopReordering}
                onTripUpdated={handleTripUpdated}
                showDetails={showItemDetails}
                trip={selectedTrip}
                userId={session.user.id}
              />
            ) : (
              <TripDetails
                accessToken={session.access_token}
                onTripDeleted={handleDeleteTrip}
                onTripUpdated={handleTripUpdated}
                trip={selectedTrip}
                userId={session.user.id}
                daySelection={daySelection}
                showDetails={showItemDetails}
              />
            )}
          </Suspense>
        </section>
      ) : (
        <TripOverview
          trips={trips}
          loading={isLoading}
          error={error}
          accessToken={session.access_token}
          onRetry={retryLoading}
          onCreated={handleCreated}
        />
      )}
      <BuildInfoFooter />
    </main>
  )
}
