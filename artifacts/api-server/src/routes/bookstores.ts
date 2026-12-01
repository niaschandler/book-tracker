import { and, desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  ListBookstoreFavoritesResponse,
  RemoveBookstoreFavoriteBody,
  RemoveBookstoreFavoriteResponse,
  SaveBookstoreFavoriteBody,
  SaveBookstoreFavoriteResponse,
  SearchBookstoresBody,
  SearchBookstoresResponse,
} from "@workspace/api-zod";
import { db, favoriteBookstoresTable } from "@workspace/db";
import { requireReader } from "../middlewares/replitSession";
import {
  googlePlaces,
  PlacesApiError,
  PlacesNotConfiguredError,
  type BookstorePlace,
} from "../lib/google-places";

export function createBookstoresRouter(places = googlePlaces): IRouter {
  const router: IRouter = Router();
  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "private, no-store");
    next();
  });
  router.use(requireReader);

  router.post("/search", async (req, res): Promise<void> => {
    const parsed = SearchBookstoresBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Enter a valid five-digit ZIP code or location." });
      return;
    }

    try {
      const results = "zip" in parsed.data
        ? await places.searchByZip(parsed.data.zip)
        : await places.searchNearby(
            parsed.data.latitude,
            parsed.data.longitude,
            parsed.data.radiusMeters ?? 5000,
          );
      res.setHeader("Cache-Control", "private, no-store");
      res.json(SearchBookstoresResponse.parse(results));
    } catch (error) {
      if (error instanceof PlacesNotConfiguredError) {
        res.status(503).json({ error: "Bookstore search is not configured yet." });
        return;
      }
      req.log.warn(
        { providerStatus: error instanceof PlacesApiError ? error.providerStatus : undefined },
        "Google Places bookstore search failed",
      );
      res.status(502).json({ error: "Bookstore search is temporarily unavailable. Please try again." });
    }
  });

  router.get("/favorites", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const rows = await db.select({ placeId: favoriteBookstoresTable.placeId })
        .from(favoriteBookstoresTable)
        .where(eq(favoriteBookstoresTable.userId, res.locals.userId as number))
        .orderBy(desc(favoriteBookstoresTable.createdAt));
      const details = await Promise.all(rows.map((row) => places.getDetails(row.placeId)));
      res.json(ListBookstoreFavoritesResponse.parse(
        details.filter((place): place is BookstorePlace => place !== null),
      ));
    } catch (error) {
      if (error instanceof PlacesNotConfiguredError) {
        res.status(503).json({ error: "Saved bookstore details are not configured yet." });
        return;
      }
      req.log.warn(
        { providerStatus: error instanceof PlacesApiError ? error.providerStatus : undefined },
        "Google Places favorite details lookup failed",
      );
      res.status(502).json({ error: "Saved bookstore details are temporarily unavailable. Please try again." });
    }
  });

  router.post("/favorites", async (req, res): Promise<void> => {
    const parsed = SaveBookstoreFavoriteBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Choose a valid bookstore to save." });
      return;
    }
    const userId = res.locals.userId as number;
    const placeId = parsed.data.placeId;
    try {
      const [existing] = await db.select({ placeId: favoriteBookstoresTable.placeId })
        .from(favoriteBookstoresTable)
        .where(and(
          eq(favoriteBookstoresTable.userId, userId),
          eq(favoriteBookstoresTable.placeId, placeId),
        ));
      if (existing) {
        res.status(201).json(SaveBookstoreFavoriteResponse.parse({ placeId, saved: true }));
        return;
      }
      const place = await places.getDetails(placeId);
      if (!place) {
        res.status(404).json({ error: "That bookstore could not be found." });
        return;
      }
      await db.insert(favoriteBookstoresTable)
        .values({ userId, placeId })
        .onConflictDoNothing();
      res.status(201).json(SaveBookstoreFavoriteResponse.parse({ placeId, saved: true }));
    } catch (error) {
      if (error instanceof PlacesNotConfiguredError) {
        res.status(503).json({ error: "Saving bookstores is not configured yet." });
        return;
      }
      req.log.warn(
        { providerStatus: error instanceof PlacesApiError ? error.providerStatus : undefined },
        "Google Places favorite validation failed",
      );
      res.status(502).json({ error: "The bookstore could not be verified. Please try again." });
    }
  });

  router.post("/favorites/remove", async (req, res): Promise<void> => {
    const parsed = RemoveBookstoreFavoriteBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Choose a valid bookstore to remove." });
      return;
    }
    const placeId = parsed.data.placeId;
    await db.delete(favoriteBookstoresTable).where(and(
      eq(favoriteBookstoresTable.userId, res.locals.userId as number),
      eq(favoriteBookstoresTable.placeId, placeId),
    ));
    res.json(RemoveBookstoreFavoriteResponse.parse({ placeId, saved: false }));
  });

  return router;
}

export default createBookstoresRouter();
