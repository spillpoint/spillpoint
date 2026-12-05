// Small pieces of the engine's words, shared by its messages and notes.

/**
 * A name's possessive, as the page writes one (11n2, item 5): "Other employees'" for a name ending in s, after a
 * lowercase letter; "Angel S's", "Fund III's" and every other name with "'s".
 */
export function possessive(name: string | undefined): string {
  const text = String(name);
  return /[a-z]s$/.test(text) ? `${text}'` : `${text}'s`;
}
