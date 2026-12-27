import { memo, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { loadGoogleMaps } from "../../lib/google-maps"

export type RouteStop = google.maps.LatLngLiteral & { day: string; name?: string | null }
type TodayStop = RouteStop & { stay: boolean }
type MapProps = { stops: RouteStop[]; useStays: boolean; today?: TodayStop }
type StayLabel = { pin: HTMLElement; stem: HTMLElement }

// A slight bend in the direction of travel keeps return legs and their arrows
// apart, even when the trip starts and ends in the same city.
function stayPath(from: RouteStop, to: RouteStop) {
  const dx = to.lng - from.lng
  const dy = to.lat - from.lat
  if (Math.abs(dx) > 180 || Math.abs(from.lat) > 75 || Math.abs(to.lat) > 75) return [from, to]
  const scale = Math.cos(((from.lat + to.lat) * Math.PI) / 360)
  return Array.from({ length: 17 }, (_, i) => {
    const t = i / 16
    const bend = 0.36 * t * (1 - t)
    return {
      lat: from.lat + t * dy + bend * dx * scale,
      lng: from.lng + t * dx - (bend * dy) / scale,
    }
  })
}

// Separate close arrival labels at overview zoom without moving the actual pins.
function placeLabels(
  points: google.maps.Point[],
  zoom: number,
  labels: StayLabel[],
  todayIndex: number,
) {
  const placed: { x: number; y: number }[] = []
  const offsets = [
    [0, 0],
    [0, -34],
    [0, 34],
    [34, 0],
    [-34, 0],
    [-26, -26],
    [26, -26],
    [-26, 26],
    [26, 26],
  ]
  // Place today first and reserve space for its badge above the number.
  const order = labels.map((_, i) => i)
  if (todayIndex > 0 && todayIndex < order.length) order.unshift(...order.splice(todayIndex, 1))
  order.forEach((index) => {
    const { pin, stem } = labels[index]
    const x = points[index].x * 2 ** zoom
    const y = points[index].y * 2 ** zoom
    const offset = offsets.find(([dx, dy]) =>
      placed.every((p) => Math.hypot(x + dx - p.x, y + dy - p.y) >= 32),
    )
    if (index === todayIndex) placed.push({ x, y: y - 34 })
    pin.hidden = !offset
    stem.hidden = !offset
    if (!offset) return
    const [dx, dy] = offset
    placed.push({ x: x + dx, y: y + dy })
    pin.style.translate = dx + "px " + dy + "px"
    stem.style.width = Math.hypot(dx, dy) + "px"
    stem.style.rotate = Math.atan2(dy, dx) + "rad"
  })
}

function drawRoute(
  map: google.maps.Map,
  container: HTMLElement,
  { stops, useStays, today }: MapProps,
  todayLabel: string,
) {
  const style = getComputedStyle(container)
  const color = style.getPropertyValue("--color-brand-surface").trim()
  const bounds = new google.maps.LatLngBounds()
  const markers: google.maps.marker.AdvancedMarkerElement[] = []
  const labels: StayLabel[] = []
  const info = new google.maps.InfoWindow({ maxWidth: 260 })
  const lines: google.maps.Polyline[] = []
  const arrow: google.maps.Symbol = {
    path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
    fillColor: color,
    fillOpacity: 1,
    strokeColor: "white",
    strokeWeight: 1.5,
    scale: 4,
  }
  // Today's activity may be off the overnight route, or share the previous day's
  // coordinates. Give it its own pin without adding a leg to the route.
  const pins = [...stops]
  let todayIndex = -1
  if (today) {
    todayIndex = stops.findIndex((stop) => stop.day === today.day)
    const first = stops[todayIndex]
    if (!first || first.lat !== today.lat || first.lng !== today.lng) {
      todayIndex = pins.length
      pins.push(today)
    } else {
      pins[todayIndex] = today
    }
  }
  for (const [i, stop] of pins.entries()) {
    bounds.extend(stop)
    const isToday = i === todayIndex
    const onRoute = i < stops.length
    const numbered = isToday || (stop.day !== today?.day && stop.day !== stops[i - 1]?.day)
    if (numbered || i === stops.length - 1) {
      const pin = document.createElement("span")
      const size = !numbered ? "size-4" : useStays && !isToday ? "size-7" : "size-8"
      const colors = isToday
        ? "bg-accent-text text-surface ring-4 ring-accent/30"
        : stop.day === stops.at(-1)?.day
          ? "bg-accent text-on-accent"
          : "bg-brand-surface text-on-brand"
      pin.className =
        "grid place-items-center rounded-full border-2 border-white text-sm font-bold shadow-md " +
        (useStays ? "absolute " : "relative ") +
        size +
        " " +
        colors
      if (numbered) pin.textContent = stop.day
      let content = pin
      if (isToday) {
        const badge = document.createElement("span")
        badge.className =
          "absolute bottom-full mb-1.5 whitespace-nowrap rounded-full bg-accent-text px-2.5 py-1 text-xs font-bold text-surface shadow-md"
        badge.textContent = todayLabel
        pin.append(badge)
      }
      if (useStays) {
        content = document.createElement("span")
        content.className =
          "relative grid size-3 place-items-center rounded-full border-2 border-white bg-brand-surface"
        const stem = document.createElement("span")
        stem.className = "absolute left-1/2 h-0.5 origin-left bg-brand-surface"
        content.append(stem, pin)
        labels.push({ pin, stem })
      }
      const marker = new google.maps.marker.AdvancedMarkerElement({
        map,
        position: stop,
        content,
        title: isToday
          ? [todayLabel, stop.name].filter(Boolean).join(" · ")
          : stop.name || undefined,
        gmpClickable: !!stop.name,
        anchorTop: "-50%",
        collisionBehavior:
          useStays || isToday
            ? google.maps.CollisionBehavior.REQUIRED
            : google.maps.CollisionBehavior.OPTIONAL_AND_HIDES_LOWER_PRIORITY,
        zIndex: isToday ? stops.length + 2 : i === 0 ? stops.length + 1 : i,
      })
      if (stop.name) {
        const name = document.createElement("strong")
        name.textContent = stop.name
        name.className = "text-input-ink"
        marker.addEventListener("gmp-click", () => {
          info.setContent(name)
          info.open({ map, anchor: marker })
        })
      }
      markers.push(marker)
    }
    if (i === 0 || !onRoute) continue
    const path = useStays ? stayPath(stops[i - 1], stop) : [stops[i - 1], stop]
    for (const point of path) bounds.extend(point)
    lines.push(
      new google.maps.Polyline({
        map,
        path,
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
    const points = pins.map((stop) => projection.fromLatLngToPoint(new google.maps.LatLng(stop))!)
    if (labels.length) placeLabels(points, zoom, labels, todayIndex)
    lines.forEach((line, i) => {
      const dx = Math.abs(points[i].x - points[i + 1].x)
      const pixels = Math.hypot(Math.min(dx, 256 - dx), points[i].y - points[i + 1].y) * 2 ** zoom
      line.setOptions({
        icons: pixels >= 54 ? [{ icon: arrow, offset: useStays ? "50%" : "42%" }] : [],
      })
    })
  }
  const listener = map.addListener("zoom_changed", updateArrows)
  const ready = google.maps.event.addListenerOnce(map, "idle", updateArrows)
  const resize = new ResizeObserver(([entry]) => {
    if (!entry.contentRect.width) return
    // Leave space for the zoom buttons and map attribution on small screens.
    map.fitBounds(bounds, {
      left: today ? 40 : 32,
      right: 80,
      top: today ? 60 : labels.length ? 54 : 32,
      bottom: 50,
    })
  })
  resize.observe(container)
  return () => {
    resize.disconnect()
    listener.remove()
    ready.remove()
    info.close()
    markers.forEach((marker) => {
      marker.map = null
    })
    lines.forEach((line) => line.setMap(null))
  }
}

// A feed refresh (e.g. a new comment) should leave the viewer's zoom and pan alone.
export const FollowRouteMap = memo(
  function FollowRouteMap({ stops, useStays, today }: MapProps) {
    const { t } = useTranslation()
    const todayLabel = t("travelMode.today")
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
            isFractionalZoomEnabled: true,
            disableDefaultUI: true,
            zoomControl: true,
            clickableIcons: false,
            gestureHandling: "cooperative",
          })
          map.current.setOptions({ maxZoom: useStays ? 19 : 14 })
          dispose = drawRoute(map.current, element, { stops, useStays, today }, todayLabel)
        } catch {
          if (!cancelled) setFailed(true)
        }
      }
      void openMap()
      return () => {
        cancelled = true
        dispose?.()
      }
    }, [stops, useStays, today, todayLabel])
    if (failed) return <p className="text-muted">{t("tripMap.googleMapsUnavailable")}</p>
    return (
      <figure className="min-w-0 overflow-hidden rounded-3xl border border-border-card bg-surface shadow-card lg:sticky lg:top-20">
        <div
          ref={container}
          className="h-[clamp(16rem,39svh,26rem)] bg-surface-muted lg:h-[clamp(22rem,58svh,40rem)]"
        />
        <figcaption className="px-4 py-3 text-center text-sm text-muted">
          {today && (
            <span className="mb-1 block font-semibold text-accent-text [overflow-wrap:anywhere]">
              {t(today.stay ? "follow.todayStay" : "follow.todayActivity")}
              {today.name && " · " + today.name}
            </span>
          )}
          {t(
            useStays
              ? today && !today.stay
                ? "follow.stayPins"
                : "follow.stayRoute"
              : stops.length > 1
                ? "follow.route"
                : "follow.stop",
          )}
        </figcaption>
      </figure>
    )
  },
  (a, b) => JSON.stringify(a) === JSON.stringify(b),
)
