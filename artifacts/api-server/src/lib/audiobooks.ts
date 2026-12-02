import { eq, sql } from "drizzle-orm";
import { bookAudiobooksTable, db, type BookAudiobook } from "@workspace/db";
import { matchAudiobook } from "./audiobook-matching";
import { logger } from "./logger";

function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function toApiAudiobook(row: BookAudiobook) {
  return {
    found: row.found, appleCollectionId: row.appleCollectionId, title: row.title,
    storeUrl: row.storeUrl, price: row.price === null ? null : Number(row.price),
    currency: row.currency, previewUrl: row.previewUrl, checkedAt: row.checkedAt.toISOString(),
  };
}

/** Cache successful checks forever; transient Apple failures leave no row. */
export async function checkAudiobook(book: { catalogBookId: number; title: string; authors: string[] }) {
  const bookId = book.catalogBookId;
  try {
    const [cached] = await db.select().from(bookAudiobooksTable).where(eq(bookAudiobooksTable.bookId, bookId));
    if (cached) return toApiAudiobook(cached);
    return await db.transaction(async tx => {
      // Serialize checks across requests/processes, then recheck after acquiring the lock.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(734210, ${bookId})`);
      const [existing] = await tx.select().from(bookAudiobooksTable).where(eq(bookAudiobooksTable.bookId, bookId));
      if (existing) return toApiAudiobook(existing);
      const author = book.authors[0] ?? "";
      const url = new URL("https://itunes.apple.com/search");
      url.search = new URLSearchParams({
        term: `${book.title} ${author}`, media: "audiobook", entity: "audiobook", country: "us", limit: "10",
      }).toString();
      const response = await fetch(url, { signal: AbortSignal.timeout(5_000), redirect: "error" });
      if (!response.ok) throw new Error("Apple search failed.");
      const match = matchAudiobook(await response.json(), book.title, author);
      const price = typeof match?.collectionPrice === "number" && Number.isFinite(match.collectionPrice)
        && match.collectionPrice >= 0 && match.collectionPrice <= 999999.99 ? match.collectionPrice.toFixed(2) : null;
      const [saved] = await tx.insert(bookAudiobooksTable).values({
        bookId, found: match !== null, appleCollectionId: match?.collectionId ?? null,
        title: match?.collectionName ?? null, storeUrl: httpsUrl(match?.collectionViewUrl),
        price, currency: typeof match?.currency === "string" ? match.currency : null,
        previewUrl: httpsUrl(match?.previewUrl),
      }).returning();
      return toApiAudiobook(saved);
    });
  } catch {
    logger.warn({ bookId }, "Audiobook check unavailable; no negative result cached.");
    return null;
  }
}
