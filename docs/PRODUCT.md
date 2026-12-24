# Product principles: PorchPong

Draft written from `AGENTS.md`. Jim owns this file; correct anything that is not how he thinks about the product.

## What it is

A shared-household package tracker. It learns about orders from email, follows the shipments, and shows the household what is arriving and when, in the app, in Google Calendar and in an ICS feed.

## Principles

1. **The server's records are the truth.** Google Calendar and the ICS feed are projections of shipments, never a source.
2. **Do not guess.** One order can have several shipments. Never merge by merchant alone, never guess which items are in which box, never accept invented tracking data. Keep the source evidence.
3. **What the household says wins.** A status or estimate a person set survives automatic updates.
4. **Time goes forward.** A carrier update cannot move a shipment back from a terminal status.
5. **Ambiguity goes to a person.** For example, an ambiguous daylight-saving time is rejected for review rather than resolved silently.
6. **Doing something twice is safe.** Duplicate emails, tracking updates and calendar jobs are idempotent.
7. **Ask for the least access.** Sign-in, Gmail import and Calendar are separate consents with the narrowest scopes.

## Not goals

- Shopping, returns or price tracking.
- Reading any calendar the app did not create.
