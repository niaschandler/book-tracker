import type { CatalogBook } from "@workspace/api-client-react";

/** Only catalog fields are replaced; the reader's status, rating and notes stay private. */
export function catalogFormValues(book: CatalogBook) {
  return {
    title: book.title,
    author: book.authors?.length ? book.authors.join("; ") : book.author,
    genre: book.genre ?? "",
    pages: book.pages?.toString() ?? "",
    publishedYear: book.publishedYear?.toString() ?? "",
    coverUrl: book.coverUrl ?? "",
    openLibraryId: book.source === "open_library" ? (book.openLibraryId ?? book.key) : "",
    isbn: book.isbn ?? "",
    description: book.description ?? "",
  };
}
