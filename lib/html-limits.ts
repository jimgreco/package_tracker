// Bounds on email HTML before it is handed to the DOM parser.
//
// Email bodies are untrusted. cheerio's DOM helpers (domutils) recurse once per
// nesting level and some are quadratic in node count, so a hostile message with
// thousands of nested or repeated elements can overflow the stack or hold the
// event loop for minutes. Everything here is a single linear pass over the
// string and never builds a tree.

export const HTML_LIMITS = {
  /** Same ceiling as postmarkSchema.HtmlBody. */
  maxChars: 1_000_000,
  /** Real shipping emails have a few thousand elements at most. */
  maxElements: 10_000,
  /** Nested layout tables reach a few dozen levels; the parser overflows in the low thousands. */
  maxDepth: 200,
} as const;

const VOID = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

// An open one of these is always closed by the next start tag of the same name,
// in HTML and in SVG/MathML alike, so a run of unclosed siblings is not nesting.
// Table cells, rows and options are deliberately absent: inside <svg> they nest.
const SIBLING = new Set(["p", "li", "dt", "dd"]);

const TAG = /<(\/?)([a-zA-Z][^\s/>]*)/g;

/**
 * Returns why the HTML is outside the limits, or null when it is safe to parse.
 *
 * Depth is an upper bound on what an HTML parser would build: an end tag only
 * counts when it matches the innermost open element, and "/>" is never treated
 * as closing, because parsers ignore both in ways an attacker can choose.
 * Sloppy but harmless markup can therefore be refused; callers fall back to
 * plainTextFromHtml() rather than dropping the message.
 */
export function htmlOutsideLimits(html: string): string | null {
  if (html.length > HTML_LIMITS.maxChars) return "too large";
  const open: string[] = [];
  let elements = 0;
  TAG.lastIndex = 0;
  for (let m = TAG.exec(html); m; m = TAG.exec(html)) {
    const name = m[2].toLowerCase();
    if (m[1]) {
      if (open[open.length - 1] === name) open.pop();
      continue;
    }
    if (++elements > HTML_LIMITS.maxElements) return "too many elements";
    if (VOID.has(name)) continue;
    if (SIBLING.has(name) && open[open.length - 1] === name) continue;
    open.push(name);
    if (open.length > HTML_LIMITS.maxDepth) return "nested too deeply";
  }
  return null;
}

const lower = (s: string) => s.toLowerCase();

/**
 * Text of an HTML string without building a DOM: drops script and style
 * contents and every tag. Linear in the input; entities are left as written.
 */
export function plainTextFromHtml(html: string, maxChars = 100_000): string {
  const source = html.slice(0, HTML_LIMITS.maxChars);
  const folded = lower(source);
  let out = "";
  let i = 0;
  while (i < source.length && out.length < maxChars) {
    const lt = source.indexOf("<", i);
    if (lt < 0) {
      out += source.slice(i);
      break;
    }
    out += source.slice(i, lt);
    const raw = folded.startsWith("<script", lt)
      ? "</script"
      : folded.startsWith("<style", lt)
        ? "</style"
        : null;
    if (raw) {
      const end = folded.indexOf(raw, lt + 1);
      if (end < 0) break;
      i = end;
    }
    const gt = source.indexOf(">", raw ? i : lt);
    if (gt < 0) break;
    out += "\n";
    i = gt + 1;
  }
  return (
    out
      // The lookbehind starts a match only at the beginning of a run of spaces;
      // without it a long run not followed by a newline is rescanned from every
      // position in it, which is quadratic.
      .replace(/(?<![ \t])[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, maxChars)
  );
}
