# Duplicate books and catalog priority tests

## Run

From the repository root, after installing dependencies and preparing a disposable
PostgreSQL database with the application schema:

```sh
pnpm run test:book-guards
```

Both test files are also included in `pnpm test` on the GitHub branch, so the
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

This is a tests-only change. The duplicate test intentionally exposes a missing
feature: ordinary manual additions currently insert another book rather than
rejecting duplicates. It is an active, failing test, not skipped or marked TODO.
The catalog-priority test should pass.

Verification in Replit: **7 passed, 1 failed**. The failing duplicate test
observed HTTP 201, no duplicate error message, and two persisted shelf entries.
The expected behavior is HTTP 409, a duplicate error message, and one entry.
Typechecking is checked separately from these intentional acceptance failures.

The duplicate test specifies the same book and edition. It does not establish a
policy for unrelated books with identical titles or different editions.

## What would break these tests?

- Removing duplicate rejection, returning an unfriendly error, or saving another
  private row (even if the list hides it) fails the duplicate test.
- Calling Google Books despite a nonempty Open Library response, or returning
  Google's result instead, fails the catalog-priority test.
