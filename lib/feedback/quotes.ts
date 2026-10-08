// Checks that a quoted snippet really comes from the user's answer.
// Whitespace and curly-vs-straight quote marks are ignored.

function normalize(text: string): string {
  return text
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/\s+/g, "");
}

/** Remove wrapping quote marks or ellipses the model sometimes adds. */
function stripWrapping(quote: string): string {
  return quote
    .trim()
    .replace(/^(\.\.\.|…)\s*/, "")
    .replace(/\s*(\.\.\.|…)$/, "")
    .replace(/^["'‘’“”]+|["'‘’“”]+$/g, "")
    .trim();
}

export function quoteAppearsIn(answer: string, quote: string): boolean {
  const needle = normalize(stripWrapping(quote));
  if (!needle) return false;
  return normalize(answer).includes(needle);
}
