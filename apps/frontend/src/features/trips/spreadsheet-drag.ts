import type { DragEvent } from "react"
import type { ItineraryRow, SpreadsheetDropTarget } from "./spreadsheet-types"

export function getItineraryRowKey(row: ItineraryRow) {
  return `${row.type}:${row.item.id}`
}

export function getDraggedItemKey(item: { itemType: ItineraryRow["type"]; itemId: string }) {
  return `${item.itemType}:${item.itemId}`
}

export function isDragBlockedTarget(target: EventTarget | null) {
  return (
    target instanceof Element &&
    Boolean(target.closest("a, button, input, select, textarea, [contenteditable='true']"))
  )
}

export function getNearestSpreadsheetDropTarget(
  table: HTMLTableElement | null,
  dayDate: string,
  clientY: number,
): SpreadsheetDropTarget | null {
  if (!table) {
    return null
  }

  const itemRows = Array.from(
    table.querySelectorAll<HTMLTableRowElement>(
      `tr[data-drop-day="${dayDate}"][data-drop-item-index]`,
    ),
  )

  // Measure just the itinerary cells so the line never implies that a stay
  // is about to be reordered. A day with no items has one insertion point.
  const cells = itemRows.map((row) => row.cells[0].getBoundingClientRect())
  if (!cells.length) {
    const empty = table.querySelector<HTMLTableCellElement>(
      `tr[data-drop-empty-day="${dayDate}"] > td`,
    )
    if (!empty) return null
    const { top, left, width } = empty.getBoundingClientRect()
    return { dayDate, index: 0, lineY: top, left, width }
  }

  const { left, width } = cells[0]
  const lines = [cells[0].top, ...cells.map(({ bottom }) => bottom)]
  const index = lines.reduce(
    (nearest, y, i) => (Math.abs(y - clientY) < Math.abs(lines[nearest] - clientY) ? i : nearest),
    0,
  )
  return { dayDate, index, lineY: lines[index], left, width }
}

export function setSpreadsheetDragData(
  event: DragEvent<HTMLElement>,
  rowKey: string,
  dragLabel: string,
) {
  event.dataTransfer.effectAllowed = "move"
  event.dataTransfer.setData("text/plain", rowKey)

  const dragPreview = document.createElement("div")
  dragPreview.className =
    "pointer-events-none fixed z-50 rounded-lg border border-brand bg-surface px-3 py-2 text-sm font-semibold text-on-surface shadow-lg"
  dragPreview.textContent = dragLabel
  dragPreview.style.left = "-1000px"
  dragPreview.style.top = "-1000px"
  document.body.appendChild(dragPreview)
  event.dataTransfer.setDragImage(dragPreview, 16, 16)
  window.setTimeout(() => dragPreview.remove(), 0)
}
