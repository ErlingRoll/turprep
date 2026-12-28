import { Fragment, useEffect, useLayoutEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import type { Book, FollowMedia, FollowTrip } from "@turprep/models"
import { loadBook, receivePreview } from "./book"
import { MediaFrame } from "./PhotoAlbum"
import { PhotoViewer } from "./PhotoViewer"
import type { FollowClient } from "./api"
import "./book.css"

type ReaderProps = Pick<FollowTrip, "days"> & {
  title: string
  tripId: string
  client: FollowClient
  lazy: boolean
  onDenied: () => void
}

// Daily ZIPs prepend chapter text to the first caption of a spread.
// Keep later caption edits, removing only an exact duplicate prefix.
function withoutHeading(value: string, heading: string, separator: string) {
  if (!heading) return value
  if (value === heading) return ""
  return value.startsWith(heading + separator)
    ? value.slice(heading.length + separator.length)
    : value
}

export function BookReader({ tripId, days, title, ...frame }: ReaderProps) {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const preview = params.get("preview") === "1"
  const [saved, setSaved] = useState<Book | null>()
  const token = frame.client.token
  useLayoutEffect(() => {
    // Some browsers return a promise from scrollTo. React expects only a cleanup function.
    window.scrollTo(0, 0)
  }, [])
  useEffect(() => {
    if (!preview) return
    const request = new AbortController()
    void receivePreview(tripId, request.signal).then((value) => {
      if (!request.signal.aborted) setSaved(value)
      request.abort()
    })
    return () => request.abort()
  }, [tripId, preview])
  useEffect(() => {
    if (preview) return
    const request = new AbortController()
    const read = token ? loadBook(tripId, token, request.signal) : Promise.resolve(null)
    void read
      .catch(() => null)
      .then((value) => {
        if (!request.signal.aborted) setSaved(value)
      })
    return () => request.abort()
  }, [tripId, token, days, preview])

  const published = days
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((day) => day.media)
  const byId = new Map(published.map((item) => [item.id, item]))
  const book = saved?.items.every((item) => byId.has(item.id)) ? saved : null
  const media = book ? book.items.map((item) => byId.get(item.id)!) : published
  const cover = book
    ? media.find((item) => item.id === book.cover)
    : media.find((item) => item.cover)
  const en = i18n.language.startsWith("en")

  function figure(item: FollowMedia, index: number) {
    const entry = book?.items[index]
    const heading = withoutHeading(item.title, entry?.chapter ?? "", " · ")
    const caption = withoutHeading(item.caption, entry?.description ?? "", "\n")
    return (
      <figure key={item.id} className={entry?.style ?? "classic"}>
        <MediaFrame item={item} book {...frame} />
        {(heading || caption) && (
          <figcaption>
            {heading && <h2>{heading}</h2>}
            {caption && <p>{caption}</p>}
          </figcaption>
        )}
      </figure>
    )
  }

  const chapters = new Map<string, number>()
  for (const entry of book?.items ?? []) {
    if (entry.chapter) chapters.set(entry.id, chapters.size + 1)
  }
  return (
    <div className={"fotofiks " + (book?.theme ?? "")}>
      <nav className="flex items-center gap-4 px-4 pt-3 text-sm">
        <button
          type="button"
          className="rounded-full border border-current px-4 py-2 font-semibold"
          onClick={() => setParams({ view: "album" })}
        >
          ← {t("follow.feed")}
        </button>
        {preview && book && <span>{en ? "Private preview" : "Privat forhåndsvisning"}</span>}
        {!preview && saved !== undefined && !book && media.length > 0 && (
          <span>{en ? "Gallery" : "Galleri"}</span>
        )}
      </nav>
      {preview && saved !== undefined && !book ? (
        <p className="p-6" role="alert">
          {en
            ? "Reopen the preview from settings and check that every photo is published."
            : "Åpne forhåndsvisningen fra innstillingene på nytt og sjekk at alle bildene er publisert."}
        </p>
      ) : saved === undefined || !media.length ? (
        <p className="empty" role="status">
          {t(saved === undefined ? "common.loading" : "follow.emptyAlbum")}
        </p>
      ) : (
        <PhotoViewer days={[{ ...days[0], media }]}>
          <header>
            <h1>{book?.title ?? title}</h1>
            {book?.count && <p>{book.count}</p>}
            {book?.introduction && <div className="introduction">{book.introduction}</div>}
            {cover?.kind === "photo" && (
              <div className="album-cover">
                <MediaFrame item={cover} book cover {...frame} />
              </div>
            )}
          </header>
          <main>
            {book?.theme ? (
              book.items.map((entry, index) => {
                if (!entry.span) return null
                return (
                  <Fragment key={entry.id}>
                    {entry.chapter && (
                      <h2 className="chapter">
                        <span>{String(chapters.get(entry.id)).padStart(2, "0")}</span>
                        {entry.chapter}
                      </h2>
                    )}
                    {entry.description && <div className="description">{entry.description}</div>}
                    <div className={"spread spread-" + entry.span + " " + entry.layout}>
                      {media
                        .slice(index, index + entry.span)
                        .map((item, offset) => figure(item, index + offset))}
                    </div>
                  </Fragment>
                )
              })
            ) : (
              <div className="gallery">{media.map(figure)}</div>
            )}
          </main>
        </PhotoViewer>
      )}
    </div>
  )
}
