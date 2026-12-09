# Movie database migration

Firebase Auth remains the login provider. No Supabase Auth users are created or required.

## Configuration for remixes

`src/lib/database-config.ts` contains the public default URL and publishable key. The backend prefers the connected project's `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`; it also accepts `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as server configuration overrides. The project uses TanStack Start, so Next.js-style names do not automatically configure browser code.

Connect the target database in each remix. Its private service key is supplied through the connection as `SUPABASE_SERVICE_ROLE_KEY`, never in source. A different database needs the same table schema before copying. Editing only a public URL cannot give access to protected records or an unrelated database.

## Copying existing records

Sign in with the existing Firebase administrator account, then open Settings → Movie database → Copy Firebase records. The copy processes assigned roles, memberships, movies and episodes in 300-record pages. It retains Firebase IDs, nested metadata, posters and full video URLs. It copies movie records, not the video bytes: media files remain at their existing storage locations.

Each page is verified in the target before completion is recorded. The movie store switches only once both `media` and `episodes` are completely copied. Source records are never deleted. If Firebase returns 429, copying stops and the existing source stays in use. Retry the button after its quota resets; copied pages are idempotent.

The current Firebase project is `luo-film-2026`; the source was returning `RESOURCE_EXHAUSTED` when this feature was implemented. No existing source records could be copied or the authenticated copy flow verified at that time.

## Desktop membership checks

The desktop source now requests `/api/public/desktop-account-state` from its active website with its existing Firebase ID token. The site verifies the token signature, derives the UID from the verified claims and reads only that user's records. It stores snapshots only from successful Firebase responses, not caller-supplied membership data. On a Firebase outage it uses verified private snapshots or copied subscriptions and roles. An empty, incomplete copy is not treated as revoked access.

Subscription payments and other Firestore collections remain on their existing paths. This is not a whole-database migration. Fresh successful Firebase membership checks refresh the database snapshot so activation remains on the established payment flow.

Publish the website and rebuild/reinstall the desktop app to distribute the new endpoint and desktop code. An already-installed desktop executable does not update when source changes here. Installed older versions retain their original compatibility path.

The Movie max 2.6.0 Windows installer has been built and uploaded to public R2. All Windows buttons use `/api/public/desktop-installer`, streaming the mirror with `Content-Disposition` naming `Movie max Setup.exe`. A real browser download verified the full 102,823,351-byte file against the built installer. The existing `luofilm.site` website still needs the new account endpoint deployed; it returned 404 when checked. The installer is unsigned and Windows may show an unknown-publisher warning. Windows execution and a real signed-in membership flow were not verified in this Linux environment.

Manual recovery checks found no data export in the uploaded source ZIP and no uploaded movies in the original site's cached desktop lists. Its 104 latest items were MovieBox and Narabox external records, not Firebase uploads; none were substituted into the uploaded-movie database. Existing movies, episodes and subscriptions remain uncopied until the source is readable or a genuine export is supplied.

## Free-plan limits

Supabase's free plan avoids Firestore's per-document read quota model, but still has database size, compute, bandwidth and other limits. It is not unlimited free storage or traffic.