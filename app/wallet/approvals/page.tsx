'use client';

import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useNearWallet } from '@/contexts/NearWalletContext';
import { RequireWallet } from '@/components/ui/require-wallet';
import { EmptyState } from '@/components/ui/empty-state';
import { CodeBlock } from '@/components/ui/code-block';
import { HashChip } from '@/components/ui/hash-chip';
import { AgentChip } from '@/components/ui/agent-chip';
import { implicitAccountOf } from '@/lib/short-account';
import { getCoordinatorApiUrl } from '@/lib/api';
import { useInbox } from '@/contexts/InboxContext';
import { usePageVisible } from '@/lib/use-page-visible';
import { SignInPrompt } from '@/components/inbox/SignInPrompt';
import * as inbox from '@/lib/inbox/api';
import { checkOpAgainstHash, voteText, type OpCheck } from '@/lib/approval-hash';
import Link from 'next/link';
import { findKeyForWallets, getWalletKey } from '@/lib/wallet-keys';
import { paymentDestination, unlistedDestination } from '@/lib/approval-address';
import { checkPolicyUpdateText, isPolicyUpdate, policyUpdateVotable, readPolicyOnChain, type PolicyUpdateText } from '@/lib/wallet-policy';
import { PolicyUpdateTextView } from '@/components/wallet/PolicyUpdateText';
import { getVaultNetworkConfig } from '@/lib/vault';

interface PendingApproval {
  id: string;
  wallet_id: string;
  request_type: string;
  request_data: Record<string, unknown>;
  /** The exact canonical string `request_hash` is the sha256 of, as the coordinator sent it. */
  op_canonical?: string | null;
  /** That string hashed HERE and compared with `request_hash` (see lib/approval-hash). */
  op_check?: OpCheck;
  required_approvals: number;
  approved_count: number;
  request_hash: string;
  expires_at: string;
  /** `expires_at` in unix seconds, bound into the vote: no vote counts after it. */
  valid_until: number;
  created_at: string;
  // display helpers
  wallet_pubkey?: string;
  /** The address the payment goes to, when the wallet's address list asks about it as new. */
  new_address?: string | null;
  /** Why the wallet's policy judges nothing here: it did not verify, or could not be read. */
  policy_failure?: string | null;
  /** A policy update's new policy, held to the hash the vote signs (see lib/wallet-policy). */
  policy_text?: PolicyUpdateText | null;
}

/** How often the page asks again, and what the countdown counts. */
const REFRESH_INTERVAL = 60_000;

export default function WalletApprovalsPage() {
  return (
 <Suspense fallback={<div className="w-full py-8 text-faint-foreground">Loading...</div>}>
      <WalletApprovalsContent />
    </Suspense>
  );
}

