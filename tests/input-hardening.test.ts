import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanEmail } from "../lib/email";
import { plainTextFromHtml } from "../lib/html-limits";
import { calendarFeed, normalizeEstimate } from "../lib/calendar";
import { carrierEstimate } from "../lib/tracking";
import { manualSchema } from "../lib/validation";
import { withoutNul } from "../lib/security";
import { demoShipments } from "../lib/demo";
import type { Estimate } from "../lib/types";

const estimate = (
  kind: Estimate["kind"],
  start: string,
  end: string | null = null,
): Estimate => ({
  kind,
  start,
  end,
  timeZone: "America/New_York",
  label: null,
});
const elapsed = (run: () => unknown) => {
  const started = performance.now();
  run();
  return performance.now() - started;
};

// Each of these took 10 seconds or more before the cleanup became linear.
test("email cleanup stays fast on long runs of spaces and punctuation", () => {
  const n = 200_000;
  const refusedHtml = "<div>".repeat(201);
  const text = `Track it: https://shop.example/t/${")".repeat(n)}x`;
  assert.ok(elapsed(() => plainTextFromHtml(" ".repeat(n) + "x")) < 2000);
  assert.ok(elapsed(() => cleanEmail("", text)) < 2000);
  assert.ok(elapsed(() => cleanEmail("<p>Shipped</p>", text)) < 2000);
  assert.ok(
    elapsed(() =>
      cleanEmail(
        `${refusedHtml}<a href="https://shop.example/t/${";".repeat(n)}x">Track</a>`,
        "",
      ),
    ) < 2000,
  );
});
test("email cleanup still trims line ends and trailing link punctuation", () => {
  assert.equal(plainTextFromHtml("one \t\n two  \nthree"), "one\n two\nthree");
  assert.deepEqual(
    cleanEmail("", "See (https://shop.example/t/1Z999).,;) today").links,
    ["https://shop.example/t/1Z999"],
  );
  assert.deepEqual(
    cleanEmail("<p>Hi</p>", "https://shop.example/a.b;c).").links,
    ["https://shop.example/a.b;c"],
  );
});

test("timed estimates outside four-digit years are rejected", () => {
  for (const kind of ["point", "deadline"] as const)
    for (const start of [
      "+275760-09-13T00:00:00Z",
      "+010000-01-01T00:00:00Z",
      "0999-06-01T12:00:00Z",
      "0000-01-01T00:00:00Z",
    ])
      assert.throws(
        () => normalizeEstimate(estimate(kind, start)),
        /Delivery time/,
        `${kind} ${start}`,
      );
  assert.throws(
    () =>
      normalizeEstimate(
        estimate("window", "9999-12-30T10:00:00Z", "+275760-09-13T00:00:00Z"),
      ),
    /Delivery time/,
  );
  assert.equal(
    normalizeEstimate(estimate("point", "2026-12-30T10:00:00"))?.start,
    "2026-12-30T10:00:00",
  );
  assert.ok(normalizeEstimate(estimate("deadline", "1970-01-01T00:00:00Z")));
});

test("one unusable estimate does not take the calendar feed down", () => {
  const [first, second] = demoShipments().map((s) => ({
    ...s,
    isDemo: false,
    status: "in_transit" as const,
    deliveredAt: null,
  }));
  const feed = calendarFeed(
    [
      { ...first, estimate: estimate("date", "2026-02-30") },
      { ...second, estimate: estimate("date", "2026-09-18") },
    ],
    "https://doorstep.example",
    "America/New_York",
  );
  assert.ok(!feed.includes(`UID:${first.id}@doorstep`));
  assert.ok(feed.includes(`UID:${second.id}@doorstep`));
  assert.match(feed, /DTSTART;VALUE=DATE:20260918/);
  assert.match(feed, /END:VCALENDAR\r\n$/);
});

test("carrier estimates that are not real dates are ignored", () => {
  const tracker = (est_delivery_date: string) => ({
    id: "trk_1",
    tracking_code: "1",
    status: "in_transit",
    est_delivery_date,
    tracking_details: [],
  });
  for (const value of ["0000-00-00T00:00:00Z", "2026-02-30", "9999-99-99"])
    assert.equal(carrierEstimate(tracker(value), "America/New_York"), null);
  assert.equal(
    carrierEstimate(tracker("2026-09-18T00:00:00Z"), "America/New_York")?.start,
    "2026-09-18",
  );
});

test("manual timestamps must be storable and displayable", () => {
  const input = {
    merchant: "Shop",
    orderNumber: null,
    orderedAt: null,
    items: [{ name: "Thing", quantity: 1, imageUrl: null }],
    carrier: null,
    trackingNumber: null,
    trackingUrl: null,
    status: "delivered",
    shippedAt: null,
    estimate: null,
    deliveredAt: null,
  };
  for (const bad of [
    { deliveredAt: "0000-01-01T00:00:00Z" },
    { shippedAt: "0000-01-01T00:00:00Z" },
    { deliveredAt: "0500-01-01T00:00:00Z" },
    { orderedAt: "0000-01-01" },
  ])
    assert.equal(manualSchema.safeParse({ ...input, ...bad }).success, false);
  assert.ok(
    manualSchema.safeParse({
      ...input,
      orderedAt: "2026-09-10",
      shippedAt: "2026-09-12T12:00:00+02:00",
      deliveredAt: "2026-09-13T12:00:00Z",
    }).success,
  );
});

test("NUL characters are dropped from nested untrusted strings", () => {
  assert.deepEqual(
    withoutNul({ a: "x\u0000y", b: [{ c: "\u0000" }], d: 1, e: null }),
    { a: "xy", b: [{ c: "" }], d: 1, e: null },
  );
});
