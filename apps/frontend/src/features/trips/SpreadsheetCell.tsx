import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"

export function SpreadsheetCell({
  children,
  className = "",
}: {
  children: ReactNode
  className?: string
}) {
  return <td className={`px-3 py-2 align-top text-sm ${className}`}>{children}</td>
}

// Keep the outer sheet and each draggable row aligned. Only the title column
// stretches, leaving enough room for the action buttons even with details on.
export function SpreadsheetColumns({
  housing = false,
  details,
}: {
  housing?: boolean
  details: boolean
}) {
  return (
    <colgroup>
      {housing && <col className="w-[22%]" />}
      <col className="w-30" />
      <col />
      <col className="w-21" />
      <col className="w-17" />
      {details && <col className="w-32" />}
      <col className="w-48" />
    </colgroup>
  )
}

export function SpreadsheetHeader({
  housing = false,
  details,
}: {
  housing?: boolean
  details: boolean
}) {
  const { t } = useTranslation()
  return (
    <>
      <SpreadsheetColumns housing={housing} details={details} />
      <thead className="text-left text-xs font-semibold uppercase tracking-wide text-muted">
        <tr className="border-b border-border-divider [&>th]:bg-surface-muted [&>th]:px-3 [&>th]:py-3">
          {housing && (
            <th scope="col" className="rounded-tl-2xl">
              {t("spreadsheet.housing")}
            </th>
          )}
          <th scope="col" className="first:rounded-tl-2xl">
            {t("spreadsheet.date")}
          </th>
          <th scope="col">{t("spreadsheet.title")}</th>
          <th scope="col">{t("spreadsheet.start")}</th>
          <th scope="col">{t("spreadsheet.end")}</th>
          {details && <th scope="col">{t("itemDetails.title")}</th>}
          <th scope="col" className="rounded-tr-2xl">
            <span className="sr-only">{t("common.menu")}</span>
          </th>
        </tr>
      </thead>
    </>
  )
}
