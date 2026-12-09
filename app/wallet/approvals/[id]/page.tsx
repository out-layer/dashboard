'use client';

import { PageHeader } from '@/components/ui/page-header';
import { useState, useEffect, useCallback, Suspense } from 'react';
import { getCoordinatorApiUrl } from '@/lib/api';
import { useNearWallet } from '@/contexts/NearWalletContext';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { checkOpAgainstHash, voteText, type OpCheck } from '@/lib/approval-hash';
import { AgentChip } from '@/components/ui/agent-chip';
import { implicitAccountOf } from '@/lib/short-account';
import { getWalletKey } from '@/lib/wallet-keys';
import { unlistedDestination, paymentDestination } from '@/lib/approval-address';
import { checkPolicyUpdateText, isPolicyUpdate, policyUpdateVotable, readPolicyOnChain, type PolicyUpdateText } from '@/lib/wallet-policy';
import { PolicyUpdateTextView } from '@/components/wallet/PolicyUpdateText';
import { getVaultNetworkConfig } from '@/lib/vault';

interface ApprovalDetail {
  id: string;
  wallet_id: string;
  request_type: string;
  /** Canonical op the keystore will sign — rendered as-is from the API (null for legacy rows). */
  op: Record<string, unknown> | null;
  /** The exact canonical string `request_hash` is the sha256 of, as the coordinator sent it. */
  op_canonical?: string | null;
  request_data: Record<string, unknown>;
  request_hash: string;
  /** Wallet's on-chain pubkey, bound into the vote message to prevent cross-wallet replay. */
  wallet_pubkey: string;
  required_approvals: number;
  status: string;
  expires_at: string;
  /** `expires_at` in unix seconds, bound into the vote: no vote counts after it. */
  valid_until: number;
  created_at: string;
  approvers: {
    approver_id: string;
    approver_role: string;
    signature: string | null;
    proof_kind?: 'nep413' | 'contract';
    created_at: string;
  }[];
}

export default function ApprovalDetailPage() {
  return (
 <Suspense fallback={<div className="w-full py-8 text-faint-foreground">Loading...</div>}>
      <ApprovalDetailContent />
    </Suspense>
  );
}

