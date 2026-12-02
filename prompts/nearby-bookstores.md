# Nearby Bookstores — Issue #49 Prompt Log

This file records the feature prompts and constraints used to implement the bookstore finder. It contains no credentials or API-key values.

## Feature request

Add a signed-in Google Maps bookstore finder to Reading Room. Let readers search with a **Use My Location** button using browser geolocation, or enter a five-digit US ZIP code. Use Places API (New) Nearby Search for coordinates and Text Search for ZIP codes. Show bookstore names, addresses, and Google Maps links. Clearly handle permission denial, invalid ZIP codes, empty results, and API failures.

## Persistence requirement

Allow each authenticated reader to save and remove favorite bookstores. Persist the Google Place ID in PostgreSQL and scope each favorite to the authenticated reader. Favorites must be available again after refreshing. Do not persist exact coordinates or cache Google Places names, addresses, or other response details unnecessarily; fetch current details on the server when displaying saved places.

## Security and compatibility constraints

Make all Google Places requests on the server using the existing `GOOGLE_MAPS_API_KEY` Replit Secret. Never print, return, or expose its value in frontend code. Keep the existing Open Library API integration and GitHub OAuth behavior unchanged.

## Implementation and delivery constraints

Update the OpenAPI contract and regenerate clients where needed. Add automated tests for both search methods, errors, access isolation, and favorite persistence. Keep changes focused on Issue #49 and work only on `api/nearby-bookstores`. Do not switch to or modify `docs/team-plan`, and do not commit, push, or merge directly into `main`. The eventual PR description must include `Closes #49`.
