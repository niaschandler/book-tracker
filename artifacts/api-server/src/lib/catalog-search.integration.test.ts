import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { eq } from "drizzle-orm";
import { db, pool, usersTable } from "@workspace/db";
import { SearchCatalogResponse } from "@workspace/api-zod";
import app from "../app";
import { createHandoff, exchangeHandoff } from "./replit-session";
import { loginChallenge, opaqueCode } from "./auth-policy";

after(async () => { await pool.end(); });

test("authenticated catalog search returns Google Books metadata and cover when Open Library has no book", async t => {
  const [user] = await db.insert(usersTable).values({
    clerkUserId: `catalog-test:${randomUUID()}`, username: "Catalog test reader",
  }).returning();
  const server = app.listen(0, "127.0.0.1");
  const actualFetch = globalThis.fetch;
  const originalKey = process.env.GOOGLE_BOOKS_API_KEY;
  const calls: string[] = [];
  try {
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const root = `http://127.0.0.1:${address.port}`;
    const verifier = opaqueCode();
    const proof = loginChallenge(verifier);
    const session = await exchangeHandoff(await createHandoff(user.id, proof), proof);
    assert.ok(session);
    process.env.GOOGLE_BOOKS_API_KEY = "fake-catalog-test-key";
    t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      calls.push(url.hostname);
      if (url.hostname === "openlibrary.org") return Response.json({ docs: [], numFound: 0 });
      if (url.hostname === "www.googleapis.com") return Response.json({
        totalItems: 1, items: [{
          id: "test-backup", volumeInfo: {
            title: "Beyond the First Catalog", authors: ["Test Writer"],
            categories: ["Mystery"], pageCount: 280, publishedDate: "2025",
            description: "A fixture book from the backup catalog.",
            industryIdentifiers: [{ type: "ISBN_13", identifier: "9781234567897" }],
            imageLinks: { thumbnail: "http://books.google.com/books/content?id=test-backup&img=1" },
          },
        }],
      });
      throw new Error(`Unexpected outbound request: ${url.hostname}`);
    });
    const response = await actualFetch(`${root}/api/catalog/search?q=Beyond%20the%20First%20Catalog`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    assert.equal(response.status, 200);
    const result = SearchCatalogResponse.parse(await response.json());
    assert.equal(result.length, 1);
    assert.equal(result[0].source, "google_books");
    assert.equal(result[0].title, "Beyond the First Catalog");
    assert.equal(result[0].author, "Test Writer");
    assert.equal(result[0].genre, "Mystery");
    assert.equal(result[0].pages, 280);
    assert.equal(result[0].publishedYear, 2025);
    assert.equal(result[0].isbn, "9781234567897");
    assert.equal(result[0].description, "A fixture book from the backup catalog.");
    assert.equal(result[0].coverUrl, "https://books.google.com/books/content?id=test-backup&img=1");
    assert.equal(result[0].openLibraryId, null);
    assert.deepEqual(calls, ["openlibrary.org", "www.googleapis.com"]);

    const unauthorized = await actualFetch(`${root}/api/catalog/search?q=Beyond`);
    assert.equal(unauthorized.status, 401);
    assert.equal(calls.length, 2, "anonymous users cannot trigger provider requests");
  } finally {
    t.mock.restoreAll();
    if (originalKey === undefined) delete process.env.GOOGLE_BOOKS_API_KEY;
    else process.env.GOOGLE_BOOKS_API_KEY = originalKey;
    await new Promise<void>(resolve => server.close(() => resolve()));
    await db.delete(usersTable).where(eq(usersTable.id, user.id));
  }
});
