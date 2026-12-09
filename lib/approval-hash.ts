/**
 * What an approver is shown, checked against what an approver signs.
 *
 * An approval vote signs `request_hash`. The coordinator sends the hash, and the
 * operation it says the hash is of — and the keystore, inside the TEE, will
 * execute whatever operation that hash really belongs to. So before anyone
 * signs, the browser hashes the operation itself and compares.
 *
 * It hashes the EXACT canonical string the coordinator sent (`op_canonical`)
 * rather than re-canonicalising a parsed object: the page displays the parse of
 * that same string, so what is displayed and what is hashed are one thing by
 * construction, and no second implementation of the canonical form exists here
 * to drift from the keystore's.
 */

export type OpCheck =
  /** sha256(op_canonical) is `request_hash`: the operation shown is the one signed. */
  | { status: 'match'; op: Record<string, unknown> }
  /** It is not. Nothing may be signed. */
  | { status: 'mismatch' }
  /** A row from before the canonical op was stored: there is nothing to check. */
  | { status: 'absent' };

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function checkOpAgainstHash(
  opCanonical: string | null | undefined,
  requestHash: string,
): Promise<OpCheck> {
  if (opCanonical === null || opCanonical === undefined) return { status: 'absent' };
  if ((await sha256Hex(opCanonical)) !== requestHash.toLowerCase()) return { status: 'mismatch' };
  let op: unknown;
  try {
    op = JSON.parse(opCanonical);
  } catch {
    return { status: 'mismatch' };
  }
  if (typeof op !== 'object' || op === null || Array.isArray(op)) return { status: 'mismatch' };
  return { status: 'match', op: op as Record<string, unknown> };
}

/** How long an approval lives, and the clock margin past it: `contract_vote::APPROVAL_WINDOW_SECS` and `VOTE_CLOCK_MARGIN_SECS`. */
export const APPROVAL_WINDOW_SECS = 24 * 60 * 60;
export const VOTE_CLOCK_MARGIN_SECS = 300;

/**
 * The exact text an approver signs for a vote on one approval:
 * `{vote}:{approval_id}:{wallet_pubkey}:{request_hash}:{valid_until}`. The
 * keystore rebuilds it from the approval it is handed and counts the vote only
 * until `valid_until` (unix seconds), so a vote cannot be used once its approval
 * has ended. The end comes from the API, so it is held here to what an approval
 * can be: after now, no further ahead than an approval lives — a vote for a
 * later end would wait for it — and the same second as the approval's
 * `expires_at`, the end the page shows. Throws otherwise, and when a piece is
 * missing: nothing is signed then.
 */
export function voteText(
  vote: 'approve' | 'reject',
  approval: { id: string; wallet_pubkey?: string | null; request_hash: string; valid_until?: unknown; expires_at?: unknown },
  nowSecs: number = Math.floor(Date.now() / 1000),
): string {
  if (!approval.wallet_pubkey) {
    throw new Error('This approval names no wallet key, which the vote is bound to. Nothing was signed.');
  }
  // The fields are joined with colons: each is held to its own form, so none can carry another's.
  if (
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(approval.id) ||
    !/^(ed25519:[0-9a-f]{64}|secp256k1:[0-9a-f]{66})$/.test(approval.wallet_pubkey) ||
    !/^[0-9a-f]{64}$/.test(approval.request_hash)
  ) {
    throw new Error('This approval names an id, a wallet key or a request hash that is not in its form. Nothing was signed.');
  }
  const until = approval.valid_until;
  if (typeof until !== 'number' || !Number.isSafeInteger(until) || until <= 0) {
    throw new Error('This approval names no end time, which the vote is bound to. Nothing was signed.');
  }
  if (until <= nowSecs) {
    throw new Error('This approval has ended: a vote on it counts for nothing. Nothing was signed.');
  }
  if (until > nowSecs + APPROVAL_WINDOW_SECS + VOTE_CLOCK_MARGIN_SECS) {
    throw new Error(
      `This approval names an end ${new Date(until * 1000).toISOString()}, further ahead than an approval lives (24 hours). Do not sign it: nothing was signed.`,
    );
  }
  const shown = typeof approval.expires_at === 'string' ? Date.parse(approval.expires_at) : Number.NaN;
  if (!Number.isFinite(shown) || Math.floor(shown / 1000) !== until) {
    throw new Error(
      `This approval shows an end (${String(approval.expires_at)}) other than the one the vote names (${new Date(until * 1000).toISOString()}). Do not sign it: nothing was signed.`,
    );
  }
  return `${vote}:${approval.id}:${approval.wallet_pubkey}:${approval.request_hash}:${until}`;
}
