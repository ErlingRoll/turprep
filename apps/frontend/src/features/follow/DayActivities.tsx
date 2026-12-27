import { useTranslation } from "react-i18next"
import type { FollowTrip } from "@turprep/models"
import { getDateLocale } from "../../i18n"

export function DayActivities({ day }: { day: FollowTrip["days"][number] }) {
  const { t, i18n } = useTranslation()
  const timeFormat = new Intl.DateTimeFormat(getDateLocale(i18n.language), {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  })
  const clock = (value: string) => timeFormat.format(new Date("2000-01-01T" + value + ":00Z"))

  return (
    <ul className="mt-3 grid gap-2">
      {day.activities.map((a, i) => (
        <li key={i} className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="min-w-24 text-sm font-medium tabular-nums text-muted">
            {a.allDay
              ? t("follow.allDay")
              : [a.startTime, a.endTime]
                  .filter((v): v is string => !!v)
                  .map(clock)
                  .join(" – ")}
          </span>
          <span className="font-semibold [overflow-wrap:anywhere]">
            {a.title || t("tripDetails.untitledItem")}
          </span>
        </li>
      ))}
    </ul>
  )
}
