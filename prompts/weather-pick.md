# Weather-matched pick (Open-Meteo): key prompts

Agent: Claude (claude.ai, linked to my laptop's clone of the repo). Branch: `api/weather-pick`.

## Choosing the API

> (Claude asked which API to use, noting that only Nia can add secret keys to the live Replit server, so a no-key API is safest.)
> **Me:** Weather app api? So we can make recommendations based on weather

Claude picked Open-Meteo because it needs no key: it works on the live server without Nia adding secrets, and there's nothing to leak into the browser.

## Build session

> Read plan.md and TEAM-PLAN.md. Today I'm building the weather-matched pick (my team API feature). Work only on the branch api/weather-pick.

> On the "What shall I read?" page, let the reader type a city. The Express backend (never the browser) geocodes it with the Open-Meteo Geocoding API, gets the current temperature and weather code from the Open-Meteo Forecast API, and recommends a Want to Read book: rainy/snowy/stormy/foggy or under 10°C → the longest book ("cozy"); clear and 18°C+, or 27°C+ → the shortest ("light"); otherwise a random one. Send a descriptive User-Agent and time out after 8 seconds.

> Save every pick in a new Drizzle table weather_picks (user, book, city, °C, weather code, condition, mood, created_at) and show the reader's last 5 weather picks.

> Unknown city → "We couldn't find that place" and save nothing. Open-Meteo down → friendly error, rest of the app unaffected. Empty Want to Read shelf → show the weather and say nothing is waiting.

> Keep the change small so it doesn't conflict with teammates: don't regenerate the OpenAPI client (Ray and Jason's branches both regenerate it); call the endpoint with the existing customFetch so the sign-in token is still attached.

## Test

> Write exactly one test for the feature, not the API: give the app Open-Meteo's answer directly (8°C, rain, Berkeley) and a shelf with The Hobbit (310 pp), Middlemarch (880 pp) and an already-read 1,200-page book. Check that Middlemarch is chosen as "cozy" and the read book never is.

> Prove the test can fail: flip the longest/shortest comparison and run it again.

Result: passes normally; with the comparison flipped it fails (`expected 'Middlemarch'`, `actual 'The Hobbit'`).
