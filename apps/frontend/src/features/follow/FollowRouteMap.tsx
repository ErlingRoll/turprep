import { memo, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { loadGoogleMaps } from "../../lib/google-maps"

export type RouteStop = google.maps.LatLngLiteral & { day: string }

function drawRoute(map: google.maps.Map, stops: RouteStop[], container: HTMLElement) {
  const style = getComputedStyle(container)
  const color = style.getPropertyValue("--color-brand-surface").trim()
  const bounds = new google.maps.LatLngBounds()
  const markers: google.maps.marker.AdvancedMarkerElement[] = []
  const lines: google.maps.Polyline[] = []
  const arrow: google.maps.Symbol = {
    path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
    fillColor: color,
    fillOpacity: 1,
    strokeColor: "white",
    strokeWeight: 1.5,
    scale: 4,
  }
  for (const [i, stop] of stops.entries()) {
    bounds.extend(stop)
    // Use one numbered pin per day, even when the route visits several places.
    const numbered = stop.day !== stops[i - 1]?.day
    if (numbered || i === stops.length - 1) {
      const pin = document.createElement("span")
      pin.className =
        "grid place-items-center rounded-full border-2 border-white text-sm font-bold text-on-brand shadow-md " +
        (numbered ? "size-8 " : "size-4 ") +
        (stop.day === stops.at(-1)?.day ? "bg-accent" : "bg-brand-surface")
      if (numbered) pin.textContent = stop.day
      markers.push(
        new google.maps.marker.AdvancedMarkerElement({
          map,
          position: stop,
          content: pin,
          anchorTop: "-50%",
          collisionBehavior: google.maps.CollisionBehavior.OPTIONAL_AND_HIDES_LOWER_PRIORITY,
          zIndex: i === 0 ? stops.length + 1 : i,
        }),
      )
    }
    if (i === 0) continue
    lines.push(
      new google.maps.Polyline({
        map,
        path: [stops[i - 1], stop],
        clickable: false,
        strokeColor: color,
        strokeWeight: 4,
      }),
    )
  }

  // Keep short legs uncluttered and separate arrows on out-and-back journeys.
  function updateArrows() {
    const projection = map.getProjection()
    const zoom = map.getZoom()
    if (!projection || zoom === undefined) return
    const points = stops.map((stop) => projection.fromLatLngToPoint(new google.maps.LatLng(stop))!)
    lines.forEach((line, i) => {
      const dx = Math.abs(points[i].x - points[i + 1].x)
      const pixels = Math.hypot(Math.min(dx, 256 - dx), points[i].y - points[i + 1].y) * 2 ** zoom
      line.setOptions({ icons: pixels >= 54 ? [{ icon: arrow, offset: "42%" }] : [] })
    })
  }
  const listener = map.addListener("zoom_changed", updateArrows)
  const ready = google.maps.event.addListenerOnce(map, "idle", updateArrows)
  const resize = new ResizeObserver(([entry]) => {
    if (!entry.contentRect.width) return
    // Leave space for the zoom buttons and map attribution on small screens.
    map.fitBounds(bounds, { left: 32, right: 80, top: 32, bottom: 50 })
  })
  resize.observe(container)
  return () => {
    resize.disconnect()
    listener.remove()
    ready.remove()
    markers.forEach((marker) => {
      marker.map = null
    })
    lines.forEach((line) => line.setMap(null))
  }
}

// A feed refresh (e.g. a new comment) should leave the viewer's zoom and pan alone.
export const FollowRouteMap = memo(
  function FollowRouteMap({ stops }: { stops: RouteStop[] }) {
    const { t } = useTranslation()
    const container = useRef<HTMLDivElement>(null)
    const map = useRef<google.maps.Map | null>(null)
    const [failed, setFailed] = useState(false)
    useEffect(() => {
      const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY
      let cancelled = false
      let dispose: (() => void) | undefined
      async function openMap() {
        try {
          if (!key) throw new Error("Missing map key")
          await loadGoogleMaps(key)
          const element = container.current
          if (cancelled || !element) return
          map.current ??= new google.maps.Map(element, {
            mapId: import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID",
            center: stops[0],
            zoom: 10,
            maxZoom: 14,
            isFractionalZoomEnabled: true,
            disableDefaultUI: true,
            zoomControl: true,
            clickableIcons: false,
            gestureHandling: "cooperative",
          })
          dispose = drawRoute(map.current, stops, element)
        } catch {
          if (!cancelled) setFailed(true)
        }
      }
      void openMap()
      return () => {
        cancelled = true
        dispose?.()
      }
    }, [stops])
    if (failed) return <p className="text-muted">{t("tripMap.googleMapsUnavailable")}</p>
    return (
      <figure className="min-w-0 overflow-hidden rounded-3xl border border-border-card bg-surface shadow-card lg:sticky lg:top-20">
        <div
          ref={container}
          className="h-[clamp(16rem,39svh,26rem)] bg-surface-muted lg:h-[clamp(22rem,58svh,40rem)]"
        />
        <figcaption className="px-4 py-3 text-center text-sm text-muted">
          {t(stops.length > 1 ? "follow.route" : "follow.stop")}
        </figcaption>
      </figure>
    )
  },
  (a, b) => JSON.stringify(a.stops) === JSON.stringify(b.stops),
)
