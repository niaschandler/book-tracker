import assert from "node:assert/strict";
import { after, test } from "node:test";
import { sql } from "drizzle-orm";
import { authorBiosTable, db, pool } from "@workspace/db";
import { createAuthorBioLookup } from "./author-bios";

after(async () => { await pool.end(); });

test("a second Frank Herbert book reuses the saved bio without Wikipedia or a duplicate row", async t => {
  const wikipedia = t.mock.method(globalThis, "fetch", async (_input: string | URL | Request, _init?: RequestInit) => Response.json({
    type: "standard",
    title: "Frank Herbert",
    extract: "Frank Herbert was an American science-fiction author best known for Dune.",
    content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Frank_Herbert" } },
  }));

  await db.transaction(async tx => {
    // Shadow only this table on this connection: never touch existing author cache rows.
    await tx.execute(sql`CREATE TEMP TABLE author_bios (LIKE public.author_bios INCLUDING ALL) ON COMMIT DROP`);
    await tx.execute(sql`SET LOCAL search_path = pg_temp, public`);
    const lookup = createAuthorBioLookup(tx);
    const firstBook = { title: "Dune", author: "Frank Herbert" };
    const secondBook = { title: "Dune Messiah", author: "  Frank Herbert  " };

    const saved = await lookup(firstBook.author);
    assert.equal(saved.status, "found");
    assert.equal(saved.authorKey, "frank herbert");
    assert.equal(wikipedia.mock.callCount(), 1);
    assert.equal(wikipedia.mock.calls[0].arguments[0], "https://en.wikipedia.org/api/rest_v1/page/summary/Frank%20Herbert");
    assert.match(new Headers(wikipedia.mock.calls[0].arguments[1]?.headers).get("User-Agent") ?? "", /ReadingRoom/);

    // Use a new lookup instance so only the persisted row can satisfy the second book.
    const requested = await createAuthorBioLookup(tx)(secondBook.author);
    assert.deepEqual(requested, saved);
    assert.equal(wikipedia.mock.callCount(), 1, "the second book must not call Wikipedia again");
    const rows = await tx.select().from(authorBiosTable);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].summary, saved.summary);
    assert.equal(rows[0].wikiUrl, saved.wikiUrl);
  });
});
