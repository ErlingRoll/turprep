import { lazy, Suspense, useEffect, useState } from "react"
import type { Session } from "@supabase/supabase-js"
import { Navigate, Route, Routes, useMatch, useParams } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { getErrorMessage } from "./lib/errors"
import { getSupabaseClient, subscribeToSupabaseClientChanges } from "./lib/supabase"
import { LoadingCover } from "./components/LoadingCover"
import { SeoMetadata } from "./components/SeoMetadata"
import { LoginScreen } from "./features/auth/LoginScreen"

function removeEmptyUrlHash() {
  const currentUrl = new URL(window.location.href)

  if (currentUrl.hash === "" && window.location.href.endsWith("#")) {
    window.history.replaceState(null, "", `${currentUrl.pathname}${currentUrl.search}`)
  }
}

function LegacySpreadsheetRedirect() {
  const { tripId } = useParams<{ tripId: string }>()
  return <Navigate replace to={tripId ? `/trips/${tripId}` : "/"} />
}

const TripDashboard = lazy(() =>
  import("./features/trips/TripDashboard").then((module) => ({ default: module.TripDashboard })),
)
const TripAccess = lazy(() =>
  import("./features/trips/TripAccessRequestScreen").then((module) => ({
    default: module.TripAccessRequestScreen,
  })),
)
const CaptionSync = lazy(() => import("./features/follow/CaptionSync"))
const FollowPage = lazy(() => import("./features/follow/FollowPage"))

export default function App() {
  const follow = useMatch("/follow/:tripId")
  const { t } = useTranslation()
  if (!follow) return <Planner />
  return (
    <Suspense fallback={<LoadingCover fullScreen message={t("common.loading")} />}>
      <SeoMetadata />
      <Routes>
        <Route path="/follow/:tripId" element={<FollowPage />} />
      </Routes>
    </Suspense>
  )
}

function Planner() {
  const { t } = useTranslation()
  const [session, setSession] = useState<Session | null>(null)
  const [isAuthReady, setIsAuthReady] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true
    let unsubscribeAuth = () => {}

    function watchAuthState(client: ReturnType<typeof getSupabaseClient>) {
      unsubscribeAuth()

      const {
        data: { subscription },
      } = client.auth.onAuthStateChange((_event, nextSession) => {
        if (isMounted) {
          setSession(nextSession)
        }
      })
      unsubscribeAuth = () => subscription.unsubscribe()
    }

    // The login screen replaces the shared client when the user changes the
    // "remember me" preference, so the auth subscription must follow it.
    const unsubscribeClientChanges = subscribeToSupabaseClientChanges((client) => {
      if (isMounted) {
        watchAuthState(client)
      }
    })

    async function initializeAuth() {
      try {
        const client = getSupabaseClient()
        const { data, error } = await client.auth.getSession()

        if (error) {
          throw error
        }

        removeEmptyUrlHash()

        if (isMounted) {
          setSession(data.session)
          setIsAuthReady(true)
          watchAuthState(client)
        }
      } catch (reason: unknown) {
        if (isMounted) {
          setAuthError(getErrorMessage(reason))
          setIsAuthReady(true)
        }
      }
    }

    void initializeAuth()

    return () => {
      isMounted = false
      unsubscribeClientChanges()
      unsubscribeAuth()
    }
  }, [])

  if (!isAuthReady) {
    return <LoadingCover fullScreen message={t("common.loading")} />
  }

  if (authError) {
    return (
      <main className="grid min-h-screen place-items-center bg-page px-5 text-center text-error">
        <p className="max-w-md rounded-2xl border border-danger-border bg-error-surface p-5">
          {authError}
        </p>
      </main>
    )
  }

  if (!session) {
    return <LoginScreen />
  }

  return (
    <Suspense
      key={session.user.id}
      fallback={<LoadingCover fullScreen message={t("common.loading")} />}
    >
      <SeoMetadata />
      <Routes>
        <Route
          element={<TripAccess accessToken={session.access_token} />}
          path="/trips/:tripId/request-access"
        />
        <Route
          path="/fotofiks"
          element={<CaptionSync key={session.user.id} token={session.access_token} />}
        />
        <Route element={<TripDashboard session={session} />} path="/" />
        <Route element={<TripDashboard session={session} />} path="/trips/:tripId" />
        <Route element={<TripDashboard session={session} />} path="/trips/:tripId/travel" />
        <Route element={<TripDashboard session={session} />} path="/trips/:tripId/backup" />
        <Route element={<TripDashboard session={session} />} path="/trips/:tripId/map" />
        <Route element={<LegacySpreadsheetRedirect />} path="/trips/:tripId/spreadsheet" />
        <Route element={<Navigate replace to="/" />} path="*" />
      </Routes>
    </Suspense>
  )
}
