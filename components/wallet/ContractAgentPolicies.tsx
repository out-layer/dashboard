'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useNearWallet } from '@/contexts/NearWalletContext';
import { getCoordinatorApiUrl } from '@/lib/api';
import { getWalletKey, removeWalletKey, saveWalletKey } from '@/lib/wallet-keys';
import { untilShown, type Landing } from '@/lib/payment-key-landing';
import { getVaultNetworkConfig } from '@/lib/vault';
import { useApiKeyHash } from '@/hooks/useApiKeyHash';
import { usePolicyForm } from '@/hooks/usePolicyForm';
import {
  DEFAULT_APPROVAL_SETTINGS,
  DEFAULT_POLICY,
  POLICY_NAMES,
  PolicyLockDisagreement,
  addressProblem,
  approvalSettingsOf,
  approvalSettingsProblem,
  buildApproval,
  capitalized,
  depositNear,
  notAllStoredReason,
  parsePolicyResponse,
  policyChanged,
  policyFormProblem,
  prepareApprovedPolicy,
  preparePolicyWrite,
  preparedWriteIsFresh,
  protectedAgentPolicy,
  protectedContractPolicy,
  protectedDailyWords,
  readChainPolicy,
  readVerifiedPolicy,
  sameApprovers,
  storePreparedPolicies,
  storedPolicyDocument,
  summarizePolicy,
  withAddresses,
  type ApprovalSettings,
  type ChainPolicy,
  type PolicyForm,
  type PolicyOf,
  type PreparePolicyResult,
  type PreparedPolicyWrite,
  type WalletCredential,
} from '@/lib/wallet-policy';
import { fundLink } from '@/lib/fund-link';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { AgentChip } from '@/components/ui/agent-chip';
import { CopyText } from '@/components/ui/copy-text';
import { InfoHint } from '@/components/ui/info-hint';
import { AgentMoney } from '@/components/wallet/AgentMoney';
import { WalletPolicyForm } from '@/components/wallet/WalletPolicyForm';
import { PolicyJsonEditor } from '@/components/wallet/PolicyJsonEditor';
import { ApprovalSection, AskUnlisted } from '@/components/wallet/ApprovalSection';
import {
  AddRequestNotice,
  CheckVotesButton,
  InertCapabilities,
  PendingChange,
  PolicyLoading,
  PolicySummaryList,
  SponsorNote,
  StartPicker,
  TransactionFold,
  type AddRequest,
  type StartKind,
} from '@/components/wallet/PolicyPageParts';
import type { PolicyToken } from '@/components/wallet/TokenLimitsSection';

/** The contract's policy first: it holds the agent's money. */
const ORDER: readonly PolicyOf[] = ['wallet_contract', 'agent'];

/** A policy's name opening a sentence. */
const named = (policyOf: PolicyOf): string => capitalized(POLICY_NAMES[policyOf]);

/** Where each policy's operations are signed from, as a label. */
const FROM: Record<PolicyOf, string> = {
  wallet_contract: 'From the wallet contract',
  agent: 'From the working account',
};

const HEADER = {
  title: 'Agent policies',
  description:
    'What OutLayer signs for your agent, from its wallet contract and from its working account. You own both policies; the enclave that holds the keys enforces them.',
};

/** The document a policy text stores, as `readVerifiedPolicy` reads it back: members held as `null` left out. */
function storedDocumentOf(text: string): Record<string, unknown> {
  return Object.fromEntries(Object.entries(storedPolicyDocument(JSON.parse(text))).filter(([, value]) => value !== null));
}

/** The sentence a button and a heading use for the policies a transaction stores. */
function storedWords(policies: PolicyOf[]): string {
  if (policies.length === 2) return "the wallet contract's policy and the working account's";
  return policies.map((p) => POLICY_NAMES[p]).join('');
}

type PerPolicy<T> = Record<PolicyOf, T>;
type Prepared = { jsonText: string; caller: string; unfreeze: boolean; write: PreparedPolicyWrite };
type Pending = Extract<PreparePolicyResult, { pending: true }>;

export interface ContractAgentWallet {
  walletId: string;
  /** The agent's working account: the wallet's own NEAR account, which OutLayer signs for alone. */
  address: string;
  /** The wallet contract: where the agent's money is. */
  contract: string;
  /** The key the contract's policy is stored under, `ed25519:<hex>`, as the API named it. */
  contractPolicyPubkey: string;
  vaultId: string | null;
  exitOwner: { account_id: string; generation: number } | null;
}

/**
 * The policy page of an agent with a wallet contract: the contract's policy —
 * what OutLayer co-signs from the contract — and the working account's — what
 * OutLayer signs for alone — edited on one page and stored in one transaction
 * of two `store_wallet_policy` actions. The approvers, the lock and the
 * policy's freeze are one section, written into both.
 */
