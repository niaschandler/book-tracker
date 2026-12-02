import assert from "node:assert/strict";
import { test } from "node:test";
import type { CatalogBook } from "@workspace/api-client-react";
import { catalogFormValues } from "./catalog-selection";

const book: CatalogBook = {
  key: "google_books:volume", source: "google_books",
  title: "Backup Book", author: "First; Second", authors: ["First", "Second"],
  genre: "Fiction", pages: 320, publishedYear: 2024,
  isbn: "9781234567897", description: "From Google Books",
  coverUrl: "https://books.google.com/cover.jpg", openLibraryId: null,
};

test("selecting a Google Books result fills metadata and cover without an Open Library ID", () => {
  assert.deepEqual(catalogFormValues(book), {
    title: "Backup Book", author: "First; Second", genre: "Fiction", pages: "320",
    publishedYear: "2024", isbn: "9781234567897", description: "From Google Books",
    coverUrl: "https://books.google.com/cover.jpg", openLibraryId: "",
  });
});

test("switching to a sparse result clears stale metadata without touching personal fields", () => {
  const fields = catalogFormValues({ key: "/works/OL1W", source: "open_library", title: "Another", author: "Writer" });
  assert.equal(fields.openLibraryId, "/works/OL1W");
  for (const key of ["isbn", "description", "coverUrl", "pages"] as const) assert.equal(fields[key], "");
  for (const key of ["status", "rating", "notes", "isOwned", "startedOn", "finishedOn"]) assert.equal(key in fields, false);
});
