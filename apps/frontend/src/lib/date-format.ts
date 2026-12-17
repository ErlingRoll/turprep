import type { Trip } from "@turprep/models"
import i18n, { getDateLocale } from "../i18n"

export function formatDate(date: string) {
  return new Intl.DateTimeFormat(getDateLocale(i18n.language), {
    dateStyle: "medium",
  }).format(new Date(`${date}T12:00:00`))
}

export function formatDateRange(trip: Pick<Trip, "startDate" | "endDate">) {
  return new Intl.DateTimeFormat(getDateLocale(i18n.language), { dateStyle: "medium" }).formatRange(
    new Date(trip.startDate + "T12:00:00"),
    new Date(trip.endDate + "T12:00:00"),
  )
}
