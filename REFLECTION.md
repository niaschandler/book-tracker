# REFLECTION — Reading Room (CodeMates)

## 1. Experience building on an API

### Ray (@Summer-Momoko): Wikipedia author bio

My feature itself went smoothly. The surprise was getting someone else's app to let me in.

To screenshot my feature I needed to sign in on my own Replit dev preview, so I registered a dev GitHub OAuth app. Sign-in still failed with "That sign-in could not be completed. Sign-in links work once and expire after two minutes." I asked the agent:

> "GitHub sign-in still fails... Please check the API logs for the /api/callback request, find the exact cause... and fix it for the dev preview without weakening security or changing production behavior."

The agent found the error message was misleading: "GitHub authorization succeeded... The failure came afterward: the browser sent /api/auth/exchange with credentials: 'omit'. The dev preview requires its access cookies, so that request was redirected and failed before reaching Express." It allowed same-origin cookies in development only and kept PKCE, state checks and single-use links intact.

Then my push was rejected: "refusing to allow an OAuth App to create or update workflow .github/workflows/test.yml without workflow scope." Replit's GitHub token can't write CI files, so I had the agent rewrite my unpushed branch without that file and added it through GitHub's web editor.

Lesson: in a codebase you didn't write, the hard part isn't the feature. It's the environment, the auth flow, and the permissions around it. And an error message can point you at the wrong cause.

Evidence: PR #50 (https://github.com/niaschandler/book-tracker/pull/50), prompts in prompts/author-bio.md.

### Jason (@Jasonjia97): Google Places

For my contribution to Reading Room, I developed a Google Maps Nearby Bookstore Finder that allows users to discover physical bookstores using their current location or a five-digit ZIP code. I integrated Google Places API (New) through our Express backend and implemented a feature that lets users save favorite bookstores to PostgreSQL, ensuring their selections remain associated with their accounts.

I relied heavily on Replit Agent as my AI coding partner. Rather than asking it to build everything without direction, I provided structured instructions outlining the feature requirements, database integration, error handling, testing expectations, and Git workflow. One prompt explicitly instructed: **"Keep all changes on `api/nearby-bookstores`. Do not commit, push, or merge directly into `main`."** This helped me maintain control over the development process while using AI to accelerate implementation.

The biggest challenge was testing the application. Although automated tests passed, I initially couldn't log in because of GitHub OAuth issues in my Replit development environment. After configuring OAuth credentials and incorporating our team's updated authentication code, I successfully accessed Reading Room and verified that Google Places returned actual bookstores. I also discovered that the Directions button opened Google Maps without selecting the intended bookstore. Using Replit Agent, I diagnosed the URL issue, implemented a correction, and verified the fix manually.

This experience taught me that AI-generated code still requires human oversight, especially when integrating external APIs and collaborating through GitHub. Automated tests were valuable, but manual testing revealed an issue they had initially missed.

