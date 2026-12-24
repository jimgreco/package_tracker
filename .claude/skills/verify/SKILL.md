---
name: verify
description: How to check a change to PorchPong end to end. Use after any code change and before reporting work as done.
---

# Verify PorchPong

Next.js web app, PostgreSQL, a separate job worker (`npm run worker`) and an iPhone app (`ios/`). Read `AGENTS.md` first: this Next.js version differs from older ones.

## 1. Fast checks

```bash
npm ci
touch .env
npm run typecheck
npm test
npm run test:integration
npm run build
```
Integration tests create and remove their own uniquely named local database; provider requests are mocked.


## 2. Run it

```bash
npm run setup:local   # private local PostgreSQL on 127.0.0.1:55439, migrations, sample household
npm run dev           # web on http://127.0.0.1:4317
npm run worker        # jobs and scheduled tracking checks, in a second process
```
Never repurpose a shared database for local work.

Native: `xcodebuild test -project ios/PorchPong.xcodeproj -scheme PorchPong -destination 'platform=iOS Simulator,name=iPhone 17'`, or run the scheme in the simulator.


## 3. Exercise the change

In a browser, at desktop and phone widths:

- The sample household's shipments list and a shipment's detail.
- An order with more than one shipment stays as separate shipments.
- A status or estimate the household set by hand survives a worker tracking update.
- A delivered shipment does not go back to an earlier status.
- Switch households (if the sample has two) and confirm nothing from the other one shows.

Keep screenshots under ignored `output/playwright/`. The Playwright CLI can use session `doorstep`.


## 4. Before you report done

- Typecheck, both test runs and the build pass.
- You saw the change in the browser on desktop and mobile widths; native changes were run in the simulator.
- Mocked tests are not live-service proof. Do not claim Gmail, carrier or Google Calendar behavior was verified unless it ran against a real authorized connection.

If the session has no Xcode or simulator (a Linux cloud session), run every check above that does not need one and say plainly in your report that the native check was not run.
