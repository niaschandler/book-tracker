# TEAM PLAN — Book Tracker

## 1. Pitch

We're adding five live data sources (Google Books, Wikipedia, Google Places, Open-Meteo, and NYT Best Sellers) to Reading Room so that readers get richer book details and new ways to discover their next read.

## 2. Who Builds What

| Member | API | User Story | Estimated Hours |
|---|---|---|---|
| Jasonjia97 | Google Maps Places API (New) | As a reader, I want to find physical bookstores near my current location or a ZIP code so I can discover places to purchase books. | 5–7 |
| niaschandler | Google Books API | As a reader, I want to search for books and automatically retrieve their information when I add them to my library, so that every book has complete details and cover art, even when Open Library is missing them. | 2 |
| Summer-Momoko (Ray) | Wikipedia REST API | As a reader, I want to see a short bio of the author on a book's page, so that I know who wrote it. | 2 |
| rogprado | Open-Meteo (Forecast + Geocoding) | As a reader, I want a book suggestion that fits today's weather where I am, so that a rainy afternoon gets a long, cozy read and a sunny one gets something short I can finish outside. | 3 |
| dshimada98 (Daisuke) | NYT Books API | As a reader, I want to browse this week's NYT bestsellers and add one to my Want to Read list in one click, so that I always have a good next read lined up. | 5 |

## 3. APIs

### API 1: Google Maps Places API — Nearby Bookstore Finder

**Owner:** Jasonjia97

**Purpose:** Help users discover physical bookstores near their current location or a ZIP code.

**User functionality:**

- Users can click **Use My Location** to find bookstores around their current location.
- The browser requests permission to obtain the user's coordinates.
- Alternatively, users can manually enter a five-digit ZIP code.
- Users see a list of nearby bookstores with their names, addresses, and Google Maps links.
- Users can select a bookstore and save it to their favorites.
- If a location cannot be determined, users can use the ZIP-code option instead.

**External API integration:**

- Google Places API (New) — Nearby Search for coordinate-based searches.
- Google Places API (New) — Text Search for ZIP-code searches.
- All external Google API requests will be handled by the existing Express backend, not directly by the browser.
- The Google Maps API key will be stored securely as a server-side environment variable.

**Expected API data:**

- Google Place ID
- Bookstore name
- Formatted address
- Google Maps URL

**Limitations:**

The feature identifies nearby physical bookstores but does not confirm whether a particular book is currently in stock.

### API 2: Google Books API

**Owner:** niaschandler

**Docs:** https://developers.google.com/books/docs/v1/using

**Purpose:** Search for books and retrieve bibliographic information.

**Existing functionality:**

- Book search by title or author
- Book titles and authors
- Cover images
- Publication years
- Genres/subjects
- Page counts

- **What it gives us:** a secondary source for book data
- **Key needed?** No
- **Free limit:** Free to use; Google sets a daily request quota per project (shown on the Google Cloud console Quotas page), far above what a class app needs
- **Cost at 1,000 users:** $0
- **What we store vs. fetch fresh:** Store cover URL and page count when the book is added; never re-fetch
- **If it disappeared tomorrow:** Books still save; covers show a placeholder

### API 3: Wikipedia REST API — Author Bio (Summer-Momoko)

- **What it does:** Shows a short author bio and Wikipedia link on each book page. Called from the backend.
- **Docs:** https://en.wikipedia.org/api/rest_v1/ · **Key:** None · **Cost at 1,000 users:** $0
- **Free limit:** No key and no daily cap; Wikimedia asks clients to stay under 200 requests/second
- **Store vs. fetch:** Save once per author; never re-fetch. **If it disappeared:** Books still work; shows "No author bio available".
- **DB change:** New table `author_bios` (id serial, author_key text unique, summary text, wiki_url text, status text, fetched_at timestamp)
- **Test:** Given an author's bio is already saved, when I add another book by them, then Wikipedia is not called again and no duplicate row is saved.
- **Done when:** A book shows the author bio. Edge case: an author with no Wikipedia page shows "No author bio available" without crashing.

### API 4: Open-Meteo — Weather-Matched Pick (rogprado)

