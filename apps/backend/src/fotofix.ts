import { readDayExport, zipTailLength } from "@turprep/models"
import { buffer } from "node:stream/consumers"
import { crc32 } from "node:zlib"
import { parse, type DefaultTreeAdapterMap } from "parse5"
import { fromBufferPromise } from "yauzl"

type Node = DefaultTreeAdapterMap["node"]
type Element = DefaultTreeAdapterMap["element"]
const mediaPath = /^media\/\d{3,}\.(jpg|png|mp4)$/
const posterPath = /^media\/\d{3,}-poster\.jpg$/
export const maxAlbumBytes = 128 * 1024 * 1024

function elements(root: Node, tag: string) {
  const found: Element[] = []
  const stack = [root]
  while (stack.length) {
    const node = stack.pop()!
    if ("tagName" in node && node.tagName === tag) found.push(node)
    if ("childNodes" in node) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i])
    }
  }
  return found
}

function text(root: Node, tag: string) {
  return (
    elements(root, tag)[0]
      ?.childNodes.map((node) => (node.nodeName === "#text" && "value" in node ? node.value : ""))
      .join("")
      .trim() ?? ""
  )
}

function src(element?: Element) {
  return element?.attrs.find((attr) => attr.name === "src")?.value
}

function mediaType(path: string, bytes: Buffer) {
  if (path.endsWith(".jpg") && bytes.subarray(0, 3).toString("hex") === "ffd8ff")
    return "image/jpeg"
  if (path.endsWith(".png") && bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a")
    return "image/png"
  if (path.endsWith(".mp4") && bytes.toString("ascii", 4, 8) === "ftyp") return "video/mp4"
  throw new Error("Unknown media format")
}

// Fotofix writes ZIP_STORED files. Read only its fixed paths, never extract files or run the viewer.
export async function readFotofixAlbum(archive: Buffer) {
  if (archive.length > maxAlbumBytes) throw new Error("Album too large")
  const zip = await fromBufferPromise(archive, { strictFileNames: true })
  const files = new Map<string, Buffer>()
  let total = 0
  try {
    if (zip.entryCount > 401) throw new Error("Too many entries")
    for await (const entry of zip.eachEntry()) {
      const path = entry.fileName
      total += entry.uncompressedSize
      if (
        entry.compressionMethod !== 0 ||
        entry.isEncrypted() ||
        files.has(path) ||
        (path !== "index.html" && !mediaPath.test(path) && !posterPath.test(path)) ||
        total > maxAlbumBytes ||
        entry.uncompressedSize > (path === "index.html" ? 1024 * 1024 : 50 * 1024 * 1024)
      ) {
        throw new Error("Invalid Fotofix entry")
      }
      const bytes = await buffer(await zip.openReadStreamPromise(entry))
      if (crc32(bytes) !== entry.crc32) throw new Error("Corrupt entry")
      files.set(path, bytes)
    }
  } finally {
    zip.close()
  }

  const html = files.get("index.html")
  if (!html) throw new Error("Missing index")
  const document = parse(html.toString("utf8"))
  const header = elements(document, "header")[0]
  const cover = header && src(elements(header, "img")[0])
  const figures = elements(document, "figure")
  if (!figures.length || figures.length > 200) throw new Error("Invalid album length")
  const ids = new Set<string>()
  const items = figures.map((figure) => {
    const fotofiksId = figure.attrs.find((attr) => attr.name === "data-fotofiks-id")?.value ?? null
    if (fotofiksId !== null) {
      if (!/^[a-f0-9]{32}$/.test(fotofiksId) || ids.has(fotofiksId))
        throw new Error("Invalid Fotofiks ID")
      ids.add(fotofiksId)
    }
    const path = src(elements(figure, "img")[0] ?? elements(figure, "video")[0])
    if (!path || !mediaPath.test(path)) throw new Error("Invalid media reference")
    const bytes = files.get(path)
    if (!bytes) throw new Error("Missing or repeated file")
    files.delete(path)
    return {
      fotofiksId,
      bytes,
      extension: path.slice(-3),
      contentType: mediaType(path, bytes),
      title: text(figure, "h2"),
      caption: text(figure, "p"),
      cover: path === cover,
    }
  })
  const day = header?.attrs.find((attr) => attr.name === "data-trip-date")?.value
  const manifest = readDayExport(archive.subarray(-zipTailLength))
  if (
    day !== manifest?.date ||
    (manifest &&
      (manifest.ids.length !== items.length ||
        items.some((item, i) => item.fotofiksId !== manifest.ids[i])))
  )
    throw new Error("Mismatched trip day or photos")
  return { title: text(document, "h1") || "Fotofix", items, day }
}
