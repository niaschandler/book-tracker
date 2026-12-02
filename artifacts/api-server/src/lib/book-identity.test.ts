import assert from "node:assert/strict";
import { test } from "node:test";
import { isSameBookEdition } from "./book-identity";

const dune = {
  title: "Dune", authors: ["Frank Herbert"], isbn: null, openLibraryId: null,
  pages: null, publishedYear: null,
};

test("manual books match normalized titles and complete author sets, not titles alone", () => {
  assert.equal(isSameBookEdition(dune, { ...dune, title: "  DUNE  ", authors: [" FRANK   HERBERT "] }), true);
  assert.equal(isSameBookEdition(dune, { ...dune, authors: ["Another Author"] }), false);
  assert.equal(isSameBookEdition(dune, { ...dune, title: "Dune Messiah" }), false);
  assert.equal(isSameBookEdition({ ...dune, authors: ["A", "B"] }, { ...dune, authors: ["b", "a"] }), true);
  assert.equal(isSameBookEdition({ ...dune, authors: ["A", "B"] }, { ...dune, authors: ["A"] }), false);
});

test("ISBN identity ignores formatting and does not depend on catalog metadata", () => {
  assert.equal(isSameBookEdition(
    { ...dune, isbn: "978-0-441-17271-9" },
    { ...dune, isbn: "9780441172719", title: "Dune (paperback)", pages: 896 },
  ), true);
  assert.equal(isSameBookEdition(
    { ...dune, isbn: "9780441172719", openLibraryId: "/works/OL893415W" },
    { ...dune, isbn: "9780593099322", openLibraryId: "/works/OL893415W" },
  ), false, "distinct ISBN editions may share a work");
});

test("Open Library edition IDs identify editions; work IDs alone do not", () => {
  assert.equal(isSameBookEdition(
    { ...dune, openLibraryId: "/books/OL123M" },
    { ...dune, openLibraryId: "https://openlibrary.org/books/OL123M", title: "Different catalog title" },
  ), true);
  assert.equal(isSameBookEdition(
    { ...dune, openLibraryId: "/books/OL123M" },
    { ...dune, openLibraryId: "/books/OL456M" },
  ), false);
  assert.equal(isSameBookEdition(
    { ...dune, openLibraryId: "/works/OL893415W", publishedYear: 1965 },
    { ...dune, openLibraryId: "/works/OL893415W", publishedYear: 2020 },
  ), false);
  assert.equal(isSameBookEdition({ ...dune, pages: 412 }, { ...dune, pages: 896 }), false);
  assert.equal(isSameBookEdition(dune, { ...dune, isbn: "9780441172719" }), true);
});