export function ContractAgentPolicies({
  apiKey,
  credential,
  wallet,
  tokens,
  sponsorNote,
}: {
  /** The wallet's key this browser holds; `null` for a wallet opened with the owner's session. */
  apiKey: string | null;
  credential: WalletCredential;
  wallet: ContractAgentWallet;
  tokens: PolicyToken[] | null;
  sponsorNote: { ok: boolean; text: string } | null;
}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { accountId, isConnected, network, contractId, viewMethod, signAndSendTransaction } = useNearWallet();
  const coordinatorUrl = getCoordinatorApiUrl(network);
  const owner = accountId ?? '';
  /** The account connected now: reads made for another one are dropped. */
  const accountNow = useRef(owner);
  useEffect(() => {
    accountNow.current = owner;
  }, [owner]);

  const pubkey: PerPolicy<string> = useMemo(
    () => ({ wallet_contract: wallet.contractPolicyPubkey, agent: `ed25519:${wallet.address}` }),
    [wallet.contractPolicyPubkey, wallet.address],
  );
  const requestedAddresses = useMemo(
    () => searchParams.getAll('add_address').flatMap((v) => v.split(',')).map((a) => a.trim()).filter(Boolean),
    [searchParams],
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Why nothing is shown and nothing stored: a chain read failed, a policy is another account's, or the API and the chain disagree on a lock. */
  const [chainBlock, setChainBlock] = useState<{ reason: string; storedBy: string | null } | null>(null);
  /** Why a policy on chain is not shown: its plaintext could not be read, or did not verify. */
  const [policyUnread, setPolicyUnread] = useState<string | null>(null);
  /** What this page's own read of the chain found for each policy: a write is prepared against it. */
  const [chains, setChains] = useState<PerPolicy<ChainPolicy | null>>({ wallet_contract: null, agent: null });
  /** Each policy on chain as it was read and verified: what the form has no field for is kept from it. */
  const [storedPolicies, setStoredPolicies] = useState<PerPolicy<Record<string, unknown> | null>>({ wallet_contract: null, agent: null });
  const [inert, setInert] = useState<PerPolicy<string[]>>({ wallet_contract: [], agent: [] });
  /** Both policies are on chain as of this visit's own transaction. */
  const [stored, setStored] = useState(false);
  /** How a policy that is not on chain yet starts. */
  const [start, setStart] = useState<StartKind>('protected');
  const [addRequest, setAddRequest] = useState<AddRequest | null>(null);
  /** The two policies on chain have different approvers, threshold or lock: a save writes the ones shown into both. */
  const [approversDiffer, setApproversDiffer] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);

  const [approvalSettings, setApprovalSettings] = useState<ApprovalSettings>(DEFAULT_APPROVAL_SETTINGS);
  /** The policies' own `frozen`, written into both: while on, the agent starts no operation. */
  const [policyFrozen, setPolicyFrozen] = useState(false);
  /** The owner asks this change to lift the contract's freeze of a locked, frozen policy too. */
  const [liftFreeze, setLiftFreeze] = useState(false);

  /** Per policy: a write ready for the owner's transaction, and the text it was made from. */
  const [prepared, setPrepared] = useState<Partial<PerPolicy<Prepared>>>({});
  /** Per policy: a change its locked policy's approvers have to release. */
  const [pending, setPending] = useState<Partial<PerPolicy<Pending>>>({});
  /** Per policy: the approvers' released write, read and priced. */
  const [approved, setApproved] = useState<Partial<PerPolicy<PreparedPolicyWrite>>>({});
  const [preparing, setPreparing] = useState(false);
  const [pickingUp, setPickingUp] = useState<PolicyOf | null>(null);
  const [submitting, setSubmitting] = useState(false);
  /** Why the last prepare failed, and the texts it was for: an edit makes it worth repeating. */
  const [prepareFailure, setPrepareFailure] = useState<{ texts: string; message: string } | null>(null);
  const prepareRun = useRef(0);

  const apiKeyHash = useApiKeyHash(apiKey);
  const knownKeyHashes = useMemo(
    () => (apiKeyHash ? new Map([[apiKeyHash, 'the key this browser holds']]) : new Map<string, string>()),
    [apiKeyHash],
  );
  /** A key the owner asked this browser to use from now on: kept once the policy naming it is on chain. */
  const [nextBrowserKey, setNextBrowserKey] = useState<string | null>(null);
  /** The policy being written leaves this browser's key out. */
  const [dropBrowserKey, setDropBrowserKey] = useState(false);
  /** A key a sent write adds, kept on screen while the chain does not show the write yet. */
  const [unconfirmedKey, setUnconfirmedKey] = useState<string | null>(null);

  const withApproval = useCallback(
    (built: Record<string, unknown>, policyOf: PolicyOf) => {
      const base = policyFrozen ? { ...built, frozen: true } : built;
      if (!approvalSettings.require) return base;
      return { ...base, approval: buildApproval(approvalSettings, owner, storedPolicies[policyOf]?.approval) };
    },
    [policyFrozen, approvalSettings, owner, storedPolicies],
  );

  const agentForm = usePolicyForm({
    apiKeyHash: dropBrowserKey ? undefined : apiKeyHash,
    storedPolicy: storedPolicies.agent,
    augmentPolicy: useCallback((built: Record<string, unknown>) => withApproval(built, 'agent'), [withApproval]),
  });
  // The API keys are the agent's: the coordinator applies them from the
  // working account's policy alone, so the contract's policy names none.
  const contractForm = usePolicyForm({
    storedPolicy: storedPolicies.wallet_contract,
    augmentPolicy: useCallback(
      (built: Record<string, unknown>) => {
        const unkeyed: Record<string, unknown> = { ...built };
        delete unkeyed.authorized_key_hashes;
        return withApproval(unkeyed, 'wallet_contract');
      },
      [withApproval],
    ),
  });
  const forms = { wallet_contract: contractForm, agent: agentForm };

  /** The form a policy that is not on chain starts from. */
  const startingForm = useCallback(
    (policyOf: PolicyOf, kind: StartKind): PolicyForm => {
      if (kind === 'custom') return DEFAULT_POLICY;
      // The catalog is 1Click's, which lists mainnet assets: on testnet the
      // protected start opens NEAR alone.
      const usdc = network === 'mainnet' ? (tokens ?? []).find((t) => t.symbol === 'USDC' && t.chain.split(', ').includes('near')) ?? null : null;
      return policyOf === 'wallet_contract'
        ? protectedContractPolicy({ ownerAccount: owner, workingAccount: wallet.address, usdc })
        : protectedAgentPolicy({ ownerAccount: owner, walletAccount: wallet.address, usdc, walletContract: wallet.contract });
    },
    [owner, network, tokens, wallet.address, wallet.contract],
  );

  /** The addresses the agent's link asked for go on the working account's list. */
  const applyRequested = useCallback(
    (form: PolicyForm): PolicyForm => {
      if (requestedAddresses.length === 0) return form;
      const valid = requestedAddresses.filter((a) => !addressProblem(a));
      const result = withAddresses(form, valid);
      setAddRequest({
        added: result.added,
        present: valid.filter((a) => !result.added.includes(a)),
        invalid: requestedAddresses.filter((a) => addressProblem(a)),
        mode: result.mode,
      });
      if (result.added.length > 0) setAgentOpen(true);
      return result.form;
    },
    [requestedAddresses],
  );

  // One read of what the page stands on: each policy on chain, through this
  // page's own RPC, and its plaintext under the keystore's statement.
  useEffect(() => {
    if (!apiKeyHash && apiKey) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      prepareRun.current++;
      setError(null);
      setChainBlock(null);
      setPolicyUnread(null);
      setChains({ wallet_contract: null, agent: null });
      setStoredPolicies({ wallet_contract: null, agent: null });
      setPrepared({});
      setPending({});
      setApproved({});
      setStored(false);
      setLiftFreeze(false);
      setPolicyFrozen(false);
      setUnconfirmedKey(null);
      try {
        const read = await Promise.all(
          ORDER.map((policyOf) => readChainPolicy({ contractId, walletPubkey: pubkey[policyOf], owner, viewMethod, policyOf })),
        );
        if (cancelled) return;
        const onChain: PerPolicy<ChainPolicy> = { wallet_contract: read[0], agent: read[1] };
        setChains(onChain);
        const blocked = read.find((c): c is Extract<ChainPolicy, { status: 'blocked' }> => c.status === 'blocked');
        if (blocked) {
          setChainBlock({ reason: blocked.reason, storedBy: blocked.storedBy });
          return;
        }
        const policies: PerPolicy<Record<string, unknown> | null> = { wallet_contract: null, agent: null };
        for (const policyOf of ORDER) {
          const chain = onChain[policyOf];
          if (chain.status !== 'owned') continue;
          const policy = await readVerifiedPolicy({
            coordinatorUrl,
            credential,
            daoId: getVaultNetworkConfig(network).keystoreDaoId,
            walletPubkey: pubkey[policyOf],
            encryptedData: chain.encryptedData,
            viewMethod,
            policyOf,
          }).catch((err: Error) => err);
          if (cancelled) return;
          if (policy instanceof Error) {
            setPolicyUnread(`${named(policyOf)} is not shown: ${policy.message}`);
            return;
          }
          policies[policyOf] = policy;
        }
        setStoredPolicies(policies);
        const parsed = {
          wallet_contract: policies.wallet_contract ? parsePolicyResponse(policies.wallet_contract) : null,
          agent: policies.agent ? parsePolicyResponse(policies.agent, apiKeyHash) : null,
        };
        contractForm.setPolicyForm(parsed.wallet_contract?.form ?? startingForm('wallet_contract', 'protected'));
        agentForm.setPolicyForm(applyRequested(parsed.agent?.form ?? startingForm('agent', 'protected')));
        setInert({ wallet_contract: parsed.wallet_contract?.inertCapabilities ?? [], agent: parsed.agent?.inertCapabilities ?? [] });
        // One approval section for both: the contract's, when it has one.
        const source = policies.wallet_contract ?? policies.agent;
        setApprovalSettings(source ? approvalSettingsOf(source, owner) : DEFAULT_APPROVAL_SETTINGS);
        setApproversDiffer(Boolean(policies.wallet_contract && policies.agent && !sameApprovers(policies.wallet_contract, policies.agent)));
        setPolicyFrozen(ORDER.some((policyOf) => policies[policyOf]?.frozen === true));
        if (!policies.agent) setAgentOpen(true);

        // A handoff link carries the key in its query. Once this browser holds
        // it, the address bar names the wallet instead: only for a wallet
        // whose chain reads stand.
        if (apiKey && searchParams.get('key')) {
          const saved = getWalletKey(pubkey.agent);
          if (!saved) saveWalletKey(pubkey.agent, apiKey, 'handoff link');
          if (!saved || saved === apiKey) {
            const next = new URLSearchParams(searchParams.toString());
            next.delete('key');
            next.set('wallet', wallet.address);
            router.replace(`/wallet?${next.toString()}`);
          }
        }
      } catch (err) {
        if (!cancelled) setError((err as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Read once per wallet, key and account: the forms are the owner's to
    // edit after that, and nothing here may overwrite them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey, apiKeyHash, credential.bearer, coordinatorUrl, contractId, owner, pubkey]);

  const tokenLabel = useCallback(
    (key: string) => {
      const token = (tokens ?? []).find((t) => t.key === key);
      return token ? { symbol: token.symbol, decimals: token.decimals } : null;
    },
    [tokens],
  );

  const texts: PerPolicy<string> = { wallet_contract: contractForm.policyJsonText, agent: agentForm.policyJsonText };
  /** A locked policy the contract holds frozen: this change lifts that freeze, when asked. */
  const unfreezeAsked = (policyOf: PolicyOf): boolean => {
    const chain = chains[policyOf];
    return liftFreeze && chain?.status === 'owned' && chain.locked && chain.frozen;
  };
  /** The policy on screen is not the one on chain: it is written. */
  const changed = (policyOf: PolicyOf): boolean =>
    chains[policyOf]?.status === 'none' || policyChanged(storedPolicies[policyOf], texts[policyOf]) || unfreezeAsked(policyOf);
  /** The prepared write of a policy, when it is for the text on screen and still good to send. */
  const readyWrite = (policyOf: PolicyOf): PreparedPolicyWrite | null => {
    const p = prepared[policyOf];
    return p && p.jsonText === texts[policyOf] && p.caller === accountId && p.unfreeze === unfreezeAsked(policyOf) && preparedWriteIsFresh(p.write)
      ? p.write
      : null;
  };
  const toPrepare = ORDER.filter((policyOf) => !pending[policyOf] && changed(policyOf));
  const missing = toPrepare.filter((policyOf) => !readyWrite(policyOf));
  /** The writes one transaction carries now: every change ready, and every change its approvers released. */
  const writes: PreparedPolicyWrite[] = ORDER.flatMap((policyOf) => {
    if (pending[policyOf]) {
      const released = approved[policyOf];
      return released && preparedWriteIsFresh(released) ? [released] : [];
    }
    const ready = changed(policyOf) ? readyWrite(policyOf) : null;
    return ready ? [ready] : [];
  });
  const missingTexts = missing.map((policyOf) => texts[policyOf]).join('\u0000');
  const prepareError = prepareFailure && prepareFailure.texts === missingTexts ? prepareFailure.message : null;

  const policyProblem: string | null =
    approvalSettingsProblem(approvalSettings, owner, !(contractForm.jsonEdited && agentForm.jsonEdited)) ??
    toPrepare
      .map((policyOf) => {
        const problem = forms[policyOf].jsonEdited ? null : policyFormProblem(forms[policyOf].policyForm, approvalSettings.require);
        return problem ? `${named(policyOf)}: ${problem}` : null;
      })
      .find((problem) => problem !== null) ??
    null;

  /** Encrypt, sign and price each policy that changed, the contract's first. Opens no wallet. */
  const runPrepare = async (policies: PolicyOf[]) => {
    if (!accountId || chains.wallet_contract === null || chains.agent === null) return;
    const run = ++prepareRun.current;
    const snapshot = { ...texts };
    const failedFor = policies.map((policyOf) => snapshot[policyOf]).join('\u0000');
    setPreparing(true);
    setPrepareFailure(null);
    let current: PolicyOf = policies[0];
    try {
      for (const policyOf of policies) {
        current = policyOf;
        const unfreeze = unfreezeAsked(policyOf);
        const result = await preparePolicyWrite({
          coordinatorUrl,
          credential,
          walletId: wallet.walletId,
          policyOf,
          policyJsonText: snapshot[policyOf],
          contractId,
          // The connected wallet sends the transaction, so it is the account the
          // signature must name.
          callerAccountId: accountId,
          walletPubkey: pubkey[policyOf],
          keystoreDaoId: getVaultNetworkConfig(network).keystoreDaoId,
          viewMethod,
          chain: chains[policyOf] as ChainPolicy,
          unfreeze,
        });
        if (run !== prepareRun.current) return;
        if (result.pending) {
          // A locked policy: its approvers decide. Nothing is sent for it.
          setPending((prev) => ({ ...prev, [policyOf]: result }));
          setApproved((prev) => ({ ...prev, [policyOf]: undefined }));
        } else {
          setPrepared((prev) => ({ ...prev, [policyOf]: { jsonText: snapshot[policyOf], caller: accountId, unfreeze, write: result.prepared } }));
        }
      }
    } catch (err) {
      if (run !== prepareRun.current) return;
      // The API and the chain disagree: the page stops, and only a reload reads them again.
      if (err instanceof PolicyLockDisagreement) setChainBlock({ reason: `${named(current)}: ${err.message}`, storedBy: null });
      else setPrepareFailure({ texts: failedFor, message: `${named(current)}: ${(err as Error).message}` });
    } finally {
      if (run === prepareRun.current) setPreparing(false);
    }
  };

  // Policies with NONE on chain are prepared as the forms are filled, so the
  // button that opens the wallet has nothing to wait for. Only then: replacing
  // a locked policy files a request with its approvers, which is done on a click.
  const firstStore = missing.length > 0 && missing.every((policyOf) => chains[policyOf]?.status === 'none');
  useEffect(() => {
    if (!firstStore || stored || !isConnected || loading || chainBlock || policyUnread) return;
    if (policyProblem || preparing || prepareError || submitting) return;
    const timer = setTimeout(() => void runPrepare(missing), 900);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstStore, stored, isConnected, loading, chainBlock, policyUnread, policyProblem, preparing, prepareError, submitting, missingTexts]);

  /** The one place the wallet opens: a click on the button that names the transaction. */
  const handleStore = async (sending: PreparedPolicyWrite[]) => {
    const sentBy = owner;
    const sentPolicies = sending.map((w) => w.policyOf);
    setError(null);
    setNotice(null);
    setSubmitting(true);
    let landed: Landing<ChainPolicy[]>;
    try {
      landed = await storePreparedPolicies({
        coordinatorUrl,
        walletId: wallet.walletId,
        contractId,
        writes: sending,
        signAndSendTransaction,
        owner: sentBy,
        viewMethod,
        current: () => accountNow.current === sentBy,
        wait: untilShown,
        sent: () => setNotice('The transaction was sent. Waiting for its block to be final…'),
      });
    } catch (err) {
      // A refused wallet, or a transaction that failed, leaves the prepared writes where they were.
      setNotice(null);
      setError((err as Error).message);
      setSubmitting(false);
      return;
    }
    try {
      setNotice(null);
      if (landed.kind === 'left') return;
      const keyChanges = sentPolicies.includes('agent');
      if (landed.kind !== 'shown') {
        // The wallet reported no failure, so the transaction may still land:
        // what was prepared stays, and a key this write adds stays on screen.
        if (keyChanges) setUnconfirmedKey(nextBrowserKey);
        setError(
          `The transaction was sent, but the chain does not show every policy yet: ${notAllStoredReason(landed, sending)}. ` +
            'Nothing was saved in this browser. ' +
            (keyChanges && nextBrowserKey ? 'Copy the new key below before you reload: it is shown only here. ' : '') +
            'Reload the page in a minute to see what the chain holds.',
        );
        return;
      }
      // What each policy now is on chain: the text that was sent.
      const nowStored: Partial<PerPolicy<Record<string, unknown>>> = {};
      for (const policyOf of sentPolicies) {
        const text = pending[policyOf]?.policyJson ?? prepared[policyOf]?.jsonText;
        if (text !== undefined) nowStored[policyOf] = storedDocumentOf(text);
      }
      setStoredPolicies((prev) => ({ ...prev, ...nowStored }));
      setChains((prev) => {
        const next = { ...prev };
        sending.forEach((w, i) => {
          next[w.policyOf] = landed.state[i];
        });
        return next;
      });
      const clear = <T,>(prev: Partial<PerPolicy<T>>) => {
        const next = { ...prev };
        for (const policyOf of sentPolicies) delete next[policyOf];
        return next;
      };
      setPrepared(clear);
      setApproved(clear);
      setPending(clear);
      setLiftFreeze(false);
      if (keyChanges) {
        setUnconfirmedKey(null);
        if (dropBrowserKey && !nextBrowserKey) {
          // The policy no longer names this browser's key: forget it here as well.
          removeWalletKey(pubkey.agent);
        } else if (nextBrowserKey ?? apiKey) {
          saveWalletKey(pubkey.agent, (nextBrowserKey ?? apiKey) as string);
        }
      }
      const waiting = ORDER.filter((policyOf) => pending[policyOf] && !sentPolicies.includes(policyOf));
      if (waiting.length > 0) {
        setNotice(`Stored: ${storedWords(sentPolicies)}. ${named(waiting[0])} still waits for its approvers.`);
        return;
      }
      setStored(true);
      window.scrollTo({ top: 0 });
    } finally {
      setSubmitting(false);
    }
  };

  /** The approvers voted: read the signed change off the request. Opens no wallet. */
  const handleCheckVotes = async (policyOf: PolicyOf) => {
    const filed = pending[policyOf];
    if (!filed) return;
    setError(null);
    setNotice(null);
    setPickingUp(policyOf);
    try {
      const outcome = await prepareApprovedPolicy({
        coordinatorUrl,
        credential,
        requestId: filed.requestId,
        contractId,
        policyOf,
        walletPubkey: filed.walletPubkey,
        encryptedData: filed.encryptedData,
        unfreeze: filed.unfreeze,
        viewMethod,
      });
      if (outcome.status === 'pending_approval') {
        setNotice(`${named(policyOf)}: still waiting for the approvers (approval ${filed.approvalId}).`);
      } else if (outcome.status === 'failed') {
        setPending((prev) => ({ ...prev, [policyOf]: undefined }));
        setApproved((prev) => ({ ...prev, [policyOf]: undefined }));
        setError(`${named(policyOf)}: the approvers' votes did not release this change: ${outcome.error}. Prepare the change again.`);
      } else {
        setApproved((prev) => ({ ...prev, [policyOf]: outcome.prepared }));
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPickingUp(null);
    }
  };

  const abandon = (policyOf: PolicyOf) => {
    const filed = pending[policyOf];
    setPending((prev) => ({ ...prev, [policyOf]: undefined }));
    setApproved((prev) => ({ ...prev, [policyOf]: undefined }));
    setError(null);
    if (filed) {
      setNotice(`${named(policyOf)}: the change filed as approval ${filed.approvalId} was abandoned on this page; nothing was stored. A vote on it stores nothing without your transaction.`);
    }
  };

  const chooseStart = (kind: StartKind) => {
    if (kind === start) return;
    setStart(kind);
    for (const policyOf of ORDER) {
      if (chains[policyOf]?.status !== 'none') continue;
      forms[policyOf].setJsonEdited(false);
      forms[policyOf].setPolicyForm(policyOf === 'agent' ? applyRequested(startingForm(policyOf, kind)) : startingForm(policyOf, kind));
    }
  };

  const summaries = {
    wallet_contract: summarizePolicy(contractForm.policyForm, {
      approval: approvalSettings.require,
      tokenLabel,
      auto: approvalSettings.autoSeveral ? null : approvalSettings.auto,
      autoKept: Boolean(approvalSettings.autoSeveral),
    }),
    agent: summarizePolicy(agentForm.policyForm, {
      approval: approvalSettings.require,
      tokenLabel,
      auto: approvalSettings.autoSeveral ? null : approvalSettings.auto,
      autoKept: Boolean(approvalSettings.autoSeveral),
      walletContract: wallet.contract,
    }),
  };

  if (loading) return <PolicyLoading header={HEADER} text="Reading the agent's policies…" />;
  if (chainBlock || policyUnread || (error && chains.agent === null)) {
    return (
      <div className="w-full">
        <PageHeader
          {...HEADER}
          badge={chainBlock?.storedBy ? <Badge variant="destructive">Policy stored by another account</Badge> : undefined}
        />
        <div className="max-w-3xl rounded-md border border-destructive/30 bg-destructive/10 p-3">
          <p className="text-sm text-destructive-text">
            {chainBlock?.reason ?? (policyUnread ? `${policyUnread} This page shows no form and stores nothing: reload the page.` : error)}
          </p>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <span>
            Wallet contract <AgentChip account={wallet.contract} className="font-mono" />
          </span>
          <span>
            Working account <AgentChip account={wallet.address} className="font-mono" />
          </span>
          <span>
            Your account <span className="font-mono text-foreground">{owner}</span>
          </span>
        </p>
      </div>
    );
  }

  const onChainCount = ORDER.filter((policyOf) => chains[policyOf]?.status === 'owned').length;
  const storedFrozen = ORDER.some((policyOf) => storedPolicies[policyOf]?.frozen === true);
  const anyLocked = ORDER.some((policyOf) => {
    const chain = chains[policyOf];
    return chain?.status === 'owned' && chain.locked;
  });
  const lockedFrozen = ORDER.filter((policyOf) => {
    const chain = chains[policyOf];
    return chain?.status === 'owned' && chain.locked && chain.frozen;
  });
  const statusBadge =
    storedFrozen && !stored ? (
      <Badge variant="info">Frozen by its policy</Badge>
    ) : onChainCount === 2 ? (
      <Badge variant="success">Protected: both policies on chain</Badge>
    ) : (
      <Badge variant="warning">
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden className="mr-1 h-3 w-3"><path d="M8 1.5 15 14H1zM7.25 6v4h1.5V6zm0 5v1.5h1.5V11z" /></svg>
        {onChainCount === 0 ? 'No policy: the agent is unrestricted' : `Only ${POLICY_NAMES[ORDER.find((p) => chains[p]?.status === 'owned') as PolicyOf]} is on chain`}
      </Badge>
    );

  const summaryList = (policyOf: PolicyOf) =>
    forms[policyOf].jsonEdited ? (
      <p className="mt-1 text-xs text-muted-foreground">
        Its JSON was edited by hand, so this summary no longer describes what will be stored. Reset it from the form to see it again.
      </p>
    ) : (
      <PolicySummaryList summary={summaries[policyOf]} />
    );

  if (stored) {
    return (
      <div className="w-full">
        <PageHeader {...HEADER} badge={statusBadge} />
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <section className="rounded-lg border border-border bg-card p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-foreground">Both policies are on chain</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              OutLayer gives its half of the signature from the wallet contract{' '}
              <AgentChip account={wallet.contract} className="font-mono" /> only to what its policy allows, and signs for
              the working account <AgentChip account={wallet.address} className="font-mono" /> only what that one allows.
              You, <span className="font-mono">{owner}</span>, own both.
            </p>
            {ORDER.map((policyOf) => (
              <div key={policyOf} className="mt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-faint-foreground">{FROM[policyOf]}</p>
                {summaryList(policyOf)}
              </div>
            ))}
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
              <Link href={fundLink({ to: wallet.contract, network })} className="text-accent-text hover:underline">
                Fund the wallet contract
              </Link>
              <button type="button" onClick={() => setStored(false)} className="text-accent-text hover:underline">
                Change the policies
              </button>
            </div>
          </section>
          {nextBrowserKey && (
            <section className="rounded-lg border border-border bg-card p-4 sm:p-5">
              <h2 className="text-sm font-semibold text-foreground">The agent&apos;s new API key</h2>
              <div className="mt-2 rounded-md border border-border px-3 py-2 font-mono text-sm break-all">
                <CopyText value={nextBrowserKey} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                The working account&apos;s policy names it now. Give it to the agent in place of the one it holds; the
                service keeps only its hash, and this browser keeps a copy for this page.
              </p>
            </section>
          )}
        </div>
      </div>
    );
  }

  const approvalPointer = (
    <p className="text-xs text-muted-foreground">
      Set once for both policies, under <span className="text-foreground">Approvals and lock</span> below.
    </p>
  );

  /** A filed change of one policy, shown as the text it stores: its form is closed until it is stored or abandoned. */
  const pendingView = (policyOf: PolicyOf, filed: Pending): ReactNode => {
    const released = approved[policyOf];
    return (
      <PendingChange
        filed={filed}
        locked="This policy on chain"
        stated="this policy"
        action={!released && <CheckVotesButton checking={pickingUp === policyOf} disabled={pickingUp !== null} onClick={() => void handleCheckVotes(policyOf)} />}
        onAbandon={() => abandon(policyOf)}
        abandonDisabled={submitting || pickingUp !== null}
      >
        {released
          ? ' They have voted: the transaction below stores it.'
          : ' Until they have, the transaction below carries the other policy alone, if it changed.'}
        {filed.unfreeze && <strong> It also lifts the freeze of this policy.</strong>}
      </PendingChange>
    );
  };

  const policyBody = (policyOf: PolicyOf): ReactNode => {
    const filed = pending[policyOf];
    if (filed) return pendingView(policyOf, filed);
    const form = forms[policyOf];
    return (
      <>
        <InertCapabilities
          capabilities={inert[policyOf]}
          subject="This stored policy"
          refused={(one) => (one ? 'it has been refused' : 'they have been refused')}
        />
        <WalletPolicyForm
          policyForm={form.policyForm}
          onChange={form.setPolicyForm}
          ownerAccount={owner}
          walletAccount={wallet.address}
          walletTag="working account"
          tokens={tokens}
          apiKeyHash={policyOf === 'agent' ? apiKeyHash : undefined}
          knownKeyHashes={knownKeyHashes}
          onSaveKey={policyOf === 'agent' && apiKey ? setNextBrowserKey : undefined}
          browserKeyDropped={dropBrowserKey}
          onDropBrowserKey={setDropBrowserKey}
          keysInAdvanced
          noKeys={policyOf === 'wallet_contract'}
          walletContract={policyOf === 'agent' ? wallet.contract : null}
          approval={approvalPointer}
          jsonEditor={
            <PolicyJsonEditor
              policyJsonText={form.policyJsonText}
              onChangeText={(text) => {
                form.setPolicyJsonText(text);
                form.setJsonEdited(true);
              }}
              jsonEdited={form.jsonEdited}
              onReset={form.resetJson}
            />
          }
        />
      </>
    );
  };

  const approvalRulesLive = network === 'testnet';
  const whitelisted = ORDER.filter((policyOf) => !pending[policyOf] && forms[policyOf].policyForm.address_mode === 'whitelist');
  const approval = (
    <ApprovalSection
      both
      settings={approvalSettings}
      onChange={setApprovalSettings}
      onRequireOff={() => {
        for (const policyOf of ORDER) {
          const form = forms[policyOf];
          if (form.policyForm.ask_unlisted) form.setPolicyForm({ ...form.policyForm, ask_unlisted: false });
        }
      }}
      tokenKeys={ORDER.flatMap((policyOf) => forms[policyOf].policyForm.token_limits.map((row) => row.token.trim()))}
      tokenLabel={tokenLabel}
      live={approvalRulesLive}
      askUnlisted={
        approvalRulesLive && whitelisted.length > 0 ? (
          <div className="space-y-2">
            {whitelisted.map((policyOf) => (
              <AskUnlisted
                key={policyOf}
                title={`Ask me about a new address, ${FROM[policyOf].toLowerCase()}`}
                checked={forms[policyOf].policyForm.ask_unlisted}
                onChange={(on) => forms[policyOf].setPolicyForm({ ...forms[policyOf].policyForm, ask_unlisted: on })}
              />
            ))}
          </div>
        ) : null
      }
    />
  );

  const deposit = writes.reduce((sum, w) => sum + BigInt(w.depositYocto), BigInt(0));
  const sendingPolicies = writes.map((w) => w.policyOf);
  const waitingVotes = ORDER.filter((policyOf) => pending[policyOf] && !approved[policyOf]);

  return (
    <div className="w-full">
      <PageHeader {...HEADER} badge={statusBadge} />

      {error && (
        <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 p-3">
          <p className="text-sm text-destructive-text">{error}</p>
          {unconfirmedKey && (
            <div className="mt-2 rounded-md border border-border bg-card px-3 py-2 font-mono text-sm break-all">
              <CopyText value={unconfirmedKey} />
            </div>
          )}
        </div>
      )}
      {notice && (
        <div className="mb-4 rounded-md border border-info/30 bg-info/10 p-3">
          <p className="text-sm text-info">{notice}</p>
        </div>
      )}
      <SponsorNote note={sponsorNote} />
      {approversDiffer && (
        <div className="mb-4 rounded-md border border-info/30 bg-info/10 p-3 text-sm text-foreground">
          The two policies on chain have different approvers, threshold or lock. Below are the wallet contract&apos;s; a
          change writes them into both policies.
        </div>
      )}
      <AddRequestNotice
        request={addRequest}
        requested={requestedAddresses}
        words={{
          from: ' from its working account',
          list: "the working account's list",
          policy: "The working account's policy",
          payer: 'it',
          store: 'the policies',
        }}
      />

      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-8">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <span className="text-muted-foreground">
              <AgentMoney
                contract={wallet.contract}
                gasAccount={wallet.address}
                contractPolicy={chains.wallet_contract?.status === 'owned' ? true : chains.wallet_contract?.status === 'none' ? false : null}
              />
            </span>
            <span className="text-muted-foreground">
              Owner <span className="font-mono text-foreground">{owner}</span>
            </span>
            <span className="text-muted-foreground">
              Network <span className="text-foreground">{network}</span>
            </span>
            <span className="flex items-center gap-1 text-muted-foreground">
              Keys
              <span className="text-foreground">
                {wallet.vaultId
                  ? `vault ${wallet.vaultId}`
                  : wallet.exitOwner
                    ? `owner exit of ${wallet.exitOwner.account_id}, generation ${wallet.exitOwner.generation}`
                    : 'OutLayer vault'}
              </span>
              <InfoHint
                text={
                  wallet.vaultId
                    ? 'The agent’s keys derive from your own vault: recoverable through cessation or unilateral exit.'
                    : wallet.exitOwner
                      ? 'The agent’s keys derive from its owner’s master: the owner takes them out of OutLayer through the owner exit, with or without OutLayer.'
                      : 'The agent’s keys derive from OutLayer’s master secret inside the enclave, and this agent has no exit. An agent owned by your NEAR account (Owner exit) or under a vault of your own can be taken out with its keys, with or without OutLayer.'
                }
              />
            </span>
          </div>

          {onChainCount < 2 && (
            <StartPicker
              heading={onChainCount === 0 ? 'Both policies start from' : `${named(ORDER.find((p) => chains[p]?.status === 'none') as PolicyOf)} starts from`}
              value={start}
              onChoose={chooseStart}
              about={{
                protected:
                  `Filled in for you: the wallet contract pays only you and the working account; the working account pays only you, the contract and the addresses you add; each up to ${protectedDailyWords(network === 'mainnet')}. Change anything you like.`,
                custom: 'Starts empty: nothing is restricted until you add the rules yourself.',
              }}
            />
          )}

          <section>
            <h2 className="text-base font-semibold text-foreground">What OutLayer co-signs from the wallet contract</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              It moves only with the agent&apos;s signature and OutLayer&apos;s. Its limits are what may leave the contract,
              to the working account included.
            </p>
            {policyBody('wallet_contract')}
          </section>

          <details
            open={agentOpen}
            onToggle={(e) => setAgentOpen(e.currentTarget.open)}
            className="rounded-lg border border-border"
          >
            <summary className="px-4 py-3">
              <span className="text-base font-semibold text-foreground">Working account</span>
              <span className="block text-sm text-muted-foreground">
                OutLayer signs it alone; keep it small: gas and what a piece of work needs.
              </span>
            </summary>
            <div className="border-t border-border p-4">{policyBody('agent')}</div>
          </details>

          <section className="rounded-lg border border-border p-4">
            <h2 className="text-base font-semibold text-foreground">Approvals and lock</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              Written into both policies: the same approvers, threshold and lock, so neither is changed without the other&apos;s
              approvers.
            </p>
            {approval}
            {(onChainCount > 0 && ((approvalSettings.locked && approvalSettings.require) || policyFrozen || storedFrozen)) && (
              <label className="mt-4 flex items-start gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={policyFrozen}
                  onChange={(e) => setPolicyFrozen(e.target.checked)}
                  disabled={contractForm.jsonEdited || agentForm.jsonEdited}
                  className="mt-0.5 h-4 w-4 accent-accent"
                />
                <span>
                  Freeze the agent in both policies
                  <span className="block text-xs text-muted-foreground">
                    While on, the agent starts no operation from either. The freeze on Wallets is your instant brake: your
                    account sets it alone, and lifts it alone only while the policies are not locked. This one is part of the
                    policies, so on a locked policy setting it and lifting it both wait for the approvers&apos; quorum, in
                    which you have no vote.
                    {storedFrozen && ' The policies on chain freeze the agent now.'}
                    {(contractForm.jsonEdited || agentForm.jsonEdited) && ' A JSON was edited by hand: its `frozen` is what will be stored.'}
                  </span>
                </span>
              </label>
            )}
            {lockedFrozen.length > 0 && (
              <label className="mt-4 flex items-start gap-2 text-sm text-foreground">
                <input type="checkbox" checked={liftFreeze} onChange={(e) => setLiftFreeze(e.target.checked)} className="mt-0.5 h-4 w-4 accent-accent" />
                <span>
                  Lift your freeze with this change
                  <span className="block text-xs text-muted-foreground">
                    You froze the agent on Wallets, and {lockedFrozen.length === 2 ? 'both policies are' : `${POLICY_NAMES[lockedFrozen[0]]} is`} locked: your
                    account does not lift that freeze alone. The approvers vote on lifting it together with the policy, and
                    the lock stays.
                  </span>
                </span>
              </label>
            )}
          </section>
        </div>

        <aside className="min-w-0 rounded-lg border border-border bg-card p-4 [overflow-wrap:anywhere] xl:sticky xl:top-[4.5rem] xl:max-h-[calc(100vh-5.5rem)] xl:overflow-y-auto">
          <h2 className="text-sm font-semibold text-foreground">With these policies, OutLayer signs</h2>
          {policyFrozen && (
            <p className="mt-2 text-sm font-medium text-info">Frozen by these policies: the agent starts no operation while it holds.</p>
          )}
          {ORDER.map((policyOf) => (
            <div key={policyOf} className="mt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-faint-foreground">{FROM[policyOf]}</p>
              {pending[policyOf] ? (
                <p className="mt-1 text-xs text-muted-foreground">A change filed with its approvers, shown in full on the left.</p>
              ) : (
                summaryList(policyOf)
              )}
            </div>
          ))}

          <div className="mt-4 border-t border-border pt-4">
            {(policyProblem || prepareError) && <p className="mb-3 text-sm text-destructive-text">{policyProblem || prepareError}</p>}
            {waitingVotes.map((policyOf) => (
              <p key={policyOf} className="mb-2 text-xs text-muted-foreground">
                {named(policyOf)} is locked: its change waits for the approvers&apos; votes and goes in a transaction once
                they have voted.
              </p>
            ))}
            {missing.length > 0 ? (
              <>
              <p className="mb-2 text-xs text-muted-foreground">
                The enclave encrypts and signs {storedWords(missing)}. Nothing opens your wallet yet.
              </p>
              <button
                type="button"
                onClick={() => void runPrepare(missing)}
                disabled={preparing || !!policyProblem || submitting}
                className="w-full rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-50"
              >
                {preparing ? 'Preparing…' : 'Prepare'}
              </button>
              </>
            ) : writes.length > 0 ? (
              <>
                <p className="mb-2 text-xs text-muted-foreground">
                  Your wallet signs one transaction that stores {storedWords(sendingPolicies)}
                  {sendingPolicies.some((p) => (pending[p] ?? prepared[p])?.unfreeze) ? ' and lifts the freeze' : ''}, with{' '}
                  {depositNear(deposit)} NEAR for their storage, which comes back to you when a policy is deleted.
                </p>
                <button
                  type="button"
                  onClick={() => void handleStore(writes)}
                  disabled={submitting}
                  className="w-full rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-50"
                >
                  {submitting ? 'Waiting for your wallet…' : 'Sign and store'}
                </button>
              </>
            ) : waitingVotes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Both policies on chain are as shown: nothing to store.</p>
            ) : null}
            <p className="mt-2 text-xs text-muted-foreground">
              One transaction from <span className="font-mono">{owner}</span> stores what changed, both policies together or
              neither. Nothing opens your wallet before you press the button.
            </p>
            {onChainCount < 2 && (
              <p className="mt-2 text-xs text-muted-foreground">
                The first store binds the wallet contract <AgentChip account={wallet.contract} className="font-mono" /> and
                the working account <AgentChip account={wallet.address} className="font-mono" /> to your account: check they
                are your agent&apos;s before you sign.
              </p>
            )}
            <TransactionFold>
              <li>
                {sendingPolicies.length === 1 ? 'Stores this policy' : 'Stores each policy'}, encrypted to the keystore enclave, in{' '}
                <span className="font-mono">{contractId}</span>:{' '}
                {sendingPolicies.includes('wallet_contract') && (
                  <>
                    the wallet contract&apos;s under the key the enclave derives for it,{' '}
                    <span className="break-all font-mono">{wallet.contractPolicyPubkey}</span>
                    {sendingPolicies.includes('agent') ? '; ' : '.'}
                  </>
                )}
                {sendingPolicies.includes('agent') && (
                  <>
                    the working account&apos;s under its own key, <span className="break-all font-mono">{pubkey.agent}</span>.
                  </>
                )}
              </li>
              <li>
                Makes <span className="font-mono">{owner}</span> the owner of {sendingPolicies.length === 1 ? 'it' : 'both'}: the account that can change or
                remove {sendingPolicies.length === 1 ? 'it' : 'them'} and freeze the agent{anyLocked || (approvalSettings.locked && approvalSettings.require) ? ' — changes and removal wait for the approvers’ quorum' : ''}.
              </li>
              <li>
                The stored text is ciphertext anyone can see and only the enclave can open. A holder of one of the
                agent&apos;s API keys reads the policies through the API.
              </li>
              {sendingPolicies.length > 1 ? (
                <li>Both actions run in one receipt: both policies are stored, or neither is.</li>
              ) : (
                <li>One action: the other policy stays as it is on chain.</li>
              )}
              <li>The storage deposits are returned when the policies are removed.</li>
              <li>
                To undo: store other policies here, or remove them on{' '}
                <Link href="/wallet/manage" className="text-accent-text underline">Wallets</Link> — the agent is then
                without limits again.
              </li>
            </TransactionFold>
          </div>
        </aside>
      </div>
    </div>
  );
}
