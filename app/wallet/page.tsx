'use client';

import { useState, useEffect, useCallback, useMemo, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useNearWallet } from '@/contexts/NearWalletContext';
import { getCoordinatorApiUrl } from '@/lib/api';
import { saveWalletKey, getWalletKey, removeWalletKey, walletsSavedForKey } from '@/lib/wallet-keys';
import { untilShown, type Landing } from '@/lib/payment-key-landing';
import {
  preparePolicyWrite,
  prepareApprovedPolicy,
  storePreparedPolicies,
  preparedWriteIsFresh,
  readVerifiedPolicy,
  credentialHeaders,
  type WalletCredential,
  readChainPolicy,
  notStoredReason,
  PolicyLockDisagreement,
  parsePolicyResponse,
  protectedAgentPolicy,
  protectedDailyWords,
  summarizePolicy,
  withAddresses,
  addressProblem,
  DEFAULT_POLICY,
  DEFAULT_APPROVAL_SETTINGS,
  approvalSettingsOf,
  approvalSettingsProblem,
  buildApproval,
  policyFormProblem,
  depositNear,
  type ApprovalSettings,
  type ChainPolicy,
  type PolicyForm,
  type PreparedPolicyWrite,
  type PreparePolicyResult,
} from '@/lib/wallet-policy';
import { getVaultNetworkConfig } from '@/lib/vault';
import { fundLink } from '@/lib/fund-link';
import { useApiKeyHash } from '@/hooks/useApiKeyHash';
import { usePolicyForm } from '@/hooks/usePolicyForm';
import { PageHeader } from '@/components/ui/page-header';
import { RequireWallet } from '@/components/ui/require-wallet';
import { OwnerSignIn } from '@/components/wallet/OwnerSignIn';
import { ownerWallets } from '@/lib/owner-wallets';
import { useInbox } from '@/contexts/InboxContext';
import { AgentChip } from '@/components/ui/agent-chip';
import { Badge } from '@/components/ui/badge';
import { CopyText } from '@/components/ui/copy-text';
import { SkillUrlBox } from '@/components/ui/skill-url-box';
import { InfoHint } from '@/components/ui/info-hint';
import { WalletPolicyForm } from '@/components/wallet/WalletPolicyForm';
import { PolicyJsonEditor } from '@/components/wallet/PolicyJsonEditor';
import { ApprovalSection, AskUnlisted } from '@/components/wallet/ApprovalSection';
import { ContractAgentPolicies } from '@/components/wallet/ContractAgentPolicies';
import {
  AddRequestNotice,
  CheckVotesButton,
  InertCapabilities,
  PendingChange,
  PolicyLoading,
  PolicyLine,
  PolicySummaryList,
  SponsorNote,
  StartPicker,
  TransactionFold,
  type AddRequest,
  type StartKind,
} from '@/components/wallet/PolicyPageParts';
import { policyTokensFromCatalog, type PolicyToken } from '@/components/wallet/TokenLimitsSection';

const SKILL_URL = 'https://skills.outlayer.ai/agent-custody/SKILL.md';

interface WalletInfo {
  wallet_id: string;
  address: string;
  /** The customer vault the wallet's keys derive from, when it has one. */
  vault_id?: string | null;
  /** The wallet's wallet contract (on-chain custody), when it has one: where the agent's money is. */
  contract?: string | null;
  /** The key the wallet contract's policy is stored under, `ed25519:<hex>`: named with the contract. */
  contractPolicyPubkey?: string | null;
  /** The owner whose exit the wallet's keys leave by, when it has one. */
  exit_owner?: { account_id: string; generation: number } | null;
}

/** What `/wallet/new` left for this page about a sponsor code it redeemed. */
function takeSponsorNote(address: string): { ok: boolean; text: string } | null {
  if (typeof window === 'undefined') return null;
  const key = `outlayer:sponsorship:${address}`;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    sessionStorage.removeItem(key);
    const note = JSON.parse(raw);
    return typeof note?.text === 'string' ? { ok: Boolean(note.ok), text: note.text } : null;
  } catch {
    return null;
  }
}

export default function AgentPolicyPage() {
  return (
    <Suspense fallback={null}>
      <AgentPolicyGate />
    </Suspense>
  );
}

const HEADER = {
  title: 'Agent policy',
  description: 'What the agent’s key may do with the wallet’s money. You own the policy; the enclave that holds the keys enforces it.',
};

