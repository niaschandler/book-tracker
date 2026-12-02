import { and, desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { booksTable, db, readingLogTable, weatherPicksTable } from "@workspace/db";
import { requireReader as requireAuth } from "../middlewares/replitSession";
import { listLibraryBooks } from "../lib/library";
import { fetchCurrentWeather, PlaceNotFound, recommendForWeather } from "../lib/weather-pick";

const router: IRouter = Router();

async function recentPicks(userId: number) {
  return db.select({
    id: weatherPicksTable.id,
    city: weatherPicksTable.city,
    temperatureC: weatherPicksTable.temperatureC,
    condition: weatherPicksTable.condition,
    mood: weatherPicksTable.mood,
    createdAt: weatherPicksTable.createdAt,
    bookTitle: booksTable.title,
    libraryBookId: readingLogTable.id,
  }).from(weatherPicksTable)
    .leftJoin(booksTable, eq(booksTable.id, weatherPicksTable.bookId))
    .leftJoin(readingLogTable, and(eq(readingLogTable.bookId, weatherPicksTable.bookId), eq(readingLogTable.userId, weatherPicksTable.userId)))
    .where(eq(weatherPicksTable.userId, userId))
    .orderBy(desc(weatherPicksTable.createdAt))
    .limit(5);
}

/** Server-side only: the browser never calls Open-Meteo. */
router.post("/weather-pick", requireAuth, async (req, res): Promise<void> => {
  const city = typeof req.body?.city === "string" ? req.body.city.trim() : "";
  if (!city || city.length > 100) {
    res.status(400).json({ error: "Enter a city (up to 100 characters)." });
    return;
  }
  const userId = res.locals.userId as number;
  let weather;
  try {
    weather = await fetchCurrentWeather(city);
  } catch (error) {
    if (error instanceof PlaceNotFound) {
      res.status(404).json({ error: "We couldn't find that place. Try a nearby city." });
      return;
    }
    req.log?.warn({ err: error }, "Open-Meteo unavailable");
    res.status(502).json({ error: "We couldn't check the weather right now. Try again in a minute." });
    return;
  }

  const pick = recommendForWeather(weather, await listLibraryBooks(userId));
  await db.insert(weatherPicksTable).values({
    userId,
    bookId: pick.book?.catalogBookId ?? null,
    city: weather.city,
    temperatureC: weather.temperatureC,
    weatherCode: weather.weatherCode,
    condition: pick.condition,
    mood: pick.mood,
  });

  res.json({
    weather: { city: weather.city, temperatureC: weather.temperatureC, weatherCode: weather.weatherCode, condition: pick.condition },
    mood: pick.mood,
    reason: pick.reason,
    book: pick.book && {
      id: pick.book.id, title: pick.book.title, authors: pick.book.authors,
      pages: pick.book.pages, coverUrl: pick.book.coverUrl, genre: pick.book.genre,
    },
    recent: await recentPicks(userId),
  });
});

router.get("/weather-picks", requireAuth, async (_req, res): Promise<void> => {
  res.json({ recent: await recentPicks(res.locals.userId as number) });
});

export default router;
