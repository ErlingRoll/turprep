import { useState } from "react"
import { useTranslation } from "react-i18next"
import {
  getSupabaseClient,
  getStoredPersistencePreference,
  setSessionPersistencePreference,
} from "../../lib/supabase"
import { getErrorMessage } from "../../lib/errors"
import { BuildInfoFooter } from "../../components/BuildInfoFooter"
import { LanguageSwitcher } from "../../components/LanguageSwitcher"
import { PasswordField } from "./PasswordField"
import { Icon } from "../../components/Icon"
import { ThemeToggle } from "../../components/ThemeToggle"
import { TurprepLogo } from "../../components/TurprepLogo"
import { PRODUCT_NAME } from "../../lib/brand"

function getAuthRedirectUrl() {
  const configuredAppUrl = import.meta.env.VITE_APP_URL?.trim()
  const appOrigin = configuredAppUrl || window.location.origin

  return new URL(
    `${window.location.pathname}${window.location.search}`,
    appOrigin.endsWith("/") ? appOrigin : `${appOrigin}/`,
  ).toString()
}

export function LoginScreen() {
  const { t } = useTranslation()
  const [rememberSession, setRememberSession] = useState(getStoredPersistencePreference)
  const [authMode, setAuthMode] = useState<"signIn" | "signUp">("signIn")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [loadingAction, setLoadingAction] = useState<"google" | "password" | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const isLoading = loadingAction !== null

  async function signInWithGoogle() {
    setLoadingAction("google")
    setError(null)
    setNotice(null)
    setSessionPersistencePreference(rememberSession)

    try {
      const client = getSupabaseClient(rememberSession)
      const { error: signInError } = await client.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: getAuthRedirectUrl(),
        },
      })

      if (signInError) {
        throw signInError
      }
    } catch (reason: unknown) {
      setError(getErrorMessage(reason))
      setLoadingAction(null)
    }
  }

  async function submitPasswordAuth() {
    setLoadingAction("password")
    setError(null)
    setNotice(null)

    const normalizedEmail = email.trim()
    if (authMode === "signUp" && password !== confirmPassword) {
      setError(t("auth.passwordsDoNotMatch"))
      setLoadingAction(null)
      return
    }

    setSessionPersistencePreference(rememberSession)

    try {
      const client = getSupabaseClient(rememberSession)
      if (authMode === "signIn") {
        const { error: signInError } = await client.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        })

        if (signInError) {
          throw signInError
        }
      } else {
        const { data, error: signUpError } = await client.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            emailRedirectTo: getAuthRedirectUrl(),
          },
        })

        if (signUpError) {
          throw signUpError
        }

        if (!data.session) {
          setNotice(t("auth.checkEmail"))
        }
      }
    } catch (reason: unknown) {
      setError(getErrorMessage(reason))
    } finally {
      setLoadingAction(null)
    }
  }

  const creating = authMode === "signUp"
  return (
    <main className="mx-auto grid min-h-dvh max-w-[120rem] bg-page text-ink lg:grid-cols-2">
      <div className="relative m-4 hidden overflow-hidden rounded-3xl lg:block">
        <img
          alt=""
          src="/fjord.svg"
          className="absolute inset-0 size-full object-cover object-[center_20%]"
        />
        <div className="relative px-[8%] pt-[6%] text-poster">
          <div className="flex items-center gap-2.5 text-2xl font-bold tracking-tight">
            <TurprepLogo className="size-11" />
            {PRODUCT_NAME}
          </div>
          <p className="mt-[6%] font-display text-[clamp(3rem,min(5vw,8dvh),6rem)] leading-[1.04] tracking-tight">
            {t("auth.heading")}
            <br />
            <em>{t("auth.tagline")}</em>
          </p>
        </div>
      </div>
      <div className="flex min-w-0 flex-col px-5 sm:px-10">
        <header className="mx-auto flex w-full max-w-md items-center justify-between py-4 lg:max-w-none lg:justify-end lg:pt-6">
          <div className="flex items-center gap-2 text-xl font-bold tracking-tight text-brand lg:hidden">
            <TurprepLogo />
            {PRODUCT_NAME}
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LanguageSwitcher />
          </div>
        </header>
        <section className="mx-auto my-auto w-full max-w-md py-4 lg:max-w-[25rem]">
          <div className="mb-6 h-32 overflow-hidden rounded-2xl lg:hidden">
            <img className="size-full object-cover object-[center_72%]" alt="" src="/fjord.svg" />
          </div>
          <h1 className="font-display text-4xl tracking-tight text-brand sm:text-[2.65rem]">
            {t(creating ? "auth.createAccount" : "auth.signIn")}
          </h1>
          <p className="mt-2 text-muted">{t("auth.description")}</p>
          <button
            className="mt-6 flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-border bg-surface text-sm font-semibold transition hover:border-brand hover:bg-surface-soft disabled:opacity-60"
            disabled={isLoading}
            onClick={() => void signInWithGoogle()}
            type="button"
          >
            <svg aria-hidden="true" className="size-5" viewBox="0 0 24 24">
              <path
                fill="#4285f4"
                d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.8c2.3-2.1 3.6-5.2 3.6-8.9"
              />
              <path
                fill="#34a853"
                d="M12 24c3.2 0 5.9-1 7.9-2.8l-3.8-3a7.2 7.2 0 0 1-11-3.9H1.2v3A12 12 0 0 0 12 24"
              />
              <path fill="#fbbc05" d="M5.1 14.3a7.2 7.2 0 0 1 0-4.6v-3H1.2a12 12 0 0 0 0 10.6z" />
              <path
                fill="#ea4335"
                d="M12 4.7c1.8 0 3.4.6 4.7 1.8l3.5-3.4A11.8 11.8 0 0 0 12 0 12 12 0 0 0 1.2 6.7l3.9 3a7.2 7.2 0 0 1 6.9-5"
              />
            </svg>
            {loadingAction === "google" ? t("auth.openingGoogle") : t("auth.continueWithGoogle")}
          </button>
          <div className="my-5 flex items-center gap-4 text-sm text-muted">
            <span className="h-px flex-1 bg-border" />
            {t("auth.or")}
            <span className="h-px flex-1 bg-border" />
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (!isLoading) void submitPasswordAuth()
            }}
          >
            <fieldset disabled={isLoading} className="grid min-w-0 gap-4">
              <div>
                <label className="mb-1.5 block text-sm font-semibold" htmlFor="auth-email">
                  {t("auth.email")}
                </label>
                <input
                  autoComplete="username"
                  className="h-12 w-full rounded-xl border border-border bg-surface px-4 transition placeholder:text-muted hover:border-brand focus:border-brand"
                  id="auth-email"
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={t("auth.emailPlaceholder")}
                  required
                  type="email"
                  value={email}
                />
              </div>
              <PasswordField
                key={authMode}
                isNew={creating}
                onChange={setPassword}
                value={password}
              />
              {creating && (
                <PasswordField
                  isNew
                  confirm
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                />
              )}
              <label className="flex w-fit cursor-pointer items-center gap-2.5 py-1 text-sm">
                <input
                  checked={rememberSession}
                  className="size-4 accent-brand"
                  onChange={(event) => setRememberSession(event.target.checked)}
                  type="checkbox"
                />
                {t("auth.rememberMe")}
              </label>
              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-danger-border bg-error-surface p-3 text-sm text-error"
                >
                  {error}
                </p>
              )}
              {notice && (
                <p
                  role="status"
                  className="rounded-xl border border-border-soft bg-surface-soft p-3 text-sm text-success-body"
                >
                  {notice}
                </p>
              )}
              <button
                className="flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-brand-surface px-5 font-semibold text-on-brand transition hover:bg-brand-surface-hover disabled:opacity-60"
                type="submit"
              >
                {loadingAction === "password"
                  ? t(creating ? "auth.creatingAccount" : "auth.signingIn")
                  : t(creating ? "auth.createAccount" : "auth.signInWithEmail")}
                <Icon name="arrow" className="size-4" />
              </button>
            </fieldset>
          </form>
          <p className="mt-5 text-center text-sm text-muted">
            {t(creating ? "auth.signInPrompt" : "auth.createAccountPrompt")}{" "}
            <button
              className="font-bold text-brand underline-offset-4 hover:underline"
              disabled={isLoading}
              onClick={() => {
                setAuthMode(creating ? "signIn" : "signUp")
                setPassword("")
                setConfirmPassword("")
                setError(null)
                setNotice(null)
              }}
              type="button"
            >
              {t(creating ? "auth.signIn" : "auth.createAccount")}
            </button>
          </p>
        </section>
        <BuildInfoFooter />
      </div>
    </main>
  )
}
