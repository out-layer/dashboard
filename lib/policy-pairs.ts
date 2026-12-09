/**
 * An agent with a wallet contract has two entries in the policy contract: its
 * own, under the wallet's key, and its wallet contract's, under the key the
 * enclave derives for that policy. The owner's list shows them as one agent,
 * and freezes, unfreezes and removes both with one transaction.
 */

/** An entry of `get_wallet_policies_by_owner`, as far as pairing reads it. */
export interface PolicyEntry {
  wallet_pubkey: string;
  frozen: boolean;
  locked: boolean;
}

/**
 * One row of the owner's list: an agent's entry and, when the list holds it,
 * its wallet contract's (`contract`). An entry of a wallet contract whose
 * agent's entry the list does not hold is a row of its own, with the agent's
 * key in `contractOf`.
 */
export interface PolicyRow<E extends PolicyEntry> {
  entry: E;
  contract: E | null;
  contractOf: string | null;
}

/**
 * The rows of `entries`, in their order. `contractPolicyOf` maps an agent's
 * key (`ed25519:<hex>`) to its wallet contract's policy key, as the API named
 * it for the owner's session or a key this browser holds.
 */
export function policyRows<E extends PolicyEntry>(entries: E[], contractPolicyOf: Readonly<Record<string, string>>): PolicyRow<E>[] {
  const byKey = new Map(entries.map((entry) => [entry.wallet_pubkey, entry]));
  const agentOf = new Map(Object.entries(contractPolicyOf).map(([agent, contract]) => [contract, agent]));
  const rows: PolicyRow<E>[] = [];
  for (const entry of entries) {
    const agent = agentOf.get(entry.wallet_pubkey);
    if (agent !== undefined && agent !== entry.wallet_pubkey) {
      // Folded under its agent's row when the list holds that one.
      if (byKey.has(agent)) continue;
      rows.push({ entry, contract: null, contractOf: agent });
      continue;
    }
    const contractKey = contractPolicyOf[entry.wallet_pubkey];
    const contract = contractKey !== undefined && contractKey !== entry.wallet_pubkey ? byKey.get(contractKey) ?? null : null;
    rows.push({ entry, contract, contractOf: null });
  }
  return rows;
}

/** The entries of a row, the agent's first. */
export function rowEntries<E extends PolicyEntry>(row: PolicyRow<E>): E[] {
  return row.contract ? [row.entry, row.contract] : [row.entry];
}

/** What the owner does to a row from the Wallets page. */
export type PolicyAction = 'freeze' | 'unfreeze' | 'remove';

/**
 * The keys one owner action on a row acts on, one action each in one
 * transaction: a freeze and a removal act on every entry of the row; an
 * unfreeze lifts the freeze of the entries that are frozen.
 */
export function actionTargets<E extends PolicyEntry>(row: PolicyRow<E>, action: PolicyAction): string[] {
  const entries = rowEntries(row);
  return (action === 'unfreeze' ? entries.filter((e) => e.frozen) : entries).map((e) => e.wallet_pubkey);
}

/**
 * Whether the owner's account lifts the row's freeze alone: no frozen entry
 * of it is locked. A locked entry's freeze is lifted by a change its
 * approvers approve.
 */
export function unfreezesAlone<E extends PolicyEntry>(row: PolicyRow<E>): boolean {
  return rowEntries(row).every((e) => !e.frozen || !e.locked);
}
