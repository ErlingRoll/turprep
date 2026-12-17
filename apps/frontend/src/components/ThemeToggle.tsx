import { useTranslation } from "react-i18next"
import { useTheme } from "./useTheme"
import { Icon } from "./Icon"

export function ThemeToggle() {
  const { t } = useTranslation()
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === "dark"
  const label = t(isDark ? "theme.switchToLight" : "theme.switchToDark")
  return (
    <button
      aria-label={label}
      className="grid size-10 place-items-center rounded-xl border border-border bg-surface text-on-surface transition hover:border-brand hover:text-brand"
      onClick={toggleTheme}
      title={label}
      type="button"
    >
      <Icon name={isDark ? "sun" : "moon"} />
    </button>
  )
}
