import { useEffect, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import type { TripDetail } from "../../api"
import { getLocalDate } from "../../lib/trip-dates"
import { MobileDayPager } from "./MobileDayPager"
import { TravelAgenda, TravelEntryDetails } from "./TravelAgenda"
import { TravelDayHeader } from "./TravelDayHeader"
import { getTravelEntries, getTravelTitle, type TravelEntry } from "./travel-agenda"
import { TripMap, type TripMapMarker } from "./TripMap"

type TravelModeProps = {
  accessToken: string
  trip: TripDetail
  showDetails: boolean
}

export function TravelMode({ accessToken, trip, showDetails }: TravelModeProps) {
  const { t } = useTranslation()
  const sectionRef = useRef<HTMLElement>(null)
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [mapFocusRequest, setMapFocusRequest] = useState<TripMapMarker | null>(null)
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null)
  const [mapFocusMarker, setMapFocusMarker] = useState<TripMapMarker | null>(null)
  const [mapLoaded, setMapLoaded] = useState(false)

  // Keep a browsed date across realtime updates. Otherwise use today or the nearest trip day.
  const today = getLocalDate()
  const selectedIndex = trip.days.findIndex((day) => day.date === selectedDate)
  const relevantIndex = trip.days.findIndex((day) => day.date >= today)
  const index =
    selectedIndex >= 0 ? selectedIndex : relevantIndex >= 0 ? relevantIndex : trip.days.length - 1
  const day = trip.days[index]
  const visibility = {
    showPrice: showDetails && trip.itemDetailVisibility.showPrice,
    showWebsite: showDetails && trip.itemDetailVisibility.showWebsite,
  }

  const entries = useMemo(() => (day ? getTravelEntries(trip, day) : []), [trip, day])
  const markers = useMemo<TripMapMarker[]>(
    () =>
      entries.flatMap((entry) => {
        if (entry.latitude === null || entry.longitude === null) return []
        return [
          {
            id: entry.id,
            type: entry.type,
            title: getTravelTitle(entry, t("tripDetails.untitledItem")),
            date: day.date,
            latitude: entry.latitude,
            longitude: entry.longitude,
            googleMapsUrl: entry.googleMapsUrl,
          },
        ]
      }),
    [entries, day, t],
  )
  const showMap = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY && markers.length)

  // Mount only when there are stops, then reuse the same Google map across empty days.
  if (showMap && !mapLoaded) setMapLoaded(true)

  useEffect(() => {
    if (!mapFocusRequest || mapFocusRequest.date !== day?.date) return

    const key = `${mapFocusRequest.type}:${mapFocusRequest.id}`
    let timeout: number | undefined
    const frame = requestAnimationFrame(() => {
      const element = sectionRef.current?.querySelector<HTMLElement>(
        `[data-trip-item-key="${CSS.escape(key)}"]`,
      )
      if (!element) return

      element.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "nearest",
      })
      setHighlightedKey(key)
      timeout = window.setTimeout(() => setHighlightedKey(null), 4800)
    })
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timeout)
    }
  }, [mapFocusRequest, day?.date])

  if (!day) {
    return <p className="py-12 text-center text-muted">{t("travelMode.emptyDay")}</p>
  }

  function selectDate(date: string) {
    setSelectedDate(date)
    setMapFocusRequest(null)
    setHighlightedKey(null)
    setMapFocusMarker(null)
    if (sectionRef.current && sectionRef.current.getBoundingClientRect().top < 0) {
      sectionRef.current.scrollIntoView({ block: "start" })
    }
  }

  function locate(entry: TravelEntry) {
    const marker = markers.find((item) => item.type === entry.type && item.id === entry.id)
    if (marker) setMapFocusMarker(marker)
  }

  function renderMarkerDetails(marker: TripMapMarker) {
    const entry = entries.find((item) => item.type === marker.type && item.id === marker.id)
    return entry ? (
      <TravelEntryDetails entry={entry} date={day.date} visibility={visibility} />
    ) : null
  }

  return (
    <section
      className={`mt-4 scroll-mt-28 pb-28 lg:pb-0 ${showMap ? "" : "mx-auto max-w-3xl"}`}
      ref={sectionRef}
    >
      <TravelDayHeader days={trip.days} today={today} index={index} onSelect={selectDate} />
      <div
        className={
          showMap
            ? "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(22rem,32rem)] lg:items-start lg:gap-6"
            : ""
        }
      >
        <MobileDayPager days={trip.days} onSelectDate={selectDate} selectedDate={day.date}>
          <div className="grid min-w-0 gap-4 [overflow-wrap:anywhere]">
            {(day.notes?.trim() || trip.notes?.trim()) && (
              <dl className="grid gap-3 rounded-2xl border border-border-soft bg-surface-soft p-4 text-sm text-on-surface">
                {day.notes?.trim() && (
                  <div>
                    <dt className="font-semibold text-brand">{t("travelMode.dayNote")}</dt>
                    <dd className="mt-1 whitespace-pre-wrap">{day.notes}</dd>
                  </div>
                )}
                {trip.notes?.trim() && (
                  <div>
                    <dt className="font-semibold text-brand">{t("travelMode.tripNote")}</dt>
                    <dd className="mt-1 whitespace-pre-wrap">{trip.notes}</dd>
                  </div>
                )}
              </dl>
            )}
            <TravelAgenda
              entries={entries}
              date={day.date}
              visibility={visibility}
              highlightedKey={mapFocusRequest?.date === day.date ? highlightedKey : null}
              onLocate={showMap ? locate : undefined}
            />
          </div>
        </MobileDayPager>
        {mapLoaded && (
          <div className={showMap ? "contents" : "hidden"}>
            <TripMap
              accessToken={accessToken}
              viewportKey={day.date}
              focusMarker={mapFocusMarker}
              markers={markers}
              onMarkerClick={(marker) => {
                setHighlightedKey(null)
                setMapFocusRequest({ ...marker })
              }}
              onFocusMarkerHandled={() => setMapFocusMarker(null)}
              renderMarkerDetails={renderMarkerDetails}
            />
          </div>
        )}
      </div>
    </section>
  )
}
