import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { PhotoCommentInputSchema } from "@turprep/models"

type IdentityProps = {
  name: string | null
  onChoose: (name: string) => void
}

export function FollowerIdentity({ name, onChoose }: IdentityProps) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState(false)
  const label = name || t("follow.anonymous")
  return (
    <>
      {name !== null && (
        <button
          type="button"
          className="flex min-w-0 items-center gap-2 rounded-xl bg-surface-muted px-3 py-2 text-brand hover:bg-surface-soft-hover"
          aria-label={t("follow.changeName") + ", " + label}
          aria-haspopup="dialog"
          onClick={() => setEditing(true)}
        >
          <span className="max-w-40 truncate text-sm font-semibold">{label}</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-4 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          >
            <path d="M4 16 16 4a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 6l4 4" />
          </svg>
        </button>
      )}
      {(editing || name === null) && (
        <NameDialog
          name={name}
          onCancel={() => setEditing(false)}
          onChoose={(value) => {
            onChoose(value)
            setEditing(false)
          }}
        />
      )}
    </>
  )
}

function NameDialog({ name, onChoose, onCancel }: IdentityProps & { onCancel: () => void }) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(name ?? "")
  const parsed = PhotoCommentInputSchema.shape.username.safeParse(draft)

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby="follower-name-heading"
      className="m-auto w-[min(26rem,92vw)] rounded-3xl border border-border-card bg-surface p-6 text-ink shadow-popover-wide backdrop:bg-ink/45 backdrop:backdrop-blur-sm"
      onCancel={(event) => {
        event.preventDefault()
        if (name !== null) onCancel()
      }}
    >
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (parsed.success) onChoose(parsed.data)
        }}
      >
        <h2 id="follower-name-heading" className="font-['DM_Serif_Display'] text-3xl text-brand">
          {t(name === null ? "follow.chooseName" : "follow.changeName")}
        </h2>
        <label className="grid gap-2">
          <span className="text-sm font-semibold">{t("follow.name")}</span>
          <input
            required
            autoFocus
            autoComplete="nickname"
            maxLength={40}
            className="min-w-0 rounded-xl border border-border bg-input p-3 text-input-ink"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
        </label>
        <p className="text-sm text-muted">{t("follow.remember")}</p>
        <button
          type="submit"
          disabled={!parsed.success}
          className="rounded-xl bg-brand-surface p-3 font-semibold text-on-brand hover:bg-brand-surface-hover disabled:opacity-50"
        >
          {t("common.save")}
        </button>
        <button
          type="button"
          className="rounded-xl bg-surface-muted p-3 font-semibold text-brand hover:bg-surface-soft-hover"
          onClick={() => onChoose("")}
        >
          {t("follow.readOnly")}
        </button>
        {name !== null && (
          <button type="button" className="text-muted" onClick={onCancel}>
            {t("common.cancel")}
          </button>
        )}
      </form>
    </dialog>
  )
}