**Evidence:** [Google Maps Bookstore Finder PR #51](https://github.com/niaschandler/book-tracker/pull/51) — implemented, approved, merged, and documented with screenshots.

### Nia (@niaschandler): Google Books
I was most frustrated when I went to merge my PR adding this API and all the tests failed. I asked my agent to review and got the following:
I'll inspect the GitHub PR and its failing check logs, then compare the failures with the Google Books changes in the workspace. I inspected https://github.com/niaschandler/book-tracker/pull/62 and its failing Tests run and Bookstore tests run. Both stop at pnpm install --frozen-lockfile, before running any tests. GitHub reports ERR_PNPM_JSON_PARSE in artifacts/api-server/package.json: the new test:catalog script is missing a comma before the existing test:audiobooks entry. Adding that comma should let installation continue; it is not a failing Google Books assertion. I’ll add only the missing comma to artifacts/api-server/package.json on the PR branch.
I was annoyed that something as simple as a missing comma could cause multiple tests to fail, but I do understand that that is how programming languages work. The syntax has to be exactly what the computer is expecting for it to work. After making that change, only one test was resolved, so I had to ask the Agent what else was wrong:
Both failures come from the same TypeScript error; they’re two runs of the Bookstore checks. Dependency installation now passes, and the general Tests check passed. The generated catalog client contains duplicated function declarations, so I’ll remove the duplicates on the same branch and check the result. The two failures were duplicate runs of the same check. Both stopped because the generated catalog client had duplicated function declarations. I removed those duplicates.
I am thankful for the ability of the agent to check itself because I would not have been able to figure this out on my own.

Once the addition was complete, I opened another issue to add stronger tests. I want Open Library to be the default book search over Google Books so I had the agent add a test for that. I also added a test to prevent duplicate books from being added to the library. 

I then needed to address not being able to see the app as a public website. I asked me agent what was wrong, and was told that a private repo can't host a public site on the free version of GitHub, so I made the repo public.

### Rog (@rogprado): Open-Meteo

During the app the API itself was not a problem. It was actually pretty easy. The weather API was simple. It needed no keys and I didn't have any surprises.

I think what really surprised me and what was really hard was that I wanted to do other APIs. I spent a long time planning it and talking to Claude Code. However because I was not the owner of the repo, any APIs that needed keys were way harder to implement, especially because the owner was using Replit and I was using Claude Code. The interface was not really good for working together and Claude really pushed back on me.

They were like, "This is going to be hard. It's going to be very difficult working together on this. You should go for a simpler API." I asked them back and forth to try to understand how to operationalize this and in the end I decided to go with the simpler API.

From my prompt log ([prompts/weather-pick.md](https://github.com/niaschandler/book-tracker/blob/main/prompts/weather-pick.md), "Choosing the API"), the agent's warning was that "only Nia can add secret keys to the live Replit server, so a no-key API is safest." My reply was the prompt: "Weather app api? So we can make recommendations based on weather". The agent then picked Open-Meteo "because it needs no key: it works on the live server without Nia adding secrets, and there's nothing to leak into the browser."

**Evidence:** the decision went into the plan in commit [b6a1c1f](https://github.com/niaschandler/book-tracker/commit/b6a1c1f) ("Add rogprado's Open-Meteo weather pick to TEAM-PLAN"), and the no-key feature shipped in [PR #64](https://github.com/niaschandler/book-tracker/pull/64): server-side calls only and no secrets to add on Replit.

### Daisuke (@dshimada98): Apple iTunes Search

My feature changed APIs twice before I wrote any code: NYT's developer portal rejected my sign-up, and my backup, Gutendex, was down that night. I landed on Apple's iTunes Search API, which needs no key.

The surprise came the first time I tried it in my browser. Searching "Project Hail Mary" returned three audiobooks, not one: the English unabridged edition ($25.99), a Spanish edition, and an Italian edition with exactly the same title and author as the English one. The API is a search, and it didn't serve as a matcher. Matching on title and author alone could have sent a reader to the Italian audiobook.

I saved that real response as a test fixture and gave the agent an explicit rule:

> "Keep only results whose cleaned collectionName equals the book's cleaned title AND whose artistName contains the author's last name. Prefer results whose original collectionName contains 'Unabridged'. If several remain, pick the earliest releaseDate."

The agent confirmed how the rule handles that exact case:

> "Both English and Italian 'Project Hail Mary' match the title and Andy Weir. The English edition wins because it includes 'Unabridged.' The Spanish title differs, so it is excluded."

The test hands the app that saved response and checks that exactly one row is saved, for the English unabridged edition. It never calls Apple. One gap remains: an author stored in another script, like Лев Толстой, doesn't match Apple's "Leo Tolstoy," so the app shows "No audiobook found."

All in all, my takeaway was that an API answers the question you asked, not the one you meant. Test with the messiest real response you can find.

Evidence: matching added in commit [0ab2ff0](https://github.com/niaschandler/book-tracker/commit/0ab2ff0), shipped in [PR #69](https://github.com/niaschandler/book-tracker/pull/69); prompts in `prompts/audiobooks.md`.

## 2. Someone else's code (written together)

### The reviews that mattered

**Review 1: Open Library was already in the app** ([Ray's review on #45](https://github.com/niaschandler/book-tracker/pull/45#pullrequestreview-6140431623))
In Jason's first TEAM-PLAN draft (#45), the app owner's feature was "Open Library API". Ray's review pointed out that the app already uses Open Library, so it wouldn't count as a new API feature. Nia then revised the plan to use the Google Books API (commit [217c593](https://github.com/niaschandler/book-tracker/commit/217c593), "Revise TEAM-PLAN with new API assignments"). Without this comment, we would have shipped one "new" feature that was really existing code.

**Review 2: The audiobook matcher picked the wrong book** ([Rog's review on #69](https://github.com/niaschandler/book-tracker/pull/69#pullrequestreview-6157896419), fixed in [#70](https://github.com/niaschandler/book-tracker/pull/70))
Rog tested Daisuke's matcher against live iTunes data: *Dune* by Frank Herbert matched "Dune: The Butlerian Jihad" by Brian Herbert, because only the surname was checked, and *The Hobbit* matched the abridged edition. #70 ranks the full author name and unabridged editions first, and adds both cases to Daisuke's test. Results are cached forever, so without this review the wrong *Dune* would have stayed on that page permanently, possibly during the demo.

### The hard part

Building in an app most of us didn't write meant the environment was harder than the feature. When Ray imported the repo into his own Replit, the locked Vite version was blocked by Replit's package firewall, GitHub sign-in failed in the dev preview because of a cookie issue in the auth exchange, and Replit's GitHub token couldn't push the CI workflow file. His feature PR (#50) touches 33 files, but most of that is setup and a dev-only auth fix, not the Wikipedia feature itself. That made it harder to review, so he called out each non-feature change in the description.

The codebase also has strong conventions: an OpenAPI contract in `lib/api-spec/openapi.yaml` with generated clients, Drizzle schemas, and a strict auth flow (PKCE, single-use sign-in links). Each new feature had to follow those patterns instead of taking a shortcut.

Merging was the other hard part. Four feature PRs landed within an hour, all editing the same shared files, so Rog's [#64](https://github.com/niaschandler/book-tracker/pull/64) was rebased three times (after #50, #51 and #69), with conflicts in the root `"test"` script, `routes/index.ts`, `App.tsx` and `schema/index.ts`. Each was resolved by keeping both sides, and the `"test"` script now runs everyone's tests together. One merge also broke main silently: #51 dropped a `}` in a generated API file. CI stayed green because tests skip the typecheck, but the Replit build runs it, so the next deploy would have failed until #69 regenerated the file.

**Owner's view (Nia):**

It was weird letting go of something I had built exclusively with an agent and opening it up to other people to edit because I was afraid it wouldn't end up being anything like what I had originally set out to build. Now that we've added all these features, the site is not really that different. I'm not into audiobooks because I really don't listen very well if I'm not also seeing the words, so I wouldn't have added that. I've never looked for an author's bio beyond what's included at the end of a book, so I wouldn't have added that. I'm not sure how the app is using the weather to choose a book for me, but it's a bit funny and I like it even though I'm not sure it totally makes sense. The bookstore locator is actually pretty useful if you want to go look for books in person, and I think maybe later I'll add a public library locator too because I'm trying to buy fewer books. Actually I'm just out of space in my apartment for more books after filling up multiple bookshelves, so it's not a matter of not wanting to buy more books but just really having nowhere to put them. I digress. Some of the new features I would use and others I wouldn't, but if I want this to be an app that anyone else could use then it makes sense to add features that other people want. It was weird having to get an API key for the maps from Jason, but that was the only way to get that feature to work. For the audiobook and bio features, I thought they weren't working, but it turns out they were simply in a different spot than I would've guessed, and they were working. Overall it was neat having my classmates improve upon something I had built for my own preferences.
