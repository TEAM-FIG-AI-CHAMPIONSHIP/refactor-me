This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## GitHub repository evidence preview

Moved to [`docs/repository-evidence.md`](../../docs/repository-evidence.md) —
the dev preview, the selection rules, and the selection benchmark
(`npm run bench:evidence`) are documented there.

## Error tracking (Sentry)

Why Sentry, and what was compared: issue #349.

Everything is optional. Without a DSN nothing is sent and the app runs as usual;
without the auth token the build skips source map upload, so errors still arrive
but point at minified code.

```bash
NEXT_PUBLIC_SENTRY_DSN=        # where errors are sent (ends up in the browser bundle)
SENTRY_AUTH_TOKEN=             # secret — build-time source map upload only
SENTRY_ORG=
SENTRY_PROJECT=
```

Only error capture is on — no tracing, no session replay. Errors caught and turned
into a failure response never reach Next's error hook, so send those yourself with
`reportHandledServerError(error, reason)` from `src/lib/error-tracking/report.ts`.

`/dev/error-lab` throws six kinds of errors on purpose (click handler, unhandled
rejection, render, Server Component, route handler, handled failure) to check that
each one reaches Sentry. It only exists when the server runs with `ERROR_LAB=1`,
and it is meant for production builds — dev mode does not minify, so it cannot
show whether source maps work.

```bash
npm run build && ERROR_LAB=1 npm run start
```

## Repository analysis (`POST /api/repository-analysis`)

Design contract: §12 of
[the design doc](../../docs/superpowers/specs/2026-09-13-github-experience-company-matching-design.md).
The route collects evidence (§10), builds the prompt (§11.3), calls Claude, and
then re-checks what came back (§11.2) before answering. The last step is not
skippable — a model response is a claim, not a fact.

Calling it for real needs a key in `.env.local`. Neither the key nor the file is
committed, and the key is read on the server only.

```bash
ANTHROPIC_API_KEY=your_api_key
ANTHROPIC_MODEL=claude-haiku-4-5-20251001   # optional, this is the default
```

Send `dryRun: true` to see what *would* go out without calling the model. Both
paths assemble the request with the same function, so the counted prompt and the
sent prompt cannot drift apart.

```bash
curl -s localhost:3000/api/repository-analysis \
  -H 'content-type: application/json' \
  -d '{"url":"https://github.com/owner/repo","roleId":"backend","dryRun":true}'
```

