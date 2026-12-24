import test from "node:test";
import assert from "node:assert/strict";
import { cleanEmail } from "../lib/email";
import {
  HTML_LIMITS,
  htmlOutsideLimits,
  plainTextFromHtml,
} from "../lib/html-limits";

const row = (n: number) =>
  `<tr><td>Item ${n}</td><td><a href="https://store.example/i/${n}">View</a></td></tr>`;

test("ordinary shipping email markup is inside the limits", () => {
  const nested =
    "<table><tr><td>".repeat(40) +
    "Ships today" +
    "</td></tr></table>".repeat(40);
  assert.equal(htmlOutsideLimits(nested), null);
  assert.equal(
    htmlOutsideLimits(
      `<table>${Array.from({ length: 2000 }, (_, i) => row(i)).join("")}</table>`,
    ),
    null,
  );
  // Unclosed paragraphs and list items are siblings, not nesting.
  assert.equal(htmlOutsideLimits("<p>line".repeat(2000)), null);
  assert.equal(htmlOutsideLimits(`<ul>${"<li>item".repeat(2000)}</ul>`), null);
  assert.equal(htmlOutsideLimits("<br><img src=x><hr>".repeat(3000)), null);
});

test("deep nesting is refused however the markup tries to hide it", () => {
  const deep = HTML_LIMITS.maxDepth + 50;
  for (const html of [
    "<div>".repeat(deep),
    // Parsers ignore "/>" on HTML elements, so these nest.
    "<div/>".repeat(deep),
    // Parsers ignore an end tag that matches nothing open.
    "<div></x>".repeat(deep),
    // </p> cannot close a paragraph from inside a table cell.
    "<p><table><tr><td></p>".repeat(deep),
    // Inside <svg>, table cells are foreign elements and nest.
    `<svg>${"<td>".repeat(deep)}`,
    "<DIV\n>".repeat(deep),
  ])
    assert.equal(
      htmlOutsideLimits(html),
      "nested too deeply",
      html.slice(0, 40),
    );
});

test("oversized and very wide documents are refused", () => {
  assert.equal(
    htmlOutsideLimits("<i>a</i>".repeat(HTML_LIMITS.maxElements + 1)),
    "too many elements",
  );
  assert.equal(
    htmlOutsideLimits("a".repeat(HTML_LIMITS.maxChars + 1)),
    "too large",
  );
});

test(
  "a hostile email is kept and read without building a DOM",
  { timeout: 10_000 },
  () => {
    const body =
      '<script>bad()</script><style>p{}</style><p>Ships today</p><a href="https://carrier.example/track?code=123">Track</a>';
    for (const [html, reason] of [
      [body + "<div>".repeat(5_000), "nested too deeply"],
      [body + "<div>".repeat(150_000), "nested too deeply"],
      [
        body + '<img src="https://a.example/i.png" alt="p">'.repeat(23_000),
        "too many elements",
      ],
    ] as const) {
      const e = cleanEmail(html, "");
      assert.equal(e.htmlSkipped, reason);
      assert.ok(e.text.includes("Ships today"));
      assert.ok(!e.text.includes("bad()"));
      assert.ok(!e.text.includes("p{}"));
      assert.deepEqual(e.links, ["https://carrier.example/track?code=123"]);
      assert.deepEqual(e.images, []);
    }
    // The text part still wins when there is one.
    assert.equal(
      cleanEmail("<div>".repeat(5_000), "Order 42 shipped").text,
      "Order 42 shipped",
    );
  },
);

test(
  "emails inside the limits are parsed as before",
  { timeout: 10_000 },
  () => {
    const e = cleanEmail(
      '<p>Ships today</p><img src="https://store.example/a.png" alt="Blue bag" width="200"><img src="https://store.example/a.png" alt="Blue bag" width="1"><img src="https://store.example/dot.png" alt="" width="1">',
      "",
    );
    assert.equal(e.htmlSkipped, null);
    // A URL keeps the width of its first <img>, as before.
    assert.deepEqual(e.images, [
      { url: "https://store.example/a.png", alt: "Blue bag" },
      { url: "https://store.example/a.png", alt: "Blue bag" },
    ]);
    // Thousands of images used to take time quadratic in their number.
    const many = cleanEmail(
      Array.from(
        { length: 9_000 },
        (_, i) => `<img src="https://store.example/${i}.png" alt="Item">`,
      ).join(""),
      "",
    );
    assert.equal(many.htmlSkipped, null);
    assert.equal(many.images.length, 30);
  },
);

test("tag stripping is linear on degenerate input", { timeout: 5_000 }, () => {
  assert.equal(plainTextFromHtml("<".repeat(1_000_000)), "");
  assert.equal(plainTextFromHtml("<script".repeat(140_000)), "");
  assert.equal(plainTextFromHtml("a<b>b</b>c<style>x</style>d"), "a\nb\nc\nd");
});