function ApprovalDetailContent() {
  const params = useParams();
  const router = useRouter();
  const approvalId = params.id as string;

  const { accountId, network, contractId, viewMethod, signMessage, isConnected } = useNearWallet();
  const coordinatorUrl = getCoordinatorApiUrl(network);

  const [approval, setApproval] = useState<ApprovalDetail | null>(null);
  const [opCheck, setOpCheck] = useState<OpCheck | null>(null);
  const [loading, setLoading] = useState(false);
  const [voting, setVoting] = useState<null | 'approve' | 'reject'>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  /** The address this operation pays, when the wallet's address list does not name it. */
  const [newAddress, setNewAddress] = useState<string | null>(null);
  /** Why the wallet's policy is not used for the note about a new address: it did not verify, or could not be read. */
  const [policyFailure, setPolicyFailure] = useState<string | null>(null);
  /** The operation ran on this page's approval: where to go next is the owner's choice. */
  const [executed, setExecuted] = useState(false);
  /** A policy update's new policy, held to the hash the vote signs; `null` for any other approval. */
  const [policyText, setPolicyText] = useState<PolicyUpdateText | null>(null);

  const loadApproval = useCallback(async () => {
    if (!approvalId) return;
    setLoading(true);
    setError(null);

    try {
      const resp = await fetch(
        `${coordinatorUrl}/wallet/v1/approval/${encodeURIComponent(approvalId)}`
      );
      if (!resp.ok) {
        const errorData = await resp.json().catch(() => ({}));
        throw new Error(errorData.message || `Failed to load approval: ${resp.status}`);
      }
      const data = await resp.json();
      // Hashed here, on load — not on click, where nothing may be awaited before
      // the wallet opens. See lib/approval-hash.
      const check = await checkOpAgainstHash(data.op_canonical, data.request_hash);
      // A new policy's text is shown only under the keystore's statement over the hash the vote signs.
      setPolicyText(
        check.status === 'match' && isPolicyUpdate(data.request_type, check.op)
          ? await checkPolicyUpdateText({
              op: check.op,
              requestData: data.request_data,
              daoId: getVaultNetworkConfig(network).keystoreDaoId,
              contractId,
              viewMethod,
            })
          : null,
      );
      setOpCheck(check);
      setApproval(data);
      // Judged on the operation the hash was tied to, read with the key this browser holds.
      const walletKey = check.status === 'match' && paymentDestination(check.op) ? getWalletKey(data.wallet_pubkey) : null;
      // The policy is the one on chain, read through this page's own RPC and
      // shown only under the keystore's statement; one that does not verify
      // is said to be so, and judges nothing.
      const policy = walletKey
        ? await readPolicyOnChain({
            coordinatorUrl,
            credential: { bearer: walletKey },
            daoId: getVaultNetworkConfig(network).keystoreDaoId,
            contractId,
            walletPubkey: data.wallet_pubkey,
            owner: accountId ?? '',
            viewMethod,
          }).catch((err: Error) => err)
        : null;
      setPolicyFailure(policy instanceof Error ? policy.message : null);
      setNewAddress(check.status === 'match' && !(policy instanceof Error) ? unlistedDestination(policy, check.op) : null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [approvalId, coordinatorUrl, network, contractId, viewMethod, accountId]);

  useEffect(() => {
    loadApproval();
  }, [loadApproval]);

  // The API supplies `request_hash` and the canonical op; this page hashes the op
  // itself and approves only a hash it could tie to the operation on screen. The
  // keystore re-derives and verifies the hash again before it signs anything.
  const handleVote = async (vote: 'approve' | 'reject') => {
    if (!approval) return;
    // Rejecting needs no such proof: it moves nothing.
    if (vote === 'approve' && opCheck?.status !== 'match') {
      setError('The operation shown could not be matched to the hash you would sign. Nothing was signed.');
      return;
    }
    if (vote === 'approve' && policyText != null && !policyUpdateVotable(policyText)) {
      setError('This policy change cannot be held to the chain, or is not for its next version: approve is off. Nothing was signed.');
      return;
    }

    if (!isConnected) {
      setError(`Connect your NEAR wallet to ${vote}.`);
      return;
    }

    setVoting(vote);
    setError(null);

    try {
      // Generate 32-byte random nonce
      const nonceBytes = crypto.getRandomValues(new Uint8Array(32));
      const nonceBase64 = Buffer.from(nonceBytes).toString('base64');

      // "{vote}:{approval_id}:{wallet_pubkey}:{request_hash}:{valid_until}" (all from the API):
      // bound to THIS wallet and to the approval's end, after which the vote counts for nothing.
      const message = voteText(vote, approval);

      // Sign with NEAR wallet (NEP-413)
      const signed = await signMessage({
        message,
        recipient: contractId,
        nonce: nonceBase64,
      });

      if (!signed) {
        throw new Error('Signature cancelled');
      }

      const resp = await fetch(
        `${coordinatorUrl}/wallet/v1/${vote}/${approval.id}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            signature: signed.signature,
            public_key: signed.publicKey,
            account_id: signed.accountId,
            nonce: nonceBase64,
          }),
        }
      );

      if (!resp.ok) {
        const errorData = await resp.json().catch(() => ({}));
        throw new Error(errorData.message || errorData.error || `${vote} failed: ${resp.status}`);
      }

      const result = await resp.json();
      if (vote === 'reject') {
        setSuccess('Rejection vote submitted.');
        setTimeout(() => loadApproval(), 2000);
        return;
      }
      if (result.request_id) {
        // Threshold met. A new address leaves a choice here — add it to the
        // list or not — so the page stays; otherwise on to the audit log.
        if (newAddress) {
          setExecuted(true);
          setSuccess('Approved: the payment is on its way.');
          return;
        }
        router.push('/wallet/audit');
        return;
      } else {
        setSuccess(`Approved (${result.approved}/${result.required}). Waiting for more approvals.`);
      }

      setTimeout(() => loadApproval(), 2000);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setVoting(null);
    }
  };

  const formatDate = (dateStr: string) => new Date(dateStr).toLocaleString();
  const isExpired = approval ? new Date(approval.expires_at) < new Date() : false;
  const backUrl = '/wallet/approvals';

  return (
 <div className="w-full">
 <div className="flex items-center space-x-3 mb-6">
 <Link href={backUrl} className="text-accent-text hover:text-accent-text">
          &larr; Back to Approvals
        </Link>
      </div>

      <PageHeader title="Approval details" />

      {error && (
 <div className="mb-4 bg-destructive/10 border border-destructive/30 rounded-md p-3">
 <p className="text-sm text-destructive-text">{error}</p>
        </div>
      )}

      {success && (
 <div className="mb-4 bg-success/10 border border-success/30 rounded-md p-3">
 <p className="text-sm text-success-text">{success}</p>
        </div>
      )}

      {loading ? (
 <div className="flex items-center justify-center py-12">
 <svg className="animate-spin h-8 w-8 text-accent-text" fill="none" viewBox="0 0 24 24">
 <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
 <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
 <span className="ml-3 text-muted-foreground">Loading...</span>
        </div>
      ) : !approval ? (
 <div className="bg-card border border-border rounded-lg p-6">
 <p className="text-muted-foreground">Approval not found.</p>
        </div>
      ) : (
 <div className="space-y-6">
          {/* Status card */}
 <div className="bg-card border border-border rounded-lg p-6 border border-border">
 <div className="flex items-center justify-between mb-4">
 <div className="flex items-center space-x-3">
 <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
                  approval.status === 'pending' ? 'bg-warning/10 text-warning' :
                  approval.status === 'approved' ? 'bg-success/10 text-success-text' :
                  approval.status === 'expired' ? 'bg-card-muted text-foreground' :
                  'bg-destructive/10 text-destructive-text'
                }`}>
                  {approval.status.toUpperCase()}
                </span>
 <span className="text-sm text-muted-foreground">
                  {approval.request_type === 'wallet_contract' ? 'wallet contract operation' : approval.request_type}
                </span>
              </div>
 <span className="text-sm text-faint-foreground">
                {approval.approvers?.filter((a) => a.approver_role === 'signer').length || 0} / {approval.required_approvals} approved
              </span>
            </div>

 <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
 <p className="text-muted-foreground">Agent</p>
                <p className="text-foreground text-xs">
                  {implicitAccountOf(approval.wallet_pubkey) ? (
                    <AgentChip account={implicitAccountOf(approval.wallet_pubkey) as string} className="font-mono" />
                  ) : (
                    <span className="font-mono break-all">{approval.wallet_pubkey}</span>
                  )}
                </p>
 <p className="mt-1 font-mono text-faint-foreground text-xs break-all" title="The wallet's id at OutLayer">{approval.wallet_id}</p>
              </div>
              <div>
 <p className="text-muted-foreground">Request Hash</p>
 <p className="font-mono text-foreground text-xs break-all">{approval.request_hash}</p>
              </div>
              <div>
 <p className="text-muted-foreground">Created</p>
 <p className="text-foreground">{formatDate(approval.created_at)}</p>
              </div>
              <div>
 <p className="text-muted-foreground">Expires</p>
 <p className={`${isExpired ? 'text-destructive-text' : 'text-foreground'}`}>
                  {formatDate(approval.expires_at)}
                  {isExpired && ' (EXPIRED)'}
                </p>
              </div>
            </div>
          </div>

          {/* Canonical op — what the keystore will actually sign. The signature you
              produce below covers request_hash = sha256(canonical_json(op)). */}
 <div className="bg-card border border-border rounded-lg p-6 border border-border">
 <h2 className="text-lg font-semibold text-foreground mb-3">Operation</h2>
            {opCheck?.status === 'match' ? (
              <>
                {approval.request_type === 'wallet_contract' && (
                  <p className="text-sm text-foreground mb-3">
                    An operation of the wallet contract{' '}
                    <code className="bg-card-muted px-1 rounded break-all">{String(approval.request_data?.wallet_contract ?? '')}</code>{' '}
                    (on-chain custody), which the agent named{' '}
                    <code className="bg-card-muted px-1 rounded break-all">{String(approval.request_data?.id ?? '')}</code>. The
                    funds move from that account, not from the agent&rsquo;s own. Approving sends nothing by itself: the agent asks
                    for the operation again within 24 hours of this request, the enclave checks the votes and signs its half, and
                    the agent signs last.
                  </p>
                )}
                <pre className="bg-card-muted rounded p-4 text-sm text-foreground overflow-x-auto">{JSON.stringify(opCheck.op, null, 2)}</pre>
                {policyText && <PolicyUpdateTextView text={policyText} />}
                {typeof approval.request_data?.amount_out === 'string' && (
                  <p className="text-sm text-foreground mt-2">
                    The amount in the operation above is a ceiling, not what will be spent. The request asks to deliver
                    exactly <code className="bg-card-muted px-1 rounded">{approval.request_data.amount_out}</code> of the
                    destination token for no more than that ceiling; what the quote does not need comes back to the
                    wallet. Your signature covers the ceiling, and the spending limit counts it.
                  </p>
                )}
                <p className="text-xs text-faint-foreground mt-2">
                  Checked in this browser: the request hash is the sha256 of the operation above.
                </p>
              </>
            ) : (
              // A refused request shows nothing it carries: only why, and which request it is.
              <>
                <p className="text-sm text-destructive-text">
                  {opCheck?.status === 'mismatch'
                    ? 'Do not approve: the hash you would sign is NOT the hash of the operation the server describes. Nothing the request carries is shown.'
                    : 'Do not approve: this request carries no canonical operation to check the hash against, so it cannot be approved from this page. Nothing the request carries is shown.'}
                </p>
                <p className="text-xs text-faint-foreground mt-2">
                  Request <code className="bg-card-muted px-1 rounded break-all">{approval.id}</code>, type{' '}
                  <code className="bg-card-muted px-1 rounded break-all">{approval.request_type}</code>
                </p>
              </>
            )}
          </div>

          {policyFailure && (
 <div className="bg-warning/10 border border-warning/30 rounded-md p-4">
 <p className="text-sm font-medium text-foreground">This wallet&apos;s policy is not shown</p>
 <p className="mt-1 text-sm text-muted-foreground">
                {policyFailure} Whether the address this pays is on the wallet&apos;s address list is not known here: read
                the address before you approve.
              </p>
            </div>
          )}

          {newAddress && (
 <div className="bg-warning/10 border border-warning/30 rounded-md p-4">
 <p className="text-sm font-medium text-foreground">New address</p>
 <p className="mt-1 text-sm text-muted-foreground">
                <span className="font-mono break-all text-foreground">{newAddress}</span> is not on this wallet&apos;s
                address list. Approving pays it this once; the list does not change, and the next payment to it asks again.
              </p>
              {executed && implicitAccountOf(approval.wallet_pubkey) && (
 <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <Link
                    href={`/wallet?wallet=${implicitAccountOf(approval.wallet_pubkey)}&add_address=${encodeURIComponent(newAddress)}`}
 className="text-accent-text underline"
                  >
                    Add it to the address list
                  </Link>
 <Link href="/wallet/audit" className="text-muted-foreground hover:text-accent-text">
                    Leave the list as it is
                  </Link>
                </p>
              )}
            </div>
          )}

          {/* Existing approvers */}
          {approval.approvers && approval.approvers.length > 0 && (
 <div className="bg-card border border-border rounded-lg p-6 border border-border">
 <h2 className="text-lg font-semibold text-foreground mb-3">Approvers</h2>
 <div className="space-y-2">
                {approval.approvers.map((a, i) => (
 <div key={i} className={`flex items-center justify-between rounded p-3 ${a.approver_role === 'reject' ? 'bg-destructive/10' : 'bg-success/10'}`}>
                    <div>
 <p className="text-sm font-mono text-foreground">{a.approver_id}</p>
 <p className="text-xs text-muted-foreground">
                        {a.approver_role === 'reject' ? 'Rejected' : 'Approved'}
                        {' · '}
                        {a.proof_kind === 'contract' ? 'by its wallet contract' : 'with a signed key'}
                      </p>
                    </div>
 <p className="text-xs text-faint-foreground">{formatDate(a.created_at)}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Approve / Reject buttons */}
          {approval.status === 'pending' && !isExpired && (
 <div className="flex justify-end space-x-3">
              <button
                onClick={() => router.push(backUrl)}
 className="px-6 py-3 border border-border-strong text-foreground rounded-lg font-medium hover:bg-card-muted"
              >
                Back
              </button>
              <button
                onClick={() => handleVote('reject')}
                disabled={voting !== null || !isConnected}
 className="px-6 py-3 border border-destructive/40 text-destructive-text rounded-lg font-medium hover:bg-destructive/10 disabled:opacity-50"
              >
                {voting === 'reject' ? 'Waiting for your wallet…' : 'Sign and reject'}
              </button>
              <button
                onClick={() => handleVote('approve')}
                disabled={
                  voting !== null ||
                  !isConnected ||
                  opCheck?.status !== 'match' ||
                  (policyText != null && !policyUpdateVotable(policyText))
                }
 className="px-6 py-3 bg-accent text-on-accent rounded-lg font-medium disabled:opacity-50"
              >
                {voting === 'approve' ? 'Waiting for your wallet…' : 'Sign and approve'}
              </button>
            </div>
          )}

          {!isConnected && approval.status === 'pending' && (
 <div className="bg-warning/10 border border-warning/30 rounded-md p-3">
 <p className="text-sm text-warning">
                Connect your NEAR wallet to approve this request.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
