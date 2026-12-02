import type { CatalogBook } from "@workspace/api-zod";

type Provider = "open_library" | "google_books";
type Fetch = typeof fetch;
type JsonObject = Record<string, unknown>;

export class CatalogSearchError extends Error {
  constructor(public readonly provider: Provider, public readonly status: 502 | 503 = 502) {
    super(status === 503
      ? "No Open Library matches. Google Books backup search is not configured yet. You can still enter this book by hand."
      : `${provider === "open_library" ? "Open Library" : "Google Books backup"} search is temporarily unavailable. Please try again or enter the book by hand.`);
  }
}

function object(value: unknown): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid catalog response");
  return value as JsonObject;
}

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(text).filter((item): item is string => item !== null) : [];
const positiveInteger = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 2147483647 ? value : null;

function coverUrl(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.protocol = "https:";
    return url.toString();
  } catch {
    return null;
  }
}

async function request(url: URL, provider: Provider, fetcher: Fetch): Promise<JsonObject> {
  try {
    const response = await fetcher(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error("Catalog request failed");
    return object(await response.json());
  } catch {
    // Never propagate upstream error objects: they can contain a URL with the API key.
    throw new CatalogSearchError(provider);
  }
}

function openLibraryBook(value: unknown): CatalogBook {
  const item = object(value);
  const authors = strings(item.author_name);
  const key = text(item.key);
  const title = text(item.title);
  if (!key || !title) throw new Error("Invalid Open Library record");
  const cover = positiveInteger(item.cover_i);
  return {
    key, title, source: "open_library", openLibraryId: key,
    author: authors.join("; ") || "Unknown author", authors,
    genre: strings(item.subject)[0] ?? null,
    pages: positiveInteger(item.number_of_pages_median),
    coverUrl: cover ? `https://covers.openlibrary.org/b/id/${cover}-M.jpg` : null,
    publishedYear: positiveInteger(item.first_publish_year),
    isbn: strings(item.isbn)[0] ?? null,
    description: null,
  };
}

function googleBook(value: unknown): CatalogBook {
  const item = object(value);
  const info = object(item.volumeInfo);
  const id = text(item.id);
  const title = text(info.title);
  if (!id || !title) throw new Error("Invalid Google Books record");
  const authors = strings(info.authors);
  const images = info.imageLinks ? object(info.imageLinks) : {};
  const identifiers = Array.isArray(info.industryIdentifiers) ? info.industryIdentifiers.map(object) : [];
  const isbn = identifiers.find(item => item.type === "ISBN_13")
    ?? identifiers.find(item => item.type === "ISBN_10");
  const year = text(info.publishedDate)?.match(/^\d{4}(?:-|$)/)?.[0].slice(0, 4);
  return {
    key: `google_books:${id}`, title, source: "google_books", openLibraryId: null,
    author: authors.join("; ") || "Unknown author", authors,
    genre: strings(info.categories)[0] ?? null,
    pages: positiveInteger(info.pageCount),
    publishedYear: year ? Number(year) : null,
    coverUrl: coverUrl(images.thumbnail) ?? coverUrl(images.smallThumbnail),
    isbn: text(isbn?.identifier),
    description: text(info.description),
  };
}

export async function searchCatalog(
  query: string,
  { fetcher = fetch, googleApiKey }: { fetcher?: Fetch; googleApiKey?: string } = {},
): Promise<CatalogBook[]> {
  const openLibraryUrl = new URL("https://openlibrary.org/search.json");
  openLibraryUrl.searchParams.set("q", query);
  openLibraryUrl.searchParams.set("fields", "key,title,author_name,first_publish_year,number_of_pages_median,cover_i,subject,isbn");
  openLibraryUrl.searchParams.set("limit", "10");
  const result = await request(openLibraryUrl, "open_library", fetcher);
  if (!Array.isArray(result.docs)) throw new CatalogSearchError("open_library");
  if (result.docs.length) {
    try { return result.docs.map(openLibraryBook); }
    catch { throw new CatalogSearchError("open_library"); }
  }

  if (!googleApiKey?.trim()) throw new CatalogSearchError("google_books", 503);
  const googleUrl = new URL("https://www.googleapis.com/books/v1/volumes");
  googleUrl.searchParams.set("q", query);
  googleUrl.searchParams.set("printType", "books");
  googleUrl.searchParams.set("maxResults", "10");
  googleUrl.searchParams.set("key", googleApiKey);
  const google = await request(googleUrl, "google_books", fetcher);
  if (google.totalItems === 0 && google.items === undefined) return [];
  if (!Array.isArray(google.items)) throw new CatalogSearchError("google_books");
  try { return google.items.map(googleBook); }
  catch { throw new CatalogSearchError("google_books"); }
}
