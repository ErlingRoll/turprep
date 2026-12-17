export function dayId(date: string) {
  return "follow-day-" + date
}

export function goToDay(date: string, focus = false) {
  const day = document.getElementById(dayId(date))
  if (focus) day?.focus({ preventScroll: true })
  day?.scrollIntoView({ block: "start" })
}
