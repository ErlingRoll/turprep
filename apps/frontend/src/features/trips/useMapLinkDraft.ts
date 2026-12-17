import { useCallback, useState } from "react"

// The API resolves a supplied link again, and null removes coordinates.
// Omit an unchanged link so editing a note keeps manually adjusted pins.
export function useMapLinkDraft() {
  const [original, setOriginal] = useState("")
  const [googleMapsUrl, setGoogleMapsUrl] = useState("")
  const resetMapLink = useCallback((value = "") => {
    setOriginal(value)
    setGoogleMapsUrl(value)
  }, [])
  const normalized = googleMapsUrl.trim()
  return {
    googleMapsUrl,
    setGoogleMapsUrl,
    resetMapLink,
    mapLinkChanges: normalized === original.trim() ? {} : { googleMapsUrl: normalized || null },
  }
}
