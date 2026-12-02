# Reading Room

A personal reading library for tracking books read, owned, and wanted, with private accounts, reading insights, a virtual bookshelf, a filtered random picker, Open Library lookup, and CSV export.

## Run & Operate

- `pnpm install --frozen-lockfile` — install the existing workspace dependencies (Node.js 24)
- Start/restart `artifacts/api-server: API Server` — run the API server (port 8080)
- Start/restart `artifacts/book-tracker: web` — run the web app (port 24596)
- Use these managed Replit workflows: they supply `PORT` and `BASE_PATH` and route `/api` to the API.
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required backend environment: `DATABASE_URL`. GitHub login additionally needs `GITHUB_OAUTH_CLIENT_ID` and `GITHUB_OAUTH_CLIENT_SECRET`. Production also needs `AUTH_PUBLIC_ORIGIN` and `FRONTEND_URLS`; see `docs/github-oauth.md`.

### Development setup and login

- The workspace PostgreSQL connection is supplied as `DATABASE_URL`. For a fresh development database, run `pnpm --filter @workspace/db run push`; do not run the legacy migration on the normalized schema.
- The web and API start without GitHub OAuth credentials. To sign in, register a separate development GitHub OAuth app with homepage `https://<workspace-preview-domain>/` and callback `https://<workspace-preview-domain>/api/callback`.
- Add `GITHUB_OAUTH_CLIENT_ID` and `GITHUB_OAUTH_CLIENT_SECRET` through Replit Secrets, not source files or `VITE_*` variables. Do not replace Nia's production OAuth settings.
- In development, `AUTH_PUBLIC_ORIGIN` defaults to `https://$REPLIT_DEV_DOMAIN` and `FRONTEND_URLS` defaults to that origin with a trailing `/`. Neither needs an override for the normal workspace preview. No `SESSION_SECRET` is used by the current GitHub session implementation.
- Without credentials, the landing/sign-in pages and `/api/healthz` are available, but private library endpoints require a session and return 401. There is no built-in anonymous library or development-login toggle.
- Existing server-side tests can use synthetic sessions without real GitHub credentials, for example `pnpm --filter @workspace/scripts exec tsx --test ../artifacts/api-server/src/lib/github-oauth.integration.test.ts`. The OAuth integration test mocks GitHub and cleans up its own database fixtures; it is not an interactive sign-in bypass.
- Dependency setup uses a Vite 7 patch update, updated Orval, and a narrowly scoped compatible `cross-spawn` override because the imported locked versions were blocked by the package firewall. Keep firewall protections enabled.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (ESM bundle)

## Where things live

- `artifacts/book-tracker` — React/Vite reading library UI
- `artifacts/api-server/src/routes/books.ts` — authenticated book, dashboard, catalog, and export endpoints
- `lib/api-spec/openapi.yaml` — API contract source of truth
- `lib/db/src/schema/` — normalized users, books, authors, genres, reading log, and stars
- `docs/database.md` — relationships, constraints, and development migration notes
- `artifacts/book-tracker/src/index.css` — app theme and typography

## Architecture decisions

- GitHub OAuth verifies identity; opaque app sessions are stored hashed in PostgreSQL. The legacy `clerk_user_id` column name is retained for compatibility, not a dependency on Clerk login.
- Library access starts from the current user's reading log, with one record per user/book. Reading status and ownership are independent.
- Book metadata is separate from private reading data; shared metadata uses copy-on-write so one reader's edits cannot change another reader's library.
- Stars reference the user's reading-log pair and cascade when that private record is removed.
- Reading dates are calendar dates, so the API keeps them as `YYYY-MM-DD` strings.
- Open Library is searched server-side; choosing a result fills a book form but does not save it until the user submits.

## Product

Users can manage a private reading library, track progress and ratings, browse their finished shelf, see reading summaries, pick a next book by genre/length/mood, and export their data.

## Spreadsheet import

- My library → Import spreadsheet accepts Excel `.xlsx` files, including complete Reading Room exports (and their Long text sheet).
- Files are parsed locally, not stored. Limits: 10 MB per file, 2,000 books per import, 1,000,000 characters per notes/description field.
- Users can change column mappings, preview row problems and duplicates, then explicitly confirm valid new rows. Invalid and duplicate rows are skipped; existing records are never overwritten.
- Missing optional fields remain blank; unmapped status defaults to Want to read, ownership and stars to No. Original export timestamps are retained when present.
- Source Book IDs only link Long text parts; they never grant access to local records. Duplicate checks use only the current reader’s library.
- Preview is read-only. Confirmation revalidates, checks for a stale preview, and writes the batch and stars in one transaction.
- Import checks: `pnpm --filter @workspace/scripts exec tsx --test ../artifacts/book-tracker/src/lib/library-import.test.ts ../artifacts/api-server/src/lib/library-import.test.ts ../artifacts/api-server/src/lib/library-import.integration.test.ts`

## User preferences

- The visual direction should feel like a grand library in a prestigious university or an old public library in a big city.
- Build features one at a time.

## Gotchas

- Run OpenAPI codegen after editing the API spec before checking generated client/server types.
- Do not seed shared sample books; each user's library starts private and empty.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
