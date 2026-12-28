import { BookPreferenceSchema, publishedBook, type Book } from "@turprep/models"

const base = import.meta.env.VITE_API_BASE_URL ?? ""

export async function canSaveBook(tripId: string, token: string, signal: AbortSignal) {
  const response = await fetch(base + "/api/trips/" + encodeURIComponent(tripId) + "/follow/book", {
    headers: { Authorization: "Bearer " + token },
    signal,
    cache: "no-store",
  })
  return response.status === 204
}

export async function bookPreference(
  tripId: string,
  token: string,
  signal?: AbortSignal,
  bookFirst?: boolean,
) {
  const response = await fetch(
    base + "/api/trips/" + encodeURIComponent(tripId) + "/follow/book?preference=1",
    {
      method: bookFirst === undefined ? "GET" : "PATCH",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: bookFirst === undefined ? undefined : JSON.stringify({ bookFirst }),
      signal,
      cache: "no-store",
    },
  )
  if (response.status !== 200) throw new Error("Book preference unavailable")
  return BookPreferenceSchema.nullable().parse(await response.json())?.bookFirst
}

export async function saveBook(tripId: string, token: string, layout: Book | null) {
  const response = await fetch(base + "/api/trips/" + encodeURIComponent(tripId) + "/follow/book", {
    method: layout ? "PUT" : "DELETE",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: layout ? JSON.stringify(layout) : undefined,
  })
  if (response.status === 409) return false
  if (response.status !== 204) throw new Error("Layout unavailable")
  return true
}

export async function loadBook(tripId: string, token: string, signal: AbortSignal) {
  const response = await fetch(base + "/api/follow/" + encodeURIComponent(tripId) + "/book", {
    headers: { "X-Trip-Token": token },
    signal,
    cache: "no-store",
  })
  if (!response.ok) return null
  return publishedBook.nullable().parse(await response.json())
}

// Preview in a second same-origin tab without saving the layout or putting
// any book text, trip credentials or image identifiers in a link.
export function sendPreview(tripId: string, book: Book, signal: AbortSignal) {
  const tab = window.open("/follow/" + tripId + "?view=book&preview=1", "_blank")
  if (!tab) return false
  window.addEventListener(
    "message",
    (event) => {
      if (
        event.origin !== location.origin ||
        event.source !== tab ||
        event.data !== "preview-book:" + tripId
      )
        return
      tab.postMessage({ tripId, book }, location.origin)
    },
    { signal },
  )
  return true
}

export function receivePreview(tripId: string, signal: AbortSignal) {
  return new Promise<Book | null>((resolve) => {
    const source = window.opener
    if (!source) return resolve(null)
    const timer = window.setTimeout(() => resolve(null), 5000)
    signal.addEventListener("abort", () => window.clearTimeout(timer))
    window.addEventListener(
      "message",
      (event) => {
        if (
          event.origin !== location.origin ||
          event.source !== source ||
          event.data?.tripId !== tripId
        )
          return
        window.clearTimeout(timer)
        resolve(publishedBook.safeParse(event.data.book).data ?? null)
      },
      { signal },
    )
    source.postMessage("preview-book:" + tripId, location.origin)
  })
}
