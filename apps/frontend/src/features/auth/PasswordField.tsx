import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Icon } from "../../components/Icon"

type PasswordFieldProps = {
  value: string
  onChange: (value: string) => void
  isNew: boolean
  confirm?: boolean
}

export function PasswordField({ value, onChange, isNew, confirm }: PasswordFieldProps) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)
  const id = confirm ? "auth-confirm-password" : "auth-password"
  return (
    <div>
      <label className="mb-1.5 block text-sm font-semibold" htmlFor={id}>
        {t(confirm ? "auth.confirmPassword" : "auth.password")}
      </label>
      <div className="relative">
        <input
          autoComplete={isNew ? "new-password" : "current-password"}
          className="h-12 w-full rounded-xl border border-border bg-surface pl-4 pr-12 transition placeholder:text-muted hover:border-brand focus:border-brand"
          id={id}
          onChange={(event) => onChange(event.target.value)}
          placeholder={t("auth.passwordPlaceholder")}
          required
          type={visible ? "text" : "password"}
          value={value}
        />
        <button
          type="button"
          className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-xl text-muted hover:text-brand"
          aria-label={t(visible ? "auth.hidePassword" : "auth.showPassword")}
          aria-controls={id}
          onClick={() => setVisible(!visible)}
        >
          <Icon name={visible ? "hide" : "view"} />
        </button>
      </div>
    </div>
  )
}
