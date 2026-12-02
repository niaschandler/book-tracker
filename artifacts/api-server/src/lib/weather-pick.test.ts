import assert from "node:assert/strict";
import { test } from "node:test";
import { recommendForWeather, type CurrentWeather } from "./weather-pick";

test("a cold, rainy day in Berkeley recommends the longest Want to Read book, never one already read", () => {
  // Pretend Open-Meteo already answered: 8°C with moderate rain (WMO code 63).
  const weather: CurrentWeather = { city: "Berkeley, California", temperatureC: 8, weatherCode: 63 };
  const library = [
    { title: "The Hobbit", status: "want_to_read", pages: 310 },
    { title: "Middlemarch", status: "want_to_read", pages: 880 },
    { title: "Infinite Jest", status: "read", pages: 1200 },
  ];

  const pick = recommendForWeather(weather, library);

  assert.equal(pick.condition, "rain");
  assert.equal(pick.mood, "cozy");
  assert.equal(pick.book?.title, "Middlemarch");
  assert.match(pick.reason, /8°C and raining in Berkeley/);
});
