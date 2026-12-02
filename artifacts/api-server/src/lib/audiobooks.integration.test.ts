import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { authorsTable, bookAudiobooksTable, booksTable, db, pool, readingLogTable, usersTable } from "@workspace/db";
import { GetBookResponse } from "@workspace/api-zod";
import app from "../app";
import { createHandoff, exchangeHandoff } from "./replit-session";
import { loginChallenge, opaqueCode } from "./auth-policy";
import { cleanAudiobookTitle, matchAudiobook } from "./audiobook-matching";
import { createLibraryBook } from "./library";
import { normalizeBookInput } from "./book-validation";
import { checkAudiobook } from "./audiobooks";

after(async () => { await pool.end(); });
const fixture = JSON.parse(await readFile(new URL("./fixtures/itunes-project-hail-mary.json", import.meta.url), "utf8"));

test("matching normalizes editions and subtitles, filters authors, and breaks ties by release", () => {
  assert.equal(cleanAudiobookTitle("Project Hail Mary: A Novel (Unabridged)"), "project hail mary");
  assert.equal(cleanAudiobookTitle("  PROJECT HAIL MARY! (Abridged) "), "project hail mary");
  assert.equal(matchAudiobook(fixture, "Project Hail Mary", "Andy Weir")?.collectionId, 1565808256);
  assert.equal(matchAudiobook(fixture, "Project Hail Mary", "Another Writer"), null);
  assert.equal(matchAudiobook(fixture, "Unrelated Title", "Andy Weir"), null);
  const base = { artistName: "Andy Weir", collectionName: "Project Hail Mary (Unabridged)" };
  assert.equal(matchAudiobook({ results: [
    { ...base, collectionId: 1, releaseDate: "2022-01-01" },
    { ...base, collectionId: 2, releaseDate: "2021-01-01" },
    { ...base, collectionId: 3, collectionName: "Project Hail Mary", releaseDate: "2020-01-01" },
  ] }, "Project Hail Mary", "Andy Weir")?.collectionId, 2);
  // Live iTunes shapes: a same-surname prequel must not beat the real book, and abridged loses to full.
  assert.equal(matchAudiobook({ results: [
    { collectionId: 10, collectionName: "Dune: The Butlerian Jihad", artistName: "Brian Herbert & Kevin J. Anderson", releaseDate: "2002-01-01" },
    { collectionId: 11, collectionName: "Dune", artistName: "Frank Herbert", releaseDate: "2007-01-01" },
  ] }, "Dune", "Frank Herbert")?.collectionId, 11);
  assert.equal(matchAudiobook({ results: [
    { collectionId: 20, collectionName: "The Hobbit (Abridged)", artistName: "J. R. R. Tolkien", releaseDate: "2001-01-01" },
    { collectionId: 21, collectionName: "The Hobbit", artistName: "J. R. R. Tolkien", releaseDate: "2012-01-01" },
  ] }, "The Hobbit", "J.R.R. Tolkien")?.collectionId, 21);
  assert.equal(matchAudiobook({ results: [
    { collectionId: 30, collectionName: "Why We Can't Wait", artistName: "Martin Luther King" },
  ] }, "Why We Can't Wait", "Martin Luther King Jr.")?.collectionId, 30);
  assert.throws(() => matchAudiobook({ error: "unavailable" }, "Project Hail Mary", "Andy Weir"));
});

