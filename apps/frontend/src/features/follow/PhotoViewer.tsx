import { useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import type { FollowTrip } from "@turprep/models"
import { PhotoViewerContext, photoButtonId } from "./photo-viewer-context"

type ViewerProps = {
  days: FollowTrip["days"]
  children: ReactNode
}

function returnToPhoto(id: string) {
  const button = document.getElementById(photoButtonId(id))
  if (!button) return
  button.focus({ preventScroll: true })
  const day = button.closest("article")
  const frame = button.getBoundingClientRect()
  const center = frame.top + frame.height / 2 - window.innerHeight / 2
  // Keep the day heading at or above the navigator's tracking line.
  const dayStart = day
    ? day.getBoundingClientRect().top - parseFloat(getComputedStyle(day).scrollMarginTop)
    : center
  window.scrollBy({ top: Math.max(center, dayStart), behavior: "instant" })
}

export function PhotoViewer({ days, children }: ViewerProps) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<string>()
  const [controlsVisible, setControlsVisible] = useState(true)
  const [stage, setStage] = useState<HTMLDivElement | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const returnId = useRef<string | undefined>(undefined)
  const photos = days.flatMap((day) => day.media.filter((item) => item.kind === "photo"))
  const photoNumbers = new Map(photos.map((item, i) => [item.id, i + 1]))
  const index = selected ? (photoNumbers.get(selected) ?? 0) - 1 : -1
  const current = photos[index]
  const isOpen = !!current

  // Listen on the native dialog so keys on the portalled photo reach it too.
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
    event.preventDefault()
    move(event.key === "ArrowLeft" ? -1 : 1)
  })

  useLayoutEffect(() => {
    if (!isOpen) {
      // Measure the feed only once the scrollbar and the original page width are restored.
      if (returnId.current) returnToPhoto(returnId.current)
      returnId.current = undefined
      return
    }
    const element = dialog.current!
    const root = document.documentElement
    const overflow = root.style.overflow
    root.style.overflow = "hidden"
    const onKey = (event: KeyboardEvent) => handleKey(event)
    element.addEventListener("keydown", onKey)
    element.showModal()
    return () => {
      element.removeEventListener("keydown", onKey)
      element.close()
      root.style.overflow = overflow
    }
  }, [isOpen])

  function move(offset: number) {
    const next = index + offset
    if (!photos[next]) return
    // Moving replaces the photo button and may also hide an end arrow.
    if (next === 0 || next === photos.length - 1 || stage?.contains(document.activeElement)) {
      dialog.current?.focus({ preventScroll: true })
    }
    setSelected(photos[next].id)
  }

  function close() {
    returnId.current = current?.id
    setSelected(undefined)
  }

  const arrow =
    "absolute z-10 bottom-[max(0.75rem,env(safe-area-inset-bottom))] grid size-11 place-items-center rounded-full bg-black/50 text-white transition hover:bg-black/75 disabled:hidden sm:top-1/2 sm:bottom-auto sm:size-16 sm:-translate-y-1/2 lg:size-20"

  return (
    <PhotoViewerContext.Provider
      value={{
        open: (id) => {
          setControlsVisible(true)
          setSelected(id)
        },
        controlsVisible,
        toggleControls: () => {
          if (!stage?.contains(document.activeElement))
            dialog.current?.focus({ preventScroll: true })
          setControlsVisible((visible) => !visible)
        },
        close,
        move,
        photoNumbers,
        activeId: current?.id,
        previousId: photos[index - 1]?.id,
        nextId: current ? photos[index + 1]?.id : undefined,
        stage,
      }}
    >
      {children}
      {current && (
        <dialog
          ref={dialog}
          aria-label={t("follow.viewer")}
          className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-black p-0 text-white open:flex open:flex-col backdrop:bg-black"
          onCancel={(event) => {
            event.preventDefault()
            close()
          }}
        >
          <div ref={setStage} className="relative min-h-0 flex-1" />
          <div hidden={!controlsVisible}>
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))]">
              <span
                aria-live="polite"
                aria-atomic="true"
                className="rounded-full bg-black/60 px-3 py-1.5 text-sm font-semibold tabular-nums"
              >
                {index + 1} / {photos.length}
                <span className="sr-only"> {current.title}</span>
              </span>
              <button
                type="button"
                aria-label={t("common.close")}
                onClick={close}
                className="pointer-events-auto grid size-11 place-items-center rounded-full bg-black/60 hover:bg-black/80 sm:size-12"
              >
                <svg
                  aria-hidden="true"
                  className="size-7"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            {[-1, 1].map((offset) => (
              <button
                type="button"
                key={offset}
                aria-label={t(offset === -1 ? "follow.previousPhoto" : "follow.nextPhoto")}
                disabled={!photos[index + offset]}
                onClick={() => move(offset)}
                className={arrow + (offset === -1 ? " left-2 sm:left-6" : " right-2 sm:right-6")}
              >
                <svg
                  aria-hidden="true"
                  className="size-7 sm:size-10 lg:size-14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={offset === -1 ? "m15 4-8 8 8 8" : "m9 4 8 8-8 8"} />
                </svg>
              </button>
            ))}
          </div>
          {controlsVisible && current.title && (
            <p className="shrink-0 px-16 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-sm font-semibold sm:py-2 sm:pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:text-base">
              <span className="line-clamp-2 [overflow-wrap:anywhere]">{current.title}</span>
            </p>
          )}
        </dialog>
      )}
    </PhotoViewerContext.Provider>
  )
}
