import { z } from "zod"
import { DateOnlySchema, TimeOnlySchema } from "./trip.js"

export const FollowPasswordSchema = z
  .string()
  .trim()
  .min(1)
  .refine((password) => Array.from(password).length <= 64 && !/\p{Cc}|\p{Cs}/u.test(password))

export const CreateFollowPasswordSchema = z.strictObject({
  password: FollowPasswordSchema.optional(),
})

export const FollowSettingsSchema = z.object({
  multipart: z.boolean().optional(),
  passwords: z.array(z.object({ id: z.uuid(), password: FollowPasswordSchema })),
  days: z.array(
    z.object({
      date: DateOnlySchema,
      published: z.boolean(),
      albumPublished: z.boolean(),
      albumTitle: z.string().nullable(),
      count: z.number().int().nonnegative(),
    }),
  ),
})

export const FollowVisibilitySchema = z
  .object({
    published: z.boolean(),
    albumPublished: z.boolean(),
  })
  .refine((value) => !value.albumPublished || value.published)

export const PhotoCommentInputSchema = z.object({
  username: z.string().trim().min(1).max(40),
  message: z.string().trim().min(1).max(1000),
})
export const PhotoCommentSchema = PhotoCommentInputSchema.extend({
  id: z.uuid(),
  createdAt: z.iso.datetime({ offset: true }),
})
export const FollowMediaSchema = z.object({
  id: z.uuid(),
  kind: z.enum(["photo", "video"]),
  title: z.string(),
  caption: z.string(),
  cover: z.boolean(),
  comments: z.array(PhotoCommentSchema),
})
export const FollowTokenSchema = z.uuid()
const FollowLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
})
export const BookPreferenceSchema = z.strictObject({ bookFirst: z.boolean() })

export const FollowTripSchema = z.object({
  bookFirst: z.boolean().optional(),
  name: z.string(),
  days: z.array(
    z.object({
      date: DateOnlySchema,
      title: z.string().nullable(),
      stayLocation: FollowLocationSchema.extend({ name: z.string().nullable() }).nullish(),
      activities: z.array(
        z.object({
          title: z.string().nullable(),
          startTime: TimeOnlySchema.nullable(),
          endTime: TimeOnlySchema.nullable(),
          allDay: z.boolean(),
          location: FollowLocationSchema.nullish(),
        }),
      ),
      albumTitle: z.string().nullable(),
      media: z.array(FollowMediaSchema),
    }),
  ),
})

export const FollowResponseSchema = FollowTripSchema.extend({
  followToken: FollowTokenSchema.optional(),
})

export type FollowSettings = z.infer<typeof FollowSettingsSchema>
export type FollowVisibility = z.infer<typeof FollowVisibilitySchema>
export type FollowTrip = z.infer<typeof FollowTripSchema>
export type FollowMedia = z.infer<typeof FollowMediaSchema>
export type PhotoCommentInput = z.infer<typeof PhotoCommentInputSchema>

// The bounded ZIP comment lets the browser preview a batch without unpacking any media.
const DayExportSchema = z.strictObject({
  format: z.literal("fotofiks-days-v1"),
  date: DateOnlySchema,
  batch: z.string().regex(/^[a-f0-9]{32}$/),
  ids: z
    .array(z.string().regex(/^[a-f0-9]{32}$/))
    .min(1)
    .max(200),
})

export const zipTailLength = 65535 + 22
export function readDayExport(tail: Uint8Array) {
  const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength)
  for (let i = tail.length - 22; i >= 0; i--) {
    if (
      view.getUint32(i, true) !== 0x06054b50 ||
      i + 22 + view.getUint16(i + 20, true) !== tail.length
    )
      continue
    if (i + 22 === tail.length) return null
    return DayExportSchema.parse(JSON.parse(new TextDecoder().decode(tail.subarray(i + 22))))
  }
  throw new Error("Invalid ZIP")
}

// Day exports are transferred sequentially. A single media file is still limited to 50 MiB.
export const albumPartBytes = 8 * 1024 ** 2
export const maxDailyBytes = 11 * 1024 ** 3
export const AlbumUploadSchema = z.object({
  received: z.number().int().nonnegative(),
  state: z.enum(["receiving", "processing", "complete", "invalid", "conflict", "failed"]),
})
export type AlbumUpload = z.infer<typeof AlbumUploadSchema>

export * from "./book.js"
