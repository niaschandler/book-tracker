# Author biography feature — key session prompts

## Development setup

> I'm a teammate on this project (it's Nia's app). I want to run it here for development so I can add a new feature.

> Install dependencies and set up the workspace PostgreSQL database (push the existing schema). Get the web and API services running. Don't change any existing features or files beyond what's needed to run it, and don't commit any secrets.

> Tell me exactly which secrets I need to add for GitHub OAuth login to work in development, or if there's a way to test without logging in.

## Feature scope

> Read plan.md and README.md. Today I'm building the Wikipedia author bio feature (my team API feature). Work only on the current branch api/author-bio.

> When a user opens a book, show a short author bio and a "Read more on Wikipedia" link.

> The Express backend calls the Wikipedia REST API page summary endpoint (https://en.wikipedia.org/api/rest_v1/page/summary/{title}). The browser must never call Wikipedia directly. Send a descriptive User-Agent header. No API key is needed.

> Save results in a new Drizzle table author_bios: id serial, author_key text unique (author name lowercased and trimmed), summary text nullable, wiki_url text nullable, status text ('found' or 'not_found'), fetched_at timestamp.

> If a bio for that author is already saved, return it and do NOT call Wikipedia again.

> If Wikipedia has no page or returns a disambiguation page, save status 'not_found' and show "No author bio available". Never crash.

> Follow the existing patterns: add the endpoint to lib/api-spec/openapi.yaml and run codegen.

## Required test and delivery

> Test (write exactly one, mock the Wikipedia call): Given a bio for "Frank Herbert" is already saved, when the bio is requested for a second Frank Herbert book, then the saved bio is returned, Wikipedia is not called again, and there is still only one author_bios row.

> If the project has no test runner, add Vitest with a pnpm test script.

> If there's no GitHub Actions workflow that runs tests on pull requests, add .github/workflows/test.yml that installs deps and runs pnpm test.

> Also save the key prompts from this session into prompts/author-bio.md. When done, tell me how to see the feature in the preview, and show me the test passing.
