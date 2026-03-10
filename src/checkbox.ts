const KEY_PREFIX = "label";

/**
 * Read the checked/unchecked state of a checkbox identified by its key
 * in a markdown body. Returns true (checked), false (unchecked), or null (not found).
 */
export function readCheckboxByKey(
  body: string,
  key: string
): boolean | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const checked = new RegExp(
    `- \\[[xX]\\][^\\n]*<!--\\s*${KEY_PREFIX}:${escaped}\\s*-->`
  ).test(body);

  const unchecked = new RegExp(
    `- \\[ \\][^\\n]*<!--\\s*${KEY_PREFIX}:${escaped}\\s*-->`
  ).test(body);

  if (checked) return true;
  if (unchecked) return false;
  return null;
}

/** Check if the reset action checkbox is checked */
export function isResetRequested(body: string): boolean {
  return /- \[[xX]\][^\n]*<!--\s*action:reset\s*-->/.test(body);
}
