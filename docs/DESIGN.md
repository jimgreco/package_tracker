# Design principles: PorchPong

Draft from `app/globals.css` and `AGENTS.md`. Correct anything that is wrong.

## Visual system

- Light, calm and friendly. Tokens: `--bg #f6f7fb`, `--white`, `--ink #172338`, `--muted #758094`, `--line #e6e9f1`, `--blue #285af0` with `--blue-soft #edf2ff`.
- `--radius: 16px` on cards.
- Type: DM Sans for interface text, Manrope for headings, Georgia where a serif is used.
- The iPhone app tints with `.porchPong`.

## Patterns

- The household is always the scope; switching households changes everything on screen.
- A shipment shows its evidence: where the information came from and when it was last checked.
- Dates carry their meaning: date ranges are inclusive in the app; timed estimates keep the destination's time zone.

## Rules

- Inspect every visible change on desktop and on mobile.
- Never render raw email HTML.
- Use the tokens; do not add raw colors.
