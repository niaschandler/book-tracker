import type { LibraryInput } from "./library";

type BookIdentity = Pick<LibraryInput, "title" | "authors" | "isbn" | "openLibraryId" | "pages" | "publishedYear">;

const textKey = (value: string) => value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
const isbnKey = (value: string) => value.replace(/[-\s]/g, "").toUpperCase();
const catalogKey = (value: string) => textKey(value).replace(/^https?:\/\/(?:www\.)?openlibrary\.org/, "").replace(/\/$/, "");

/** Prefer edition identifiers; a work ID or matching title alone is not an edition. */
export function isSameBookEdition(a: BookIdentity, b: BookIdentity): boolean {
  if (a.isbn && b.isbn) return isbnKey(a.isbn) === isbnKey(b.isbn);
  const aCatalog = a.openLibraryId ? catalogKey(a.openLibraryId) : null;
  const bCatalog = b.openLibraryId ? catalogKey(b.openLibraryId) : null;
  if (aCatalog && bCatalog) {
    if (aCatalog !== bCatalog) return false;
    if (/^\/books\/ol\d+m$/.test(aCatalog)) return true;
  }
  // Without comparable edition IDs, preserve known differences between editions.
  if (a.publishedYear !== null && b.publishedYear !== null && a.publishedYear !== b.publishedYear) return false;
  if (a.pages !== null && b.pages !== null && a.pages !== b.pages) return false;
  return textKey(a.title) === textKey(b.title)
    && JSON.stringify([...new Set(a.authors.map(textKey))].sort())
      === JSON.stringify([...new Set(b.authors.map(textKey))].sort());
}