Send `githubLogin` to analyze only the files that person wrote (#372). The route
asks GitHub blame about the top 40 candidate files, in two GraphQL requests of 20
files each, and keeps the files where that login wrote at least half of the
lines. If the repository has an integration branch (`develop`, `dev` or
`development`) that has been merged into the default branch through pull
requests, the same files are blamed on that branch too and its result wins:
squash-merging `develop` into the default branch makes whoever opened that pull
request the author of every line in it. Without a login nothing is filtered. The reply carries `authorship`:
`not_requested`, `applied`, or `unavailable` when blame could not be fetched (a
failed request, or more than half of the files came back empty). In that last case
the files are not filtered, because a failed request is no proof that the person
wrote nothing. `applied` reports how many files were checked, kept and unreadable,
and the share of lines whose commit author is not linked to any GitHub account; a
high share with nothing kept usually means the person's commit email is not
registered on their account. Results with unreadable files are not cached, and
`unavailable` and partial runs are counted in Sentry without the repository URL or
login. A malformed login is answered with `invalid_github_login`. When the filter
keeps nothing the route answers `unlinked_commit_email` if at least half of the
lines have no linked account, and `no_authored_files` otherwise, instead of the
generic `no_usable_evidence`. The repository screen offers the login as an
optional field above the repositories, sends one login for all repositories, keeps
it in the session, and analyzes a repository again when the login changes. Without
a login the screen analyzes the whole repository and tells the user above the
candidates that teammates' code may be mixed in.

Token counting uses `count_tokens`, which is not billed. When it cannot run, the
reply carries `inputTokens: null` together with a `tokenCountError` saying why —
a missing key and an empty credit balance are different problems and must not
look alike. The values are `no_key`, `billing`, `invalid_key` (the key was
rejected — expired or revoked), `model_not_found`, and `unavailable`.

When an analysis fails for a reason on our side (key rejected, credit exhausted,
token budget exceeded, timeout, unusable model output, GitHub rate limit), the
route posts to the team Discord channel if `DISCORD_ALERT_WEBHOOK_URL` is set,
and records the failure in Sentry with the reason as a tag. Failures the user can
fix (bad URL, private repository) are not alerted. The message carries the
reason, role and time — never the repository URL. The same reason is posted at
most once per 10 minutes per server instance (`failure-alert.ts`).

Results are cached in process memory only, keyed by tree SHA, role and the four
versions, plus the GitHub login when the files were filtered by it. An analysis result is a judgement about what someone built, so storing
it anywhere longer-lived needs §13 and the consent scope settled first.

**Whether any of this is actually any good is a separate question**, and answering
it does not need a paid key. `src/lib/repository-analysis/manual/README.md` walks
through running the judgement end to end by pasting into claude.ai — the same
detour the backend takes in `pipeline/experiments/c_an_generation/`. It is what
tells you whether the file selection was worth sending, whether the prompt earns
its tokens, and whether the experiences that come back are the right ones. Route
and detour are one loop: read the results, change the prompt or the limits, run
it again.

## Usage analytics (PostHog)

What we count and why: issue #339 (item 4). Why PostHog: issue #349.

Optional, like error tracking. Without a key nothing is sent and the PostHog
bundle is never downloaded. With a key, the bundle (~120 KB gzipped) is fetched
after the page has rendered, so it does not add to first-load JS.

```bash
NEXT_PUBLIC_POSTHOG_KEY=     # project key — public by design, it can only send events
NEXT_PUBLIC_POSTHOG_HOST=    # optional, set https://eu.i.posthog.com for an EU project (default: US)
```

The browser never talks to `*.posthog.com` directly. It sends to `/relay` on
our own domain, and `next.config.ts` rewrites that to PostHog
(`src/lib/analytics/hosts.ts`), so ad blockers that block PostHog's domains do
not drop events. The host value only picks the region for those rewrites. Do not
rename the path to something like `/analytics` or `/posthog` — blockers match
those too.

Put the key in Vercel as a plain value, **not** a Secret. `NEXT_PUBLIC_*` values
are baked in at build time and our build runs in GitHub Actions, where
`vercel pull` replaces Secret values with the literal `"[SENSITIVE]"` — the build
succeeds and silently sends to a wrong key.

Only page views and the events in `src/lib/analytics/events.ts` are sent.
Autocapture, session replay, heatmaps, surveys and remote config are off
(`src/lib/analytics/config.ts`). Screen, company and role are added to every
event from the URL (`page-context.ts`), so call sites only pass counts and ids:

```ts
track("card_picked", { card_id, group: "new", picked: true });
```

Never put a repository URL, experience input, or GitHub user name in an event.

End-to-end tests: PostHog drops events from automated browsers. Hide
`navigator.webdriver` and `navigator.userAgentData` in the test browser (e.g. a
Playwright init script), and in headless mode also set a normal Chrome user
agent (the default one contains `HeadlessChrome`). Do this in the test, not by
turning the filter off in app code.

## Reverse match result card preview

`/match/{role}/result` leaves its three stages (fit/step/far) empty while
`reverseMatch()` returns `null`, so the company cards cannot be seen there. Open
[http://localhost:3000/dev/reverse-result](http://localhost:3000/dev/reverse-result)
to render them with mock verdicts. Company names, logos and publish status come
from the real `index.json`; only the verdict (which stage, and why) is made up.
The page returns `404` in production, so the mock verdicts never reach users.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