- **What it does:** On the "What shall I read?" page, the reader types a city. The Express backend turns the city into coordinates (Open-Meteo Geocoding API), fetches the current temperature and weather code (Open-Meteo Forecast API), and recommends a book from the reader's Want to Read shelf: cold, rainy, snowy, stormy or foggy weather → the longest book ("cozy"); warm and clear weather → the shortest ("light"); anything else → a random Want to Read book. The browser never calls Open-Meteo.
- **Docs:** https://open-meteo.com/en/docs and https://open-meteo.com/en/docs/geocoding-api
- **Key needed?** No · **Free limit:** non-commercial use, under 10,000 calls/day · **Cost at 1,000 users:** $0 (one pick ≈ 2 calls, so a few picks per user per day stays inside the free limit)
- **Store vs. fetch fresh:** Weather is always fetched fresh (it changes hourly). Each pick is saved with the weather at that moment (city, °C, weather code, condition, mood, book) so the reader can see their recent weather picks.
- **If it disappeared tomorrow:** The rest of the app is unaffected; the weather card shows "We couldn't check the weather right now" and the normal random picker still works.
- **DB change:** New table `weather_picks` (see section 4).
- **Test:** see section 5. **Done when:** see section 6.

### API 5: NY Times Best Seller
- **What it does:** Shows a "NYT Bestseller Picks" panel with this week's bestsellers. "Add to Want to Read" reuses the matching catalog book if one exists (or creates it) and adds it to the reader's list with a "NYT #3 · 12 weeks" badge.
- **Docs:** https://developer.nytimes.com/docs/books-product/1/overview · **Key:** Free key (500 calls/day, 5/min), stored in Replit Secrets and only used on the server · **Cost at 1,000 users:** $0
- **Store vs fetch:** The server fetches each list at most once per day into `nyt_bestsellers`, and every user is served from that table. Adding a book links its catalog row to that entry, and a new book also saves its ISBN, cover and author. Saved books are never re-fetched. **If it disappeared:** Books and badges still work; the panel shows "Bestsellers unavailable right now".
- **DB change:** see section 4
- **Test:** Given "Atomic Habits" is already in the catalog with the same ISBN and on my Want to Read list, when I add it from the NYT panel, then I'm told it's already on my shelf, and no new books or reading_log row is created.
- **Done when:** Adding a book from the panel puts it in Want to Read with its NYT badge. Edge case: a book already in the catalog from an Open Library search (saved with a different ISBN format) is reused, not duplicated.

## 4. Database Changes

### Google Maps Feature

Create a new table named `favorite_bookstores`, following the app's existing PostgreSQL and Drizzle ORM conventions.

| Column | Type | Purpose |
|---|---|---|
| id | Existing project ID type | Unique favorite record |
| user_id | Existing user ID type | Links favorite to user |
| google_place_id | TEXT | Unique identifier supplied by Google Places |
| created_at | TIMESTAMP | Date favorite was saved |

Add a uniqueness constraint on the combination of `user_id` and `google_place_id` to prevent duplicate favorites.

The API-derived Google Place ID will be saved in the database and associated with the user. Store only the necessary identifiers rather than permanently caching Google's full place listing.

### Weather-Matched Pick (rogprado)

New table `weather_picks`:

| Column | Type | Purpose |
|---|---|---|
| id | SERIAL primary key | Unique pick |
| user_id | INTEGER, FK → users (cascade delete) | Whose pick it is |
| book_id | INTEGER, FK → books (set null), nullable | The recommended book (null if the shelf was empty) |
| city | TEXT | Place name Open-Meteo resolved |
| temperature_c | REAL | Temperature at pick time |
| weather_code | INTEGER | WMO weather code from Open-Meteo |
| condition | TEXT | clear / cloudy / fog / rain / snow / storm |
| mood | TEXT | cozy / light / any |
| created_at | TIMESTAMPTZ default now() | When the pick was made |

### Wikipedia Author Bio (Summer-Momoko)

