import { z } from "zod"
import { DateOnlySchema } from "./trip.js"

const itemId = z.string().regex(/^[0-9a-f]{32}$/)
const content = z.string().refine((value) => !/[\p{Cs}]/u.test(value) && !value.includes("\u0000"))
const text = z.strictObject({
  title: content.max(512),
  caption: content.max(4096),
})
export const CaptionTransferSchema = z.strictObject({
  type: z.literal("fotofiks:captions-v1"),
  items: z
    .array(text.extend({ fotofiksId: itemId }))
    .min(1)
    .refine((items) => new Set(items.map((item) => item.fotofiksId)).size === items.length),
})
export const StoredCaptionSchema = z.strictObject({
  id: z.uuid(),
  date: DateOnlySchema,
  position: z.number().int().positive(),
  fotofiksId: itemId,
  title: z.string(),
  caption: z.string(),
})
export const CaptionChangeSchema = z.strictObject({
  before: StoredCaptionSchema,
  after: text,
})
export type CaptionTransfer = z.infer<typeof CaptionTransferSchema>
export type StoredCaption = z.infer<typeof StoredCaptionSchema>
export type CaptionChange = z.infer<typeof CaptionChangeSchema>

// Earlier imports can have the same source ID on more than one day.
// Only an unambiguous match within the selected trip may be edited.
export function compareCaptions(transfer: CaptionTransfer, current: StoredCaption[]) {
  const matches = new Map<string, StoredCaption | null>()
  for (const row of current) {
    matches.set(row.fotofiksId, matches.has(row.fotofiksId) ? null : row)
  }
  const changes: CaptionChange[] = []
  let skipped = 0
  for (const { fotofiksId, title, caption } of transfer.items) {
    const before = matches.get(fotofiksId)
    if (!before) skipped++
    else if (before.title !== title || before.caption !== caption) {
      changes.push({ before, after: { title, caption } })
    }
  }
  return { changes, skipped }
}
