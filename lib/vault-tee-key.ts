/**
 * What is wrong with a locked vault's TEE key, given the key the keystore
 * derives for it: the account holds exactly one `request_master` key, it is
 * that key, and `initial_tee_key` — the key the vault's exit deletes — names
 * it too. An unlocked vault is its parent's and is held to none of this.
 */
export function teeKeyWarnings(
  unlocked: boolean,
  teeKeys: string[],
  initialTeeKey: string | null,
  expected: string,
): string[] {
  if (unlocked) return [];
  const warnings: string[] = [];
  if (teeKeys.length !== 1) {
    warnings.push(`vault holds ${teeKeys.length} request_master keys; a locked vault holds one`);
  }
  for (const key of teeKeys) {
    if (key !== expected) {
      warnings.push(`request_master key ${key} is not the keystore's key for this vault (${expected})`);
    }
  }
  if (initialTeeKey !== expected) {
    warnings.push(
      `initial_tee_key is ${initialTeeKey ?? 'absent'}, not the keystore's key for this vault (${expected}); the vault's exit deletes initial_tee_key`,
    );
  }
  return warnings;
}

/**
 * The TEE-key check as a verdict. `derived` is the keystore's key for the
 * vault, or the reason it could not be read: a key that could not be compared
 * is not a key that matched.
 */
export function teeKeyCheck(
  derived: { key: string } | { error: string },
  unlocked: boolean,
  teeKeys: string[],
  initialTeeKey: string | null,
): { ok: boolean; warnings: string[] } {
  if ('error' in derived) {
    return {
      ok: false,
      warnings: [`the keystore's key for this vault could not be read (${derived.error}); the TEE key was not compared`],
    };
  }
  const warnings = teeKeyWarnings(unlocked, teeKeys, initialTeeKey, derived.key);
  return { ok: warnings.length === 0, warnings };
}