function AgentPolicyGate() {
  const searchParams = useSearchParams();
  const { isConnected } = useNearWallet();
  const { token } = useInbox();
  const walletParam = searchParams.get('wallet');
  // A wallet the signed-in owner holds, by its id: opened with the owner's
  // session, with no key of the wallet in this browser.
  const ownerWallet = searchParams.get('owner_wallet');
  if (ownerWallet) {
    if (!isConnected) {
      return (
        <div className="w-full">
          <PageHeader {...HEADER} />
          <RequireWallet subject="this agent's policy" />
        </div>
      );
    }
    if (!token) {
      return (
        <div className="w-full">
          <PageHeader {...HEADER} />
          <OwnerSignIn />
        </div>
      );
    }
    return (
      <AgentPolicy key={`owner:${ownerWallet}`} apiKey={null} credential={{ bearer: token, walletId: ownerWallet }} ownerWalletId={ownerWallet} />
    );
  }
  // `?key=` as given, or, for `?wallet=<account>`, the key this browser saved
  // for that wallet — a link can name a wallet without carrying its key.
  const apiKey = searchParams.get('key') || (walletParam ? getWalletKey(`ed25519:${walletParam}`) : null);

  if (!apiKey) {
    return (
      <div className="w-full">
        <PageHeader {...HEADER} />
        <div className="max-w-3xl rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
          {walletParam ? (
            <p>
              This browser holds no key for <AgentChip account={walletParam} className="font-mono" />. Open this link in
              the browser where the agent was created, or add the wallet&apos;s key on{' '}
              <Link href="/wallet/manage" className="text-accent-text hover:underline">Wallets</Link>.
            </p>
          ) : (
            <p>
              A policy belongs to one agent wallet.{' '}
              <Link href="/wallet/new" className="text-accent-text hover:underline">Create an agent</Link>, pick one on{' '}
              <Link href="/wallet/manage" className="text-accent-text hover:underline">Wallets</Link>, or open the link your
              agent gave you.
            </p>
          )}
        </div>
      </div>
    );
  }
  if (!isConnected) {
    return (
      <div className="w-full">
        <PageHeader {...HEADER} />
        <div className="mb-4 max-w-3xl rounded-lg border border-border bg-card p-4 text-sm">
          <p className="text-foreground">
            {walletParam ? (
              <>The agent wallet <AgentChip account={walletParam} className="font-mono" /> is ready.</>
            ) : (
              <>The agent wallet is ready.</>
            )}{' '}
            Next, connect the NEAR account that owns it — or will own it. You then choose who the agent may pay and how
            much, and store that with one transaction: a small storage deposit in NEAR, returned if you remove the policy.
          </p>
          <details className="mt-2 text-muted-foreground">
            <summary className="text-accent-text">I have no NEAR account</summary>
            <p className="mt-2">
              A policy needs a NEAR account to own it; any NEAR wallet creates one in a minute. Without a policy the
              agent wallet still works, but whoever holds its key moves everything in it, with no limits. If you accept
              that for now, this is the key — keep the wallet empty until a policy is stored:
            </p>
            <div className="mt-2 rounded-md border border-border px-3 py-2 font-mono text-sm break-all text-foreground">
              <CopyText value={apiKey} />
            </div>
          </details>
        </div>
        <RequireWallet subject="this agent's policy" />
      </div>
    );
  }
  // Keyed by the key: nothing read for one wallet survives into another's page.
  return <AgentPolicy key={apiKey} apiKey={apiKey} credential={{ bearer: apiKey }} />;
}

