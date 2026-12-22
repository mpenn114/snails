/** Escapes text for use inside HTML. */
export function esc(s: string): string {
  return s.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string,
  );
}

/** The CSS colour when it is a plain hex value, else a neutral grey (never injects CSS). */
export function safeColour(c: string | null | undefined): string {
  return c && /^#[0-9a-f]{3,8}$/i.test(c) ? c : '#888888';
}
