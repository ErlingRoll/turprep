# Turprep

Travel planning app built as a small npm workspace. The API is kept in its own Express application so it can be deployed independently later, while the Vite development server proxies API requests locally.

The production application is branded as **Turprep** and is intended to run at
`https://turprep.com`.

## Stack

- `apps/frontend`: Vite, React, TypeScript, and Tailwind CSS
- `apps/backend`: Express, TypeScript, Supabase API access, and backend tests
- `packages/models`: Shared Zod schemas and TypeScript model types
- `supabase/migrations`: Supabase database schema and row-level security policies
- Local API: `http://localhost:3001`
- Local frontend: `http://localhost:3000`

## Getting started

Use Node.js 22.12 or newer to run the workspace.

```bash
npm install
npm run dev
```

Before starting the app, configure the frontend and backend environment files.
The frontend requires Supabase browser configuration, and the backend uses the
same project URL and publishable key to make requests in the authenticated
user's context.

```bash
copy apps\frontend\.env.example apps\frontend\.env.local
copy apps\backend\.env.example apps\backend\.env
```

Fill in the Supabase values, then open `http://localhost:3000`. The first
vertical slice supports Google and email/password login, private trip creation,
authenticated trip listing, trip settings, recoverable trip archiving, activities, and
generated days for each inclusive trip date. Trips, days, accommodation stays,
meals, and activities support editable notes; days can also have titles, and
non-empty notes appear in travel
mode. On desktop, the planner has All, Housing, and Meals tabs. Activities and
meals share one order and can be dragged between days; timed items are kept
before later timed items when a drop would otherwise place them too far down.
New activities and meals default to all-day. Trips may contain at most 60
inclusive calendar days. The frontend uses
`/trips/<trip-id>` URLs for
bookmarked and shareable trip plans; access remains protected by authentication
and Supabase row-level security.

To add activities or meals from Google Maps links, enable Places API (New) in
Google Cloud and set `GOOGLE_PLACES_API_KEY` in `apps/backend/.env`. Keep this
key backend-only; it must not be added to a `VITE_*` variable.

Apply all migrations in `supabase/migrations` to the Supabase project before
using trip persistence. Deleting a trip archives it by setting `deleted_at`;
the row and its related data remain in the database for a future admin restore
workflow. Archived trips are hidden from the normal user API.
Configure Google as an OAuth provider, enable the Email provider, and add
`http://localhost:3000` as a redirect URL in Supabase Authentication. Email
login uses the email address as the username. If email confirmation is enabled,
new users must confirm their address before signing in.

Shared models belong in `packages/models/src`. Define each model's Zod schema there and derive its TypeScript type from the schema. The backend and frontend both import the package, while database/ORM-specific mappings remain backend-owned.

## Scripts

| Command         | Purpose                           |
| --------------- | --------------------------------- |
| `npm run dev`   | Run frontend and backend together |
| `npm run build` | Build both workspaces             |
| `npm run lint`  | Lint the frontend                 |
| `npm test`      | Run the backend test suite        |
| `npm run start` | Start the built backend           |

## Configuration

- Copy `apps/backend/.env.example` to `apps/backend/.env`.
- Copy `apps/frontend/.env.example` to `apps/frontend/.env.local`.
- Set `VITE_APP_URL=https://turprep.com` in the production frontend environment
  to make OAuth redirects explicit. It defaults to the current browser origin
  when unset.
- `GOOGLE_PLACES_API_KEY` is required for resolving Google Maps activity links.
- `VITE_GOOGLE_MAPS_API_KEY` is the browser-visible, HTTP-referrer-restricted
  key used by the Google Maps JavaScript API. Keep `GOOGLE_PLACES_API_KEY`
  backend-only.
- `VITE_GOOGLE_MAPS_MAP_ID` is optional; configure a production map ID when
  using custom Google Maps styling. Local development falls back to
  `DEMO_MAP_ID`.
- `VITE_SUPABASE_PUBLISHABLE_KEY` is browser-visible configuration, not a
  service secret. Never expose a Supabase `service_role` key through `VITE_*`
  variables or frontend code.
- The backend currently uses the user's bearer token so Supabase RLS remains
  effective. Do not replace this with a privileged service-role client
  without explicitly designing the security boundary.
- Sharing email notifications use the `send-sharing-email` Supabase Edge
  Function. Configure `SHARING_EMAIL_FUNCTION_URL` and
  `SHARING_EMAIL_FUNCTION_SECRET` in the backend, and configure
  `RESEND_API_KEY`, `SHARING_EMAIL_FROM`, and the same function secret in the
  function environment. Never commit these values.