function WalletApprovalsContent() {
  const { accountId, isConnected, network, contractId, viewMethod, signMessage } = useNearWallet();
  const coordinatorUrl = getCoordinatorApiUrl(network);
  // What waits is told to a signed-in owner only.
  const { session, token } = useInbox();
  const searchParams = useSearchParams();
  const router = useRouter();
  // Stable ref for viewMethod to avoid re-triggering useEffect on every render
  const viewMethodRef = useRef(viewMethod);
  viewMethodRef.current = viewMethod;

  const [showWalletModal, setShowWalletModal] = useState(false);
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  /** A payment to a new address that this page's approval let through: whether to list the address is the owner's next choice. */
  const [paidNewAddress, setPaidNewAddress] = useState<{ wallet: string; address: string } | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [hasPolicies, setHasPolicies] = useState(false);
  /** Why the owner's wallets could not be read: shown instead of the list. */
  const [walletsUnread, setWalletsUnread] = useState<string | null>(null);
  const [nextRefreshIn, setNextRefreshIn] = useState<number | null>(null);
  // Cached wallet pubkeys (loaded once from contract, reused for polling)
  const walletPubkeysRef = useRef<string[]>([]);
  /** The wallets the owner froze: what waits on them signs nothing until they are unfrozen. */
  const [frozenWallets, setFrozenWallets] = useState<Set<string>>(new Set());
  /** The wallets whose policy freezes them, read with the key this browser holds: the same, until a policy change lifts it. */
  const [policyFrozenWallets, setPolicyFrozenWallets] = useState<Set<string>>(new Set());

  // API key for approve action
  const [apiKey, setApiKey] = useState<string>('');

  // Read API key from URL params on mount
  useEffect(() => {
    const keyFromUrl = searchParams.get('key');
    if (keyFromUrl) {
      setApiKey(keyFromUrl);
    }
  }, [searchParams]);

  // Try to load API key from localStorage when approvals load
  useEffect(() => {
    if (!apiKey && approvals.length > 0) {
      const walletPubkeys = approvals
        .map((a) => a.wallet_pubkey)
        .filter((pk): pk is string => !!pk);
      const savedKey = findKeyForWallets(walletPubkeys);
      if (savedKey) {
        setApiKey(savedKey);
      }
    }
  }, [approvals, apiKey]);

  // Fetch pending approvals for cached wallet pubkeys (coordinator only, no RPC).
  // A wallet that could not be asked about is said so: what is listed is
  // then not everything, and the page must not look as if it were.
  const fetchPendingApprovals = useCallback(async (pubkeys: string[]) => {
    if (!token) return;
    const unasked: string[] = [];
    const frozenByPolicy = new Set<string>();
    // Every wallet is asked at once: one after another, many wallets take
    // seconds each. Once a minute, so the wallets' routes stay within their
    // per-address bucket.
    const perWallet = await Promise.all(
      pubkeys.map(async (pubkey): Promise<PendingApproval[]> => {
        try {
          const rows = await inbox.pendingApprovals(coordinatorUrl, token, pubkey);
          // The wallet's policy, read once per wallet with the key this browser
          // holds, when something waits on it: for its freeze, and for a payment's address.
          // It is the policy on chain, read through this page's own RPC and
          // used only under the keystore's statement; one that does not
          // verify is said to be so, and judges nothing.
          let policy: Promise<Record<string, unknown> | Error | null> | null = null;
          const walletPolicy = () => {
            const key = getWalletKey(pubkey);
            policy ??= key
              ? readPolicyOnChain({
                  coordinatorUrl,
                  credential: { bearer: key },
                  daoId: getVaultNetworkConfig(network).keystoreDaoId,
                  contractId,
                  walletPubkey: pubkey,
                  owner: accountId ?? '',
                  viewMethod: viewMethodRef.current,
                }).catch((err: Error) => err)
              : Promise.resolve(null);
            return policy;
          };
          if (rows.length > 0) {
            const read = await walletPolicy();
            if (read && !(read instanceof Error) && read.frozen === true) frozenByPolicy.add(pubkey);
          }
          return await Promise.all(
            rows.map(async (row) => {
              const pa = row as unknown as PendingApproval;
              // Checked when loaded, not when clicked: the signature has to follow the
              // click with nothing awaited in between, and the page has to be able to
              // say "do not sign this" before anyone reaches for the button.
              const op_check = await checkOpAgainstHash(pa.op_canonical, pa.request_hash);
              // Judged on the operation the hash was tied to, never on the server's description of it.
              const read = op_check.status === 'match' && paymentDestination(op_check.op) ? await walletPolicy() : null;
              const policy_failure = read instanceof Error ? read.message : null;
              const new_address =
                op_check.status === 'match' && read && !(read instanceof Error) ? unlistedDestination(read, op_check.op) : null;
              // A new policy's text is shown only under the keystore's statement over the hash the vote signs.
              const policy_text =
                op_check.status === 'match' && isPolicyUpdate(pa.request_type, op_check.op)
                  ? await checkPolicyUpdateText({
                      op: op_check.op,
                      requestData: pa.request_data,
                      daoId: getVaultNetworkConfig(network).keystoreDaoId,
                      contractId,
                      viewMethod: viewMethodRef.current,
                    })
                  : null;
              return { ...pa, wallet_pubkey: pubkey, op_check, new_address, policy_failure, policy_text };
            }),
          );
        } catch (e) {
          unasked.push(e instanceof Error ? e.message : String(e));
          return [];
        }
      }),
    );
    setApprovals(perWallet.flat());
    setPolicyFrozenWallets(frozenByPolicy);
    setError(
      unasked.length > 0
        ? `${unasked.length} of ${pubkeys.length} wallets could not be asked about, so this list may be incomplete: ${unasked[0]}`
        : null,
    );
  }, [coordinatorUrl, token, network, contractId, accountId]);

  // Initial load: get wallet pubkeys from contract (once), then fetch approvals
  const loadApprovals = useCallback(async () => {
    if (!accountId || !contractId) return;
    setLoading(true);
    setError(null);

    try {
      let wallets: Array<{ wallet_pubkey: string; frozen?: boolean }>;
      try {
        const listed = await viewMethodRef.current({
          contractId,
          method: 'get_wallet_policies_by_owner',
          args: { owner: accountId },
        });
        if (!Array.isArray(listed)) throw new Error('the contract answered in a form this page does not read');
        wallets = listed;
      } catch (err) {
        setWalletsUnread(`Your wallets could not be read from the chain (${(err as Error).message}). This is not an empty list: reload the page.`);
        return;
      }
      setWalletsUnread(null);

      const pubkeys = wallets.map(w => w.wallet_pubkey);
      setFrozenWallets(new Set(wallets.filter((w) => w.frozen).map((w) => w.wallet_pubkey)));
      walletPubkeysRef.current = pubkeys;
      setHasPolicies(pubkeys.length > 0);

      if (pubkeys.length === 0) {
        setApprovals([]);
        return;
      }

      await fetchPendingApprovals(pubkeys);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [accountId, contractId, fetchPendingApprovals]);

  // Initial load when connected and signed in
  /** When the approvals were last asked for: a tab shown again asks at once only if a full interval has passed. */
  const lastReadRef = useRef(0);
  useEffect(() => {
    if (isConnected && accountId && token) {
      lastReadRef.current = Date.now();
      loadApprovals();
    }
  }, [isConnected, accountId, token, loadApprovals]);

  // Asked again once a minute, inside the session, while the tab is looked
  // at. A hidden tab asks nothing; shown again, it asks at once if a minute
  // has passed, and the countdown starts over.
  const visible = usePageVisible();
  useEffect(() => {
    if (!hasPolicies || !isConnected || !token || !visible) {
      setNextRefreshIn(null);
      return;
    }
    const read = () => {
      lastReadRef.current = Date.now();
      void fetchPendingApprovals(walletPubkeysRef.current);
    };
    if (Date.now() - lastReadRef.current >= REFRESH_INTERVAL) read();
    let countdown = REFRESH_INTERVAL / 1000;
    setNextRefreshIn(countdown);
    const tick = setInterval(() => {
      countdown -= 1;
      if (countdown <= 0) {
        countdown = REFRESH_INTERVAL / 1000;
        read();
      }
      setNextRefreshIn(countdown);
    }, 1000);
    return () => clearInterval(tick);
  }, [hasPolicies, isConnected, token, visible, fetchPendingApprovals]);

  // A vote on a pending request: the approver's NEP-413 signature, from the
  // click itself (nothing is awaited before the wallet opens). The wallet's
  // signing prompt is the confirmation; no browser dialog stands in front of
  // it, since one spends the click the wallet needs.
  const handleVote = async (approvalId: string, vote: 'approve' | 'reject') => {
    const approval = approvals.find((a) => a.id === approvalId);
    if (!approval) return;
    if (vote === 'approve' && approval.policy_text != null && !policyUpdateVotable(approval.policy_text)) {
      setError('This policy change cannot be held to the chain, or is not for its next version: approve is off. Nothing was signed.');
      return;
    }

    setApprovingId(approvalId);
    setError(null);
    setSuccess(null);
    setPaidNewAddress(null);

    try {
      // Generate 32-byte random nonce
      const nonceBytes = crypto.getRandomValues(new Uint8Array(32));
      const nonceBase64 = Buffer.from(nonceBytes).toString('base64');

      // "{vote}:{approval_id}:{wallet_pubkey}:{request_hash}:{valid_until}" — bound to THIS
      // wallet and to the approval's end. Must match the keystore.
      if (!approval.wallet_pubkey) {
        throw new Error('Missing wallet_pubkey for this approval — open the approval detail to vote on it.');
      }
      // Never approve a hash this browser could not tie to the operation on
      // screen. A rejection moves nothing and needs no such proof.
      if (vote === 'approve' && approval.op_check?.status !== 'match') {
        throw new Error('The operation shown could not be matched to the hash you would sign. Nothing was signed.');
      }
      const message = voteText(vote, { ...approval, id: approvalId });

      // Sign with NEAR wallet (NEP-413)
      const signed = await signMessage({
        message,
        recipient: contractId,
        nonce: nonceBase64,
      });

      if (!signed) {
        throw new Error('Signature cancelled');
      }

      // Send signature to coordinator (no Bearer token needed)
      const resp = await fetch(`${coordinatorUrl}/wallet/v1/${vote}/${approvalId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signature: signed.signature,
          public_key: signed.publicKey,
          account_id: signed.accountId,
          nonce: nonceBase64,
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ error: resp.statusText }));
        throw new Error(err.message || err.error || `API error: ${resp.status}`);
      }
      const data = await resp.json();
      if (vote === 'reject') {
        setSuccess(
          data.status === 'rejected'
            ? 'Request rejected: it will not run.'
            : 'Rejection recorded; the request is cancelled once the vote is final on chain.',
        );
        await loadApprovals();
        return;
      }
      if (data.request_id) {
        // Threshold met. A new address leaves a choice — list it or not — so
        // the page stays; otherwise on to the audit log.
        const wallet = approval.wallet_pubkey ? implicitAccountOf(approval.wallet_pubkey) : null;
        if (approval.new_address && wallet) {
          setPaidNewAddress({ wallet, address: approval.new_address });
          await loadApprovals();
          return;
        }
        const auditUrl = apiKey ? `/wallet/audit?key=${encodeURIComponent(apiKey)}` : '/wallet/audit';
        router.push(auditUrl);
        return;
      } else {
        setSuccess(`Approved (${data.approved}/${data.required}). Waiting for more approvals.`);
      }

      // Reload
      await loadApprovals();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setApprovingId(null);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString();
  };

  const isExpired = (expiresAt: string) => {
    return new Date(expiresAt) < new Date();
  };

  // Not connected — show connect prompt
  if (!isConnected) {
    return (
 <div className="w-full">
        <PageHeader title="Approvals" />
        <RequireWallet subject="pending approvals for your AI wallets" />
      </div>
    );
  }

  // Connected, not signed in — nothing is asked, and nothing is listed.
  if (session !== 'active') {
    return (
      <div className="w-full">
        <PageHeader title="Approvals" description="Operations from your AI wallets waiting for your signature." />
        <SignInPrompt />
      </div>
    );
  }

  return (
 <div className="w-full">
      <PageHeader
        title="Approvals"
        badge={
          approvals.length > 0 ? (
            <span className="inline-flex items-center justify-center rounded-full bg-destructive px-2.5 py-0.5 text-sm font-bold text-white">
              {approvals.length}
            </span>
          ) : undefined
        }
        description="Operations from your AI wallets waiting for your signature."
        action={
          <div className="flex items-center gap-3">
            {nextRefreshIn !== null && (
              <span className="text-xs tabular-nums text-faint-foreground">{nextRefreshIn}s</span>
            )}
            <Button onClick={() => loadApprovals()}>Refresh</Button>
          </div>
        }
      />

      {error && (
 <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 p-3">
 <p className="text-sm text-destructive-text">{error}</p>
        </div>
      )}

      {paidNewAddress && (

       <div className="mb-4 rounded-md border border-success/30 bg-success/10 p-4">

       <p className="text-sm text-foreground">

            Approved: the payment to <span className="font-mono break-all">{paidNewAddress.address}</span> is on its way. The

            address is still not on the wallet&apos;s list, so the next payment to it asks again.

          </p>

       <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">

            <Link

              href={`/wallet?wallet=${paidNewAddress.wallet}&add_address=${encodeURIComponent(paidNewAddress.address)}`}

       className="text-accent-text underline"

            >

              Add it to the address list

            </Link>

            <button type="button" onClick={() => setPaidNewAddress(null)} className="text-muted-foreground hover:text-accent-text">

              Leave the list as it is

            </button>

          </p>

        </div>

      )}

      {success && (
 <div className="mb-4 rounded-md border border-success/30 bg-success/10 p-3">
 <p className="text-sm text-success-text">{success}</p>
        </div>
      )}

      {loading ? (
 <div className="flex items-center justify-center py-12">
 <svg className="animate-spin h-8 w-8 text-accent-text" fill="none" viewBox="0 0 24 24">
 <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
 <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
 <span className="ml-3 text-muted-foreground">Loading approvals...</span>
        </div>
      ) : walletsUnread ? (
        <div className="max-w-3xl rounded-md border border-destructive/30 bg-destructive/10 p-3">
          <p className="text-sm text-destructive-text">{walletsUnread}</p>
        </div>
      ) : !hasPolicies ? (
        <EmptyState
          title="No wallet policies found"
          description="Set up policies for your AI wallets first — approvals appear for wallets you control."
          action={
 <Link href="/wallet/manage" className="text-sm font-semibold text-accent-text hover:underline">
              Open Wallets →
            </Link>
          }
        />
      ) : approvals.length === 0 ? (
        <EmptyState
          title="No pending approvals"
          description="Approvals appear here when a wallet operation crosses a policy threshold and needs your multisig confirmation."
        />
      ) : (
 <div className="max-w-3xl space-y-4">
          {approvals.map((approval) => (
            <div
              key={approval.id}
 className={`rounded-lg border bg-card ${
                isExpired(approval.expires_at)
                  ? 'border-border opacity-60'
                  : 'border-accent/50'
              }`}
            >
 <div className="px-4 py-4 sm:px-6">
 <div className="flex items-center justify-between">
                  <div>
 <div className="flex items-center space-x-2">
 <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent/10 text-accent-text">
                        {approval.request_type}
                      </span>
                      {isExpired(approval.expires_at) && (
 <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border border-border-strong text-muted-foreground">
                          Expired
                        </span>
                      )}
                      {approval.wallet_pubkey && !(approval.op_check?.status === 'match' && approval.op_check.op.kind === 'policy_update') && frozenWallets.has(approval.wallet_pubkey) && (
                        <span
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-info/10 text-info"
                          title="The wallet is frozen: an approval given now is carried out only after it is unfrozen."
                        >
                          Frozen — executes only after unfreeze
                        </span>
                      )}
                      {approval.wallet_pubkey && !(approval.op_check?.status === 'match' && approval.op_check.op.kind === 'policy_update') && policyFrozenWallets.has(approval.wallet_pubkey) && (
                        <span
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-info/10 text-info"
                          title="The wallet's policy freezes it: while it holds, nothing approved here is carried out."
                        >
                          Frozen by its policy — nothing executes while it holds
                        </span>
                      )}
                    </div>
                    {approval.wallet_pubkey && (
 <div className="mt-1.5 flex items-center gap-1.5 text-xs text-faint-foreground">
                        Agent:{' '}
                        {implicitAccountOf(approval.wallet_pubkey) ? (
                          <AgentChip account={implicitAccountOf(approval.wallet_pubkey) as string} className="font-mono" />
                        ) : (
                          <HashChip value={approval.wallet_pubkey} trim={10} />
                        )}
                      </div>
                    )}
                  </div>
 <div className="text-right">
 <p className="text-sm text-muted-foreground tabular-nums">
                      {approval.approved_count} / {approval.required_approvals} approved
                    </p>
 <p className="text-xs text-faint-foreground mt-1">
                      Expires: {formatDate(approval.expires_at)}
                    </p>
                  </div>
                </div>

                {approval.policy_failure && (
 <div className="mt-3 rounded-md border border-warning/30 bg-warning/10 p-3">
 <p className="text-sm font-medium text-foreground">This wallet&apos;s policy is not shown</p>
 <p className="mt-1 text-sm text-muted-foreground">
                      {approval.policy_failure} Whether the address this pays is on the wallet&apos;s address list is not
                      known here: read the address before you approve.
                    </p>
                  </div>
                )}

                {approval.new_address && (
 <div className="mt-3 rounded-md border border-warning/30 bg-warning/10 p-3">
 <p className="text-sm font-medium text-foreground">New address</p>
 <p className="mt-1 text-sm text-muted-foreground">
                      <span className="font-mono break-all text-foreground">{approval.new_address}</span> is not on this
                      wallet&apos;s address list. Approving pays it this once; the list does not change, and the next payment
                      to it asks again.
                    </p>
                  </div>
                )}

                {/* What is shown as "what you sign" is the parse of the very string this
                    browser hashed and matched to `request_hash`. The request is only how the
                    caller asked — for a limit order it has a price and a quantity, while the
                    amounts exist only in the op. */}
 <div className="mt-3">
                  {approval.op_check?.status === 'match' ? (
                    <>
                      <CodeBlock
                        code={JSON.stringify(approval.op_check.op, null, 2)}
                        language="json"
                        filename={`${approval.request_type} — the operation you sign`}
                      />
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-faint-foreground">
                        Signed hash: <HashChip value={approval.request_hash} trim={10} />
                        <span>— checked in this browser: it is the sha256 of the operation above. Your NEP-413 approval signs this exact hash.</span>
                      </div>
                      {approval.policy_text ? (
                        <PolicyUpdateTextView text={approval.policy_text} />
                      ) : (
                        <div className="mt-3">
                          <CodeBlock
                            code={JSON.stringify(approval.request_data, null, 2)}
                            language="json"
                            filename={`${approval.request_type} — as it was requested`}
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    // A refused request shows nothing it carries: only why, and which request it is.
                    <p className="text-sm text-destructive-text">
                      {approval.op_check?.status === 'mismatch'
                        ? 'Do not approve: the hash you would sign is NOT the hash of the operation the server describes. Nothing the request carries is shown.'
                        : 'Do not approve: this request carries no canonical operation to check the hash against, so it cannot be approved from this page. Nothing the request carries is shown.'}
                      {' '}Request <code className="font-mono text-xs break-all">{approval.id}</code>, type{' '}
                      <code className="font-mono text-xs">{approval.request_type}</code>.
                    </p>
                  )}
                </div>

                {/* Action buttons */}
                {!isExpired(approval.expires_at) && (
 <div className="mt-4 flex items-center justify-between">
 <p className="text-xs text-faint-foreground">
                      Created: {formatDate(approval.created_at)}
                    </p>
 <div className="flex items-center space-x-2">
                      <button
                        onClick={() => handleVote(approval.id, 'reject')}
                        disabled={approvingId === approval.id}
 className="px-4 py-2 border border-destructive/40 text-destructive-text text-sm rounded-lg font-semibold hover:bg-destructive/10 disabled:opacity-50 cursor-pointer"
                      >
                        Reject
                      </button>
                      <button
                        onClick={() => handleVote(approval.id, 'approve')}
                        disabled={
                          approvingId === approval.id ||
                          approval.op_check?.status !== 'match' ||
                          (approval.policy_text != null && !policyUpdateVotable(approval.policy_text))
                        }
 className="px-4 py-2 bg-accent text-on-accent text-sm rounded-lg font-semibold hover:bg-accent-hover disabled:opacity-50 cursor-pointer"
                      >
                        {approvingId === approval.id ? 'Processing...' : 'Approve'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
