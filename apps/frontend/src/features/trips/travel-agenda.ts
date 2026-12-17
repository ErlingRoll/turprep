import type { HousingStay, TripDay, TripDetail } from "@turprep/models"
import { getDayItemTitle, sortDayItems, type DayItem } from "../../lib/activity-format"

export type TravelEntry =
  (DayItem & { type: "activity" | "meal" }) | (HousingStay & { type: "housing" })

export function getTravelEntries(trip: TripDetail, day: TripDay): TravelEntry[] {
  const stays = trip.housingStays
    .filter(
      (stay) =>
        !stay.isBackup &&
        stay.checkIn !== null &&
        stay.checkOut !== null &&
        stay.checkIn <= day.date &&
        day.date <= stay.checkOut,
    )
    .map((stay) => ({ ...stay, type: "housing" as const }))

  const agenda = sortDayItems([
    ...day.activities
      .filter((item) => !item.isBackup)
      .map((item) => ({ ...item, type: "activity" as const })),
    ...trip.meals
      .filter((item) => !item.isBackup && item.tripDate === day.date)
      .map((item) => ({ ...item, type: "meal" as const })),
  ])

  // A transfer day starts with departure and ends at the next accommodation.
  return [
    ...stays.filter((stay) => stay.checkOut === day.date),
    ...agenda,
    ...stays.filter((stay) => stay.checkOut !== day.date),
  ]
}

export function getTravelTitle(entry: TravelEntry, fallback: string) {
  return entry.type === "housing" ? entry.name : getDayItemTitle(entry, fallback)
}