test("detail checks Apple once, caches matches and misses, retries errors, and isolates readers", async t => {
  const suffix = randomUUID();
  const users: number[] = [];
  const catalogIds: number[] = [];
  const ownAuthors: string[] = [];
  const realFetch = globalThis.fetch;
  let appleCalls = 0;
  let mode: "found" | "missing" | "error" | "timeout" | "malformed" = "found";
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname !== "itunes.apple.com") {
      assert.equal(url.hostname, "127.0.0.1", "tests must never call an external service");
      return realFetch(input, init);
    }
    appleCalls++;
    assert.equal(url.pathname, "/search");
    assert.equal(url.searchParams.get("media"), "audiobook");
    assert.equal(url.searchParams.get("entity"), "audiobook");
    assert.equal(url.searchParams.get("country"), "us");
    assert.equal(url.searchParams.get("limit"), "10");
    assert.ok(init?.signal, "Apple requests must have a timeout signal");
    if (mode === "error") return new Response(null, { status: 503 });
    if (mode === "timeout") throw new DOMException("Timed out", "TimeoutError");
    if (mode === "malformed") return Response.json({ message: "bad response" });
    if (mode === "found") assert.equal(url.searchParams.get("term"), "Project Hail Mary Andy Weir");
    return Response.json(mode === "missing" ? { results: [] } : fixture);
  });
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing test server address");
    const root = `http://127.0.0.1:${address.port}`;
    async function reader() {
      const [user] = await db.insert(usersTable).values({ clerkUserId: `audiobooks:${randomUUID()}` }).returning();
      users.push(user.id);
      const verifier = opaqueCode();
      const handoff = await createHandoff(user.id, loginChallenge(verifier));
      const session = await exchangeHandoff(handoff, loginChallenge(verifier));
      assert.ok(session);
      return { id: user.id, headers: { Authorization: `Bearer ${session.token}` } };
    }
    const owner = await reader();
    const other = await reader();
    async function book(title: string, author = `Audiobook fixture author ${suffix}`) {
      const existingAuthors = await db.select().from(authorsTable).where(eq(authorsTable.displayName, author));
      const row = await createLibraryBook(owner.id, normalizeBookInput({ title, author, status: "want_to_read" }));
      catalogIds.push(row.catalogBookId);
      if (!existingAuthors.length) ownAuthors.push(author);
      return row;
    }
    const hailMary = await book("Project Hail Mary", "Andy Weir");
    assert.equal((await realFetch(`${root}/api/books/${hailMary.id}`)).status, 401);
    assert.equal((await realFetch(`${root}/api/books/${hailMary.id}`, { headers: other.headers })).status, 404);
    assert.equal(appleCalls, 0, "unauthorized readers must not trigger Apple checks");
    const responses = await Promise.all(Array.from({ length: 3 }, () =>
      realFetch(`${root}/api/books/${hailMary.id}`, { headers: owner.headers })));
    for (const response of responses) {
      assert.equal(response.status, 200);
      const detail = GetBookResponse.parse(await response.json());
      assert.ok(detail.audiobook);
      assert.equal(detail.audiobook.found, true);
      assert.equal(detail.audiobook.appleCollectionId, 1565808256);
      assert.equal(detail.audiobook.price, 25.99);
      assert.equal(detail.audiobook.currency, "USD");
      assert.ok(detail.audiobook.previewUrl?.startsWith("https://"));
    }
    const saved = await db.select().from(bookAudiobooksTable).where(eq(bookAudiobooksTable.bookId, hailMary.catalogBookId));
    assert.equal(saved.length, 1);
    assert.equal(saved[0].found, true);
    assert.equal(saved[0].appleCollectionId, 1565808256);
    assert.equal(Number(saved[0].price), 25.99);
    assert.equal(appleCalls, 1, "concurrent detail visits share one lookup");
    await realFetch(`${root}/api/books/${hailMary.id}`, { headers: owner.headers });
    assert.equal(appleCalls, 1, "a saved match must never be checked again");

    mode = "missing";
    const missing = await book(`No audiobook ${suffix}`);
    assert.equal((await checkAudiobook(missing))?.found, false);
    const afterMiss = appleCalls;
    assert.equal((await checkAudiobook(missing))?.found, false);
    assert.equal(appleCalls, afterMiss, "a saved miss must never be checked again");

    for (const failure of ["error", "timeout", "malformed"] as const) {
      mode = failure;
      const retryable = await book(`Retry ${failure} ${suffix}`);
      const response = await realFetch(`${root}/api/books/${retryable.id}`, { headers: owner.headers });
      assert.equal(response.status, 200, "Apple failures must not break the book detail page");
      assert.equal(GetBookResponse.parse(await response.json()).audiobook, null);
      assert.equal((await db.select().from(bookAudiobooksTable).where(eq(bookAudiobooksTable.bookId, retryable.catalogBookId))).length, 0);
      mode = "missing";
      assert.equal((await checkAudiobook(retryable))?.found, false, "failed checks can retry on the next visit");
    }
    await db.delete(readingLogTable).where(eq(readingLogTable.id, hailMary.id));
    await db.delete(booksTable).where(eq(booksTable.id, hailMary.catalogBookId));
    assert.equal((await db.select().from(bookAudiobooksTable).where(eq(bookAudiobooksTable.bookId, hailMary.catalogBookId))).length, 0);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    t.mock.restoreAll();
    if (users.length) await db.delete(usersTable).where(inArray(usersTable.id, users));
    if (catalogIds.length) await db.delete(booksTable).where(inArray(booksTable.id, catalogIds));
    if (ownAuthors.length) await db.delete(authorsTable).where(inArray(authorsTable.displayName, ownAuthors));
  }
});
