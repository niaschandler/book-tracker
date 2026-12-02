import assert from "node:assert/strict";
import { test } from "node:test";
import { CatalogSearchError, searchCatalog } from "./catalog-search";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json" },
});

const googleVolume = {
  id: "backup-volume",
  volumeInfo: {
    title: "A Book Only in the Backup",
    authors: ["First Writer", "Second Writer"],
    categories: ["Fiction"], pageCount: 352, publishedDate: "2024-03-12",
    description: "A story supplied by the backup catalog.",
    industryIdentifiers: [
      { type: "ISBN_10", identifier: "1234567890" },
      { type: "ISBN_13", identifier: "9781234567897" },
    ],
    imageLinks: { thumbnail: "http://books.google.com/books/content?id=backup-volume&img=1" },
  },
};

test("Given a book not found in Open Library, Google Books supplies information and cover art", async () => {
  const calls: URL[] = [];
  const fetcher: typeof fetch = async input => {
    const url = new URL(String(input)); calls.push(url);
    return url.hostname === "openlibrary.org"
      ? json({ docs: [], numFound: 0 })
      : json({ totalItems: 1, items: [googleVolume] });
  };
  const result = await searchCatalog("A Book Only in the Backup", { fetcher, googleApiKey: "test-key" });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].hostname, "openlibrary.org", "Open Library is always searched first");
  assert.equal(calls[1].hostname, "www.googleapis.com");
  assert.equal(calls[1].searchParams.get("q"), "A Book Only in the Backup");
  assert.equal(calls[1].searchParams.get("key"), "test-key");
  assert.deepEqual(result, [{
    key: "google_books:backup-volume", title: googleVolume.volumeInfo.title,
    author: "First Writer; Second Writer", authors: ["First Writer", "Second Writer"],
    source: "google_books", openLibraryId: null, genre: "Fiction", pages: 352,
    publishedYear: 2024, isbn: "9781234567897",
    description: googleVolume.volumeInfo.description,
    coverUrl: "https://books.google.com/books/content?id=backup-volume&img=1",
  }]);
  assert.ok(!JSON.stringify(result).includes("test-key"), "credentials never appear in results");
});

test("Open Library matches never call Google Books and do not require a Google key", async () => {
  // Test both configurations: a missing key alone would not prove that Google
  // stays unused when the backup provider is fully configured.
  for (const googleApiKey of [undefined, "fake-configured-google-key"]) {
    const calls: URL[] = [];
    const fetcher: typeof fetch = async input => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      calls.push(url);
      assert.equal(url.hostname, "openlibrary.org", "Google Books must not be searched");
      assert.equal(url.pathname, "/search.json");
      assert.equal(url.searchParams.get("q"), "Dune");
      return json({ docs: [{
        key: "/works/OL893415W", title: "Dune", author_name: ["Frank Herbert"], cover_i: 123,
      }] });
    };
    const result = await searchCatalog("Dune", { fetcher, googleApiKey });
    assert.deepEqual(calls.map(url => url.hostname), ["openlibrary.org"]);
    assert.equal(result.length, 1);
    assert.equal(result[0].title, "Dune");
    assert.equal(result[0].author, "Frank Herbert");
    assert.equal(result[0].source, "open_library");
    assert.equal(result[0].openLibraryId, "/works/OL893415W");
    assert.equal(result[0].coverUrl, "https://covers.openlibrary.org/b/id/123-M.jpg");
  }
});

test("missing Google key reports configuration instead of pretending no book exists", async () => {
  let calls = 0;
  await assert.rejects(searchCatalog("Not found", {
    fetcher: async () => { calls++; return json({ docs: [] }); },
  }), (error: unknown) => error instanceof CatalogSearchError && error.status === 503);
  assert.equal(calls, 1);
});

test("no matches in either provider returns an empty result", async () => {
  let calls = 0;
  const result = await searchCatalog("Not found", { googleApiKey: "test-key",
    fetcher: async () => ++calls === 1 ? json({ docs: [] }) : json({ totalItems: 0 }),
  });
  assert.deepEqual(result, []);
  assert.equal(calls, 2);
});

test("Google records can lack a cover and optional fields without inventing metadata", async () => {
  let calls = 0;
  const [book] = await searchCatalog("Sparse book", { googleApiKey: "test-key",
    fetcher: async () => ++calls === 1 ? json({ docs: [] }) : json({ items: [{ id: "sparse", volumeInfo: { title: "Sparse book" } }] }),
  });
  assert.equal(book.coverUrl, null);
  assert.equal(book.pages, null);
  assert.equal(book.isbn, null);
  assert.equal(book.description, null);
  assert.equal(book.openLibraryId, null);
});

test("Open Library failures are not mistaken for zero matches", async () => {
  for (const response of [json({}, 503), json({ message: "malformed" })]) {
    let calls = 0;
    await assert.rejects(searchCatalog("A book", { googleApiKey: "test-key",
      fetcher: async () => { calls++; return response; },
    }), (error: unknown) => error instanceof CatalogSearchError && error.provider === "open_library");
    assert.equal(calls, 1);
  }
});

test("Google failure, invalid JSON, timeout and malformed results report a sanitized provider error", async () => {
  for (const failure of [
    async () => json({}, 429),
    async () => new Response("not JSON"),
    async () => { throw new Error("timeout at ?key=test-key"); },
    async () => json({ items: [{ id: "invalid" }] }),
  ]) {
    let calls = 0;
    await assert.rejects(searchCatalog("A book", { googleApiKey: "test-key",
      fetcher: async () => ++calls === 1 ? json({ docs: [] }) : failure(),
    }), (error: unknown) => error instanceof CatalogSearchError && error.provider === "google_books"
      && error.status === 502 && !error.message.includes("test-key"));
  }
});
