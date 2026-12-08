'use client';

import { Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { KeyPair } from '@near-js/crypto';
import { PageHeader } from '@/components/ui/page-header';
import { useNearWallet } from '@/contexts/NearWalletContext';
import { SkillUrlBox } from '@/components/ui/skill-url-box';
import { Working } from '@/components/wallet/OwnerPageParts';
import { getCoordinatorApiUrl } from '@/lib/api';
import { getVaultNetworkConfig } from '@/lib/vault';
import {
  AGENT_ACCOUNT_DEPOSIT_YOCTO,
  AGENT_KEY_NONCE,
  AGENT_KEY_RECIPIENT,
  HANDOVER_RECIPIENT,
  PAGE_KEY_FUNDING_YOCTO,
  WALLET_CONTRACT_CODE_HASH,
  WALLET_STANDARD,
  agentKeyMessage,
  agentKeySeed,
  handoverMessage,
  handoverNonce,
  createAccountActions,
  accountExists,
  closePageKey,
  otherKeyRefusal,
  setupCanName,
  toHex,
  type CurrentContract,
  isFullAccessKey,
  createDeterministicAccount,
  fromBase58,
  hasAccessKey,
  PageKeyClosed,
  deterministicAccount,
  fromBase64,
  fundPageKeyActions,
  implicitAccountOf,
  installActions,
  installAndDropKeyActions,
  isSubAccountName,
  keyHash,
  pairText,
  publicKeyOfSeed,
  recipientKeyOfLink,
  sealAgentKey,
  sendAsAccount,
  setupLink,
  toBase64,
  verifyNep413,
  verifyTeeKey,
  viewPair,
  type TeeKeyAnswer,
} from '@/lib/wallet-contract';
import {
  AccountOptions,
  ConnectScreen,
  CreateScreen,
  Details,
  GiveKeyScreen,
  Failure,
  ReadyScreen,
  SignScreen,
  WrongAccountScreen,
  type Where,
} from './screens';

/**
 * Set up on-chain custody for an agent: the steps only its owner can take.
 *
 * An agent with on-chain custody keeps its main balance in a wallet contract:
 * a NEAR account that executes a request only under two ML-DSA-65 signatures,
 * the agent's key and a key in OutLayer's enclave. The agent opens a setup and
 * hands its owner a link to this page. Here the owner takes two steps, each one
 * button:
 *
 *   1. signs one message, whose signature is the agent's key;
 *   2. creates the agent's wallet: by default a new account with no key at its
 *      deterministic address (NEP-616), funded with an ordinary transfer to a
 *      one-time key of this page; or a sub-account of theirs, or their own
 *      account. After the owner's one wallet transaction the page installs the
 *      contract with its one-time key and hands the agent its key, sealed so
 *      that only the agent opens it: neither opens a wallet.
 *
 * A wallet that has a wallet contract already moves its agent to an account
 * only with the owner's word: after step 2's work the owner signs a message
 * naming the account and the agent's key, and only then is the key handed
 * over. The API key that opened the setup does not move the agent alone.
 *
 * A wallet prompt comes only from a click, and the button's label says what it
 * does. A refused wallet leaves the page on the same step. Before every action
 * the setup is asked again, so a link someone else used stops the page.
 */

/** The setup as the API answers it. The hash of the TEE's key comes with the keystore's statement of it. */
interface Setup extends TeeKeyAnswer {
  wallet_id: string;
  owner: string;
  /** The agent's one-time X-Wing public key, in base64: used only when its SHA3-256 is the link's `to`. */
  recipient_public_key: string;
  agent_key_request: { message: string; recipient: string; nonce_base64: string };
  /** The wallet contract the wallet has already: a setup of it hands its agent key over again. */
  current_contract: CurrentContract | null;
}

/** The owner's NEP-413 signature of a hand-over, as the API takes it. */
type OwnerWord = { public_key: string; signature: string };

const SKILL_URL = 'https://skills.outlayer.ai/agent-custody/SKILL.md';
const near = (yocto: bigint) => (Number(yocto / BigInt(1e21)) / 1000).toString();
const NOT_THE_LINKS_KEY =
  "Do not go on: the key this setup would seal your agent's key to is not the one your agent's link names. Nothing was signed or sent; ask the agent for a new link.";


// The setup link, read from the fragment (`to=<hash>&setup=<token>`): the page
// takes it out of the address bar right after and keeps this value. A new link
// opened in the same tab (only its fragment changes) replaces it, and the steps
// start again.
let linkOfThisLoad: string | null = null;
const linkInHash = () => {
  const fragment = window.location.hash.slice(1);
  return setupLink(fragment).token ? fragment : null;
};
const readLink = () => (linkOfThisLoad ??= linkInHash() ?? '');
const subscribeLink = (changed: () => void) => {
  const onHash = () => {
    const next = linkInHash();
    if (next && next !== linkOfThisLoad) {
      linkOfThisLoad = next;
      changed();
    }
  };
  window.addEventListener('hashchange', onHash);
  return () => window.removeEventListener('hashchange', onHash);
};

function Inner({ token, to, linkError }: { token: string | null; to: string | null; linkError: string | null }) {
  const { accountId, isConnected, connect, signAndSendTransaction, signMessage, network, rpcUrl } = useNearWallet();
  const coordinator = getCoordinatorApiUrl();

  // The token names the setup and lets its holder finish it, and `to` is the
  // hash of the agent's one-time key the owner's signature is sealed to, both
  // from the link's fragment: a fragment is sent to no server, so neither
  // reaches a log, proxy or link preview, and the hash comes from the agent,
  // not from the API.
  const tokenError = token ? linkError : null;
  const [setup, setSetup] = useState<Setup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [where, setWhere] = useState<Where>('deterministic');
  const [name, setName] = useState('agent');

  // What each step leaves for the next. The owner's signature and its key are
  // what the agent gets: it derives its key from them itself.
  type OwnerSignature = { signature: Uint8Array; publicKey: Uint8Array };
  const [ownerSignature, setOwnerSignature] = useState<OwnerSignature | null>(null);
  // The agent's public key, as the API records it; the pair holds its hash.
  const [agentKey, setAgentKey] = useState<Uint8Array | null>(null);
  const [pair, setPair] = useState<string | null>(null);
  // The root of the enclave's key, as the keystore's statement that was verified names it.
  const [root, setRoot] = useState<string | null>(null);
  const [ownerKey, setOwnerKey] = useState<string | null>(null);
  const [pageKey, setPageKey] = useState<KeyPair | null>(null);
  const [created, setCreated] = useState(false);
  const [installed, setInstalled] = useState(false);
  // A wallet that has a wallet contract: the account step 2 hands the key over
  // for, found on chain; a signature that makes another agent key, held back
  // until the owner signs again or chooses a new contract; that choice.
  const [target, setTarget] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState<{ why: string; signed: OwnerSignature; agentKey: Uint8Array; pair: string; root: string; ownerKey: string } | null>(null);
  const [replacing, setReplacing] = useState(false);
  // The account the setup was finished with: the one this page computed and
  // read on chain, never one an API answer names.
  const [finished, setFinished] = useState<string | null>(null);
  const done = finished !== null;
  const [copied, setCopied] = useState(false);
  // The owner and the wallet of the first answer: the whole flow is for them.
  const pinned = useRef<{ owner: string; walletId: string } | null>(null);

  // Out of the address bar, the history and any referrer once read.
  useEffect(() => {
    if (!token) return;
    try {
      window.history.replaceState(null, '', window.location.pathname);
    } catch {
      // The token still works; it stays in the address bar.
    }
  }, [token]);

  useEffect(() => {
    if (!token || tokenError) return;
    let cancelled = false;
    (async () => {
      setError(null);
      try {
        const r = await fetch(`${coordinator}/wallet/v1/contract/setup/owner`, {
          headers: { authorization: `Bearer ${token}` },
        });
        const body = await r.json().catch(() => ({}));
        if (cancelled) return;
        if (!r.ok) {
          setSetup(null);
          setError(
            r.status === 409
              ? 'This link was used already. If you did not finish it, do not go on: send nothing to the account it named, and ask the agent for a new link.'
              : r.status === 404
                ? `This link opens no setup on ${network}: it has expired, was replaced by a newer one, or belongs to the other network. Ask the agent for a new link, or switch the network above.`
                : body?.message || body?.error || `The setup could not be read (HTTP ${r.status}).`,
          );
          return;
        }
        // The first answer names the owner and the wallet of the whole flow.
        pinned.current ??= { owner: String(body.owner), walletId: String(body.wallet_id) };
        if (body.owner !== pinned.current.owner || body.wallet_id !== pinned.current.walletId) {
          setSetup(null);
          setError(
            `Do not go on: the setup now names ${String(body.owner)}'s wallet ${String(body.wallet_id)}, not ${pinned.current.owner}'s wallet ${pinned.current.walletId} it was opened for. Nothing was sent; ask the agent for a new link.`,
          );
          return;
        }
        // The key the API carries is the agent's only when the link names it.
        if (!to || !recipientKeyOfLink(String(body.recipient_public_key), to)) {
          setSetup(null);
          setError(NOT_THE_LINKS_KEY);
          return;
        }
        setSetup(body as Setup);
      } catch (e) {
        if (!cancelled) setError(`Could not reach the ${network} API (${e instanceof Error ? e.message : String(e)}).`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, to, tokenError, coordinator, network]);

  const owner = setup?.owner ?? '';
  const wrongAccount = !!setup && !!accountId && accountId !== owner;
  // A wallet that has a wallet contract keeps it, unless the owner chose a new
  // one: the account is the one step 1 found on chain for this signature. The
  // account on record is the API's word and names nothing by itself.
  const current = replacing ? null : (setup?.current_contract ?? null);
  const fixed = replacing ? null : target;
  const accountFor = (choice: Where, forPair: string | null) =>
    fixed
      ? fixed
      : choice === 'own-account'
        ? owner
        : choice === 'sub-account'
          ? `${name}.${owner}`
          : forPair
            ? deterministicAccount(forPair)
            : '';
  const agentAccount = accountFor(where, pair);
  const nameOk = where !== 'sub-account' || isSubAccountName(name);

  // Another account after step 1: what was found for the earlier one no longer holds.
  const choose = (choice: Where) => {
    setWhere(choice);
    setCreated(false);
    setInstalled(false);
  };

  const step = useCallback(async (label: string, work: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await work();
    } catch (e) {
      // A refused or failed signature leaves every earlier step as it was.
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }, []);

  // Before the owner's wallet sends anything, and before the key is handed
  // over: the setup is still open. A link someone else already used stops
  // here, with nothing sent.
  // Set once this page has sent its hand-over: only then is a 409 naming the
  // account its own finish, whose answer was lost, and not someone else's.
  const posted = useRef(false);
  // The setup as the last read answered it: what a step judges by, so that an
  // account the agent named while the page was open is seen.
  const fresh = useRef<Setup | null>(null);
  // Whether the wallet has a wallet contract on record, by the last read: its
  // agent moves only with the owner's word.
  const hasContract = () => !!(fresh.current ?? setup)?.current_contract;

  // Returns 'finished-here' when the setup is finished with the account this
  // page posted: its own hand-over, whose answer was lost.
  const requireOpen = async (madeHere?: string): Promise<'open' | 'finished-here'> => {
    const r = await fetch(`${coordinator}/wallet/v1/contract/setup/owner`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (r.ok) {
      const read = (await r.json().catch(() => null)) as Setup | null;
      if (read) {
        // The link was read for one owner and one wallet, and everything shown
        // and signed is for them: an answer naming others stops the flow.
        if (!pinned.current || read.owner !== pinned.current.owner || read.wallet_id !== pinned.current.walletId) {
          throw new Error(
            `Do not go on: the setup now names ${read.owner}'s wallet ${read.wallet_id}, not ${pinned.current?.owner ?? '?'}'s wallet ${pinned.current?.walletId ?? '?'} it was opened for. Nothing was sent; ask the agent for a new link.`,
          );
        }
        fresh.current = read;
        setSetup(read);
      }
      return 'open';
    }
    const body = await r.json().catch(() => ({}));
    if (r.status === 409 && madeHere && posted.current && String(body?.message ?? '').includes(`\`${madeHere}\``)) {
      return 'finished-here';
    }
    throw new Error(
      r.status === 409
        ? 'Do not go on: this link was used already. Send nothing to the account it named, and ask the agent for a new link.'
        : body?.message || `The setup could not be read (HTTP ${r.status}).`,
    );
  };

  const deriveKey = () =>
    step('key', async () => {
      if (!setup) return;
      setMismatch(null);
      // The page signs the message it computes, never one it is handed.
      const message = agentKeyMessage(setup.owner, setup.wallet_id);
      const request = setup.agent_key_request;
      if (request.message !== message || request.recipient !== AGENT_KEY_RECIPIENT || request.nonce_base64 !== toBase64(AGENT_KEY_NONCE)) {
        throw new Error('The API asks for another message than this page signs. Nothing was signed.');
      }
      const signed = await signMessage({ message, recipient: AGENT_KEY_RECIPIENT, nonce: toBase64(AGENT_KEY_NONCE) });
      if (!signed) throw new Error('The wallet returned no signature.');
      if (signed.accountId !== setup.owner) throw new Error(`The message was signed by ${signed.accountId}, not by ${setup.owner}.`);
      // The agent's key follows from this signature, and so from the key that
      // made it: it has to be a key of the account that stays, not an app's
      // function-call key that is removed when the app signs out.
      if (!(await isFullAccessKey(rpcUrl, setup.owner, signed.publicKey))) {
        throw new Error(
          `The message was signed with ${signed.publicKey}, which is not a full-access key of ${setup.owner}. Sign with your account's own key: you need the same key to make the agent's key again.`,
        );
      }
      // The page checks the signature itself, over the message it built: the
      // agent checks the same bytes, so a wallet that signs another format is
      // stopped here, before anything is sent.
      const signature = fromBase64(signed.signature);
      const signerKey = signed.publicKey.startsWith('ed25519:') ? fromBase58(signed.publicKey.slice('ed25519:'.length)) : null;
      if (!signerKey || !(await verifyNep413(signerKey, signature, message, AGENT_KEY_RECIPIENT, AGENT_KEY_NONCE))) {
        throw new Error(
          "Your wallet's signature is not a standard NEP-413 signature of this message, so your agent could not make its key from it. Nothing was sent. Sign with another wallet that holds a full-access key of your account.",
        );
      }
      const ownerSigned = { signature, publicKey: signerKey };
      const agentSeed = agentKeySeed(signature, setup.owner, setup.wallet_id);
      const agentPublicKey = publicKeyOfSeed(agentSeed);
      agentSeed.fill(0);
      const agentKeyHash = toHex(keyHash(agentPublicKey));
      // The enclave's key only as an approved keystore of this network's DAO
      // stated its hash for this owner and wallet: the API carries it and could swap it.
      const teeKeyHash = await verifyTeeKey(rpcUrl, getVaultNetworkConfig(network).keystoreDaoId, setup.owner, setup.wallet_id, setup);
      const derived = pairText(keyHash(agentPublicKey), teeKeyHash);
      const statedRoot = setup.root;
      // Here, with no wallet to follow: step 2 opens the wallet first thing.
      await requireOpen();
      // Everything is read before anything is kept: a step that fails here
      // leaves step 1 to be signed again, and step 2 closed.
      const recorded = replacing ? null : (fresh.current?.current_contract ?? null);
      let handTo: string | null = null;
      let refusal: string | null = null;
      if (recorded && recorded.agent_key_hash === agentKeyHash) {
        if (!setupCanName(recorded.account_id, setup.owner, derived)) {
          throw new Error(
            `${recorded.account_id} is not an account this page can check: it is not the address this page derives for these keys on the build it knows. So this page cannot give its key again. Nothing was sent.`,
          );
        }
        if ((await viewPair(rpcUrl, recorded.account_id)) === derived) {
          handTo = recorded.account_id;
        } else {
          refusal = `${recorded.account_id} no longer answers with this wallet's pair of keys on chain: its contract was replaced or removed. Nothing was sent.`;
        }
      } else if (recorded) {
        // A contract this key made before is the owner's own: the key goes to it.
        for (const account of [deterministicAccount(derived), setup.owner]) {
          if ((await viewPair(rpcUrl, account)) === derived) {
            handTo = account;
            break;
          }
        }
        if (!handTo) refusal = otherKeyRefusal(recorded, agentKeyHash, setup.owner, signed.publicKey);
      } else if ((await viewPair(rpcUrl, accountFor(where, derived))) === derived) {
        // An account that already runs the wallet contract with this pair has
        // nothing left to install: the key is handed to the agent again.
        handTo = accountFor(where, derived);
      }
      if (refusal) {
        setMismatch({ why: refusal, signed: ownerSigned, agentKey: agentPublicKey, pair: derived, root: statedRoot, ownerKey: signed.publicKey });
        return;
      }
      setMismatch(null);
      setOwnerSignature(ownerSigned);
      setAgentKey(agentPublicKey);
      setPair(derived);
      setRoot(statedRoot);
      setOwnerKey(signed.publicKey);
      if (handTo) {
        setTarget(handTo);
        setCreated(true);
        setInstalled(true);
      }
    });

  // Back to step 1 while nothing was sent: the owner signs again, with this or another key.
  const restart = () => {
    setReplacing(false);
    setMismatch(null);
    setOwnerSignature(null);
    setAgentKey(null);
    setPair(null);
    setRoot(null);
    setOwnerKey(null);
    setTarget(null);
    setCreated(false);
    setInstalled(false);
  };

  // The owner's choice after a signature of another key: a new wallet contract
  // for this key. The contract on record and its funds stay where they are.
  const replaceContract = () => {
    if (!mismatch) return;
    setReplacing(true);
    setOwnerSignature(mismatch.signed);
    setAgentKey(mismatch.agentKey);
    setPair(mismatch.pair);
    setRoot(mismatch.root);
    setOwnerKey(mismatch.ownerKey);
    // a new contract starts from nothing made: no account of an earlier try is carried over
    setTarget(null);
    setCreated(false);
    setInstalled(false);
    setMismatch(null);
  };

  // With the page's one-time key, after the owner's transaction: the wallet
  // contract on a new account. Opens no wallet. On a 0s account the key's own
  // account is closed to the owner whatever happens, unless a retry may use it.
  const install = async (key: KeyPair, account: string, choice: Where) => {
    if (!pair) return;
    try {
      await requireOpen();
    } catch (e) {
      if (choice === 'deterministic') await closePageKey(rpcUrl, key, owner).catch(() => false);
      throw e;
    }
    if ((await viewPair(rpcUrl, account)) === pair) {
      if (choice === 'deterministic') await closePageKey(rpcUrl, key, owner).catch(() => false);
      setInstalled(true);
      return;
    }
    if (choice === 'deterministic') {
      await createDeterministicAccount(rpcUrl, key, owner, pair);
    } else {
      await sendAsAccount(rpcUrl, account, key, installAndDropKeyActions(pair, key.getPublicKey().toString(), ownerKey));
    }
    if ((await viewPair(rpcUrl, account)) !== pair) {
      throw new Error(`${account} does not answer with the pair of keys yet. Press the button again in a few seconds.`);
    }
    setInstalled(true);
  };

  // The owner's signature and its key, sealed to the one-time key the agent
  // made (the key whose hash is the link's `to`), left with the account's name
  // and the agent's public key. Opens no wallet.
  // The account is the page's own: one a setup of this owner can name for the
  // verified pair, answering with that pair on chain. It is what is shown as
  // ready, whatever the API answers.
  const handOver = async (account: string, word: OwnerWord | null) => {
    if (!setup || !ownerSignature || !agentKey || !pair) return;
    if (!to) throw new Error("This link names no key to seal your agent's key to. Nothing was sent.");
    if (!setupCanName(account, setup.owner, pair)) {
      throw new Error(`Do not go on: ${account} is not an account of ${setup.owner} or the address of this wallet's pair of keys. Nothing was sent.`);
    }
    if ((await viewPair(rpcUrl, account)) !== pair) {
      throw new Error(`Do not go on: ${account} does not answer with this wallet's pair of keys on chain. Nothing was sent.`);
    }
    if ((await requireOpen(account)) === 'finished-here') {
      setFinished(account);
      return;
    }
    // The key as the last read carries it, held to the link again.
    const recipient = recipientKeyOfLink(String(fresh.current?.recipient_public_key), to);
    if (!recipient) throw new Error(NOT_THE_LINKS_KEY);
    const sealed = await sealAgentKey(recipient, ownerSignature.signature, ownerSignature.publicKey, setup.wallet_id);
    posted.current = true;
    const r = await fetch(`${coordinator}/wallet/v1/contract/setup/owner`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({
        account_id: account,
        agent_public_key: toBase64(agentKey),
        sealed_agent_key: toBase64(sealed),
        ...(word ? { owner_signature: word } : {}),
      }),
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body?.message || body?.error || `The setup was not finished (HTTP ${r.status}).`);
    // The API's answer names nothing: another account in it is refused, and
    // no address is shown to fund.
    if (body?.account_id !== undefined && body.account_id !== account) {
      throw new Error(
        `Do not go on: the API answered with the account ${String(body.account_id)}, not ${account} this page set up. Send nothing to the account it named, and ask the agent for a new link.`,
      );
    }
    // The signature is the agent's key: the page keeps it no longer than the hand-over.
    ownerSignature.signature.fill(0);
    setOwnerSignature(null);
    setMismatch(null);
    setFinished(account);
  };

  // Whether the owner's transaction is on chain, read from the chain and not
  // from the wallet's answer: up to `tries` reads two seconds apart.
  const landed = async (key: KeyPair | null, account: string, choice: Where, tries: number): Promise<boolean> => {
    for (let i = 0; i < tries; i++) {
      const on = await (async () => {
        try {
          return !key
            ? (await viewPair(rpcUrl, account)) === pair
            : choice === 'sub-account'
              ? await hasAccessKey(rpcUrl, account, key.getPublicKey().toString())
              : await accountExists(rpcUrl, implicitAccountOf(key));
        } catch {
          return false;
        }
      })();
      if (on) return true;
      if (i + 1 < tries) await new Promise((r) => setTimeout(r, 2000));
    }
    return false;
  };

  // The one click of step 2: the owner's one wallet transaction first, then the
  // page's own work, all for the account and the choice of the moment of the
  // click. Pressed again after a failure, it goes on from what the chain
  // shows; the wallet is asked again only if its transaction is not there.
  const createWallet = () =>
    step('create', async () => {
      if (!pair) return;
      if (!nameOk) throw new Error('Choose a name for the new account first. Nothing was sent.');
      // A wallet that has a contract gets no second one but by the owner's choice.
      if (current && !(created && installed)) {
        throw new Error(`This wallet has its wallet contract, ${current.account_id}. Nothing was sent.`);
      }
      const choice = where;
      const account = agentAccount;
      const own = choice === 'own-account';
      const key = own ? null : (pageKey ?? KeyPair.fromRandom('ed25519'));
      if (key && key !== pageKey) setPageKey(key);
      let isCreated = created;
      if (!isCreated) {
        // own account: the install itself; a sub-account: created with the page's
        // key and the owner's; a 0s account: NEAR for the page's key
        const [receiverId, actions] = !key
          ? [account, installActions(pair)]
          : choice === 'sub-account'
            ? [account, createAccountActions(key.getPublicKey().toString(), ownerKey)]
            : [implicitAccountOf(key), fundPageKeyActions()];
        setBusy('wallet');
        let refused: unknown = null;
        try {
          await signAndSendTransaction({ receiverId, actions });
        } catch (e) {
          refused = e;
        }
        // a refused wallet: a short look; an answered one: time to be final
        if (!(await landed(key, account, choice, refused ? 2 : 6))) {
          if (choice === 'sub-account' && (await viewPair(rpcUrl, account)) === pair) {
            // this key's own contract, from an earlier setup: the key goes to it
            setCreated(true);
            setInstalled(true);
            if (hasContract()) return;
            setBusy('hand');
            await handOver(account, null);
            return;
          }
          if (choice === 'sub-account' && (await accountExists(rpcUrl, account))) {
            throw new Error(
              `${account} exists already, from an earlier attempt. Delete it in your wallet, or choose another name under Other options.`,
            );
          }
          throw refused ?? new Error("Your wallet's transaction is not on chain. Press the button again.");
        }
        isCreated = true;
        setCreated(true);
      }
      let isInstalled = installed || own;
      if (own) setInstalled(true);
      if (!isInstalled && key) {
        setBusy('install');
        try {
          await install(key, account, choice);
        } catch (e) {
          if (e instanceof PageKeyClosed) {
            // the NEAR is back with the owner: the next click funds a new key
            setCreated(false);
            setPageKey(null);
          }
          throw e;
        }
        isInstalled = true;
      }
      // A wallet that has a contract: the owner's word is the next click.
      if (isCreated && isInstalled && !hasContract()) {
        setBusy('hand');
        await handOver(account, null);
      }
    });

  // The owner's word on the hand-over, for a wallet that has a wallet contract:
  // the account on record moves only with it. The wallet is the first thing
  // the click waits on.
  const giveKey = () =>
    step('word', async () => {
      if (!setup || !agentKey || !token) return;
      const account = agentAccount;
      const message = handoverMessage(setup.owner, setup.wallet_id, account, toHex(keyHash(agentKey)));
      const signed = await signMessage({ message, recipient: HANDOVER_RECIPIENT, nonce: toBase64(handoverNonce(token)) });
      if (!signed) throw new Error('The wallet returned no signature. Nothing was sent.');
      if (signed.accountId !== setup.owner) throw new Error(`The message was signed by ${signed.accountId}, not by ${setup.owner}. Nothing was sent.`);
      setBusy('hand');
      await handOver(account, { public_key: signed.publicKey, signature: signed.signature });
    });

  const handOnly = created && installed;
  // The contract the wallet has now, when step 2 moves the agent off it.
  const recordedAccount = setup?.current_contract?.account_id ?? null;
  const movesOff = recordedAccount && (replacing || agentAccount !== recordedAccount) ? recordedAccount : null;
  const costOfStep2 =
    (handOnly
      ? `${agentAccount} is set up already. Nothing is sent: the page gives your agent its key again.`
      : where === 'deterministic'
        ? `Your wallet sends ${near(PAGE_KEY_FUNDING_YOCTO)} NEAR for the fees; most of it comes back to you.`
        : where === 'sub-account'
          ? `Your wallet creates ${agentAccount} with ${near(AGENT_ACCOUNT_DEPOSIT_YOCTO)} NEAR for its storage and, for this one step, two full-access keys on it: yours and a one-time key of this page. The page installs the contract with its key and removes both keys in the same transaction.`
          : `Your wallet installs the wallet contract on ${owner}. Your own keys stay on it and can still move everything there without the two signatures; you remove the contract by deploying another.`) +
    (!handOnly && where === 'deterministic' ? ' The account has no keys: the contract on it cannot be changed or removed, by you or by OutLayer.' : '') +
    (!handOnly && where === 'sub-account' ? ' After that the account has no keys: the contract on it cannot be changed or removed, by you or by OutLayer.' : '') +
    (movesOff ? ` Your agent moves from ${movesOff} to ${agentAccount}; the funds in ${movesOff} stay there.` : '');
  const step2Label =
    busy === 'wallet'
      ? 'Waiting for your wallet…'
      : busy === 'install'
        ? 'Creating the wallet…'
        : busy === 'hand'
          ? 'Handing the key to your agent…'
          : handOnly
            ? movesOff
              ? `Move your agent to ${agentAccount}`
              : 'Give the key to your agent'
            : created
              ? // the owner's transaction is on chain: the page's own work is left, no wallet
                where === 'deterministic'
                ? 'Create the wallet'
                : `Create ${agentAccount}`
              : where === 'deterministic'
                ? 'Sign and create the wallet'
                : where === 'sub-account'
                  ? `Sign and create ${agentAccount}`
                  : `Sign and install on ${owner}`;

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(finished ?? '');
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const options =
    !created && !pageKey && !current ? (
      <AccountOptions
        where={where}
        choose={choose}
        name={name}
        setName={setName}
        nameOk={nameOk}
        owner={owner}
        depositNear={near(AGENT_ACCOUNT_DEPOSIT_YOCTO)}
        disabled={!!busy}
      />
    ) : null;
  const stage = done
    ? 'ready'
    : !setup
      ? null
      : !isConnected
        ? 'connect'
        : wrongAccount
          ? 'wrong'
          : pair
            ? handOnly && recordedAccount
              ? 'give'
              : 'create'
            : 'sign';

  return (
    <div className="space-y-4">
      {token === '' && (
        <div className="max-w-3xl space-y-4">
          <p className="text-sm text-muted-foreground">This page opens from the link your agent gives you. Ask the agent for the link.</p>
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              An agent that does not know how yet: give it this skill and ask it to set up on-chain custody.
            </p>
            <SkillUrlBox url={SKILL_URL} />
          </div>
        </div>
      )}
      {(error || tokenError) && <Failure>{error || tokenError}</Failure>}
      {token && !tokenError && !setup && !error && <Working>Reading the link…</Working>}

      {stage === 'connect' && setup && <ConnectScreen owner={setup.owner} onConnect={connect} />}
      {stage === 'wrong' && <WrongAccountScreen connected={accountId ?? ''} owner={owner} />}
      {stage === 'sign' && (
        <SignScreen
          busy={!!busy}
          waiting={busy === 'key'}
          signDisabled={!nameOk}
          onSign={deriveKey}
          mismatch={mismatch && setup?.current_contract ? { why: mismatch.why, account: setup.current_contract.account_id } : null}
          onReplace={replaceContract}
          options={options}
        />
      )}
      {stage === 'create' && (
        <CreateScreen
          title={handOnly ? "Give your agent its key" : "Create your agent's wallet"}
          cost={costOfStep2}
          label={step2Label}
          busy={!!busy}
          onCreate={createWallet}
          onBack={!created ? restart : null}
          options={replacing ? options : null}
        />
      )}
      {stage === 'give' && recordedAccount && (
        <GiveKeyScreen
          text={`This wallet has its wallet contract, ${recordedAccount}. Your wallet signs a message that names ${agentAccount} and your agent's key: only with it does your agent get its key${movesOff ? ` and move from ${movesOff}; the funds in ${movesOff} stay there` : ''}. Nothing is sent and nothing is paid.`}
          label={busy === 'word' ? 'Waiting for your wallet…' : busy === 'hand' ? 'Handing the key to your agent…' : movesOff ? `Sign and move your agent to ${agentAccount}` : 'Sign and give the key to your agent'}
          busy={!!busy}
          onGive={giveKey}
        />
      )}
      {stage === 'ready' && finished && setup && (
        <ReadyScreen
          account={finished}
          walletId={setup.wallet_id}
          copied={copied}
          onCopy={copyAddress}
          howItWorks={
            <ul className="list-disc space-y-2 pl-5 text-xs">
              {finished.startsWith('0s') && (
                <li>The wallet&apos;s address is an address, not a name: it is made from your agent&apos;s keys.</li>
              )}
              <li>
                {finished === setup?.owner
                  ? 'The wallet contract moves funds only under both signatures, and the enclave signs only what your rules allow. Your own keys stay on this account and can still move everything on it without them.'
                  : 'Funds sent to the wallet move only under both signatures, and the enclave signs only what your rules allow.'}
              </li>
              <li>
                Your agent&apos;s OutLayer wallet pays the fee of each move: keep 0.5 NEAR on it. A move is checked against 0.3
                NEAR of gas and spends about 0.0006 NEAR.
              </li>
              <li>
                To make the agent&apos;s key again, sign the same message on this page with a new link from the agent. To take
                everything out without OutLayer, use the owner&apos;s exit.
              </li>
            </ul>
          }
        />
      )}

      {(stage === 'sign' || stage === 'create' || stage === 'give') && setup && (
        <Details
          rows={[
            ['Owner', setup.owner],
            ["Agent's OutLayer wallet", setup.wallet_id],
            ['Network', network],
            ['Wallet contract', WALLET_CONTRACT_CODE_HASH],
            ['Its signatures', `${WALLET_STANDARD}: two ML-DSA-65 keys`],
            // the enclave's key only once the keystore's statement of it was checked (step 1)
            ...(pair
              ? ([
                  ["Agent's key (hash)", pair.slice(0, 64)],
                  ["Enclave's key (hash)", pair.slice(64)],
                  ['Root of the enclave\'s key', root ?? ''],
                  ['Its pair of key hashes', pair],
                  ['Its account', agentAccount],
                ] as Array<[string, string]>)
              : []),
          ]}
          note={
            where === 'deterministic' && !current ? (
              <>
                Step 2 sends the NEAR to a one-time key this page makes in this tab and stores nowhere. With it the page creates
                the wallet contract at its address (the hash of the published contract and the pair of key hashes above, so the account holds
                no key and runs nothing else), deletes the key&apos;s own account, and the rest of the NEAR returns to you.
              </>
            ) : null
          }
        />
      )}
    </div>
  );
}

function Gate() {
  const link = useSyncExternalStore(subscribeLink, readLink, () => null);
  const { token, to, refusal } = setupLink(link ?? '');
  return <Inner key={link ?? ''} token={link === null ? null : token} to={to} linkError={refusal} />;
}

export default function Page() {
  return (
    <div className="w-full">
      <PageHeader
        title="Set up your agent's wallet"
        description="Your agent keeps its funds in a wallet of its own on NEAR. The wallet contract moves funds only under two ML-DSA-65 signatures: your agent's, and OutLayer's enclave, which signs only what your rules allow."
      />
      <Suspense fallback={<Working>Loading…</Working>}>
        <Gate />
      </Suspense>
    </div>
  );
}
