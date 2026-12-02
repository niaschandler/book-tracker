# Google Books backup search

The Add a book form searches Open Library first. Only a successful Open Library search with zero results triggers Google Books. An Open Library error is not treated as an empty result. Choosing a search result fills available catalog fields and cover URL; it does not save a book until the reader submits the form.

## Configuration

1. Enable **Books API** in a Google Cloud project and create an API key restricted to Books API.
2. Add it as `GOOGLE_BOOKS_API_KEY` in the Replit project's Secrets tool. Do not paste the key into code, documentation, GitHub, or a `VITE_` variable.
3. Make the secret available to the published Replit backend and republish that backend when ready. No Google login is needed for readers.

Without the key, Open Library results still work. When no Open Library match exists, the API returns a friendly 503 message explaining that backup search is not configured. Provider failures return 502 rather than a false "no matches." If both providers successfully return no results, the reader can enter the book manually.

## Data and privacy

Search queries are sent to Open Library and, only if needed, Google Books. Personal ratings, ownership, reading status, dates, and notes are not sent. Google Books IDs are namespaced in search results and are never saved as Open Library IDs. Covers are referenced by HTTPS URLs supplied by the provider; availability and quality depend on the edition.

Catalog requests are server-side and authenticated. Searches wait 350 ms after typing stops to reduce unnecessary requests. API keys and upstream error objects are not logged or returned to the browser.

## Tests

```bash
pnpm --filter @workspace/api-server run test:catalog
pnpm run typecheck
```

The catalog suite uses fake responses and a fake key: it never calls either external API. The authenticated HTTP test creates and deletes a temporary reader in the development database.

Acceptance scenario: **Given a book not found in Open Library, when the user searches for that book, then Google Books supplies the information and cover art.** The test verifies the provider call order, title, author, genre, pages, publication year, ISBN, description, HTTPS cover URL, and absence of a fabricated Open Library ID. Selection tests verify the corresponding form values.

A real regression caught by this suite would be returning Open Library's empty list without trying Google Books, dropping Google's `imageLinks.thumbnail` during normalization, or mistakenly saving a Google volume ID as an Open Library ID.

Other cases cover Open Library taking priority, missing configuration, no results from either provider, sparse records, provider errors, invalid JSON, and timeouts. Anonymous requests cannot trigger catalog calls.

Official API documentation: https://developers.google.com/books/docs/v1/using
