'use client';

import { PageHeader } from '@/components/ui/page-header';
import { useState, useEffect, useCallback, Suspense, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { useNearWallet } from '@/contexts/NearWalletContext';
import { RequireWallet } from '@/components/ui/require-wallet';
import { EmptyState } from '@/components/ui/empty-state';
import { AgentChip } from '@/components/ui/agent-chip';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { InfoHint } from '@/components/ui/info-hint';
import { implicitAccountOf } from '@/lib/short-account';
import { getCoordinatorApiUrl } from '@/lib/api';
import Link from 'next/link';
import { actionCreators } from '@near-js/transactions';
import { saveWalletKey, getAllWalletKeys, getWalletKey, removeWalletKey, maskedWalletKey } from '@/lib/wallet-keys';
import { readChainPolicy, readPolicyOnChain } from '@/lib/wallet-policy';
import { getVaultNetworkConfig } from '@/lib/vault';
import { OwnerWalletsSection } from '@/components/wallet/OwnerWalletsSection';
import { useInbox } from '@/contexts/InboxContext';
import { ownerWallets } from '@/lib/owner-wallets';
import { actionTargets, policyRows, rowEntries, unfreezesAlone, type PolicyAction } from '@/lib/policy-pairs';

interface WalletPolicy {
  wallet_pubkey: string;
  owner: string;
  /** The contract's freeze: the owner's instant brake. */
  frozen: boolean;
  /** The next write needs the approvers' quorum; a freeze is lifted only by a write they approve. */
  locked: boolean;
  updated_at: number;
}

export default function WalletManagePageWrapper() {
  return (
    <Suspense>
      <WalletManagePage />
    </Suspense>
  );
}

function WalletManagePage() {
  const {
    accountId,
    isConnected,
    network,
    contractId,
    viewMethod,
    signAndSendTransaction,
  } = useNearWallet();
  const coordinatorUrl = getCoordinatorApiUrl(network);
  const searchParams = useSearchParams();

  const [showWalletModal, setShowWalletModal] = useState(false);
  const [wallets, setWallets] = useState<WalletPolicy[]>([]);
  /** Why the list of wallets could not be read: shown instead of the list. */
  const [walletsUnread, setWalletsUnread] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // API key wallet (from ?key=wk_... query param)
  const [apiKeyWallet, setApiKeyWallet] = useState<{ wallet_id: string; address: string } | null>(null);

  // Saved API keys from localStorage
  const [savedKeys, setSavedKeys] = useState<Record<string, string>>({});
  const [showKeyInput, setShowKeyInput] = useState<string | null>(null);
  /**
   * The action whose consequences are on screen, waiting for the owner's
   * click, and the entries it acts on: an agent with a wallet contract has two.
   */
  const [confirming, setConfirming] = useState<{ action: PolicyAction; walletPubkey: string; targets: string[] } | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [revealedKeys, setRevealedKeys] = useState<Set<string>>(new Set());
  /** The saved entry whose removal is on screen, waiting for the click. */
  const [forgetting, setForgetting] = useState<string | null>(null);

  // Load saved keys on mount
  useEffect(() => {
    const all = getAllWalletKeys();
    const map: Record<string, string> = {};
    for (const [pk, entry] of Object.entries(all)) {
      map[pk] = entry.apiKey;
    }
    setSavedKeys(map);
  }, []);

  // The wallet's key for this visit: `?key=` as given, or, for `?wallet=<account>`,
  // the key this browser saved for that wallet — so a link can name a wallet
  // without carrying its key.
  const urlKey =
    searchParams.get('key') ||
    (searchParams.get('wallet') ? getWalletKey(`ed25519:${searchParams.get('wallet')}`) : null);

  // The key is kept in this browser only for a wallet whose chain read
  // stands — no policy, or the connected account's — read through this
  // page's own RPC, never on the API's word alone.
  useEffect(() => {
    const apiKey = urlKey;
    if (!apiKey || !apiKeyWallet) return;
    const pk = `ed25519:${apiKeyWallet.address}`;
    let cancelled = false;
    (async () => {
      const onChain = await readChainPolicy({ contractId, walletPubkey: pk, owner: accountId ?? '', viewMethod });
      if (cancelled || (onChain.status !== 'none' && onChain.status !== 'owned')) return;
      saveWalletKey(pk, apiKey);
      setSavedKeys((prev) => ({ ...prev, [pk]: apiKey }));
    })();
    return () => {
      cancelled = true;
    };
  }, [apiKeyWallet, urlKey, contractId, accountId, viewMethod]);

  // Resolve API key from query param → wallet_id
  useEffect(() => {
    const apiKey = urlKey;
    if (!apiKey) return;

    (async () => {
      try {
        const resp = await fetch(`${coordinatorUrl}/wallet/v1/address?chain=near`, {
          headers: { 'Authorization': `Bearer ${apiKey}` },
        });
        if (!resp.ok) {
          setError(`Invalid API key: HTTP ${resp.status}`);
          return;
        }
        const data = await resp.json();
        setApiKeyWallet({ wallet_id: data.wallet_id, address: data.address });
      } catch (err) {
        setError(`Failed to resolve API key: ${(err as Error).message}`);
      }
    })();
  }, [urlKey, coordinatorUrl]);

  // Wallets this browser holds a key for that have no policy on chain: they are
  // in no owner's list, so the keys are the only way to find them. A key is
  // asked about on this network's service first — keys of the other network
  // are kept in the same storage and are not this page's to show.
  const [unprotected, setUnprotected] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const found: string[] = [];
      for (const [pubkey, apiKey] of Object.entries(savedKeys)) {
        const address = pubkey.replace(/^ed25519:/, '');
        try {
          const resp = await fetch(`${coordinatorUrl}/wallet/v1/address?chain=near`, {
            headers: { Authorization: `Bearer ${apiKey}` },
          });
          if (!resp.ok) continue;
          const data = await resp.json();
          if (data.address !== address) continue;
          const policy = await viewMethod({
            contractId,
            method: 'get_wallet_policy',
            args: { wallet_pubkey: pubkey },
          });
          if (policy === null) found.push(address);
        } catch {
          // Unreachable service or chain: say nothing about this wallet rather
          // than call it unprotected.
        }
      }
      if (!cancelled) setUnprotected(found);
    })();
    return () => {
      cancelled = true;
    };
  }, [savedKeys, coordinatorUrl, contractId, viewMethod]);

  // Load wallet policies owned by this account
  const loadWallets = useCallback(async () => {
    if (!accountId) return;
    setLoading(true);
    setError(null);

    try {
      const result = await viewMethod({
        contractId,
        method: 'get_wallet_policies_by_owner',
        args: { owner: accountId },
      });
      if (!Array.isArray(result)) throw new Error('the contract answered in a form this page does not read');
      setWallets(result as WalletPolicy[]);
      setWalletsUnread(null);
    } catch (err) {
      setWallets([]);
      setWalletsUnread(`Your wallets could not be read from the chain (${(err as Error).message}). This is not an empty list: reload the page.`);
    } finally {
      setLoading(false);
    }
  }, [accountId, contractId, viewMethod]);

  useEffect(() => {
    if (isConnected && accountId) {
      loadWallets();
    }
  }, [isConnected, accountId, loadWallets]);

  /**
   * Per agent key (`ed25519:<hex>`): the key its wallet contract's policy is
   * stored under, as the API names it for the owner's session or for a key
   * this browser holds. The list shows the two entries as one agent.
   */
  const { token } = useInbox();
  const [contractPolicyOf, setContractPolicyOf] = useState<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const found: Record<string, string> = {};
      if (token) {
        try {
          const listed = await ownerWallets(coordinatorUrl, token);
          for (const w of listed.wallets) {
            if (w.current && w.account && w.contract_policy_pubkey) found[`ed25519:${w.account}`] = w.contract_policy_pubkey;
          }
        } catch {
          // The session's list is not read: the keys this browser holds still pair what they can.
        }
      }
      await Promise.all(
        Object.entries(savedKeys).map(async ([pubkey, apiKey]) => {
          if (found[pubkey]) return;
          const headers = { Authorization: `Bearer ${apiKey}` };
          try {
            const [addressResp, contractResp] = await Promise.all([
              fetch(`${coordinatorUrl}/wallet/v1/address?chain=near`, { headers }),
              fetch(`${coordinatorUrl}/wallet/v1/contract`, { headers }),
            ]);
            if (!addressResp.ok || !contractResp.ok) return;
            // The key must still be this wallet's: a key saved under another names nothing here.
            if ((await addressResp.json()).address !== pubkey.replace(/^ed25519:/, '')) return;
            const contract = await contractResp.json();
            if (typeof contract?.contract_policy_pubkey === 'string') found[pubkey] = contract.contract_policy_pubkey;
          } catch {
            // Unreachable service: the entries stay apart.
          }
        }),
      );
      if (!cancelled) setContractPolicyOf(found);
    })();
    return () => {
      cancelled = true;
    };
  }, [token, savedKeys, coordinatorUrl]);
  const rows = policyRows(wallets, contractPolicyOf);

  /**
   * Per wallet this browser holds a key for: whether its policy freezes it,
   * read from the ciphertext on chain under the keystore's statement; a string
   * says why it could not be read. No entry: no key here, nothing asked.
   */
  const [policyFreeze, setPolicyFreeze] = useState<Record<string, boolean | string>>({});
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const found: Record<string, boolean | string> = {};
      const agentOf = Object.fromEntries(Object.entries(contractPolicyOf).map(([agent, contract]) => [contract, agent]));
      await Promise.all(
        wallets.map(async (wallet) => {
          // A wallet contract's policy is read with its agent's key.
          const agent = agentOf[wallet.wallet_pubkey];
          const apiKey = savedKeys[agent ?? wallet.wallet_pubkey];
          if (!apiKey) return;
          try {
            const policy = await readPolicyOnChain({
              coordinatorUrl,
              credential: { bearer: apiKey },
              daoId: getVaultNetworkConfig(network).keystoreDaoId,
              contractId,
              walletPubkey: wallet.wallet_pubkey,
              owner: accountId ?? '',
              viewMethod,
              policyOf: agent ? 'wallet_contract' : 'agent',
            });
            found[wallet.wallet_pubkey] = policy?.frozen === true;
          } catch (e) {
            found[wallet.wallet_pubkey] = e instanceof Error ? e.message : String(e);
          }
        }),
      );
      if (!cancelled) setPolicyFreeze(found);
    })();
    return () => {
      cancelled = true;
    };
  }, [wallets, savedKeys, contractPolicyOf, coordinatorUrl, network, contractId, accountId, viewMethod]);

  /** `method` on each of `targets`, one action each, in one transaction. */
  const actionsOn = (method: string, targets: string[]) =>
    targets.map((walletPubkey) => actionCreators.functionCall(method, { wallet_pubkey: walletPubkey }, BigInt('30000000000000'), BigInt('0')));

  /** What a message names: the wallet, or both policies of an agent. */
  const named = (targets: string[]) =>
    targets.length > 1 ? "Both of the agent's policies are" : `Wallet ${targets[0].substring(0, 20)}... is`;

  /** Per action of the dialog: the method sent to each entry, and what is said once it is sent. */
  const ACTIONS: Record<PolicyAction, { method: string; done: (targets: string[]) => string }> = {
    freeze: { method: 'freeze_wallet', done: (targets) => `${named(targets)} frozen` },
    unfreeze: { method: 'unfreeze_wallet', done: (targets) => `${named(targets)} unfrozen` },
    remove: {
      method: 'delete_wallet_policy',
      done: (targets) => (targets.length > 1 ? "Both of the agent's policies are removed" : `The policy of ${targets[0].substring(0, 20)}... is removed`),
    },
  };

  /**
   * From the dialog's button, and nowhere else: the action it described, on
   * every entry of the row, one action each in one transaction (removing a
   * policy is `delete_wallet_policy` per entry). The dialog then closes.
   */
  const runAction = async () => {
    if (!confirming) return;
    const { action, targets } = confirming;
    if (accountId) {
      setError(null);
      setSubmitting(true);
      try {
        await signAndSendTransaction({
          receiverId: contractId,
          actions: actionsOn(ACTIONS[action].method, targets),
        });
        setSuccess(ACTIONS[action].done(targets));
        setTimeout(() => {
          setSuccess(null);
          loadWallets();
        }, 2000);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setSubmitting(false);
      }
    }
    setConfirming(null);
  };

  /** Get the API key for a wallet — from saved keys or URL param */
  const getWalletApiKey = (walletPubkey: string): string | null => {
    return savedKeys[walletPubkey] || urlKey || null;
  };

  /** Remove one entry this browser saved, and nothing else: no network, no chain. */
  const forgetSaved = (walletPubkey: string) => {
    removeWalletKey(walletPubkey);
    setSavedKeys((prev) => {
      const n = { ...prev };
      delete n[walletPubkey];
      return n;
    });
    setForgetting(null);
  };

  const savedInThisBrowser = (
    <SavedInThisBrowser
      savedKeys={savedKeys}
      forgetting={forgetting}
      onAsk={setForgetting}
      onForget={forgetSaved}
      onClose={() => setForgetting(null)}
    />
  );

  const formatTimestamp = (nanos: number) => {
    return new Date(nanos / 1_000_000).toLocaleString();
  };

  if (!isConnected) {
    return (
 <div className="w-full">
        <PageHeader title="Wallets" />
        <RequireWallet subject="your wallet policies" />
        {savedInThisBrowser}
      </div>
    );
  }

  return (
 <div className="w-full">
      <PageHeader
        title="Wallets"
        description="Policy-guarded agent wallets you control: freeze, unfreeze and edit policies."
        action={
          <Link
            href="/wallet/new"
            className="inline-block rounded-md bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:bg-accent-hover"
          >
            New agent
          </Link>
        }
      />

      {accountId && <OwnerWalletsSection coordinatorUrl={coordinatorUrl} account={accountId} />}

      {error && (
 <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 p-3">
 <p className="text-sm text-destructive-text">{error}</p>
        </div>
      )}

      {success && (
 <div className="mb-4 rounded-md border border-success/30 bg-success/10 p-3">
 <p className="text-sm text-success-text">{success}</p>
        </div>
      )}

      {/* Wallets with a key in this browser and no policy on chain */}
      {unprotected.map((address) => (
 <div key={address} className="mb-4 bg-card rounded-lg border-2 border-dashed border-accent">
 <div className="px-4 py-4 sm:px-6">
 <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
 <div className="flex items-center space-x-2">
 <span className="text-sm font-medium">Agent wallet</span>
 <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-warning/10 text-warning">
 <svg viewBox="0 0 16 16" fill="currentColor" className="h-3 w-3"><path d="M8 1.5 15 14H1zM7.25 6v4h1.5V6zm0 5v1.5h1.5V11z" /></svg>
                    Unprotected: no policy
                  </span>
                </div>
 <p className="text-xs text-faint-foreground mt-1">
                  <AgentChip account={address} className="font-mono" />
                </p>
 <p className="text-xs text-muted-foreground mt-1">
                  Its API key moves whatever the wallet holds, without limits, until a policy is stored.
                </p>
              </div>
 <div className="flex items-center gap-3">
                {/* A wallet with no policy is in no owner's list, so the
                    subscription has to be reachable from here. The
                    subscription page asks for the agent's PAYMENT key: a
                    subscription belongs to one, and a `wk_` does not name it. */}
                <Link href="/subscription" className="text-sm text-accent-text hover:underline">
                  subscription
                </Link>
                <Link
                  href={`/wallet?wallet=${encodeURIComponent(address)}`}
 className="px-3 py-1.5 text-sm bg-accent text-on-accent rounded hover:bg-accent-hover"
                >
                  Finish setup
                </Link>
 </div>
            </div>
          </div>
        </div>
      ))}

      {loading ? (
 <div className="flex items-center justify-center py-12">
 <svg className="animate-spin h-8 w-8 text-accent-text" fill="none" viewBox="0 0 24 24">
 <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
 <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
 <span className="ml-3 text-muted-foreground">Loading wallets...</span>
        </div>
      ) : walletsUnread ? (
        <div className="max-w-3xl rounded-md border border-destructive/30 bg-destructive/10 p-3">
          <p className="text-sm text-destructive-text">{walletsUnread}</p>
        </div>
      ) : wallets.length === 0 && !apiKeyWallet ? (
        <EmptyState
          title="No wallet policies yet"
          description="Create an agent here, or let one register itself with your account as controller."
          action={
            <div className="flex items-center gap-4">
              <Link
                href="/wallet/new"
                className="inline-block rounded-md bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:bg-accent-hover"
              >
                New agent
              </Link>
              <Link href="/docs/agent-custody" className="text-sm font-semibold text-accent-text hover:underline">
                How agent custody works →
              </Link>
            </div>
          }
        />
      ) : (
 <div className="max-w-3xl space-y-4">
          {rows.map((row) => {
            const wallet = row.entry;
            // The agent's key: the one its page opens with, for a wallet contract's entry too.
            const agentPubkey = row.contractOf ?? wallet.wallet_pubkey;
            const walletKey = getWalletApiKey(agentPubkey);
            const entries = rowEntries(row);
            const reads = entries.map((e) => policyFreeze[e.wallet_pubkey]);
            const byPolicy: boolean | string | undefined = reads.some((r) => r === true)
              ? true
              : reads.find((r): r is string => typeof r === 'string') ?? (reads.every((r) => r === false) ? false : undefined);
            const frozen = entries.some((e) => e.frozen);
            const locked = entries.some((e) => e.locked);
            const stopped = frozen || byPolicy === true;
            const ask = (action: PolicyAction) =>
              setConfirming({ action, walletPubkey: agentPubkey, targets: actionTargets(row, action) });
            return (
            <div
              key={wallet.wallet_pubkey}
 className={`rounded-lg border ${
                stopped ? 'border-info/40 bg-info/5' : 'border-border bg-card'
              }`}
            >
 <div className="px-4 py-4 sm:px-6">
 <div className="flex items-center justify-between">
                  <div>
 <div className="flex items-center space-x-2">
 <span className="inline-flex items-center px-2 py-0.5 rounded border border-border-strong text-xs font-semibold text-muted-foreground">
                        {wallet.wallet_pubkey.startsWith('ed25519:') ? 'NEAR' : wallet.wallet_pubkey.split(':')[0]}
                      </span>
                      {frozen && (
 <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-info/10 text-info">
                          FROZEN
                        </span>
                      )}
                      {byPolicy === true && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-info/10 text-info">
                          FROZEN BY ITS POLICY
                        </span>
                      )}
                      {!stopped && byPolicy === false && (
 <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-success/10 text-success-text">
                          Active
                        </span>
                      )}
                    </div>
                    {row.contractOf ? (
                      <p className="mt-1 text-xs text-muted-foreground" title={wallet.wallet_pubkey}>
                        Wallet contract policy of{' '}
                        <AgentChip account={implicitAccountOf(row.contractOf) ?? row.contractOf} className="font-mono" />
                      </p>
                    ) : implicitAccountOf(wallet.wallet_pubkey) ? (
                      <p className="mt-1 text-xs text-muted-foreground" title={wallet.wallet_pubkey}>
                        <AgentChip account={implicitAccountOf(wallet.wallet_pubkey) as string} className="font-mono" />
                      </p>
                    ) : (
 <p className="mt-1 text-xs text-muted-foreground font-mono break-all">
                        {wallet.wallet_pubkey.split(':').slice(1).join(':') || wallet.wallet_pubkey}
                      </p>
                    )}
 {row.contract && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Two policies: the working account&apos;s and its wallet contract&apos;s. Freeze, unfreeze and removal
                        act on both.
                      </p>
                    )}
 <p className="text-xs text-faint-foreground mt-1">
                      Updated: {formatTimestamp(Math.max(...entries.map((e) => e.updated_at)))}
                    </p>
                  </div>
 <div className="flex items-center space-x-2">
                    {walletKey ? (
                      <Link
                        href={`/wallet?wallet=${encodeURIComponent(agentPubkey.replace(/^ed25519:/, ''))}`}
 className="px-3 py-1.5 text-sm border border-accent text-accent-text rounded hover:bg-accent/10"
                      >
                        Edit Policy
                      </Link>
                    ) : (
 <span className="px-3 py-1.5 text-sm border border-border-strong text-faint-foreground rounded cursor-not-allowed" title="Save an API key first to edit policy">
                        Edit Policy
                      </span>
                    )}
                    {frozen ? (
                      <IconAction
                        title={
                          !unfreezesAlone(row)
                            ? 'Locked: lift the freeze with a policy change the approvers approve (Edit Policy)'
                            : 'Unfreeze: let the agent act again'
                        }
                        onClick={() => ask('unfreeze')}
                        disabled={submitting || !unfreezesAlone(row)}
                      >
                        <UnlockIcon />
                      </IconAction>
                    ) : null}
                    {frozen ? (
                      <IconAction
                        title="Freeze again: a policy change signed or approved before now can no longer be stored"
                        onClick={() => ask('freeze')}
                        disabled={submitting}
                      >
                        <LockIcon />
                      </IconAction>
                    ) : (
                      <IconAction
                        title={row.contract ? 'Freeze both policies: the agent starts nothing new' : 'Freeze: the agent starts nothing new'}
                        onClick={() => ask('freeze')}
                        disabled={submitting}
                      >
                        <LockIcon />
                      </IconAction>
                    )}
                    <IconAction
                      title={row.contract ? 'Remove both policies' : 'Remove the policy'}
                      onClick={() => ask('remove')}
                      disabled={submitting}
                      destructive
                    >
                      <TrashIcon />
                    </IconAction>
                  </div>
                </div>

                {frozen && !unfreezesAlone(row) && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    The policy is locked, so your account does not lift this freeze alone: on Edit Policy, file a change
                    that lifts it. The approvers vote on it, and the lock stays.
                  </p>
                )}
                {byPolicy === true && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Its policy freezes it: Unfreeze here does not lift that. A policy change does
                    {locked ? ', and it waits for the approvers’ quorum' : ''}.
                  </p>
                )}
                {typeof byPolicy === 'string' && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Whether its policy freezes it is not known here: {byPolicy}
                  </p>
                )}
                {stopped && (
 <p className="mt-2 text-xs text-muted-foreground">
                    Frozen: the agent can start nothing new. Orders it already placed stay open and keep filling &mdash;
                    a freeze does not cancel them. Cancelling is never frozen and the agent&apos;s API key still works for
                    it: have the agent (or do it yourself with that key) call <code className="bg-card-muted px-1 rounded">POST /wallet/v1/limit-orders/cancel-all</code>.
                  </p>
                )}

                {/* API Key (local browser storage) */}
 <div className="mt-3 pt-3 border-t border-border flex flex-wrap items-center gap-2">
 <span className="text-xs font-semibold text-muted-foreground">API Key</span>
                  <InfoHint
                    text={
                      <>
                        Kept in this browser only, to open Edit Policy. A wallet&apos;s keys are added and rotated there, under
                        Authorized keys &mdash; with one of its keys in hand.
                      </>
                    }
                  />

                  {/* Local saved key */}
                  {savedKeys[wallet.wallet_pubkey] ? (
 <div className="flex items-center gap-2">
 <span className="text-xs text-muted-foreground">Local:</span>
 <code className="text-xs font-mono bg-card-muted px-2 py-0.5 rounded select-all">
                        {revealedKeys.has(wallet.wallet_pubkey)
                          ? savedKeys[wallet.wallet_pubkey]
                          : savedKeys[wallet.wallet_pubkey].substring(0, 6) + '...' + savedKeys[wallet.wallet_pubkey].slice(-4)}
                      </code>
                      <button
                        onClick={() => setRevealedKeys((prev) => {
                          const next = new Set(prev);
                          next.has(wallet.wallet_pubkey) ? next.delete(wallet.wallet_pubkey) : next.add(wallet.wallet_pubkey);
                          return next;
                        })}
 className="text-xs text-faint-foreground hover:text-foreground cursor-pointer"
                      >
                        {revealedKeys.has(wallet.wallet_pubkey) ? 'hide' : 'show'}
                      </button>
                      <button
                        onClick={() => { navigator.clipboard.writeText(savedKeys[wallet.wallet_pubkey]); setSuccess('API key copied'); setTimeout(() => setSuccess(null), 2000); }}
 className="text-xs text-accent-text hover:underline"
                      >
                        copy
                      </button>
                      <button
                        onClick={() => { removeWalletKey(wallet.wallet_pubkey); setSavedKeys((prev) => { const n = { ...prev }; delete n[wallet.wallet_pubkey]; return n; }); }}
 className="text-xs text-destructive-text hover:opacity-80 cursor-pointer"
                      >
                        remove
                      </button>
                      {/* The way in to a subscription for this agent. It
                          belongs to one of the agent's PAYMENT keys, which the
                          page asks for — the saved `wk_` does not name one. */}
                      <Link
                        href="/subscription"
 className="text-xs text-accent-text hover:underline"
                      >
                        subscription
                      </Link>
                    </div>
                  ) : showKeyInput === wallet.wallet_pubkey ? (
 <div className="flex flex-1 items-center gap-2">
                      <input
                        type="text"
                        value={keyInput}
                        onChange={(e) => setKeyInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && keyInput.trim()) {
                            saveWalletKey(wallet.wallet_pubkey, keyInput.trim());
                            setSavedKeys((prev) => ({ ...prev, [wallet.wallet_pubkey]: keyInput.trim() }));
                            setKeyInput('');
                            setShowKeyInput(null);
                          }
                        }}
                        placeholder="wk_..."
 className="flex-1 px-2 py-1 border border-border-strong bg-background rounded text-xs font-mono outline-none focus:border-accent"
                        autoFocus
                      />
                      <button
                        onClick={() => {
                          if (keyInput.trim()) {
                            saveWalletKey(wallet.wallet_pubkey, keyInput.trim());
                            setSavedKeys((prev) => ({ ...prev, [wallet.wallet_pubkey]: keyInput.trim() }));
                            setKeyInput('');
                            setShowKeyInput(null);
                          }
                        }}
 className="text-xs text-accent-text hover:underline"
                      >
                        save
                      </button>
 <button onClick={() => { setShowKeyInput(null); setKeyInput(''); }} className="text-xs text-faint-foreground hover:text-foreground cursor-pointer">
                        cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => { setShowKeyInput(wallet.wallet_pubkey); setKeyInput(''); }}
 className="text-xs text-accent-text hover:underline"
                    >
                      + Save to browser
                    </button>
                  )}
                </div>
              </div>
            </div>
            );
          })}
        </div>
      )}

      {savedInThisBrowser}

      {confirming && (
        <ConfirmDialog
          title={
            confirming.action === 'freeze'
              ? 'Freeze this wallet?'
              : confirming.action === 'unfreeze'
                ? 'Unfreeze this wallet?'
                : 'Remove this wallet\'s policy?'
          }
          action={
            confirming.targets.length > 1
              ? confirming.action === 'freeze'
                ? 'Sign: freeze both policies'
                : confirming.action === 'unfreeze'
                  ? 'Sign: unfreeze both policies'
                  : 'Sign: remove both policies'
              : confirming.action === 'freeze'
                ? 'Sign: freeze the wallet'
                : confirming.action === 'unfreeze'
                  ? 'Sign: unfreeze the wallet'
                  : 'Sign: remove the policy'
          }
          destructive={confirming.action !== 'unfreeze'}
          busy={submitting}
          onConfirm={() => void runAction()}
          onClose={() => setConfirming(null)}
        >
          <p className="break-all font-mono text-xs">{confirming.walletPubkey}</p>
          {confirming.targets.length > 1 && (
            <p>
              The agent has two policies, the working account&apos;s and its wallet contract&apos;s: this acts on both, one
              action each in one transaction.
            </p>
          )}
          {confirming.action === 'freeze' && (
            <ul className="list-disc space-y-1 pl-5">
              <li>The agent can start nothing new with this wallet: no transfer, swap, withdrawal or call.</li>
              <li>Orders it already placed stay open and keep filling: a freeze cancels nothing.</li>
              <li>Cancelling is never frozen: the agent&apos;s API key still cancels its orders.</li>
              <li>
                {wallets.some((w) => confirming.targets.includes(w.wallet_pubkey) && w.locked)
                  ? 'Its policy is locked: a policy change the approvers approve lifts the freeze, not Unfreeze here.'
                  : 'Unfreeze lets it act again, within its policy.'}
              </li>
              <li>
                A policy change signed or approved before the freeze can no longer be stored, a change that lifts a freeze
                included: freeze again to void one released since.
              </li>
            </ul>
          )}
          {confirming.action === 'unfreeze' && (
            <ul className="list-disc space-y-1 pl-5">
              <li>The agent can act with this wallet again, within its policy as it is.</li>
              <li>
                A freeze set in the policy itself stays: this lifts the freeze of your account only. The wallet&apos;s
                page shows whether its policy freezes it.
              </li>
            </ul>
          )}
          {confirming.action === 'remove' && (
            <ul className="list-disc space-y-1 pl-5">
              <li>The wallet keeps working, with no policy: no limits, no allowlists, no approvals.</li>
              {confirming.targets.length > 1 && (
                <li>The wallet contract too: OutLayer then co-signs every operation the agent asks but a call to the intents contract.</li>
              )}
              <li>
                The API keys this policy authorized stop working, and the key the wallet was registered with works again
                &mdash; whoever holds that key controls the wallet with no limits.
              </li>
              <li>A freeze, if any, is lifted.</li>
              <li>Approvals waiting on this wallet are no longer listed in your inbox.</li>
              <li>
                The policy&apos;s storage deposit is refunded to you, or to its payer if one was named; the small version
                record paid with the first policy stays.
              </li>
              <li>Limiting the wallet again takes a new policy, set with its API key.</li>
            </ul>
          )}
          <p>One transaction, signed by your wallet, with nothing attached{confirming.targets.length > 1 ? `: ${confirming.targets.length} actions, both applied or neither` : ''}.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

/**
 * Every entry this browser saved, as saved: the wallet it was saved under and
 * the key masked. Nothing here asks the API or the chain; the user picks the
 * entry to remove.
 */
function SavedInThisBrowser({
  savedKeys,
  forgetting,
  onAsk,
  onForget,
  onClose,
}: {
  savedKeys: Record<string, string>;
  forgetting: string | null;
  onAsk: (walletPubkey: string) => void;
  onForget: (walletPubkey: string) => void;
  onClose: () => void;
}) {
  const entries = Object.entries(savedKeys);
  if (entries.length === 0) return null;
  return (
    <section className="mt-8 max-w-3xl">
      <h2 className="text-sm font-semibold text-foreground">Keys saved in this browser</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Each entry is a wallet API key this browser keeps under a wallet address, listed as saved, whatever the API or
        the chain says now. Removing an entry takes the key out of this browser only: the key keeps working wherever
        else it is held.
      </p>
      <ul className="mt-3 divide-y divide-border rounded-lg border border-border bg-card">
        {entries.map(([walletPubkey, apiKey]) => (
          <li key={walletPubkey} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="break-all font-mono text-xs text-foreground">{walletPubkey.replace(/^ed25519:/, '')}</p>
              <p className="mt-0.5 font-mono text-xs text-muted-foreground">{maskedWalletKey(apiKey)}</p>
            </div>
            <button
              type="button"
              onClick={() => onAsk(walletPubkey)}
              className="text-xs text-destructive-text hover:opacity-80 cursor-pointer"
            >
              Remove from this browser
            </button>
          </li>
        ))}
      </ul>
      {forgetting && savedKeys[forgetting] && (
        <ConfirmDialog
          title="Remove this key from this browser?"
          action="Remove from this browser"
          destructive
          onConfirm={() => onForget(forgetting)}
          onClose={onClose}
        >
          <p className="break-all font-mono text-xs">{forgetting.replace(/^ed25519:/, '')}</p>
          <p className="font-mono text-xs">{maskedWalletKey(savedKeys[forgetting])}</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>This browser no longer holds the key, and no page here opens the wallet with it.</li>
            <li>The key itself is not revoked: it keeps working wherever else it is held.</li>
            <li>Nothing is sent to the API or the chain. Keep a copy of the key if this browser holds the only one.</li>
          </ul>
        </ConfirmDialog>
      )}
    </section>
  );
}

/** A small button that is an icon, named by its title on hover and for a screen reader. */
function IconAction({
  title,
  onClick,
  disabled,
  destructive = false,
  children,
}: {
  title: string;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-8 w-8 items-center justify-center rounded border border-border-strong text-muted-foreground transition-colors hover:bg-muted disabled:opacity-50 ${
        destructive ? 'hover:text-destructive-text' : 'hover:text-foreground'
      }`}
    >
      {children}
    </button>
  );
}

const LockIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

const UnlockIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 7.5-2" />
  </svg>
);

const TrashIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
  </svg>
);
