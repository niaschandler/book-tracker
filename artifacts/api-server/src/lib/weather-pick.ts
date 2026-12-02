/**
 * Weather-matched pick: turn Open-Meteo's current weather into a reading mood,
 * then choose a book from the reader's Want to Read shelf.
 * Open-Meteo is called only from the server (no API key needed).
 */

export type WeatherCondition = "clear" | "cloudy" | "fog" | "rain" | "snow" | "storm";
export type ReadingMood = "cozy" | "light" | "any";

export interface CurrentWeather {
  city: string;
  temperatureC: number;
  weatherCode: number;
}

type PickableBook = { status: string; pages: number | null };

/** WMO weather codes, as documented at https://open-meteo.com/en/docs */
export function conditionFromCode(code: number): WeatherCondition {
  if (code >= 95) return "storm";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if (code === 45 || code === 48) return "fog";
  if (code <= 1) return "clear";
  return "cloudy";
}

export function moodForWeather(weather: CurrentWeather): ReadingMood {
  const condition = conditionFromCode(weather.weatherCode);
  if (["rain", "snow", "storm", "fog"].includes(condition) || weather.temperatureC < 10) return "cozy";
  if ((condition === "clear" && weather.temperatureC >= 18) || weather.temperatureC >= 27) return "light";
  return "any";
}

const reasons: Record<ReadingMood, (w: CurrentWeather, c: WeatherCondition) => string> = {
  cozy: (w, c) => `It's ${Math.round(w.temperatureC)}°C and ${c === "clear" || c === "cloudy" ? "chilly" : c === "storm" ? "stormy" : c === "fog" ? "foggy" : c === "snow" ? "snowing" : "raining"} in ${w.city}. Settle in with the longest book on your list.`,
  light: (w) => `It's ${Math.round(w.temperatureC)}°C and bright in ${w.city}. Take something short outside.`,
  any: (w) => `It's ${Math.round(w.temperatureC)}°C and mild in ${w.city}. Any book on your list will do, so here's one.`,
};

/**
 * Pick a Want to Read book for this weather.
 * cozy → longest book with a page count; light → shortest; any → random.
 * Falls back to any Want to Read book when none have a page count.
 * The caller must supply only the authenticated reader's library.
 */
export function recommendForWeather<T extends PickableBook>(
  weather: CurrentWeather, books: readonly T[], random: () => number = Math.random,
): { condition: WeatherCondition; mood: ReadingMood; reason: string; book: T | null } {
  const condition = conditionFromCode(weather.weatherCode);
  const mood = moodForWeather(weather);
  const waiting = books.filter(b => b.status === "want_to_read");
  const withPages = waiting.filter((b): b is T & { pages: number } => b.pages !== null);
  let book: T | null = null;
  if (mood !== "any" && withPages.length) {
    book = withPages.reduce((best, b) => (mood === "cozy" ? b.pages > best.pages : b.pages < best.pages) ? b : best);
  } else if (waiting.length) {
    book = waiting[Math.floor(random() * waiting.length)];
  }
  return { condition, mood, reason: reasons[mood](weather, condition), book };
}

export class PlaceNotFound extends Error {}
export class WeatherUnavailable extends Error {}

const USER_AGENT = "ReadingRoom/1.0 (CodeMates class project; book-tracker)";

/** Geocode a place name, then read its current weather. Both calls go to Open-Meteo. */
export async function fetchCurrentWeather(place: string, fetchImpl: typeof fetch = fetch): Promise<CurrentWeather> {
  const headers = { "User-Agent": USER_AGENT };
  let geo: Response;
  try {
    geo = await fetchImpl(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place)}&count=1&language=en&format=json`,
      { headers, signal: AbortSignal.timeout(8000) });
  } catch { throw new WeatherUnavailable("Open-Meteo geocoding did not respond."); }
  if (!geo.ok) throw new WeatherUnavailable(`Open-Meteo geocoding returned ${geo.status}.`);
  const found = (await geo.json() as { results?: { name: string; latitude: number; longitude: number; admin1?: string; country_code?: string }[] }).results?.[0];
  if (!found) throw new PlaceNotFound(`No place called "${place}".`);

  let forecast: Response;
  try {
    forecast = await fetchImpl(`https://api.open-meteo.com/v1/forecast?latitude=${found.latitude}&longitude=${found.longitude}&current=temperature_2m,weather_code&timezone=auto`,
      { headers, signal: AbortSignal.timeout(8000) });
  } catch { throw new WeatherUnavailable("Open-Meteo forecast did not respond."); }
  if (!forecast.ok) throw new WeatherUnavailable(`Open-Meteo forecast returned ${forecast.status}.`);
  const current = (await forecast.json() as { current?: { temperature_2m?: number; weather_code?: number } }).current;
  if (typeof current?.temperature_2m !== "number" || typeof current.weather_code !== "number") {
    throw new WeatherUnavailable("Open-Meteo returned no current weather.");
  }
  const city = [found.name, found.admin1].filter(Boolean).join(", ");
  return { city, temperatureC: current.temperature_2m, weatherCode: current.weather_code };
}
