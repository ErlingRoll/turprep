import { useCallback, useEffect, useRef, useState } from "react"
import { FollowTokenSchema, type FollowTrip } from "@turprep/models"
import { followClient, FollowError, type FollowClient } from "./api"

function savedToken(key: string) {
  try {
    return FollowTokenSchema.safeParse(localStorage.getItem(key)).data
  } catch {
    return undefined
  }
}

function rememberToken(key: string, token: string) {
  try {
    localStorage.setItem(key, token)
    return true
  } catch {
    return false
  }
}

export function useFollowSession(tripId: string) {
  const key = "turprep-follow-token:" + tripId.toLowerCase()
  const [restore, setRestore] = useState(() => savedToken(key))
  const [view, setView] = useState<{ client: FollowClient; feed: FollowTrip }>()
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(!!restore)
  const active = useRef<AbortController | null>(null)

  const close = useCallback(
    (token?: string, denied = false) => {
      active.current?.abort()
      // A different tab may already have opened this trip with another password.
      if (token && savedToken(key) === token) {
        try {
          localStorage.removeItem(key)
        } catch {
          // Access to browser storage may have been disabled since opening the trip.
        }
      }
      setRestore(undefined)
      setView(undefined)
      setError(denied ? "follow.denied" : "")
      setBusy(false)
    },
    [key],
  )

  const refresh = useCallback(
    async (client: FollowClient, remember = false) => {
      active.current?.abort()
      const request = new AbortController()
      active.current = request
      setBusy(true)
      try {
        const { followToken, ...feed } = await client.feed(request.signal)
        if (request.signal.aborted) return
        const authenticated = followToken ? followClient(tripId, { token: followToken }) : client
        setView({ feed, client: authenticated })
        const failed = remember && (!followToken || !rememberToken(key, followToken))
        setError(failed ? "follow.rememberFailed" : "")
      } catch (reason) {
        if (request.signal.aborted) return
        if (reason instanceof FollowError && reason.status === 403) close(client.token, true)
        else setError("follow.failed")
      } finally {
        if (!request.signal.aborted) setBusy(false)
      }
    },
    [close, key, tripId],
  )

  useEffect(() => {
    // Cancel a pending restore if the view is immediately remounted or replaced.
    const pending = restore
      ? window.setTimeout(() => void refresh(followClient(tripId, { token: restore })), 0)
      : undefined
    return () => {
      window.clearTimeout(pending)
      active.current?.abort()
    }
  }, [restore, tripId, refresh])

  const client = view?.client
  useEffect(() => {
    if (!client) return
    function update() {
      if (client && !document.hidden) void refresh(client)
    }
    const timer = window.setInterval(update, 60000)
    document.addEventListener("visibilitychange", update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", update)
    }
  }, [client, refresh])

  // A media 403 can mean that just one album was hidden. Recheck the feed
  // before discarding the credential. Keep this callback stable for photo loads.
  const retry = useCallback(() => {
    if (active.current?.signal.aborted) return
    if (client) void refresh(client)
    else if (restore) void refresh(followClient(tripId, { token: restore }))
  }, [client, refresh, restore, tripId])

  return {
    view,
    busy,
    error,
    setError,
    retry,
    restoring: !view && !!restore,
    close: () => close(client?.token ?? restore),
    open: (password: string, remember: boolean) =>
      refresh(followClient(tripId, password), remember),
  }
}
