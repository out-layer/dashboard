/**
 * The wallets the signed-in owner holds (`GET /wallet/v1/owner/wallets`, the
 * owner's session): what the Wallets page lists and the policy page opens by
 * id, with no key of the wallet in the browser.
 */

export type OwnerWallet = {
  wallet_id: string;
  /** The wallet's NEAR account: its working account when it has a wallet contract. */
  account: string | null;
  generation: number;
  /** A wallet of a generation the owner left is listed and served no more. */
  current: boolean;
  /** The wallet contract (on-chain custody), where the wallet's money is. */
  wallet_contract: string | null;
  /** Whether OutLayer holds a policy for it; the chain is the authority. */
  policy: boolean;
  /**
   * The key the wallet contract's policy is stored under in the policy
   * contract (`ed25519:<hex>`), for a wallet that has a wallet contract.
   */
  contract_policy_pubkey: string | null;
  /** Whether OutLayer holds a policy for its wallet contract, `null` for a wallet with none; the chain is the authority. */
  contract_policy: boolean | null;
};

export type OwnerWallets = { account: string; generation: number | null; wallets: OwnerWallet[] };

export async function ownerWallets(coordinatorUrl: string, sessionToken: string): Promise<OwnerWallets> {
  const resp = await fetch(`${coordinatorUrl}/wallet/v1/owner/wallets`, {
    headers: { Authorization: `Bearer ${sessionToken}` },
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.message || err.error || `Your wallets could not be read (HTTP ${resp.status})`);
  }
  return (await resp.json()) as OwnerWallets;
}