New table `author_bios` (from Ray's API card):

| Column | Type |
|---|---|
| id | SERIAL |
| author_key | TEXT, unique |
| summary | TEXT |
| wiki_url | TEXT |
| status | TEXT |
| fetched_at | TIMESTAMP |

### NY Times Best Seller

New table `nyt_bestsellers`:

| Column | Type | Purpose |
|---|---|---|
| id | SERIAL primary key | Unique list entry |
| list_name | TEXT | Which NYT list (e.g. hardcover-fiction) |
| list_date | DATE | The week the list was published |
| rank | INTEGER | Position on that week's list |
| weeks_on_list | INTEGER | Weeks the book has been a bestseller |
| title | TEXT | Title as NYT reports it |
| author | TEXT | Author as NYT reports it |
| isbn10 | TEXT, nullable | Used to match an existing catalog book |
| isbn13 | TEXT, nullable | Used to match an existing catalog book |
| cover_url | TEXT, nullable | NYT cover image, saved to a new catalog book |
| fetched_at | TIMESTAMPTZ default now() | When the server pulled the list (fetches at most once per day) |

Unique on `list_name` + `list_date` + `rank`, so fetching the same week's list twice can't create duplicate entries.

New column on `books`:

| Column | Type | Purpose |
|---|---|---|
| nyt_bestseller_id | INTEGER, FK → nyt_bestsellers (set null), nullable | Links a catalog book to its NYT entry so the "NYT #3 · 12 weeks" badge shows. Null for books not added from the panel |

The new table has no `user_id` because the NYT list is the same for everyone. The column is on `books` rather than `reading_log` because rank is a fact about the book, so every reader who has that book sees the badge.

### Google Books (niaschandler)

No new tables. The cover URL and page count from Google Books are saved in the existing `books.cover_url` (TEXT) and `books.pages` (INTEGER) columns when a book is added.

## 5. Tests

### Google Maps API Test (Jasonjia97)

**Given** a signed-in reader selects a bookstore returned by Google Places,

**When** the reader saves it as a favorite,

**Then** the bookstore's Google Place ID is stored in PostgreSQL, associated with that reader, and remains available after refreshing the page without creating duplicate favorites.

Automated tests will run in GitHub Actions CI. External Google Places API responses will be mocked where appropriate.

### Google Books Tests

Given a book not found in Open Library, when user searches for that book, then Google Books supplies the information and cover art.

### Weather-Matched Pick Test (rogprado)

Given it is 8°C and raining in Berkeley, and my Want to Read shelf has *The Hobbit* (310 pages) and *Middlemarch* (880 pages), and I have already read a 1,200-page book, when I ask for a weather pick, then *Middlemarch* is recommended as a "cozy" long read and the book I've already read is never chosen. (The test hands our app Open-Meteo's answer directly and checks what the app decides.)

### Wikipedia Author Bio Test (Summer-Momoko)

Given an author's bio is already saved, when I add another book by them, then Wikipedia is not called again and no duplicate row is saved.

### NY Times Best Seller

Given "Atomic Habits" is already in the catalog with the same ISBN and on my Want to Read list, when I add it from the NYT panel, then I'm told it's already on my shelf, and no new books or reading_log row is created.

## 6. Done When

### Google Maps Bookstore Finder

**Main path:**

1. A user opens the Find Nearby Bookstores feature.
2. The user selects **Use My Location** or enters a ZIP code.
3. The backend calls Google Places API.
4. The app displays nearby physical bookstores with names, addresses, and Google Maps links.
5. The user can save a favorite bookstore.
6. Saved favorites remain accessible after refreshing the application.

**Edge cases:**

- If location permission is denied, the user can enter a ZIP code.
- If no nearby bookstores exist, the app displays a no-results message.
- If the API fails, the app displays an error without disrupting existing Book Tracker functionality.
- Invalid ZIP codes or coordinates are rejected.

**Definition of done:**

- API requests occur server-side.
- API-derived Place IDs persist in the database.
- Automated tests pass in CI.
- The feature works in the deployed application.
- The feature PR is reviewed and approved by a teammate.
- A screenshot demonstrating the working feature is included in the PR.

### Google Books

**Main path:** Done when search function is operational and provides data and image that user desires.

**Edge case:** A book Google Books can't find still saves, with a placeholder cover.

