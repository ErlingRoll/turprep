import { z } from "zod"
const sizes = { feature: 2, details: 3, panorama: 1, opener: 1 }
function bookSchema(id: z.ZodType<string>) {
  return z
    .strictObject({
      format: z.literal("fotofiks-book-v1"),
      title: z.string(),
      introduction: z.string(),
      count: z.string(),
      theme: z.string().regex(/^(?:book (paper|sand|ink) (sans|serif))?$/),
      cover: id.nullable(),
      items: z
        .array(
          z.strictObject({
            id,
            style: z.enum(["classic", "artsy", "playful"]),
            span: z.number().int().min(0).max(3),
            layout: z.enum(["", "feature", "details", "panorama", "opener"]),
            chapter: z.string(),
            description: z.string(),
          }),
        )
        .nonempty(),
    })
    .refine(({ items, cover, theme }) => {
      const ids = new Set(items.map((item) => item.id))
      if (ids.size !== items.length || (cover !== null && !ids.has(cover))) return false
      let remaining = 0
      for (const item of items) {
        if (theme && !remaining) {
          if (!item.span || (item.layout && sizes[item.layout] !== item.span)) return false
          remaining = item.span - 1
        } else {
          if (item.span || item.layout || item.chapter || item.description) return false
          if (theme) remaining--
        }
      }
      return !remaining
    })
}

export const sourceBook = bookSchema(z.string().regex(/^[0-9a-f]{32}$/))
export const publishedBook = bookSchema(z.uuid())
export type Book = z.infer<typeof sourceBook>
