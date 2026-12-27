import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { tripCaptions } from "./api"
import { canSaveBook, saveBook, sendPreview } from "./book"
import { publishedBook, sourceBook, type Book } from "@turprep/models"

export function BookSettings({ tripId, accessToken }: { tripId: string; accessToken: string }) {
  const { i18n } = useTranslation()
  const en = i18n.language.startsWith("en")
  const [pending, setPending] = useState<Book | null>()
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)

  const [preview, setPreview] = useState<Book>()
  const [available, setAvailable] = useState<boolean>()
  useEffect(() => {
    const request = new AbortController()
    void canSaveBook(tripId, accessToken, request.signal)
      .catch(() => false)
      .then((ok) => {
        if (!request.signal.aborted) setAvailable(ok)
      })
    return () => request.abort()
  }, [tripId, accessToken])
  const transfer = useRef<AbortController | null>(null)
  useEffect(() => () => transfer.current?.abort(), [])

  function showPreview(book: Book) {
    transfer.current?.abort()
    transfer.current = new AbortController()
    if (!sendPreview(tripId, book, transfer.current.signal)) {
      setMessage(
        en ? "Allow a new tab for the preview." : "Tillat en ny fane for forhåndsvisningen.",
      )
    }
  }

  async function pick(file: File) {
    setMessage("")
    setBusy(true)
    try {
      const source = sourceBook.parse(JSON.parse(await file.text()))
      transfer.current?.abort()
      transfer.current = new AbortController()
      const rows = await tripCaptions(tripId, accessToken, transfer.current.signal)
      const ids = new Map<string, string | null>()
      for (const row of rows) ids.set(row.fotofiksId, ids.has(row.fotofiksId) ? null : row.id)
      const resolved = publishedBook.safeParse({
        ...source,
        cover: source.cover ? ids.get(source.cover) : null,
        items: source.items.map((item) => ({ ...item, id: ids.get(item.id) })),
      })
      if (!resolved.success) {
        setMessage(
          en
            ? "Some photos are missing or duplicated in this trip."
            : "Noen bilder mangler eller er duplisert på denne reisen.",
        )
        return
      }
      setPreview(resolved.data)
      setPending(source)
    } catch {
      setPending(undefined)
      setMessage(
        en
          ? "Check the layout file and your connection to Turprep."
          : "Sjekk oppsettfilen og tilkoblingen til Turprep.",
      )
    } finally {
      setBusy(false)
    }
  }

  async function confirm(layout: Book | null) {
    setBusy(true)
    try {
      if ((await saveBook(tripId, accessToken, layout)) === false) {
        setMessage(
          en
            ? "Some photos are missing or duplicated in this trip."
            : "Noen bilder mangler eller er duplisert på denne reisen.",
        )
        return
      }
      setPending(undefined)
      setMessage(
        layout
          ? en
            ? "Layout saved."
            : "Oppsett lagret."
          : en
            ? "Layout removed. Photos are unchanged."
            : "Oppsett fjernet. Bildene er uendret.",
      )
    } catch {
      setMessage(
        en ? "Could not save the layout. Try again." : "Kunne ikke lagre oppsettet. Prøv igjen.",
      )
    } finally {
      setBusy(false)
    }
  }

  const button =
    "rounded-xl border border-border px-4 py-2 font-semibold text-brand hover:bg-surface-muted"
  return (
    <section className="grid gap-3 rounded-2xl border border-border-card bg-surface p-5 text-sm text-ink">
      <h2 className="text-xl font-semibold">{en ? "Photo book" : "Fotobok"}</h2>
      <p>
        {en
          ? "Use Save Turprep layout in Fotofiks. Followers see the cover, introduction and original spreads without comments when all included photos are published."
          : "Bruk «Save Turprep layout» i Fotofiks. Følgere ser forsiden, innledningen og de originale oppslagene uten kommentarer når alle bildene i boka er publisert."}
      </p>
      {available === false && (
        <p role="status">
          {en
            ? "Private preview is available. Saving for followers is currently unavailable."
            : "Du kan forhåndsvise boka privat. Lagring for følgere er ikke tilgjengelig nå."}
        </p>
      )}
      {pending === undefined ? (
        <div className="flex flex-wrap items-center gap-3">
          <label className={button + " cursor-pointer focus-within:ring"}>
            {en ? "Choose layout" : "Velg oppsett"}
            <input
              type="file"
              className="sr-only"
              accept=".json,application/json"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ""
                if (file) void pick(file)
              }}
            />
          </label>
          {available && (
            <button
              type="button"
              className="text-muted underline"
              disabled={busy}
              onClick={() => {
                setMessage("")
                setPending(null)
              }}
            >
              {en ? "Remove layout" : "Fjern oppsett"}
            </button>
          )}
        </div>
      ) : (
        <>
          <p className="break-words">
            {pending
              ? pending.title + " · " + pending.items.length + (en ? " items" : " elementer")
              : en
                ? "Remove only the layout? Photos and comments stay."
                : "Fjerne bare oppsettet? Bilder og kommentarer beholdes."}
          </p>
          {pending?.introduction && (
            <p className="whitespace-pre-wrap break-words">{pending.introduction}</p>
          )}
          <div className="flex flex-wrap gap-3">
            {pending && preview && (
              <button
                type="button"
                className={button}
                disabled={busy}
                onClick={() => showPreview(preview)}
              >
                {en ? "Private preview" : "Privat forhåndsvisning"} ↗
              </button>
            )}
            {available && (
              <button
                type="button"
                className={button}
                disabled={busy}
                onClick={() => void confirm(pending)}
              >
                {pending
                  ? en
                    ? "Save layout for followers"
                    : "Lagre oppsett for følgere"
                  : en
                    ? "Remove"
                    : "Fjern"}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPending(undefined)
                setMessage("")
              }}
            >
              {en ? "Cancel" : "Avbryt"}
            </button>
          </div>
        </>
      )}
      {message && <p role="status">{message}</p>}
      <a
        className="font-semibold text-brand underline"
        href={"/follow/" + tripId + "?view=book"}
        target="_blank"
        rel="noreferrer"
      >
        {en ? "Open follower view" : "Åpne fotoboka som følger"} ↗
      </a>
    </section>
  )
}
