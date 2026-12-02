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
[Nia: same as above]

### Rog (@rogprado): Open-Meteo
[Ro: same as above]

### Daisuke (@dshimada98): Apple iTunes Search
[Daisuke: same as above]

## 2. Someone else's code (written together)

### The reviews that mattered

**Review 1: Open Library was already in the app** ([link to Ray's review comment on #45])
In Jason's first TEAM-PLAN draft (#45), the app owner's feature was "Open Library API". Ray's review pointed out that the app already uses Open Library, so it wouldn't count as a new API feature. Nia then revised the plan to use the Google Books API (commit "Revise TEAM-PLAN with new API assignments"). Without this comment, we would have shipped one "new" feature that was really existing code.

**Review 2: [TBD, e.g. Ro's review on #62]** ([link])
[What the comment caught, what changed, and what would have shipped without it.]

### The hard part

Building in an app most of us didn't write meant the environment was harder than the feature. When Ray imported the repo into his own Replit, the locked Vite version was blocked by Replit's package firewall, GitHub sign-in failed in the dev preview because of a cookie issue in the auth exchange, and Replit's GitHub token couldn't push the CI workflow file. His feature PR (#50) touches 33 files, but most of that is setup and a dev-only auth fix, not the Wikipedia feature itself. That made it harder to review, so he called out each non-feature change in the description.

The codebase also has strong conventions: an OpenAPI contract in `lib/api-spec/openapi.yaml` with generated clients, Drizzle schemas, and a strict auth flow (PKCE, single-use sign-in links). Each new feature had to follow those patterns instead of taking a shortcut. [Add: merge conflicts anyone hit.]

**Owner's view (Nia):** [Nia: what was hardest about watching others change your app?]
