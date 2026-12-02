import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { after, test } from "node:test";
import { and, eq, inArray, notExists } from "drizzle-orm";
import {
  authorsTable, bookAuthorsTable, booksTable, db, pool, readingLogTable, usersTable,
} from "@workspace/db";
import app from "../app";
import { loginChallenge, opaqueCode } from "./auth-policy";
import { createHandoff, exchangeHandoff } from "./replit-session";

after(async () => { await pool.end(); });

test('Given Dune is on my shelf, adding Dune again reports a duplicate and saves no second row', async () => {
  const [user] = await db.insert(usersTable).values({
    clerkUserId: `duplicate-book-test:${randomUUID()}`,
    username: "Duplicate book test reader",
  }).returning();
  const [existingAuthor] = await db.select({ id: authorsTable.id }).from(authorsTable)
    .where(eq(authorsTable.displayName, "Frank Herbert"));
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const root = `http://127.0.0.1:${address.port}`;
    const verifier = opaqueCode();
    const proof = loginChallenge(verifier);
    const session = await exchangeHandoff(await createHandoff(user.id, proof), proof);
    assert.ok(session);
    const headers = {
      "Content-Type": "application/json", Authorization: `Bearer ${session.token}`,
    };
    const body = JSON.stringify({
      title: "Dune", author: "Frank Herbert", status: "want_to_read", isOwned: true,
      isbn: "9780441172719", openLibraryId: "/works/OL893415W",
    });
    const first = await fetch(`${root}/api/books`, { method: "POST", headers, body });
    assert.equal(first.status, 201, "the first Dune must be saved successfully");
    const saved = await first.json() as { id: number; title: string };
    assert.equal(saved.title, "Dune");
    const before = await db.select().from(readingLogTable).where(eq(readingLogTable.userId, user.id));
    assert.equal(before.length, 1);

    const duplicate = await fetch(`${root}/api/books`, { method: "POST", headers, body });
    const duplicateBody = await duplicate.json() as { error?: string };
    const list = await fetch(`${root}/api/books`, { headers });
    assert.equal(list.status, 200);
    const visible = await list.json() as Array<{ id: number }>;
    const stored = await db.select().from(readingLogTable).where(eq(readingLogTable.userId, user.id));
    // Check the persisted rows as well as the response: hiding a second row in
    // the list or returning an error after saving it must not pass this test.
    assert.deepEqual({
      status: duplicate.status,
      friendlyDuplicateMessage: typeof duplicateBody.error === "string"
        && /duplicate|already.*(?:shelf|library|added|exists)/i.test(duplicateBody.error),
      visibleIds: visible.map(book => book.id),
      storedIds: stored.map(book => book.id),
      catalogIds: stored.map(book => book.bookId),
    }, {
      status: 409,
      friendlyDuplicateMessage: true,
      visibleIds: [saved.id],
      storedIds: [before[0].id],
      catalogIds: [before[0].bookId],
    });
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    // Scope cleanup to this test reader, even when the duplicate assertion fails.
    const rows = await db.select({ bookId: readingLogTable.bookId }).from(readingLogTable)
      .where(eq(readingLogTable.userId, user.id));
    await db.delete(usersTable).where(eq(usersTable.id, user.id));
    if (rows.length) {
      await db.delete(booksTable).where(and(
        inArray(booksTable.id, rows.map(row => row.bookId)),
        notExists(db.select().from(readingLogTable).where(eq(readingLogTable.bookId, booksTable.id))),
      ));
    }
    if (!existingAuthor) {
      await db.delete(authorsTable).where(and(
        eq(authorsTable.displayName, "Frank Herbert"),
        notExists(db.select().from(bookAuthorsTable).where(eq(bookAuthorsTable.authorId, authorsTable.id))),
      ));
    }
  }
});