function AgentPolicy({
  apiKey,
  credential: given,
  ownerWalletId,
}: {
  /** The wallet's key this browser holds; `null` for a wallet opened with the owner's session. */
  apiKey: string | null;
  credential: WalletCredential;
  ownerWalletId?: string;
}) {
  // One value per key or session: a new object each render would start every read and prepare again.
  const credential = useMemo(() => ({ bearer: given.bearer, walletId: given.walletId }), [given.bearer, given.walletId]);
  const searchParams = useSearchParams();
  const router = useRouter();
  const { accountId, isConnected, network, contractId, viewMethod, signAndSendTransaction } = useNearWallet();
  const coordinatorUrl = getCoordinatorApiUrl(network);
  const requestedAddresses = useMemo(
    () => searchParams.getAll('add_address').flatMap((v) => v.split(',')).map((a) => a.trim()).filter(Boolean),
    [searchParams],
  );

  const [walletInfo, setWalletInfo] = useState<WalletInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sponsorNote, setSponsorNote] = useState<{ ok: boolean; text: string } | null>(null);
  /** The policy version of a wallet that holds no policy now but held one before; `null` otherwise. */
  const [deletedPolicyVersion, setDeletedPolicyVersion] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [existingPolicy, setExistingPolicy] = useState<boolean | null>(null);
  /** Why the policy on chain is not shown: its plaintext could not be read, or did not verify. */
  const [policyUnread, setPolicyUnread] = useState<string | null>(null);
  /**
   * Why this page shows no form at all and stores nothing: the chain could not
   * be read, the policy is another account's, or the API and the chain
   * disagree on whether the policy is locked.
   */
  const [chainBlock, setChainBlock] = useState<{ reason: string; storedBy: string | null } | null>(null);
  /** What this page's own read of the chain found for the wallet: a write is prepared against it. */
  const [chain, setChain] = useState<ChainPolicy | null>(null);
  /** The policy is on chain as of this visit's own transaction. */
  const [stored, setStored] = useState(false);
  const [addRequest, setAddRequest] = useState<AddRequest | null>(null);
  /** How a wallet with no policy starts: the protected form, or an open one. */
  const [start, setStart] = useState<StartKind>('protected');

  // The owner is the account that sends `store_wallet_policy`: the contract
  // takes it from the transaction, so it is the connected wallet and nothing
  // a field could name.
  const owner = accountId ?? '';
  /** The account connected now: reads made for another one are dropped. */
  const accountNow = useRef(owner);
  useEffect(() => {
    accountNow.current = owner;
  }, [owner]);

  const [tokens, setTokens] = useState<PolicyToken[] | null>(null);
  /**
   * A write ready for the owner's transaction, and the policy text it was
   * made from: it is good only for that text.
   */
  const [prepared, setPrepared] = useState<{ jsonText: string; caller: string; unfreeze: boolean; write: PreparedPolicyWrite } | null>(null);
  /**
   * The owner asks this change to lift the contract's freeze too. Offered only
   * on a locked, frozen wallet: there the contract does not lift the freeze
   * for the owner's account alone, and the approvers vote on it with the change.
   */
  const [liftFreeze, setLiftFreeze] = useState(false);
  const [preparing, setPreparing] = useState(false);
  /** Why the last attempt failed, and the policy text it was for: an edit makes it worth repeating. */
  const [prepareFailure, setPrepareFailure] = useState<{ jsonText: string; message: string } | null>(null);
  /** Counts prepare runs, so an answer for an older text is dropped. */
  const prepareRun = useRef(0);

  const apiKeyHash = useApiKeyHash(apiKey);
  const knownKeyHashes = useMemo(
    () => (apiKeyHash ? new Map([[apiKeyHash, 'the key this browser holds']]) : new Map<string, string>()),
    [apiKeyHash],
  );
  /**
   * A key the owner asked this browser to use from now on. It replaces the
   * stored one only after the policy naming it is on chain: before that it
   * opens nothing, and this page would lock itself out.
   */
  const [nextBrowserKey, setNextBrowserKey] = useState<string | null>(null);
  /** The policy being written leaves this browser's key out: once stored, this browser no longer opens the wallet. */
  const [dropBrowserKey, setDropBrowserKey] = useState(false);
  /** A key a sent write adds, kept on screen while the chain does not show the write yet. */
  const [unconfirmedKey, setUnconfirmedKey] = useState<string | null>(null);

  // Approval
  /**
   * The approval block as edited: the second factor, its types and amounts,
   * the approvers and `approval.locked` — the policy is changed only with the
   * approvers' quorum. The owner alone can set the lock; clearing it is a
   * write like any other and waits for the votes.
   */
  const [approvalSettings, setApprovalSettings] = useState<ApprovalSettings>(DEFAULT_APPROVAL_SETTINGS);
  const { require: requireApproval, locked: lockPolicy, auto, autoSeveral } = approvalSettings;
  /**
   * The policy's own `frozen`: while on, the wallet starts no operation. Unlike the
   * contract's freeze it is part of the policy, so on a locked policy setting
   * and lifting it both wait for the approvers' quorum.
   */
  const [policyFrozen, setPolicyFrozen] = useState(false);
  /** Whether the policy on chain, as read, freezes the wallet by itself. */
  const [storedFrozen, setStoredFrozen] = useState(false);
  /** A write the current policy's approvers have to release before it goes on chain. */
  const [pendingWrite, setPendingWrite] = useState<Extract<PreparePolicyResult, { pending: true }> | null>(null);
  const [pickingUp, setPickingUp] = useState(false);
  /** The approvers' released write, read and priced: one click from the chain. */
  const [approvedPrepared, setApprovedPrepared] = useState<PreparedPolicyWrite | null>(null);
  /** Capabilities stored as allowed that the stored type rule refuses: shown off, and said so. */
  const [inertCapabilities, setInertCapabilities] = useState<string[]>([]);

  /** The policy on chain as it was read: what the form has no field for is kept from it. */
  const [storedPolicy, setStoredPolicy] = useState<Record<string, unknown> | null>(null);

  const {
    policyForm,
    setPolicyForm,
    policyJsonText,
    setPolicyJsonText,
    jsonEdited,
    setJsonEdited,
    resetJson,
  } = usePolicyForm({
    apiKeyHash: dropBrowserKey ? undefined : apiKeyHash,
    storedPolicy,
    augmentPolicy: useCallback((built: Record<string, unknown>) => {
      const base = policyFrozen ? { ...built, frozen: true } : built;
      if (!requireApproval) return base;
      return { ...base, approval: buildApproval(approvalSettings, owner, storedPolicy?.approval) };
    }, [policyFrozen, requireApproval, approvalSettings, owner, storedPolicy]),
  });

  /** The form a wallet with no policy opens with. */
  const startingForm = useCallback(
    (kind: StartKind, address: string, catalog: PolicyToken[] | null): PolicyForm => {
      if (kind === 'custom') return DEFAULT_POLICY;
      // The catalog is 1Click's, which lists mainnet assets: on testnet its USDC
      // is no token of this network, and the protected start opens NEAR alone.
      const usdc = network === 'mainnet' ? (catalog ?? []).find((t) => t.symbol === 'USDC' && t.chain.split(', ').includes('near')) ?? null : null;
      return protectedAgentPolicy({ ownerAccount: owner, walletAccount: address, usdc });
    },
    [owner, network],
  );

  /** Put the addresses the link asked for on the form's list, and say what happened to each. */
  const applyRequested = useCallback((form: PolicyForm): PolicyForm => {
    if (requestedAddresses.length === 0) return form;
    const valid = requestedAddresses.filter((a) => !addressProblem(a));
    const result = withAddresses(form, valid);
    setAddRequest({
      added: result.added,
      present: valid.filter((a) => !result.added.includes(a)),
      invalid: requestedAddresses.filter((a) => addressProblem(a)),
      mode: result.mode,
    });
    return result.form;
  }, [requestedAddresses]);

  // One read of everything the page stands on: the wallet, its token catalog,
  // whether a policy is on chain, and that policy.
  useEffect(() => {
    // The stored policy is read against this key's hash (the form names the
    // key apart from the others), so the read waits for it.
    if (!apiKeyHash && !ownerWalletId) return;
    let cancelled = false;
    (async () => {
      // A run starts from nothing: what an earlier run read was for another account.
      setLoading(true);
      prepareRun.current++;
      setError(null);
      setUnconfirmedKey(null);
      setWalletInfo(null);
      setChain(null);
      setLiftFreeze(false);
      setExistingPolicy(null);
      setStoredPolicy(null);
      setStoredFrozen(false);
      setPolicyFrozen(false);
      setPendingWrite(null);
      setStored(false);
      setPolicyUnread(null);
      setChainBlock(null);
      setDeletedPolicyVersion(null);
      try {
        const headers = credentialHeaders(credential);
        const tokensResp = await fetch(`${coordinatorUrl}/wallet/v1/tokens`, { headers }).catch(() => null);
        let info: WalletInfo;
        if (ownerWalletId) {
          // The owner's own list names the wallet: its account and its wallet contract.
          const listed = await ownerWallets(coordinatorUrl, credential.bearer);
          const wallet = listed.wallets.find((w) => w.wallet_id === ownerWalletId);
          if (!wallet) throw new Error('This wallet is not one of yours: open it from your list on the Wallets page.');
          if (!wallet.current) throw new Error('This wallet is of a generation you left with its keys: OutLayer serves it no more.');
          if (!wallet.account) throw new Error('This wallet has no NEAR account yet: it gets one when its agent first uses it. Open this page again after that.');
          info = {
            wallet_id: wallet.wallet_id,
            address: wallet.account,
            vault_id: null,
            contract: wallet.wallet_contract,
            contractPolicyPubkey: wallet.contract_policy_pubkey,
            exit_owner: { account_id: listed.account, generation: wallet.generation },
          };
        } else {
          const [addressResp, contractResp] = await Promise.all([
            fetch(`${coordinatorUrl}/wallet/v1/address?chain=near`, { headers }),
            fetch(`${coordinatorUrl}/wallet/v1/contract`, { headers }).catch(() => null),
          ]);
          if (!addressResp.ok) {
            const data = await addressResp.json().catch(() => ({}));
            throw new Error(data.message || `The wallet could not be read (HTTP ${addressResp.status})`);
          }
          const data = await addressResp.json();
          const contractData = contractResp && contractResp.ok ? await contractResp.json().catch(() => null) : null;
          const contract = typeof contractData?.account_id === 'string' ? contractData.account_id : null;
          info = {
            wallet_id: data.wallet_id,
            address: data.address,
            vault_id: data.vault_id ?? null,
            contract,
            contractPolicyPubkey: typeof contractData?.contract_policy_pubkey === 'string' ? contractData.contract_policy_pubkey : null,
            exit_owner: data.exit_owner ?? null,
          };
          // This browser saved the key for a wallet: the API must name that wallet.
          const savedFor = apiKey ? walletsSavedForKey(apiKey) : [];
          if (savedFor.some((pubkey) => pubkey !== `ed25519:${info.address}`)) {
            throw new Error(
              `Do not go on: the API answered the wallet ${info.address} for this key, and this browser saved the key for ${savedFor.map((pubkey) => pubkey.replace(/^ed25519:/, '')).join(', ')}. Nothing is shown and nothing can be stored. If you know this key now belongs to ${info.address}, remove what this browser saved for it on the Wallets page (/wallet/manage), then open this page again.`,
            );
          }
        }
        const catalog = tokensResp && tokensResp.ok ? policyTokensFromCatalog(await tokensResp.json().catch(() => null)) : null;

        // An agent with a wallet contract has two policies, read and stored by
        // their own view: the contract's and the working account's.
        if (info.contract) {
          if (!/^ed25519:[0-9a-f]{64}$/.test(info.contractPolicyPubkey ?? '')) {
            throw new Error(
              `The API named the wallet contract ${info.contract} without the key its policy is stored under. Nothing is shown and nothing can be stored: reload the page.`,
            );
          }
          if (cancelled) return;
          setWalletInfo(info);
          setTokens(catalog);
          setSponsorNote(takeSponsorNote(info.address));
          return;
        }

        // What the chain holds, through this page's own RPC: whose policy it is,
        // its ciphertext and whether it is locked.
        const onChain = await readChainPolicy({ contractId, walletPubkey: `ed25519:${info.address}`, owner, viewMethod });
        if (cancelled) return;

        setWalletInfo(info);
        setTokens(catalog);
        setSponsorNote(takeSponsorNote(info.address));
        setChain(onChain);
        setChainBlock(onChain.status === 'blocked' ? { reason: onChain.reason, storedBy: onChain.storedBy } : null);

        if (onChain.status === 'blocked') {
          setExistingPolicy(null);
        } else if (onChain.status === 'none') {
          // A version above zero with no policy: one was stored and deleted. A warning only:
          // a failed read shows none and leaves the page usable.
          const version = await viewMethod({
            contractId,
            method: 'get_wallet_policy_version',
            args: { wallet_pubkey: `ed25519:${info.address}` },
          }).catch(() => null);
          if (cancelled) return;
          setDeletedPolicyVersion(typeof version === 'number' && version > 0 ? version : null);
          setExistingPolicy(false);
          setPolicyForm(applyRequested(startingForm('protected', info.address, catalog)));
        } else {
          setExistingPolicy(true);
          // The policy shown is the one the chain holds: its ciphertext from
          // this page's own read of the contract, its plaintext only under
          // the keystore's statement over that ciphertext.
          const policy = await readVerifiedPolicy({
            coordinatorUrl,
            credential,
            daoId: getVaultNetworkConfig(network).keystoreDaoId,
            walletPubkey: `ed25519:${info.address}`,
            encryptedData: onChain.encryptedData,
            viewMethod,
          }).catch((err: Error) => err);
          if (cancelled) return;
          if (policy instanceof Error) {
            setPolicyUnread(policy.message);
          } else {
            const parsed = parsePolicyResponse(policy, apiKeyHash);
            setStoredPolicy(policy);
            setStoredFrozen(policy.frozen === true);
            setPolicyFrozen(policy.frozen === true);
            setPolicyForm(applyRequested(parsed.form));
            setInertCapabilities(parsed.inertCapabilities);
            setApprovalSettings(approvalSettingsOf(policy, owner));
          }
        }

        // A handoff link carries the key in its query. Once this browser holds
        // it, the address bar names the wallet instead. It is kept only for a
        // wallet whose chain read stands: no policy, or the connected
        // account's.
        if (apiKey && searchParams.get('key') && (onChain.status === 'none' || onChain.status === 'owned')) {
          const pubkey = `ed25519:${info.address}`;
          const saved = getWalletKey(pubkey);
          if (!saved) saveWalletKey(pubkey, apiKey, 'handoff link');
          if (!saved || saved === apiKey) {
            const next = new URLSearchParams(searchParams.toString());
            next.delete('key');
            next.set('wallet', info.address);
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
    // Read once per wallet key, account and network: the form is the owner's
    // to edit after that, and nothing here may overwrite it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey, apiKeyHash, credential.bearer, ownerWalletId, coordinatorUrl, contractId, owner]);

  const tokenLabel = useCallback(
    (key: string) => {
      const token = (tokens ?? []).find((t) => t.key === key);
      return token ? { symbol: token.symbol, decimals: token.decimals } : null;
    },
    [tokens],
  );
  const summary = useMemo(
    () => summarizePolicy(policyForm, { approval: requireApproval, tokenLabel, auto: autoSeveral ? null : auto, autoKept: Boolean(autoSeveral) }),
    [policyForm, requireApproval, tokenLabel, auto, autoSeveral],
  );

  /** Why the form cannot be stored as it stands, or `null`. */
  const policyProblem: string | null =
    approvalSettingsProblem(approvalSettings, owner, !jsonEdited) ?? (jsonEdited ? null : policyFormProblem(policyForm, requireApproval));

  /** Whether this change lifts the contract's freeze: asked, on a locked wallet the contract holds frozen. */
  const unfreezeAsked = liftFreeze && chain?.status === 'owned' && chain.locked && chain.frozen;
  /** The prepared write, when it is for the policy text on screen and still good to send. */
  const ready =
    prepared &&
    prepared.jsonText === policyJsonText &&
    prepared.caller === accountId &&
    prepared.unfreeze === unfreezeAsked &&
    preparedWriteIsFresh(prepared.write)
      ? prepared.write
      : null;
  const prepareError = prepareFailure && prepareFailure.jsonText === policyJsonText ? prepareFailure.message : null;
  const prepareFailed = prepareError !== null;

  /** Encrypt, sign and price the policy on screen. Opens no wallet. */
  const runPrepare = useCallback(async (jsonText: string) => {
    if (!walletInfo || !accountId || !chain) return;
    const run = ++prepareRun.current;
    setPreparing(true);
    setPrepareFailure(null);
    try {
      const result = await preparePolicyWrite({
        coordinatorUrl,
        credential,
        walletId: walletInfo.wallet_id,
        policyOf: 'agent',
        policyJsonText: jsonText,
        contractId,
        // The connected wallet sends the transaction, so it is the account the
        // signature must name.
        callerAccountId: accountId,
        walletPubkey: `ed25519:${walletInfo.address}`,
        keystoreDaoId: getVaultNetworkConfig(network).keystoreDaoId,
        viewMethod,
        chain,
        unfreeze: unfreezeAsked,
      });
      if (run !== prepareRun.current) return;
      if (result.pending) {
        // The policy on chain is locked: its approvers decide. Nothing is sent.
        setPendingWrite(result);
        setApprovedPrepared(null);
      } else {
        setPrepared({ jsonText, caller: accountId, unfreeze: unfreezeAsked, write: result.prepared });
      }
    } catch (err) {
      if (run !== prepareRun.current) return;
      // The API and the chain disagree: the page stops, and only a reload reads them again.
      if (err instanceof PolicyLockDisagreement) setChainBlock({ reason: err.message, storedBy: null });
      else setPrepareFailure({ jsonText, message: (err as Error).message });
    } finally {
      if (run === prepareRun.current) setPreparing(false);
    }
  }, [walletInfo, credential, accountId, coordinatorUrl, contractId, network, viewMethod, chain, unfreezeAsked]);

  // A wallet with NO policy on chain is prepared as the form is filled, so the
  // button that opens the wallet has nothing to wait for. Only then: replacing
  // a locked policy files a request with its approvers, which is not something
  // to do on a keystroke — a wallet that has a policy is prepared on a click.
  useEffect(() => {
    if (existingPolicy !== false || stored || !isConnected || !walletInfo || !policyJsonText || (!apiKeyHash && !ownerWalletId)) return;
    if (policyProblem || pendingWrite || ready || prepareFailed || submitting) return;
    const timer = setTimeout(() => runPrepare(policyJsonText), 900);
    return () => clearTimeout(timer);
  }, [existingPolicy, stored, isConnected, walletInfo, policyJsonText, apiKeyHash, ownerWalletId, policyProblem, pendingWrite, ready, prepareFailed, submitting, runPrepare]);

  /** The one place the wallet opens: a click on a button that names the transaction. */
  const handleStore = async (write: PreparedPolicyWrite) => {
    if (!walletInfo) return;
    const sentBy = owner;
    setError(null);
    setNotice(null);
    setSubmitting(true);
    let landed: Landing<ChainPolicy[]>;
    try {
      // Stored means the chain holds this ciphertext under this account: only
      // then is the key kept in this browser and shown for the agent.
      landed = await storePreparedPolicies({
        coordinatorUrl,
        walletId: walletInfo.wallet_id,
        contractId,
        writes: [write],
        signAndSendTransaction,
        owner: sentBy,
        viewMethod,
        current: () => accountNow.current === sentBy,
        wait: untilShown,
        sent: () => setNotice('The transaction was sent. Waiting for its block to be final…'),
      });
    } catch (err) {
      // A refused wallet, or a transaction that failed, leaves the prepared write where it was.
      setNotice(null);
      setError((err as Error).message);
      setSubmitting(false);
      return;
    }
    try {
      setNotice(null);
      if (landed.kind === 'left') return;
      if (landed.kind !== 'shown') {
        // The wallet reported no failure, so the transaction may still land:
        // what was prepared stays, and a key this write adds stays on screen.
        const unseen = landed.kind === 'unread' ? landed : ({ kind: 'not_shown', state: landed.state[0] } as const);
        if (unseen.kind === 'not_shown') setChain(unseen.state);
        setUnconfirmedKey(nextBrowserKey);
        setError(
          `The transaction was sent, but the chain does not show this policy yet: ${notStoredReason(unseen)}. ` +
            'Nothing was saved in this browser. ' +
            (nextBrowserKey ? 'Copy the new key below before you reload: it is shown only here. ' : '') +
            'Reload the page in a minute to see what the chain holds.',
        );
        return;
      }
      setPrepared(null);
      setApprovedPrepared(null);
      setPendingWrite(null);
      setUnconfirmedKey(null);
      setChain(landed.state[0]);
      if (dropBrowserKey && !nextBrowserKey) {
        // The policy no longer names this browser's key: forget it here as well.
        removeWalletKey(write.write.walletPubkey);
        setNotice('This browser\'s key was removed from the policy: this browser no longer opens the wallet.');
      } else if (nextBrowserKey ?? apiKey) {
        saveWalletKey(write.write.walletPubkey, (nextBrowserKey ?? apiKey) as string);
      }
      setExistingPolicy(true);
      setDeletedPolicyVersion(null);
      setStored(true);
      window.scrollTo({ top: 0 });
    } finally {
      setSubmitting(false);
    }
  };

  /** The approvers voted: read the signed change off the request. Opens no wallet. */
  const handleCheckVotes = async () => {
    if (!pendingWrite || !walletInfo) return;
    setError(null);
    setNotice(null);
    setPickingUp(true);
    try {
      const outcome = await prepareApprovedPolicy({
        coordinatorUrl,
        credential,
        requestId: pendingWrite.requestId,
        contractId,
        policyOf: pendingWrite.policyOf,
        walletPubkey: pendingWrite.walletPubkey,
        encryptedData: pendingWrite.encryptedData,
        unfreeze: pendingWrite.unfreeze,
        viewMethod,
      });
      if (outcome.status === 'pending_approval') {
        setNotice(`Still waiting for the approvers (approval ${pendingWrite.approvalId}).`);
      } else if (outcome.status === 'failed') {
        setPendingWrite(null);
        setError(`The approvers' votes did not release this change: ${outcome.error}. Prepare the change again.`);
      } else {
        setApprovedPrepared(outcome.prepared);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPickingUp(false);
    }
  };

  const chooseStart = (kind: StartKind) => {
    if (!walletInfo || kind === start) return;
    setStart(kind);
    setJsonEdited(false);
    setPolicyForm(applyRequested(startingForm(kind, walletInfo.address, tokens)));
  };

  if (loading) return <PolicyLoading header={HEADER} text="Reading the wallet and its policy…" />;
  if (!walletInfo) {
    return (
      <div className="w-full">
        <PageHeader {...HEADER} />
        <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3">
          <p className="text-sm text-destructive-text">{error ?? 'The wallet could not be read.'}</p>
        </div>
      </div>
    );
  }

  if (walletInfo.contract && walletInfo.contractPolicyPubkey) {
    return (
      <ContractAgentPolicies
        apiKey={apiKey}
        credential={credential}
        wallet={{
          walletId: walletInfo.wallet_id,
          address: walletInfo.address,
          contract: walletInfo.contract,
          contractPolicyPubkey: walletInfo.contractPolicyPubkey,
          vaultId: walletInfo.vault_id ?? null,
          exitOwner: walletInfo.exit_owner ?? null,
        }}
        tokens={tokens}
        sponsorNote={sponsorNote}
      />
    );
  }

  if (chainBlock) {
    return (
      <div className="w-full">
        <PageHeader
          {...HEADER}
          badge={chainBlock.storedBy ? <Badge variant="destructive">Policy stored by another account</Badge> : undefined}
        />
        <div className="max-w-3xl rounded-md border border-destructive/30 bg-destructive/10 p-3">
          <p className="text-sm text-destructive-text">{chainBlock.reason}</p>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <span>
            Agent wallet named by the API <AgentChip account={walletInfo.address} className="font-mono" />
          </span>
          <span>
            Your account <span className="font-mono text-foreground">{owner}</span>
          </span>
        </p>
      </div>
    );
  }

  if (policyUnread) {
    return (
      <div className="w-full">
        <PageHeader {...HEADER} />
        <div className="max-w-3xl rounded-md border border-destructive/30 bg-destructive/10 p-3">
          <p className="text-sm text-destructive-text">
            The policy on chain is not shown: {policyUnread} This page shows no form for it and stores nothing: reload the page.
          </p>
        </div>
      </div>
    );
  }

  // The freeze as read before this visit's write: once a write lands, the chain
  // holds another policy, read again on the next load.
  const statusBadge = storedFrozen && !stored ? (
    <Badge variant="info">Frozen by its policy</Badge>
  ) : existingPolicy ? (
    <Badge variant="success">Protected: policy on chain</Badge>
  ) : (
    <Badge variant="warning">
      <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden className="mr-1 h-3 w-3"><path d="M8 1.5 15 14H1zM7.25 6v4h1.5V6zm0 5v1.5h1.5V11z" /></svg>
      No policy: this key is unrestricted
    </Badge>
  );

  if (stored) {
    return (
      <div className="w-full">
        <PageHeader {...HEADER} badge={statusBadge} />
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <section className="rounded-lg border border-border bg-card p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-foreground">The policy is on chain</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              <AgentChip account={walletInfo.address} className="font-mono" /> now signs only what the policy permits.{' '}
              You, <span className="font-mono">{owner}</span>, are its owner.
            </p>
            <ul className="mt-3 space-y-1 text-sm text-foreground">
              {summary.can.map((line) => <li key={line}><PolicyLine text={line} /></li>)}
            </ul>
            {summary.cautions.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                {summary.cautions.map((line) => <li key={line}>{line}</li>)}
              </ul>
            )}
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
              <Link href={fundLink({ to: walletInfo.address, network })} className="text-accent-text hover:underline">
                Fund the wallet
              </Link>
              <button type="button" onClick={() => setStored(false)} className="text-accent-text hover:underline">
                Change the policy
              </button>
            </div>
          </section>

          {(nextBrowserKey ?? apiKey) && (
          <section className="rounded-lg border border-border bg-card p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-foreground">Give the key to the agent</h2>
            <div className="mt-2 rounded-md border border-border px-3 py-2 font-mono text-sm break-all">
              <CopyText value={(nextBrowserKey ?? apiKey) as string} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              The service keeps only the key&apos;s hash; this browser keeps a copy for this page. If the key leaks it
              can do what the policy permits and nothing else, and you can replace it here under &quot;Which keys run
              the wallet?&quot;.
            </p>
            <HandOff />
          </section>
          )}
        </div>
      </div>
    );
  }

  // A filed change is the policy the keystore stated when it was filed, and
  // nothing else: the form is closed until it is stored or abandoned.
  if (pendingWrite) {
    return (
      <div className="w-full">
        <PageHeader {...HEADER} badge={statusBadge} />
        {error && (
          <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 p-3">
            <p className="text-sm text-destructive-text">{error}</p>
          </div>
        )}
        {notice && (
          <div className="mb-4 rounded-md border border-info/30 bg-info/10 p-3">
            <p className="text-sm text-info">{notice}</p>
          </div>
        )}
        <PendingChange
          filed={pendingWrite}
          locked="The policy on chain"
          stated="this wallet"
          note={
            approvedPrepared && (
              <p className="mt-3 text-xs text-muted-foreground">
                Your wallet signs one transaction that stores the approved policy on chain
                {pendingWrite.unfreeze ? ' and lifts the freeze' : ''}. It holds{' '}
                {depositNear(approvedPrepared.depositYocto)} NEAR as the policy&apos;s storage, which comes back to you when the policy is deleted.
              </p>
            )
          }
          action={
            approvedPrepared ? (
              <button
                type="button"
                onClick={() => handleStore(approvedPrepared)}
                disabled={submitting}
                className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-50"
              >
                {submitting ? 'Waiting for your wallet…' : 'Sign and store'}
              </button>
            ) : (
              <CheckVotesButton checking={pickingUp} disabled={pickingUp} onClick={handleCheckVotes} />
            )
          }
          onAbandon={() => {
            setPendingWrite(null);
            setApprovedPrepared(null);
            setError(null);
            setNotice(`The change filed as approval ${pendingWrite.approvalId} was abandoned on this page; nothing was stored. A vote on it stores nothing without your transaction.`);
          }}
          abandonDisabled={submitting || pickingUp}
        >
          {' '}Once they have voted, one transaction from your wallet stores the policy below for{' '}
          <AgentChip account={walletInfo.address} className="font-mono" /> under your account, replacing the current one
          {pendingWrite.unfreeze && <strong>, and lifts the freeze of the wallet</strong>}.
        </PendingChange>
      </div>
    );
  }

  // The engine that reads `approval.auto_up_to` and `addresses.unlisted` runs
  // on testnet only; mainnet's would ignore both. Shown where they are read.
  const approvalRulesLive = network === 'testnet';

  const approval = (
    <ApprovalSection
      settings={approvalSettings}
      onChange={setApprovalSettings}
      onRequireOff={() => {
        if (policyForm.ask_unlisted) setPolicyForm({ ...policyForm, ask_unlisted: false });
      }}
      tokenKeys={policyForm.token_limits.map((row) => row.token.trim())}
      tokenLabel={tokenLabel}
      live={approvalRulesLive}
      askUnlisted={
        approvalRulesLive && policyForm.address_mode === 'whitelist' ? (
          <AskUnlisted checked={policyForm.ask_unlisted} onChange={(on) => setPolicyForm({ ...policyForm, ask_unlisted: on })} />
        ) : null
      }
    />
  );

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
      {deletedPolicyVersion !== null && (
        <div className="mb-4 rounded-md border border-destructive/50 bg-destructive/10 p-3">
          <p className="text-sm text-destructive-text">
            This wallet holds no policy now, but a policy was stored for it and deleted (policy version{' '}
            {deletedPolicyVersion}). While it stood, whoever stored it could let the agent call the NEAR Intents
            contract, and a key added to the wallet&apos;s NEAR Intents account that way keeps working under any policy
            you store now, a freeze included. If you did not store and delete that policy yourself, do not fund this
            wallet: create a new one.
          </p>
        </div>
      )}

      <InertCapabilities
        capabilities={inertCapabilities}
        subject="The stored policy"
        refused={(one) => `the wallet has been refusing ${one ? 'it' : 'them'}`}
      />

      <AddRequestNotice
        request={addRequest}
        requested={requestedAddresses}
        words={{ from: '', list: 'the list', policy: 'This policy', payer: 'the wallet', store: 'the policy' }}
      />

      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
      <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <span className="text-muted-foreground">
          Agent wallet <AgentChip account={walletInfo.address} className="font-mono" />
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
            {walletInfo.vault_id
              ? `vault ${walletInfo.vault_id}`
              : walletInfo.exit_owner
                ? `owner exit of ${walletInfo.exit_owner.account_id}, generation ${walletInfo.exit_owner.generation}`
                : 'OutLayer vault'}
          </span>
          <InfoHint
            text={
              walletInfo.vault_id
                ? 'The wallet’s keys derive from your own vault: recoverable through cessation or unilateral exit.'
                : walletInfo.exit_owner
                  ? 'The wallet’s keys derive from its owner’s master: the owner takes them out of OutLayer through the owner exit, with or without OutLayer.'
                  : 'The wallet’s keys derive from OutLayer’s master secret inside the enclave, and this wallet has no exit. A wallet owned by your NEAR account (Owner exit) or under a vault of your own can be taken out with its keys, with or without OutLayer.'
            }
          />
        </span>
      </div>

      {existingPolicy === false && (
        <StartPicker
          heading="Start from"
          value={start}
          onChoose={chooseStart}
          about={{
            protected: `The form below is filled in for you: the agent pays only you and the addresses you add, up to ${protectedDailyWords(network === 'mainnet')}. Change anything you like.`,
            custom: 'The form below starts empty: nothing is restricted until you add the rules yourself.',
          }}
          className="mb-6"
        />
      )}

        {existingPolicy && ((lockPolicy && requireApproval) || policyFrozen || storedFrozen) && (
          <div className={`mb-6 max-w-3xl rounded-lg border p-4 ${storedFrozen ? 'border-info/40 bg-info/5' : 'border-border bg-card'}`}>
            {storedFrozen && (
              <p className="mb-3 text-sm text-foreground">
                This wallet is frozen by its policy: it starts no operation until a policy change lifts the freeze
                {chain?.status === 'owned' && chain.locked ? ', and that change waits for the approvers’ quorum' : ''}.
              </p>
            )}
            <label className="flex items-start gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={policyFrozen}
                onChange={(e) => setPolicyFrozen(e.target.checked)}
                disabled={jsonEdited}
                className="mt-0.5 h-4 w-4 accent-accent"
              />
              <span>
                Freeze the wallet in its policy
                <span className="block text-xs text-muted-foreground">
                  While on, the wallet starts no operation. The freeze on Wallets is your instant brake: your account sets it
                  alone, and lifts it alone only while the policy is not locked. This one is part of the policy, so on a
                  locked policy setting it and lifting it both wait for the approvers&apos; quorum, in which you have no
                  vote.
                  {jsonEdited && ' The JSON was edited by hand: its `frozen` is what will be stored.'}
                </span>
              </span>
            </label>
          </div>
        )}

        {chain?.status === 'owned' && chain.locked && chain.frozen && (
          <div className="mb-6 max-w-3xl rounded-lg border border-info/40 bg-info/5 p-4">
            <p className="mb-3 text-sm text-foreground">
              You froze this wallet on Wallets, and its policy is locked: your account does not lift that freeze alone.
            </p>
            <label className="flex items-start gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={liftFreeze}
                onChange={(e) => setLiftFreeze(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-accent"
              />
              <span>
                Lift the freeze with this change
                <span className="block text-xs text-muted-foreground">
                  The approvers vote on lifting it together with the policy below, and the lock stays. Once their quorum
                  approves and you store the change, the wallet starts operations again under that policy.
                </span>
              </span>
            </label>
          </div>
        )}

        <WalletPolicyForm
          policyForm={policyForm}
          onChange={setPolicyForm}
          ownerAccount={owner}
          walletAccount={walletInfo.address}
          tokens={tokens}
          apiKeyHash={apiKeyHash}
          knownKeyHashes={knownKeyHashes}
          onSaveKey={apiKey ? setNextBrowserKey : undefined}
          browserKeyDropped={dropBrowserKey}
          onDropBrowserKey={setDropBrowserKey}
          approval={approval}
          jsonEditor={
            <PolicyJsonEditor
              policyJsonText={policyJsonText}
              onChangeText={(text) => { setPolicyJsonText(text); setJsonEdited(true); }}
              jsonEdited={jsonEdited}
              onReset={resetJson}
            />
          }
        />
        </div>

        <aside className="min-w-0 rounded-lg border border-border bg-card p-4 [overflow-wrap:anywhere] xl:sticky xl:top-[4.5rem] xl:max-h-[calc(100vh-5.5rem)] xl:overflow-y-auto">
          <h2 className="text-sm font-semibold text-foreground">With this policy, the key</h2>
          {jsonEdited ? (
            <p className="mt-2 text-xs text-muted-foreground">
              The JSON was edited by hand, so this summary no longer describes what will be stored. Reset it from the form
              under &quot;Policy as JSON&quot; to see it again.
            </p>
          ) : (
            <>
              {policyFrozen && (
                <p className="mt-2 text-sm font-medium text-info">
                  Frozen by this policy: the key starts no operation while it holds, whatever is listed below.
                </p>
              )}
              <PolicySummaryList summary={summary} headed />
            </>
          )}

          <div className="mt-4 border-t border-border pt-4">
            {(policyProblem || prepareError) && (
              <p className="mb-3 text-sm text-destructive-text">{policyProblem || prepareError}</p>
            )}
            {ready && (
              <p className="mb-2 text-xs text-muted-foreground">
                Your wallet signs one transaction that stores the policy on chain. It holds {depositNear(ready.depositYocto)} NEAR as the
                policy&apos;s storage, which comes back to you when the policy is deleted.
              </p>
            )}
            {ready ? (
              <button
                type="button"
                onClick={() => handleStore(ready)}
                disabled={submitting}
                className="w-full rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-50"
              >
                {submitting ? 'Waiting for your wallet…' : 'Sign and store'}
              </button>
            ) : (
              <>
                <p className="mb-2 text-xs text-muted-foreground">
                  The enclave encrypts and signs the policy{existingPolicy ? ' change' : ''}. Nothing opens your wallet yet.
                </p>
                <button
                  type="button"
                  onClick={() => runPrepare(policyJsonText)}
                  disabled={preparing || !!policyProblem || !!pendingWrite}
                  className="w-full rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-50"
                >
                  {preparing ? 'Preparing…' : 'Prepare'}
                </button>
              </>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              One transaction from <span className="font-mono">{owner}</span> stores this policy for the wallet
              {existingPolicy ? ', replacing the current one' : ''}. Nothing opens your wallet before you press the
              button.
            </p>
            {!existingPolicy && (
              <p className="mt-2 text-xs text-muted-foreground">
                The first policy binds the wallet shown, <AgentChip account={walletInfo.address} className="font-mono" />,
                to your account: check it is your agent&apos;s before you sign.
              </p>
            )}
            <TransactionFold>
              <li>
                Stores the policy, encrypted to the keystore enclave, in <span className="font-mono">{contractId}</span>{' '}
                under the wallet&apos;s key <span className="break-all font-mono">ed25519:{walletInfo.address}</span>.
              </li>
              <li>
                Makes <span className="font-mono">{owner}</span> the owner: the account that can change or remove the
                policy and freeze the wallet{lockPolicy && requireApproval ? ' — changes and removal wait for the approvers’ quorum' : ''}.
              </li>
              <li>
                The stored text is ciphertext anyone can see and only the enclave can open. A holder of one of the
                wallet&apos;s API keys reads the policy through the API.
              </li>
              <li>The storage deposit is returned when the policy is removed.</li>
              <li>
                To undo: store another policy here, or remove it on{' '}
                <Link href="/wallet/manage" className="text-accent-text underline">Wallets</Link> — the wallet is then
                without limits again.
              </li>
            </TransactionFold>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Where the key goes, for an agent on a host or on the owner's machine. */
function HandOff() {
  const [host, setHost] = useState<'hosted' | 'local'>('hosted');
  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-2">
        {([
          ['hosted', 'My agent runs on a host (Railway, Fly, a server)'],
          ['local', 'My agent runs on my machine (Claude Code, Cursor)'],
        ] as const).map(([kind, label]) => (
          <button
            key={kind}
            type="button"
            aria-pressed={host === kind}
            onClick={() => setHost(kind)}
            className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
              host === kind ? 'border-accent bg-accent text-on-accent' : 'border-border-strong text-foreground hover:border-accent hover:text-accent-text'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-foreground">
        {host === 'hosted' ? (
          <li>
            Add the key to the service as a variable named <code className="rounded bg-card-muted px-1">OUTLAYER_WK</code>{' '}
            (on Railway: the service, Variables, New Variable). Do not put it in the repository or the prompt.
          </li>
        ) : (
          <li>
            Put the key in the agent&apos;s environment as <code className="rounded bg-card-muted px-1">OUTLAYER_WK</code>:{' '}
            <code className="rounded bg-card-muted px-1">export OUTLAYER_WK=wk_…</code> in the shell that starts it.
          </li>
        )}
        <li>
          Give the agent the skill; it reads the key from <code className="rounded bg-card-muted px-1">OUTLAYER_WK</code>.
          <div className="mt-2">
            <SkillUrlBox url={SKILL_URL} />
          </div>
        </li>
        <li>
          When the agent needs to pay an address that is not on the list, it sends you a link to this page with the
          address filled in. You check it and sign.
        </li>
      </ol>
    </div>
  );
}
