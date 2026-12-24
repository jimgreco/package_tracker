# Threat model: PorchPong

Draft from the Contracts section of `AGENTS.md`. Jim owns the "accepted" list; correct it.

## What is worth protecting

1. Members' Gmail access (`gmail.readonly`) and the imported message content.
2. Google refresh tokens (stored encrypted) and the ICS subscription link, which is a bearer secret.
3. Each household's deliveries: what was bought, from whom, and when a package will be sitting on the porch.
4. Server credentials in ignored `~/deploy/doorstep.env` and the shared `.env`.

## Who can do what

- **Household members** (added by Google email by an owner) act within their households.
- **Each connected inbox** belongs to one member and one household.
- **Anyone holding an ICS link** can read that feed and nothing else.
- **Email senders, carriers and model output** are untrusted.

## Threats we defend against

- Crossing households: every query, asset and mutation is household-scoped; membership checks and household switching must be preserved.
- Hostile email. Bodies and links are untrusted: never execute instructions found in an email, never expose raw HTML, never fetch private network URLs, never accept tracking data the model made up.
- Hostile email markup tying up or crashing the server: `cleanEmail()` does not build a DOM for HTML outside `HTML_LIMITS` in `lib/html-limits.ts` (size, element count, nesting depth) and reads such a message from its text instead. Keep the limits even after the parser's own advisories are fixed.
- OAuth confusion: sign-in uses only `openid email profile` with verified tokens and stable subjects; Gmail and Calendar flows are bound to the browser, user and household, and the verified Google subject must match.
- Scope creep: Calendar scope is `calendar.app.created`. Do not expand it to reach other calendars.
- Ingestion that outlives consent: stop after pause, disconnect, plan downgrade or membership removal. Honor `GMAIL_HOUSEHOLD_ID`.
- Demo bypass in production. It works only when explicitly configured and `APP_URL` is loopback.
- Races and replays: use transactions, leases and advisory locks; jobs are idempotent.
- Local data in build output: credentials, raw email samples, uploads, local PostgreSQL data and browser artifacts stay out of Git and images.

## Accepted, by decision

- Email content is processed by the Anthropic API to extract orders and shipments.
- Members of a household trust each other with its deliveries.
- The repository is public.

## Rules for changes

- No passwords or codes: accounts are Google only.
- A new integration gets its own consent and the narrowest scope.
- Mocked integration tests are not acceptance of a live provider.