- Apply the trip-sharing migration before using invitations, access links, or
  Realtime trip updates.

## Following a trip

In **Reiseinnstillinger → Følg reisen**, the owner can copy a link that opens
**Reiseoversikt** (`/follow/:tripId`) or **Album** (`/follow/:tripId?view=album`).
Both links use the same trip passwords and published content. Followers can
switch views after opening either link. The owner can choose or generate
multiple passwords and delete them individually.
Custom passwords are case-sensitive and accept 1–64 characters. Leading and trailing
whitespace is trimmed. Use a different password for each person. Passwords are
stored in plaintext and visible to the owner. They are separate from Supabase
accounts. **Husk reisen i denne nettleseren** is checked by default. After a
successful password check, the browser saves a random follower token in local
storage for this trip only. Anyone using that browser profile can reopen the
trip. Uncheck the option on shared devices or use **Glem reisen** to clear
saved access for that trip. The browser does not save the password itself.
Followers choose an unverified display name or follow anonymously without a
comment form. They can change that choice in the sticky header. The browser
remembers the choice and the photo loading preference in local storage.
The feed shows all published albums, newest day first. Photos and videos load
near the viewport by default. The date control jumps to any published day even
before its media has loaded.

All days in the current date range are visible to followers by default, including
new dates. Followers see the trip name, dates, day titles and planned activity
titles and times, including later edits. **Reiseoversikt** lists published days in
calendar order and links to each day in the feed. Its map connects planned
overnight stays in check-in order. Followers can see accommodation names and
exact saved pins. A multi-night stay appears once. **Skjul dag og album** on
the check-in day hides that stay. If no published stay has coordinates, the
map connects approximate activity locations instead (rounded to two decimal
places). Arrows indicate visit order. Backup suggestions and meals are excluded.
**I dag** highlights the published day matching the follower’s local calendar date.
The map marks that day’s planned check-in or, if none is mapped, the first
published activity with coordinates. The activity marker does not change the
overnight route. Without a location for that day, only the list is highlighted.
This uses the itinerary and does not track the travelers’ devices.
Other planner details stay private.
Import a Fotofix preview or full-quality ZIP for that date and choose
**Publiser album** separately. Archives can contain up to 200 photos and videos,
128 MiB in total and 50 MiB per file. Configure the API host's upload limits
accordingly. The importer reads the stored media, order, cover and captions
without running the offline viewer. Replacing an album on the same trip day preserves comments
on photos and videos with the same Fotofiks project item ID, even after edits,
reordering or switching between preview and full quality. Removing an item from
Fotofiks and adding it again creates a new ID. Unmatched items lose their comments.
For an older album without IDs, first replace it with an unchanged export from
the updated Fotofiks at the same quality. Files must match byte for byte on this
first replacement. Identical copies match in order. Publish the replacement again when ready.
Hiding an album keeps comments. Removing the album deletes them.

Apply `20260808010500_trip_followers.sql` to create the owner-managed tables,
the private `trip-albums` Storage bucket and the password-checked follower
function. Apply `20260808010600_follower_passwords_and_defaults.sql` next for custom
passwords and default visibility. Then apply `20260808010700_follower_photo_downloads.sql`
to allow the exact-key metadata check that precedes a private photo download.
Apply `20260808012000_follower_route.sql` to include map points in the existing
password-checked feed. Until then the overview shows the day list alone.
Apply `20260808013000_remember_follow_trip.sql` after the route migration and
before deploying remembered access. Each password has its own follower token.
Deleting the password revokes the token, even if the same password is added
again. Each request checks the trip and credential, including media and comments.
Apply `20260808014000_follower_stay_route.sql` next to include the mapped stays.
Apply `20260808015000_preserve_album_comments.sql` followed by
`20260808016000_fotofiks_media_ids.sql` before deploying the updated
backend and frontend. The RPC signature changes, so coordinate the rollout.
The first replacement downloads older files to compute missing fingerprints.
A failed download aborts the replacement.
The backend uses the existing publishable key for guest requests.
It proxies media by ID, with exact-key downloads restricted to published files.
No service key is required. Removing a password blocks subsequent API requests.
Anyone who has already downloaded media can retain a copy. The feed refreshes
every minute while visible and when the tab becomes visible again.

Set `VITE_APP_URL` to the intended public frontend origin for shared links.
When running locally against hosted Supabase, copied links default to
`https://turprep.com`. The preview opens on the current origin.

## Build information footer

The frontend shows a footer with the app version, commit hash, and build time.
These values are injected at build time by `apps/frontend/vite.config.ts`:

