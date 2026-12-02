import { eq } from "drizzle-orm";
import { authorBiosTable, db, type AuthorBio } from "@workspace/db";

export class AuthorBioUnavailable extends Error {}

type BioDatabase = Pick<typeof db, "select" | "insert">;
const WIKIPEDIA_SUMMARY = "https://en.wikipedia.org/api/rest_v1/page/summary/";
const USER_AGENT = "ReadingRoom-AuthorBio/1.0 (book tracker; server-side author biography lookup)";

function shortSummary(extract: string): string {
  const text = extract.trim();
  return text.length <= 600 ? text : `${text.slice(0, 597).replace(/\s+\S*$/, "")}…`;
}

/** A separate lookup instance lets integration tests use an isolated DB transaction. */
export function createAuthorBioLookup(database: BioDatabase = db) {
  const pending = new Map<string, Promise<AuthorBio>>();

  async function load(author: string, authorKey: string): Promise<AuthorBio> {
    const [saved] = await database.select().from(authorBiosTable)
      .where(eq(authorBiosTable.authorKey, authorKey));
    if (saved) return saved;

    let result: Pick<AuthorBio, "summary" | "wikiUrl" | "status">;
    try {
      const response = await fetch(`${WIKIPEDIA_SUMMARY}${encodeURIComponent(author.trim())}`, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      });
      if (response.status === 404) {
        result = { summary: null, wikiUrl: null, status: "not_found" };
      } else {
        if (!response.ok) throw new Error("Wikipedia is temporarily unavailable.");
        const page = await response.json() as {
          type?: string; title?: string; extract?: string;
          content_urls?: { desktop?: { page?: string } };
        };
        if (page.type === "disambiguation" || typeof page.extract !== "string" || !page.extract.trim()) {
          result = { summary: null, wikiUrl: null, status: "not_found" };
        } else {
          const url = new URL(page.content_urls?.desktop?.page ??
            `https://en.wikipedia.org/wiki/${encodeURIComponent((page.title || author.trim()).replaceAll(" ", "_"))}`);
          if (url.protocol !== "https:" || url.hostname !== "en.wikipedia.org" || url.username || url.password) {
            throw new Error("Invalid Wikipedia page URL.");
          }
          result = { summary: shortSummary(page.extract), wikiUrl: url.href, status: "found" };
        }
      }
    } catch {
      // A timeout, rate limit, or outage is not evidence that an author has no page.
      throw new AuthorBioUnavailable("Author biographies are temporarily unavailable.");
    }

    const [inserted] = await database.insert(authorBiosTable).values({ authorKey, ...result })
      .onConflictDoNothing({ target: authorBiosTable.authorKey }).returning();
    if (inserted) return inserted;
    // Another server may have populated this unique key while Wikipedia was loading.
    const [winner] = await database.select().from(authorBiosTable)
      .where(eq(authorBiosTable.authorKey, authorKey));
    if (!winner) throw new AuthorBioUnavailable("Author biography could not be saved.");
    return winner;
  }

  return async (author: string): Promise<AuthorBio> => {
    const authorKey = author.trim().toLowerCase();
    if (!authorKey) throw new AuthorBioUnavailable("An author name is required.");
    const existing = pending.get(authorKey);
    if (existing) return existing;
    const request = load(author, authorKey);
    pending.set(authorKey, request);
    try {
      return await request;
    } finally {
      pending.delete(authorKey);
    }
  };
}

export const getAuthorBio = createAuthorBioLookup();
