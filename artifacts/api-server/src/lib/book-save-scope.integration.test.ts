import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { after, test } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { authorsTable, booksTable, db, pool, readingLogTable, usersTable } from "@workspace/db";
import app from "../app";
import { loginChallenge, opaqueCode } from "./auth-policy";
import { createHandoff, exchangeHandoff } from "./replit-session";

after(async () => { await pool.end(); });

test("duplicate saves preserve reader isolation, legitimate editions, and existing private data", async () => {
  const suffix = randomUUID();
  const title = `Edition test ${suffix}`;
  const author = `Edition author ${suffix}`;
  const users = await db.insert(usersTable).values([
    { clerkUserId: `book-save-a:${suffix}` },
    { clerkUserId: `book-save-b:${suffix}` },
  ]).returning();
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const root = `http://127.0.0.1:${address.port}`;
    const tokens = await Promise.all(users.map(async user => {
      const proof = loginChallenge(opaqueCode());
      const session = await exchangeHandoff(await createHandoff(user.id, proof), proof);
      assert.ok(session);
      return session.token;
    }));
    const call = (reader: number, path: string, body?: unknown, method = "POST") => fetch(root + path, {
      method: body === undefined ? "GET" : method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokens[reader]}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const input = {
      title, author, isbn: "9780441172719", openLibraryId: "/works/OL893415W",
      status: "read", rating: 5, notes: "Keep my private notes", isOwned: true,
    };
    const first = await call(0, "/api/books", input);
    assert.equal(first.status, 201);
    const saved = await first.json() as { id: number };
    const star = await call(0, `/api/books/${saved.id}/star`, { starred: true }, "PUT");
    assert.equal(star.status, 200);
    const before = await (await call(0, `/api/books/${saved.id}`)).json();

    const duplicate = await call(0, "/api/books", {
      ...input, isbn: "978-0-441-17271-9", notes: "Must not replace notes", rating: 1,
    });
    assert.equal(duplicate.status, 409);
    assert.match((await duplicate.json() as { error: string }).error, /already on your shelf/i);
    assert.deepEqual(await (await call(0, `/api/books/${saved.id}`)).json(), before);
    assert.equal((await db.select().from(booksTable).where(eq(booksTable.title, title))).length, 1,
      "rejected save must not leave a catalog row");

    assert.equal((await call(1, "/api/books", input)).status, 201, "another reader can add the same edition");
    assert.equal((await call(0, "/api/books", { ...input, isbn: "9780593099322" })).status, 201,
      "a different ISBN is a legitimate edition even with the same work ID");
    const manual = { title: `${title} manual`, author, status: "want_to_read" };
    assert.equal((await call(0, "/api/books", manual)).status, 201);
    assert.equal((await call(0, "/api/books", { ...manual, title: `  ${manual.title.toUpperCase()}  ` })).status, 409);
    assert.equal((await call(0, "/api/books", { ...manual, author: `${author} II` })).status, 201,
      "same title by a different author is not a duplicate");
    assert.equal((await db.select().from(readingLogTable).where(eq(readingLogTable.userId, users[0].id))).length, 4);
    assert.equal((await db.select().from(readingLogTable).where(eq(readingLogTable.userId, users[1].id))).length, 1);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    await db.delete(usersTable).where(inArray(usersTable.id, users.map(user => user.id)));
    await db.delete(booksTable).where(inArray(booksTable.title, [title, `${title} manual`]));
    await db.delete(authorsTable).where(inArray(authorsTable.displayName, [author, `${author} II`]));
  }
});
