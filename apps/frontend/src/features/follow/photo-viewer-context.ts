import { createContext } from "react"

type PhotoViewerState = {
  open: (id: string) => void
  controlsVisible: boolean
  toggleControls: () => void
  close: () => void
  move: (offset: number) => void
  photoNumbers: ReadonlyMap<string, number>
  activeId?: string
  previousId?: string
  nextId?: string
  stage: HTMLDivElement | null
}

export const PhotoViewerContext = createContext<PhotoViewerState | null>(null)

export function photoButtonId(id: string) {
  return "follow-photo-" + id
}
