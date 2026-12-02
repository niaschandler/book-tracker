import assert from "node:assert/strict";
import test, { after } from "node:test";
import express from "express";
import pino from "pino";
import pinoHttp from "pino-http";
import { and, eq } from "drizzle-orm";
import {
  appAuthSessionsTable,
  db,
  favoriteBookstoresTable,
  pool,
  usersTable,
} from "@workspace/db";
import { replitSession } from "../middlewares/replitSession";
import { createBookstoresRouter } from "../routes/bookstores";
import { opaqueCode, sessionHash } from "./auth-policy";

after(async () => { await pool.end(); });

test("bookstore search and favorites require sign-in and remain private per reader", async (t) => {
  const suffix = opaqueCode();
  const users = await db.insert(usersTable).values([
    { clerkUserId: `bookstore-reader-a:${suffix}` },
    { clerkUserId: `bookstore-reader-b:${suffix}` },
  ]).returning();
  const tokens = [opaqueCode(), opaqueCode()].map((value) => `bt_${value}`);
  const now = new Date(Date.now() + 60_000);
  await db.insert(appAuthSessionsTable).values(users.map((user, index) => ({
    tokenHash: sessionHash(tokens[index]),
    userId: user.id,
    expiresAt: now,
  })));

  const bookstore = {
    placeId: "ChIJ-fixture-bookstore",
    name: "Fixture Books",
    address: "7 Test Street",
    mapsUrl: "https://www.google.com/maps/dir/?api=1&destination=Fixture+Books%2C+7+Test+Street&destination_place_id=ChIJ-fixture-bookstore",
  };
  let zipSearchCount = 0;
  let shouldFailSearch = false;
  const places = {
    searchNearby: async () => [bookstore],
    searchByZip: async (zip: string) => {
      zipSearchCount += 1;
      if (shouldFailSearch) throw new Error("provider failure");
      return zip === "00000" ? [] : [bookstore];
    },
    getDetails: async (placeId: string) => placeId === bookstore.placeId ? bookstore : null,
  };
  const app = express();
  app.use(pinoHttp({
    autoLogging: false,
    logger: pino(),
    serializers: {
      req: (request) => ({
        method: request.method,
        url: request.url?.split("?")[0],
      }),
    },
  }));
  app.use(express.json());
  app.use(replitSession);
  app.use("/api/bookstores", createBookstoresRouter(places));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test server address");
  const root = `http://127.0.0.1:${address.port}`;
  const call = (path: string, token?: string, init: RequestInit = {}) => fetch(root + path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });

  try {
    await t.test("rejects signed-out search and favorites requests", async () => {
      assert.equal((await call("/api/bookstores/search", undefined, {
        method: "POST", body: JSON.stringify({ zip: "98101" }),
      })).status, 401);
      assert.equal((await call("/api/bookstores/favorites")).status, 401);
    });

    await t.test("routes coordinate and ZIP searches and rejects invalid ZIP input", async () => {
      const nearby = await call("/api/bookstores/search", tokens[0], {
        method: "POST", body: JSON.stringify({ latitude: 47.61, longitude: -122.33 }),
      });
      assert.equal(nearby.status, 200);
      assert.deepEqual(await nearby.json(), [bookstore]);

      const zip = await call("/api/bookstores/search", tokens[0], {
        method: "POST", body: JSON.stringify({ zip: "98101" }),
      });
      assert.equal(zip.status, 200);
      assert.deepEqual(await zip.json(), [bookstore]);
      assert.equal((await call("/api/bookstores/search", tokens[0], {
        method: "POST", body: JSON.stringify({ zip: "98A01" }),
      })).status, 400);
      assert.equal(zipSearchCount, 1);

      const empty = await call("/api/bookstores/search", tokens[0], {
        method: "POST", body: JSON.stringify({ zip: "00000" }),
      });
      assert.equal(empty.status, 200);
      assert.deepEqual(await empty.json(), []);
    });

    await t.test("reports provider errors without returning provider details", async () => {
      shouldFailSearch = true;
      const result = await call("/api/bookstores/search", tokens[0], {
        method: "POST", body: JSON.stringify({ zip: "98101" }),
      });
      assert.equal(result.status, 502);
      assert.deepEqual(await result.json(), {
        error: "Bookstore search is temporarily unavailable. Please try again.",
      });
    });

    await t.test("favorites persist across requests and are isolated by reader", async () => {
      const saved = await call("/api/bookstores/favorites", tokens[0], {
        method: "POST", body: JSON.stringify({ placeId: bookstore.placeId }),
      });
      assert.equal(saved.status, 201);
      assert.deepEqual(await saved.json(), { placeId: bookstore.placeId, saved: true });

      const duplicate = await call("/api/bookstores/favorites", tokens[0], {
        method: "POST", body: JSON.stringify({ placeId: bookstore.placeId }),
      });
      assert.equal(duplicate.status, 201);

      // A fresh request rehydrates current details from the persisted place ID.
      const refreshed = await call("/api/bookstores/favorites", tokens[0]);
      assert.equal(refreshed.headers.get("cache-control"), "private, no-store");
      assert.deepEqual(await refreshed.json(), [bookstore]);

      const otherReader = await call("/api/bookstores/favorites", tokens[1]);
      assert.deepEqual(await otherReader.json(), []);
      const stored = await db.select().from(favoriteBookstoresTable).where(
        eq(favoriteBookstoresTable.userId, users[0].id),
      );
      assert.equal(stored.length, 1);
      assert.deepEqual(Object.keys(stored[0]).sort(), ["createdAt", "placeId", "userId"]);

      const otherReaderRemove = await call("/api/bookstores/favorites/remove", tokens[1], {
        method: "POST", body: JSON.stringify({ placeId: bookstore.placeId }),
      });
      assert.deepEqual(await otherReaderRemove.json(), { placeId: bookstore.placeId, saved: false });
      assert.deepEqual(await (await call("/api/bookstores/favorites", tokens[0])).json(), [bookstore]);

      const removed = await call("/api/bookstores/favorites/remove", tokens[0], {
        method: "POST", body: JSON.stringify({ placeId: bookstore.placeId }),
      });
      assert.deepEqual(await removed.json(), { placeId: bookstore.placeId, saved: false });
      assert.deepEqual(await (await call("/api/bookstores/favorites", tokens[0])).json(), []);
    });
  } finally {
    server.close();
    await db.delete(usersTable).where(and(eq(usersTable.id, users[0].id), eq(usersTable.clerkUserId, users[0].clerkUserId)));
    await db.delete(usersTable).where(eq(usersTable.id, users[1].id));
  }
});