- Version comes from the `version` field in `apps/frontend/package.json`.
- Commit hash comes from `COMMIT_REF` (set automatically by Netlify) or
  `VITE_COMMIT_SHA`, falling back to `git rev-parse --short HEAD`, then
  `unknown` when no git history is available.
- Build time is the UTC timestamp of the build, formatted in the viewer's
  locale.

Bump the `version` in `apps/frontend/package.json` when releasing.

## Production deployment

Configure the frontend deployment with the `turprep.com` custom domain and set
the backend environment values to the production frontend URL:

```env
CORS_ORIGIN=https://turprep.com
FRONTEND_APP_URL=https://turprep.com
```

Add `https://turprep.com` as the Supabase Site URL and OAuth redirect URL. Use a
verified Turprep sender domain for sharing email notifications before enabling
production email delivery.

### Import a trip from Fotofiks

Under **Dager og album**, choose the dated ZIPs from one Fotofiks export together. The review reads only their ZIP comments and checks for repeated photos, incompatible batches and dates outside this trip. Each import commits one complete day at a time. The server checks the date against the HTML and the ordered project IDs against the media. Replacements must retain the existing media, and cannot reuse project IDs from other days. Finish one import before starting another. Correct a conflict in the source project before retrying. Completed days remain saved if a later day fails. Retry in the open review to resume. Each imported day stays unpublished until the owner publishes it. Followers can switch between oldest and newest first. Deploy the backend before the frontend. No new migration is required for this change.

### Multipart day uploads

The multi-day picker sends dated ZIPs larger than 8 MiB in order as 8 MiB parts. The ordinary single-file picker retains its original 128 MiB request limit. The 200-item and 50 MiB per media file limits still apply. No image is resized during transfer.

Route an upload's requests to the same API process, with private writable temporary space for each active day. Deploy the API first. The settings response advertises multipart support. Each part requires owner authorization. Transient errors retry automatically, and a retry in the same review resumes with the unfinished part. Sessions expire after 30 minutes of inactivity. A server restart requires restarting an unfinished day. Temporary ZIPs are removed after processing or timeout. Use ephemeral storage for cleanup on abrupt process exit. The API validates a complete day on disk and uploads one media file at a time before the existing atomic day replacement. As before, publication is a separate action.

### Update captions from Fotofiks

Open **Sync Turprep captions** from the Album panel in local Fotofiks. Sign in to Turprep as the trip owner, select the trip and review the proposed changes. **Save selected** updates titles and captions in place, including any selected clears. Published albums stay published. Refresh after a conflict and select the remaining changes again.

The signed-in `/fotofiks` page accepts a one-time text snapshot from its loopback opener. It matches only unique Fotofiks IDs across the chosen trip, skipping legacy or ambiguous entries. The owner-only GET and PATCH routes at `/api/trips/:tripId/follow/captions` use the existing media permissions. Each write checks the reviewed row, source ID, date, position and previous text. Deploy the backend before the frontend. No additional migration is needed.

### Fotofiks photo book

Apply `supabase/migrations/20260808019000_fotofiks_books.sql` after the media ID
migration, then deploy the backend and frontend. This adds an optional layout
per trip, with owner-only writes. The follower RPC checks the current token,
trip dates and publication of every photo before returning the layout.

Use **Save Turprep layout** in Fotofiks, then **Fotobok → Velg oppsett** in the
trip settings. **Privat forhåndsvisning** opens a temporary preview in another
tab using existing published photos. Keep the settings tab open and use the
trip's follower password if prompted. No layout is saved by previewing.
**Lagre oppsett for følgere** replaces just the layout. Save a fresh layout
after design, cover or chapter changes. Photo captions come from the live album.

Followers can choose **Fotobok** or open `/follow/<trip-id>?view=book` to read
without discussion controls. When no complete layout is available, the reader
shows a chronological gallery of the published media. The regular Album view
retains its comments, day controls and publication settings.

Book pages request protected previews up to 1600 pixels on the long edge.
Fullscreen loads the original over the preview. No new uploads or migration
are needed. Install the backend's platform-specific Sharp dependencies during
deployment. The API checks follower access before each preview, shares in-flight
work and keeps up to 32 MiB of encoded previews per process, keyed by immutable
storage path. Skipped spreads release pending downloads in gradual loading mode.

Apply `20260808020000_fotofiks_open_first.sql` after the photo book migration.
In **Fotobok**, turn on **Åpne Fotobok først for følgere** to open a complete,
published book from the standard follower link for that trip. Other trips and
trips with incomplete books open the overview. Direct links with `?view=album`,
`?view=overview` or `?view=book` take precedence. Removing the layout clears
the preference.
