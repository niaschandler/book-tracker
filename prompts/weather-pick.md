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

## Finishing session (Dec 1–2): audit, TEAM-PLAN, PR

> Read plan.md and TEAM-PLAN.md. Today I'm finishing my team API feature… STEP 1: AUDIT (report back as a simple ✅/⏳/❌ table)… check every requirement before you push anything.

The audit caught things none of us had noticed: no review had been left on #50 or #51, CI had only ever run on Ray's branch, the root `"test"` script only runs one member's file per branch (so Jason's tests would never run in CI), and Nia had requested changes on TEAM-PLAN #45.

> Can you review the team plan - and if everything is according to instructions, do my approval for me?

Claude did **not** approve: the pitch wasn't in "We're adding ___ to ___ so that ___" form, Jason's card said "Cost at 1,000 users: To be calculated", Jason listed 5 tests (rubric: exactly 1), Nia's card had no docs link. It fixed formatting only, listed per-person gaps, and approved after the gaps were closed. When Daisuke later swapped NYT for the Apple iTunes Search API, it re-checked his section and re-approved, because the earlier approval covered an older version.

> Nia asked me to review PR 62, can you do so?

Claude ran Nia's tests (9 pass) and found the Google Books fallback requires `GOOGLE_BOOKS_API_KEY` while TEAM-PLAN says "Key needed? No", so the fallback would silently say "not configured" on the live site.

> Please start working on my API - no need to ask me permission from anything - do the whole thing, test it and then get back to me

Claude rebased `api/weather-pick` on the latest main and called the real Open-Meteo through the server code before opening the PR:

```
{"city":"São Paulo, São Paulo","temperatureC":26.2,"weatherCode":95} → storm cozy Middlemarch
{"city":"Reykjavik, Capital Region","temperatureC":4.3,"weatherCode":3} → cloudy cozy Middlemarch
{"city":"Berkeley, California","temperatureC":14,"weatherCode":0} → clear any Middlemarch
Xyzzyville → PlaceNotFound
```
