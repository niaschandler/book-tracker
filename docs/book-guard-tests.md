# Duplicate books and catalog priority tests

## Run

From the repository root, after installing dependencies and preparing a disposable
PostgreSQL database with the application schema:

```sh
pnpm run test:book-guards
```

These test files are also included in `pnpm test` on the GitHub branch, so the
existing Tests workflow runs them automatically.

The integration test uses `DATABASE_URL`. Use a test database, never production.
It creates a unique test reader and removes that reader and their test books in
`finally`, including when an assertion fails. Provider requests are mocked in the
catalog tests; no Google key or real catalog requests are needed.

## Acceptance criteria

- **Duplicate Dune:** an authenticated reader adds Dune by Frank Herbert, then
  submits the same title, author, ISBN, and Open Library ID again. The second
  request must return HTTP 409 with a friendly duplicate message. Both the
  library API and the database must still contain only the original entry.
- **Open Library first:** when Open Library returns Dune and its cover, only
  Open Library is called and its metadata is returned. This is checked both with
  no Google key and with a fake configured key, so a disabled backup cannot mask
  an accidental fallback request.

## Current expected results

The branch now includes duplicate prevention and friendly form feedback, as well
as the original acceptance tests. Sequentially adding the same edition returns
HTTP 409, explains that it is already on the shelf, and preserves the first entry.

Verification in Replit: **17 passed, 0 failed** across the original eight catalog
and duplicate tests and nine identity, save-scope, and form-message checks.
The duplicate test previously failed with HTTP 201 and two shelf entries; it now
passes without weakening its assertions.

Additional checks verify that different readers can save their own copy,
legitimate editions remain separate, rejected additions leave no catalog row,
and existing notes, ratings, and stars are preserved.

This verification covers sequential additions, not simultaneous requests or
spreadsheet-import races.

## What would break these tests?

- Removing duplicate rejection, returning an unfriendly error, or saving another
  private row (even if the list hides it) fails the duplicate test.
- Calling Google Books despite a nonempty Open Library response, or returning
  Google's result instead, fails the catalog-priority test.