### Weather-Matched Pick (rogprado)

**Main path:** A signed-in reader opens *What shall I read?*, types "Berkeley" and clicks **Pick for today's weather**. They see the temperature and condition, a one-line reason and a book from Want to Read. The pick appears under "Recent weather picks" and is still there after a refresh.

**Edge case:** A city Open-Meteo can't find (e.g. "Xyzzyville") shows "We couldn't find that place" and nothing is saved. An empty Want to Read shelf shows the weather plus "Nothing is waiting on your Want to read shelf" without crashing.

### Wikipedia Author Bio (Summer-Momoko)

**Main path:** A book shows the author bio.

**Edge case:** An author with no Wikipedia page shows "No author bio available" without crashing.

### NY Times Best Seller

**Main path:** open the Bestseller Picks panel, add a book, and it appears in Want to Read with its NYT badge.

**Edge case:** if the NYT API is down or over its limit, the panel shows a friendly message and the rest of the app works normally.

---

## API Card — Google Maps Places API

| Field | Details |
|---|---|
| API name | Google Maps Places API (New) |
| Documentation | https://developers.google.com/maps/documentation/places/web-service/overview |
| What it provides | Nearby bookstore names, addresses, Place IDs, and Google Maps links |
| API authentication | Google Maps API key |
| Pricing | Usage-based; monthly free usage caps depend on the billing SKU and requested fields |
| Cost at 1,000 users | $0/month assuming each of 1,000 users performs one bookstore search per month (1,000 total search requests), within the applicable monthly free usage allowance. Additional API requests or higher-priced fields may incur charges. |
| Data persistence | Save selected Google Place IDs in the user's favorites |
| Refresh strategy | Request current place details when needed, rather than storing full location data indefinitely |
| Failure handling | Display an error or empty state without affecting users' saved books |
| Main risk | Google Cloud billing setup, location permission handling, and API usage limits |
| Privacy | Ask permission before accessing browser location; avoid storing precise user coordinates unnecessarily |
| Key needed? | Yes — Google Maps API key stored securely in Replit Secrets and used only by the Express backend |
| Free limit | 5,000 requests per month for each applicable Pro search SKU, subject to Google's current pricing |
| If it disappeared tomorrow | The rest of Book Tracker continues working. Bookstore searches display an unavailable message. Saved Place IDs remain in the database, but live bookstore details cannot be refreshed. |


## API Card — NY Times Best Seller API

| Field | Details |
|---|---|
| API and link to its docs | NYT Books API (Best Sellers lists), https://developer.nytimes.com/docs/books-product/1/overview |
| What it gives us | This week's bestseller lists: title, author, rank, weeks on list, cover image, ISBN-10/13 |
| Key needed? | Yes, free key from developer.nytimes.com; stored in Replit Secrets, server only |
| Free limit | 500 requests/day, 5/minute; free for non-commercial use |
| Cost at 1,000 users | $0. The server fetches each list at most once a day and serves the saved copy to every user |
| What we store vs. fetch fresh | Store each day's list in `nyt_bestsellers`. When a book is added, link it to its entry and save ISBN, cover and author. Never re-fetch for saved books |
| If it disappeared tomorrow | Books and existing NYT badges still work; the panel shows "Bestsellers unavailable right now" |

---

## Plan vs. Reality

*Complete this section after implementing the features. Keep the original estimates above so the team can compare the initial plan with what was delivered.*

| Member | Feature | Shipped / Changed / Cut | Estimated Hours | Actual Hours | Reviews Given | What Changed and Why |
|---|---|---|---|---|---|---|
| Jasonjia97 | Nearby Bookstore Finder | Pending | 5–7 | TBD | TBD | TBD |
| niaschandler | Google Books | TBD | 2 | TBD | TBD | TBD |
| Summer-Momoko (Ray) | Wikipedia author bio | TBD | 2 | TBD | TBD | TBD |
| rogprado | Weather-matched pick (Open-Meteo) | TBD | 3 | TBD | TBD | TBD |
| dshimada98 (Daisuke) | NY Times Best Seller | TBD | 5 | TBD | TBD | TBD |
