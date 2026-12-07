/**
 * Agent On-chain custody: what the owner's page computes when it sets up a
 * wallet contract.
 *
 * A wallet contract is a NEAR account that executes a request only under two
 * ML-DSA-65 signatures: the agent's key and the wallet's key in OutLayer's
 * enclave (the standard `wallet-two-key-ml-dsa-65`). The owner installs it
 * with the hashes of the two public keys. The agent's key comes from one
 * signature of the owner's own key (the owner's wallet repeats it on request,
 * so the key needs no backup); the signature, with the key that made it, is
 * handed to the agent sealed with X-Wing to a one-time key the agent made,
 * and the agent derives its key from it.
 *
 * Every byte format here is held to the Rust implementation's vectors
 * (`custody-core`), in `test/wallet-contract.test.mjs`.
 */

import { type KeyPair, PublicKey } from '@near-js/crypto';
import { ed25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { keccak_256, sha3_256 } from '@noble/hashes/sha3.js';
import { ml_kem768_x25519 as xwing } from '@noble/post-quantum/hybrid.js';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import {
  type Action,
  GlobalContractIdentifier,
  Signature,
  SignedTransaction,
  actionCreators,
  createTransaction,
  encodeTransaction,
} from '@near-js/transactions';

const utf8 = new TextEncoder();
const subtle = () => globalThis.crypto.subtle;

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function fromHex(text: string, length: number): Uint8Array {
  if (text.length !== 2 * length || !/^[0-9a-f]*$/.test(text)) {
    throw new Error(`expected ${length} bytes in lowercase hex`);
  }
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) out[i] = Number.parseInt(text.slice(2 * i, 2 * i + 2), 16);
  return out;
}

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/** Base58 (the alphabet NEAR writes hashes and keys in) to bytes. */
export function fromBase58(text: string): Uint8Array {
  let value = BigInt(0);
  for (const char of text) {
    const digit = BASE58.indexOf(char);
    if (digit < 0) throw new Error('not base58');
    value = value * BigInt(58) + BigInt(digit);
  }
  const bytes: number[] = [];
  while (value > BigInt(0)) {
    bytes.unshift(Number(value & BigInt(0xff)));
    value >>= BigInt(8);
  }
  for (const char of text) {
    if (char !== '1') break;
    bytes.unshift(0);
  }
  return Uint8Array.from(bytes);
}

export function toBase64(bytes: Uint8Array): string {
  // in pieces: an argument list has a limit a large input would pass
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

export function fromBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}

/** `length` bytes from standard base64 with padding, in its one spelling; `null` on any other text. */
export function base64Bytes(text: string, length: number): Uint8Array | null {
  if (typeof text !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) return null;
  let bytes: Uint8Array;
  try {
    bytes = fromBase64(text);
  } catch {
    return null;
  }
  return bytes.length === length && toBase64(bytes) === text ? bytes : null;
}

// ── The agent's key ──────────────────────────────────────────────────────────

/** The NEP-413 recipient of the signature the agent's key comes from. */
export const AGENT_KEY_RECIPIENT = 'outlayer-agent-key';

/** Its nonce: fixed, so the same request gives the same signature. */
export const AGENT_KEY_NONCE: Uint8Array = concat(utf8.encode('outlayer/agent-key/v2/nonce'), new Uint8Array(5));

/** The message the owner's key signs for the agent's key of the wallet. */
export function agentKeyMessage(owner: string, walletId: string): string {
  return `This signature is the key of your OutLayer agent. Sign it only on app.outlayer.ai, when you set up or recover an agent.\nOwner: ${owner}\nWallet: ${walletId}`;
}

/** The 32-byte seed of the agent's key, from the owner's signature (64 bytes). */
export function agentKeySeed(signature: Uint8Array, owner: string, walletId: string): Uint8Array {
  if (signature.length !== 64) throw new Error('an Ed25519 signature is 64 bytes');
  return hmac(sha256, utf8.encode('outlayer/agent-key/v2'), concat(signature, utf8.encode(agentKeyMessage(owner, walletId))));
}

// ── The owner's word on a hand-over ──────────────────────────────────────────

/** The NEP-413 recipient of the owner's signature of a hand-over. */
export const HANDOVER_RECIPIENT = 'outlayer-wallet-contract-setup';

/**
 * What the owner signs to finish a setup of a wallet that has a wallet
 * contract: the account the setup names and the hash of the agent's key in
 * its pair (hex).
 */
export function handoverMessage(owner: string, walletId: string, account: string, agentKeyHash: string): string {
  return `Give your OutLayer agent the wallet contract ${account}. Sign it only on app.outlayer.ai, when you set up an agent of yours.\nOwner: ${owner}\nWallet: ${walletId}\nAgent key: ${agentKeyHash}`;
}

/** Its nonce: the SHA-256 of the setup's token, so the signature finishes this setup and no other. */
export function handoverNonce(token: string): Uint8Array {
  return sha256(utf8.encode(token));
}

/** Length of an encoded ML-DSA-65 public key. */
export const PUBLIC_KEY_LENGTH = 1952;

/**
 * The ML-DSA-65 public key of a 32-byte seed (FIPS 204 `KeyGen_internal`).
 * The page keeps no secret key: it is wiped before this returns.
 */
export function publicKeyOfSeed(seed: Uint8Array): Uint8Array {
  if (seed.length !== 32) throw new Error('an ML-DSA-65 seed is 32 bytes');
  const { publicKey, secretKey } = ml_dsa65.keygen(seed);
  secretKey.fill(0);
  return publicKey;
}

const KEY_HASH_DOMAIN = utf8.encode('near:ml-dsa-65-pubkey-hash:v1');

/**
 * The hash of an ML-DSA-65 public key, what a wallet contract's state holds
 * for it: `SHA3-256("near:ml-dsa-65-pubkey-hash:v1" ‖ key)`, the handle NEAR
 * stores for an ML-DSA-65 access key.
 */
export function keyHash(publicKey: Uint8Array): Uint8Array {
  if (publicKey.length !== PUBLIC_KEY_LENGTH) throw new Error(`an ML-DSA-65 public key is ${PUBLIC_KEY_LENGTH} bytes`);
  return sha3_256(concat(KEY_HASH_DOMAIN, publicKey));
}

// ── NEP-413: what the owner's wallet signs ──────────────────────────────────
//
// The page checks the wallet's signature itself before it hands anything to
// the agent: a wallet that signs something else than standard NEP-413 fails
// here, on the owner's screen, and not later at the agent, which checks the
// same bytes. Byte for byte the coordinator's `verify_nep413_signature`; the
// tests hold both to one vector.

/** The NEP-413 tag: 2^31 + 413. */
export const NEP413_TAG = 2 ** 31 + 413;

/**
 * The 32-byte hash a wallet signs for a NEP-413 message: SHA-256 of the tag
 * (u32, little-endian) and the Borsh payload `{ message, nonce: [u8; 32],
 * recipient, callbackUrl: None }`.
 */
export function nep413Hash(message: string, recipient: string, nonce: Uint8Array): Uint8Array {
  if (nonce.length !== 32) throw new Error('a NEP-413 nonce is 32 bytes');
  return sha256(concat(u32le(NEP413_TAG), borshString(message), nonce, borshString(recipient), Uint8Array.of(0)));
}

/**
 * Whether `signature` (64 bytes) is the Ed25519 key `publicKey`'s (32 bytes)
 * signature of `message`. Strict (RFC 8032, not ZIP-215): the agent and
 * the keystore refuse a non-canonical signature, so the page does too. Verified in JavaScript, not by the browser's
 * WebCrypto, which many browsers still in use lack Ed25519 in. A verifier that
 * throws is a `false`.
 */
function ed25519Verifies(publicKey: Uint8Array, message: Uint8Array, signature: Uint8Array): boolean {
  if (publicKey.length !== 32 || signature.length !== 64) return false;
  try {
    if (ed25519.Point.fromBytes(signature.subarray(0, 32)).isSmallOrder()) return false;
    return ed25519.verify(signature, message, publicKey, { zip215: false });
  } catch {
    return false;
  }
}

/** Whether `signature` (64 bytes) is the Ed25519 key `publicKey`'s (32 bytes) NEP-413 signature of the message. */
export async function verifyNep413(
  publicKey: Uint8Array,
  signature: Uint8Array,
  message: string,
  recipient: string,
  nonce: Uint8Array,
): Promise<boolean> {
  if (nonce.length !== 32) return false;
  return ed25519Verifies(publicKey, nep413Hash(message, recipient, nonce), signature);
}

/**
 * The wallet contract's public key: `hash(agent) ‖ hash(tee)`, 128 characters
 * of lowercase hex. What `w_init` takes and `w_public_key` returns.
 */
export function pairText(agentKeyHash: Uint8Array, teeKeyHashHex: string): string {
  const tee = fromHex(teeKeyHashHex, 32);
  if (agentKeyHash.length !== 32) throw new Error('a key hash is 32 bytes');
  if (toHex(agentKeyHash) === teeKeyHashHex) throw new Error('the two keys of a pair differ');
  return toHex(agentKeyHash) + toHex(tee);
}

// ── The enclave's key, held to the keystore's statement ─────────────────────
//
// The coordinator carries the hash of the TEE's key of the pair from the
// keystore to this page. A coordinator that put a hash of its own key there
// would hold the enclave's half of every wallet contract set up meanwhile. So
// the keystore states the hash in a text signed with its registration key —
// the key the OutLayer keystore DAO approved — and the page uses the hash only
// once that signature verifies and the DAO's `is_keystore_approved` answers
// `true` for the key. The page builds the text itself, from its own DAO, the
// owner, the wallet, and the one standard and the roots it knows.

/** The first line of {@link teeKeyStatement}. */
export const TEE_KEY_STATEMENT_TAG = 'OUTLAYER_WALLET_CONTRACT_TEE_KEY/V2';

/** The signing standard of the wallet contract this page installs. */
export const WALLET_STANDARD = 'wallet-two-key-ml-dsa-65';

/** The roots a TEE key of a new wallet contract may come from. */
export const KEY_ROOTS: readonly string[] = ['ckd-bls12-381:0'];

/**
 * What the keystore signs about the hash `teeKeyHashHex` of the TEE's key of
 * the wallet `walletId` in the owner scope `scope`, for a wallet contract of
 * `standard`, derived under `root`, as a keystore of the DAO `dao`: one field
 * per line, joined by `\n`, with no newline at the end.
 */
export function teeKeyStatement(
  dao: string,
  scope: string,
  walletId: string,
  standard: string,
  root: string,
  teeKeyHashHex: string,
): string {
  return [
    TEE_KEY_STATEMENT_TAG,
    `dao:${dao}`,
    `scope:${scope}`,
    `wallet:${walletId}`,
    `standard:${standard}`,
    `root:${root}`,
    `tee_hash:${teeKeyHashHex}`,
  ].join('\n');
}

/** What the setup carries about the TEE's key. */
export interface TeeKeyAnswer {
  /** The hash of the TEE's ML-DSA-65 key, 32 bytes in hex: the second half of the pair. */
  tee_key_hash: string;
  /** The standard of the wallet contract the key is for. */
  standard: string;
  /** The root the key comes from. */
  root: string;
  /** `owner:<account>:<generation>`. */
  scope: string;
  /** The keystore's registration key, `ed25519:<base58>`. */
  keystore_public_key: string;
  /** Its Ed25519 signature over {@link teeKeyStatement}, in hex. */
  tee_key_signature: string;
}

/**
 * The hash of the TEE's key of `answer`, in hex, once an approved keystore of
 * `daoId` stated it for `owner`'s wallet `walletId`, this page's standard and
 * a root it knows; throws with the reason otherwise. The DAO is read through
 * `rpcUrl` at the final block.
 */
export async function verifyTeeKey(rpcUrl: string, daoId: string, owner: string, walletId: string, answer: TeeKeyAnswer): Promise<string> {
  const { tee_key_hash: tee, standard, root, scope, keystore_public_key: keystore, tee_key_signature: signature } = answer;
  const refused = (why: string) =>
    new Error(`Do not go on: the enclave's key of this setup is not one OutLayer's keystore stated (${why}). Nothing was sent.`);
  if (typeof tee !== 'string' || !/^[0-9a-f]{64}$/.test(tee)) throw refused('it is not the hash of a key');
  if (standard !== WALLET_STANDARD) {
    throw refused(`it is for a wallet contract of ${JSON.stringify(standard ?? null)}, not of ${WALLET_STANDARD}`);
  }
  if (typeof root !== 'string' || !KEY_ROOTS.includes(root)) {
    throw refused(`it comes from ${JSON.stringify(root ?? null)}, a root this page does not know`);
  }
  const prefix = `owner:${owner}:`;
  if (typeof scope !== 'string' || !scope.startsWith(prefix) || !/^[1-9][0-9]*$/.test(scope.slice(prefix.length))) {
    throw refused(`it is stated for ${JSON.stringify(scope ?? null)}, not for ${owner}`);
  }
  if (/[\n\r:]/.test(walletId)) throw refused('the wallet id is not one a keystore states');
  let key: Uint8Array;
  try {
    if (typeof keystore !== 'string' || !keystore.startsWith('ed25519:')) throw new Error();
    key = fromBase58(keystore.slice('ed25519:'.length));
  } catch {
    throw refused("the keystore's key is not an ed25519 key");
  }
  if (key.length !== 32) throw refused("the keystore's key is not an ed25519 key");
  if (typeof signature !== 'string' || !/^[0-9a-f]{128}$/.test(signature)) throw refused('the statement carries no signature');
  const statement = utf8.encode(teeKeyStatement(daoId, scope, walletId, standard, root, tee));
  if (!ed25519Verifies(key, statement, fromHex(signature, 64))) {
    throw refused(`the keystore's signature does not state it for this wallet under ${daoId}`);
  }
  let approved: unknown;
  try {
    approved = await viewFunction(rpcUrl, daoId, 'is_keystore_approved', { public_key: keystore });
  } catch (e) {
    throw new Error(`${daoId} could not be read (${e instanceof Error ? e.message : String(e)}). Nothing was sent; try again.`);
  }
  if (approved !== true) throw refused(`${keystore} is not a keystore ${daoId} approved`);
  return tee;
}

// ── The setup link ───────────────────────────────────────────────────────────

/**
 * What a setup link's fragment (`to=<hash>&setup=<token>`, without `#`) names:
 * the token, and the SHA3-256 of the agent's one-time X-Wing key the owner's
 * signature is sealed to. The hash comes in the link from the agent, never
 * from the API: the API carries the key, and the page seals to it only when
 * it has this hash. `refusal` says why a link cannot be used; a fragment with
 * no `setup` is no link (`token` '').
 */
export function setupLink(fragment: string): { token: string; to: string | null; refusal: string | null } {
  const params = new URLSearchParams(fragment);
  const token = params.get('setup') ?? '';
  const to = params.get('to');
  if (!token) return { token: '', to: null, refusal: null };
  const cut = 'This link is not a setup link, or it was cut short. Ask the agent for a new link.';
  // One token and one key hash, and nothing else: of a name given twice the
  // page would have to choose one, and the choice is the key it seals to.
  if (params.getAll('setup').length !== 1 || params.getAll('to').length !== 1 || [...params.keys()].length !== 2) {
    return { token, to, refusal: cut };
  }
  if (!/^[0-9a-f]{64}$/.test(token)) return { token, to, refusal: cut };
  if (to === null || !/^[0-9a-f]{64}$/.test(to)) return { token, to, refusal: cut };
  return { token, to, refusal: null };
}

// ── Sealing the owner's signature to the agent ───────────────────────────────
//
// The page does not seal the agent's key: anyone who knows the agent's
// one-time public key (the API does) can seal a key of their own to it, and
// the agent could not tell. It seals the owner's signature and the key that
// made it; the agent verifies the signature, checks the key is the owner's,
// and derives its key itself.
//
// The signature is the agent's seed, so it is sealed with X-Wing (ML-KEM-768
// and X25519): whoever records the sealed bytes opens nothing with a quantum
// computer.
//
//   sealed = 0x04 ‖ X-Wing ciphertext (1120) ‖ AES-256-GCM(signature(64) ‖ owner key(32)) ‖ tag(16)
//   key    = HKDF-SHA256(X-Wing shared secret, no salt, "outlayer-custody-agent-seal-v1:" ‖ wallet id)
//   nonce  = 12 zero bytes: a key seals one message
//   aad    = 0x04 ‖ "outlayer:wallet-contract:agent-key:" ‖ wallet id

/** The first byte of a sealed owner's signature; anything else is refused. */
const SEALED_FORMAT = 0x04;
/** Length of the agent's one-time X-Wing public key. */
export const RECIPIENT_KEY_LENGTH = 1216;
const XWING_CIPHERTEXT_LENGTH = 1120;
/** format, the X-Wing ciphertext, the signature and its key, the tag. */
export const SEALED_LENGTH = 1 + XWING_CIPHERTEXT_LENGTH + 64 + 32 + 16;

/** What a sealed agent key is bound to: it opens for this wallet only. */
export function agentKeyAad(walletId: string): Uint8Array {
  return concat(Uint8Array.of(SEALED_FORMAT), utf8.encode(`outlayer:wallet-contract:agent-key:${walletId}`));
}

/** The AES-256-GCM key of one seal: of this shared secret and this wallet. */
async function sealKey(shared: Uint8Array, walletId: string, usage: 'encrypt' | 'decrypt'): Promise<CryptoKey> {
  const key = hkdf(sha256, shared, undefined, utf8.encode(`outlayer-custody-agent-seal-v1:${walletId}`), 32);
  try {
    return await subtle().importKey('raw', key as BufferSource, { name: 'AES-GCM' }, false, [usage]);
  } finally {
    key.fill(0);
    shared.fill(0);
  }
}

/**
 * The agent's one-time key the API carries, as bytes, when it is the key the
 * link names: `to` is its SHA3-256, and a key with another hash is not the
 * agent's. `null` otherwise.
 */
export function recipientKeyOfLink(recipientPublicKeyBase64: string, to: string): Uint8Array | null {
  const recipient = base64Bytes(recipientPublicKeyBase64, RECIPIENT_KEY_LENGTH);
  return recipient && toHex(sha3_256(recipient)) === to ? recipient : null;
}

/**
 * Seal the owner's signature (64 bytes) and the Ed25519 public key that made
 * it (32 bytes) to the agent's one-time X-Wing public key `recipient`, for
 * the wallet `walletId`. A fresh encapsulation per message, so the nonce is
 * zero; `randomness` (64 bytes) is the browser's own unless a test gives it.
 */
export async function sealAgentKey(
  recipient: Uint8Array,
  signature: Uint8Array,
  signerPublicKey: Uint8Array,
  walletId: string,
  randomness?: Uint8Array,
): Promise<Uint8Array> {
  if (signature.length !== 64) throw new Error('an Ed25519 signature is 64 bytes');
  if (signerPublicKey.length !== 32) throw new Error('an Ed25519 public key is 32 bytes');
  if (recipient.length !== RECIPIENT_KEY_LENGTH) throw new Error(`an X-Wing public key is ${RECIPIENT_KEY_LENGTH} bytes`);
  if (randomness && randomness.length !== 64) throw new Error('an X-Wing encapsulation takes 64 random bytes');
  const own = randomness ? null : globalThis.crypto.getRandomValues(new Uint8Array(64));
  let encapsulated: { cipherText: Uint8Array; sharedSecret: Uint8Array };
  try {
    encapsulated = xwing.encapsulate(recipient, randomness ?? (own as Uint8Array));
  } catch {
    throw new Error("the agent's one-time key is not an X-Wing public key");
  }
  own?.fill(0);
  const key = await sealKey(encapsulated.sharedSecret, walletId, 'encrypt');
  const plain = concat(signature, signerPublicKey);
  const sealed = await subtle().encrypt(
    { name: 'AES-GCM', iv: new Uint8Array(12), additionalData: agentKeyAad(walletId) as BufferSource },
    key,
    plain as BufferSource,
  );
  plain.fill(0);
  return concat(Uint8Array.of(SEALED_FORMAT), encapsulated.cipherText, new Uint8Array(sealed));
}

/**
 * Open what {@link sealAgentKey} sealed, with the recipient's 32-byte X-Wing
 * secret: the signature and its public key. A seal of anything else is
 * refused.
 */
export async function openAgentKey(
  recipientSecret: Uint8Array,
  sealed: Uint8Array,
  walletId: string,
): Promise<{ signature: Uint8Array; publicKey: Uint8Array }> {
  if (sealed[0] !== SEALED_FORMAT || sealed.length !== SEALED_LENGTH) throw new Error("not a sealed owner's signature");
  const shared = xwing.decapsulate(sealed.slice(1, 1 + XWING_CIPHERTEXT_LENGTH), recipientSecret);
  const key = await sealKey(shared, walletId, 'decrypt');
  const opened = new Uint8Array(
    await subtle().decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(12), additionalData: agentKeyAad(walletId) as BufferSource },
      key,
      sealed.slice(1 + XWING_CIPHERTEXT_LENGTH) as BufferSource,
    ),
  );
  return { signature: opened.slice(0, 64), publicKey: opened.slice(64) };
}

// ── Installing the wallet contract ───────────────────────────────────────────

/** The published build of the two-key wallet contract, by its code hash. */
export const WALLET_CONTRACT_CODE_HASH = '7kAGM1qsPXaU2dL7vaUxwM3K4UhHmsq68HPtpbuUvga9';

/** What a new account for an agent is created with: its storage and a margin. */
export const AGENT_ACCOUNT_DEPOSIT_YOCTO = BigInt('500000000000000000000000'); // 0.5 NEAR

const INIT_GAS = BigInt('10000000000000');

/** A sub-account name: lowercase letters, digits and single `-` or `_` between them. */
export function isSubAccountName(name: string): boolean {
  return /^[a-z0-9]+([-_][a-z0-9]+)*$/.test(name) && name.length >= 1;
}

/**
 * The actions that put the wallet contract on the account that signs them.
 * `w_init` takes its caller for the account itself and a deposit, so it is
 * signed by a full-access key of that account: the owner's wallet for the
 * owner's own account, the page's one-time key for a new one.
 */
export function installActions(pair: string): Action[] {
  return [
    actionCreators.useGlobalContract(new GlobalContractIdentifier({ CodeHash: fromBase58(WALLET_CONTRACT_CODE_HASH) })),
    actionCreators.functionCall('w_init', { public_key: pair }, INIT_GAS, BigInt(1)),
  ];
}

/**
 * The owner's transaction that creates the agent's account: the account, its
 * NEAR, a key this page holds for the installing transaction alone, and the
 * owner's own key, so that a tab lost before the install leaves the account in
 * the owner's hands. The install removes both.
 */
export function createAccountActions(pagePublicKey: string, ownerPublicKey: string | null): Action[] {
  return [
    actionCreators.createAccount(),
    actionCreators.transfer(AGENT_ACCOUNT_DEPOSIT_YOCTO),
    actionCreators.addKey(PublicKey.fromString(pagePublicKey), actionCreators.fullAccessKey()),
    ...(ownerPublicKey ? [actionCreators.addKey(PublicKey.fromString(ownerPublicKey), actionCreators.fullAccessKey())] : []),
  ];
}

/**
 * The new account's own transaction, signed by the page's key: install the
 * wallet contract and drop the owner's key and the page's. The account is left
 * with no key.
 */
export function installAndDropKeyActions(pair: string, pagePublicKey: string, ownerPublicKey: string | null): Action[] {
  return [
    ...installActions(pair),
    ...(ownerPublicKey ? [actionCreators.deleteKey(PublicKey.fromString(ownerPublicKey))] : []),
    actionCreators.deleteKey(PublicKey.fromString(pagePublicKey)),
  ];
}

// ── A wallet contract at its deterministic address (NEP-616) ────────────────
//
// The address is "0s" + hex(keccak256(borsh(StateInit))[12..32]); the
// StateInit names the build by its code hash and holds the contract's first
// state, `State::new(pair)`. Held to custody-core's vectors/deterministic.json.

/** The two-key contract's default timeout (`State::new`), in seconds. */
const CONTRACT_DEFAULT_TIMEOUT_SECS = 3600;

function u32le(n: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, n, true);
  return out;
}

function u64le(n: bigint): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, n, true);
  return out;
}

function u128le(n: bigint): Uint8Array {
  return concat(u64le(n & BigInt('0xffffffffffffffff')), u64le(n >> BigInt(64)));
}

function borshString(text: string): Uint8Array {
  const bytes = utf8.encode(text);
  return concat(u32le(bytes.length), bytes);
}

/** The Borsh of the two-key contract's `State::new(pair)`; `pair` is the two key hashes in the 128-hex text form. */
export function stateBytes(pair: string): Uint8Array {
  const keys = fromHex(pair, 64);
  return concat(
    Uint8Array.of(1), // signatures on
    u32le(0), // subwallet id
    keys,
    u32le(CONTRACT_DEFAULT_TIMEOUT_SECS),
    u64le(BigInt(0)), // last_cleaned_at
    u32le(0), // old nonces: none
    u32le(0), // current nonces: none
    u32le(0), // extensions: none
  );
}

/** The Borsh of `StateInit::V1 { code: CodeHash(build), data: { "": state } }`. */
export function stateInitBytes(pair: string, codeHash: string = WALLET_CONTRACT_CODE_HASH): Uint8Array {
  const state = stateBytes(pair);
  return concat(Uint8Array.of(0, 0), fromBase58(codeHash), u32le(1), u32le(0), u32le(state.length), state);
}

/** The `0s` account of a fresh wallet contract of `pair`. */
export function deterministicAccount(pair: string, codeHash: string = WALLET_CONTRACT_CODE_HASH): string {
  return `0s${toHex(keccak_256(stateInitBytes(pair, codeHash)).slice(12))}`;
}

/**
 * What the owner sends the page's one-time key for its two transactions' gas.
 * Creating the contract costs about 0.0074 NEAR (its storage is paid in gas
 * within the zero-balance limit); what is left goes back to the owner.
 */
export const PAGE_KEY_FUNDING_YOCTO = BigInt('20000000000000000000000'); // 0.02 NEAR

/** The NEAR implicit account of an Ed25519 key: its public key in hex. */
export function implicitAccountOf(key: KeyPair): string {
  return toHex(key.getPublicKey().data);
}

/** The owner's transaction: NEAR for the page's one-time key, an ordinary transfer. */
export function fundPageKeyActions(): Action[] {
  return [actionCreators.transfer(PAGE_KEY_FUNDING_YOCTO)];
}

/**
 * A transaction with one `DeterministicStateInit` action (NEP-616, action 11),
 * signed with `key`, as the RPC takes it (base64). Written out by hand: the
 * transaction library does not encode this action. The frame is the library's
 * own (held by a test against `encodeTransaction`).
 */
export function signStateInitTransaction(
  key: KeyPair,
  signerId: string,
  nonce: bigint,
  blockHash: Uint8Array,
  pair: string,
): string {
  const receiverId = deterministicAccount(pair);
  const transaction = concat(
    borshString(signerId),
    Uint8Array.of(0),
    key.getPublicKey().data,
    u64le(nonce),
    borshString(receiverId),
    blockHash,
    u32le(1),
    Uint8Array.of(11),
    stateInitBytes(pair),
    u128le(BigInt(0)), // no deposit: the state fits the zero-balance limit
  );
  const { signature } = key.sign(sha256(transaction));
  return toBase64(concat(transaction, Uint8Array.of(0), signature));
}

/** The frame of a transaction as `signStateInitTransaction` writes it, with any action bytes. */
export function transactionFrame(
  publicKey: Uint8Array,
  signerId: string,
  receiverId: string,
  nonce: bigint,
  blockHash: Uint8Array,
  action: Uint8Array,
): Uint8Array {
  return concat(borshString(signerId), Uint8Array.of(0), publicKey, u64le(nonce), borshString(receiverId), blockHash, u32le(1), action);
}

/** A transaction of `signerId` signed with `key`, as the RPC takes it (base64). */
export async function signTransaction(
  key: KeyPair,
  signerId: string,
  receiverId: string,
  nonce: bigint,
  blockHash: Uint8Array,
  actions: Action[],
): Promise<string> {
  const transaction = createTransaction(signerId, key.getPublicKey(), receiverId, nonce, actions, blockHash);
  const encoded = encodeTransaction(transaction);
  const hash = new Uint8Array(await subtle().digest('SHA-256', encoded as BufferSource));
  const { signature } = key.sign(hash);
  const signed = new SignedTransaction({ transaction, signature: new Signature({ keyType: 0, data: signature }) });
  return toBase64(signed.encode());
}

async function rpc<T>(rpcUrl: string, method: string, params: unknown): Promise<T> {
  const response = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 'wallet-contract', method, params }),
  });
  const body = await response.json();
  if (body.error) throw new Error(body.error.data ? JSON.stringify(body.error.data) : body.error.message);
  return body.result as T;
}

/**
 * Send `actions` as a transaction of `accountId` to itself, signed with a key
 * this page holds. Resolves when the transaction is final; throws with the
 * chain's reason when it failed.
 */
export async function sendAsAccount(rpcUrl: string, accountId: string, key: KeyPair, actions: Action[]): Promise<string> {
  const accessKey = await rpc<{ nonce: number; block_hash: string }>(rpcUrl, 'query', {
    request_type: 'view_access_key',
    finality: 'final',
    account_id: accountId,
    public_key: key.getPublicKey().toString(),
  });
  const signed = await signTransaction(key, accountId, accountId, BigInt(accessKey.nonce) + BigInt(1), fromBase58(accessKey.block_hash), actions);
  const outcome = await sendFinal(rpcUrl, signed);
  if (outcome.status?.Failure) throw new Error(JSON.stringify(outcome.status.Failure));
  return outcome.transaction.hash;
}

/** The JSON a view function answers, read at the final block. A failure to ask is thrown. */
async function viewFunction(rpcUrl: string, accountId: string, method: string, args: unknown): Promise<unknown> {
  const view = await rpc<{ result?: number[] }>(rpcUrl, 'query', {
    request_type: 'call_function',
    finality: 'final',
    account_id: accountId,
    method_name: method,
    args_base64: toBase64(utf8.encode(JSON.stringify(args))),
  });
  if (!Array.isArray(view.result)) throw new Error(`${accountId} answered ${method} with no result`);
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(view.result)));
}

/**
 * The pair `accountId`'s wallet contract answers, or `null` when the account
 * has no such contract (or does not exist). A failure to ask is thrown, so it is
 * never read as "no contract".
 */
export async function viewPair(rpcUrl: string, accountId: string): Promise<string | null> {
  let view: { result?: number[]; error?: string };
  try {
    view = await rpc<{ result?: number[]; error?: string }>(rpcUrl, 'query', {
      request_type: 'call_function',
      finality: 'final',
      account_id: accountId,
      method_name: 'w_public_key',
      args_base64: toBase64(utf8.encode('{}')),
    });
  } catch (e) {
    const said = e instanceof Error ? e.message : String(e);
    if (/UNKNOWN_ACCOUNT|does not exist|CodeDoesNotExist|MethodNotFound|NO_CONTRACT_CODE|wasm execution failed/.test(said)) return null;
    throw e;
  }
  if (!view.result) return null;
  const text = JSON.parse(new TextDecoder().decode(Uint8Array.from(view.result)));
  return typeof text === 'string' ? text : null;
}

/** Send a signed transaction and wait until it is final, so a read at `final` sees it. */
async function sendFinal(rpcUrl: string, signed: string): Promise<{ status?: { Failure?: unknown }; transaction: { hash: string } }> {
  return rpc(rpcUrl, 'send_tx', { signed_tx_base64: signed, wait_until: 'FINAL' });
}

/** Whether `accountId` exists. */
export async function accountExists(rpcUrl: string, accountId: string): Promise<boolean> {
  try {
    await rpc(rpcUrl, 'query', { request_type: 'view_account', finality: 'final', account_id: accountId });
    return true;
  } catch {
    return false;
  }
}

/** The NEAR an account holds (yoctoNEAR, unlocked), or `null` when the chain does not show the account. */
export async function nearBalance(rpcUrl: string, accountId: string): Promise<bigint | null> {
  try {
    const account = (await rpc(rpcUrl, 'query', { request_type: 'view_account', finality: 'final', account_id: accountId })) as { amount?: string };
    return typeof account.amount === 'string' && /^\d+$/.test(account.amount) ? BigInt(account.amount) : null;
  } catch {
    return null;
  }
}

/** What an agent with a wallet contract keeps on its gas account, and the level under which it asks for more (yoctoNEAR). */
export const GAS_KEEP_YOCTO = BigInt('500000000000000000000000'); // 0.5 NEAR
export const GAS_LOW_YOCTO = BigInt('350000000000000000000000'); // 0.35 NEAR

/** Whether `publicKey` is an access key of `accountId`. */
export async function hasAccessKey(rpcUrl: string, accountId: string, publicKey: string): Promise<boolean> {
  try {
    await rpc(rpcUrl, 'query', { request_type: 'view_access_key', finality: 'final', account_id: accountId, public_key: publicKey });
    return true;
  } catch {
    return false;
  }
}

/** Whether `publicKey` is a full-access key of `accountId` (a function-call key is not). */
export async function isFullAccessKey(rpcUrl: string, accountId: string, publicKey: string): Promise<boolean> {
  try {
    const key = await rpc<{ permission?: unknown }>(rpcUrl, 'query', {
      request_type: 'view_access_key',
      finality: 'final',
      account_id: accountId,
      public_key: publicKey,
    });
    return key.permission === 'FullAccess';
  } catch {
    return false;
  }
}

/** The one-time key's account was closed with no contract made: a new key is funded next time. */
export class PageKeyClosed extends Error {}

/**
 * Close the one-time key's account to the owner, when it still exists: what is
 * left of the owner's NEAR goes back. Returns whether the account is gone.
 */
export async function closePageKey(rpcUrl: string, key: KeyPair, owner: string): Promise<boolean> {
  const signerId = implicitAccountOf(key);
  if (!(await accountExists(rpcUrl, signerId))) return true;
  const accessKey = await rpc<{ nonce: number; block_hash: string }>(rpcUrl, 'query', {
    request_type: 'view_access_key',
    finality: 'final',
    account_id: signerId,
    public_key: key.getPublicKey().toString(),
  });
  await sendFinal(
    rpcUrl,
    await signTransaction(key, signerId, signerId, BigInt(accessKey.nonce) + BigInt(1), fromBase58(accessKey.block_hash), [
      actionCreators.deleteAccount(owner),
    ]),
  ).catch(() => undefined);
  return !(await accountExists(rpcUrl, signerId));
}

/**
 * With the page's one-time key, funded by the owner: create the `0s` wallet
 * contract of `pair` by `StateInit`, then delete the key's own account with the
 * owner as beneficiary, so what is left of the funding goes back.
 */
export async function createDeterministicAccount(rpcUrl: string, key: KeyPair, owner: string, pair: string): Promise<string> {
  const signerId = implicitAccountOf(key);
  const accessKey = await rpc<{ nonce: number; block_hash: string }>(rpcUrl, 'query', {
    request_type: 'view_access_key',
    finality: 'final',
    account_id: signerId,
    public_key: key.getPublicKey().toString(),
  });
  // Both transactions from one read of the key: the second takes the next
  // nonce, since a read made right after the first may not show it yet.
  const nonce = BigInt(accessKey.nonce) + BigInt(1);
  const blockHash = fromBase58(accessKey.block_hash);
  // The key's account is closed to the owner whether or not the contract was
  // created, so what the owner sent comes back either way.
  const account = deterministicAccount(pair);
  const close = async () => {
    const closed = await sendFinal(
      rpcUrl,
      await signTransaction(key, signerId, signerId, nonce + BigInt(1), blockHash, [actionCreators.deleteAccount(owner)]),
    );
    if (closed.status?.Failure) throw new Error(JSON.stringify(closed.status.Failure));
  };
  let failure: string | null = null;
  try {
    const created = await sendFinal(rpcUrl, signStateInitTransaction(key, signerId, nonce, blockHash, pair));
    if (created.status?.Failure) failure = JSON.stringify(created.status.Failure);
  } catch (e) {
    failure = e instanceof Error ? e.message : String(e);
  }
  await close().catch(() => undefined);
  // What counts is the chain: a StateInit whose answer was lost may have landed,
  // and a close whose answer was lost may have gone through.
  const made = (await viewPair(rpcUrl, account)) === pair;
  const closed = !(await accountExists(rpcUrl, signerId));
  if (made) {
    if (!closed) await closePageKey(rpcUrl, key, owner);
    return account;
  }
  const why = `The wallet contract was not created${failure ? ` (${failure})` : ''}.`;
  if (closed) throw new PageKeyClosed(`${why} The NEAR came back to you; press the button again.`);
  throw new Error(`${why} Press the button again: the same one-time key is used.`);
}

/** The wallet contract a wallet has already, as the setup reports it. */
export interface CurrentContract {
  account_id: string;
  /** The agent's ML-DSA-65 public key, in base64. */
  agent_public_key: string;
  /** Its hash in the contract's pair, 32 bytes in hex. */
  agent_key_hash: string;
}

/**
 * Why a signature cannot hand over the agent's key of a wallet that has a
 * wallet contract, or `null` when it can. The agent's key follows from the key
 * that signed, so a signature of another key makes another agent key: the page
 * stops there instead of installing a second contract the first one's funds do
 * not follow. Nothing about the earlier signature is kept: the contract's own
 * key is what the new one is held to.
 */
export function otherKeyRefusal(
  current: CurrentContract | null,
  agentKeyHashHex: string,
  owner: string,
  signedWith: string,
): string | null {
  if (!current || current.agent_key_hash === agentKeyHashHex) return null;
  return (
    `This wallet's agent key was made with another key of ${owner}: the key ${signedWith} makes a different one. ` +
    `Sign again with the full-access key you used when you set this wallet up. ` +
    `Nothing was sent: the wallet contract ${current.account_id} and its funds stay as they are.`
  );
}

/**
 * Whether a setup can name `account` for `owner`'s wallet of the pair `pair`
 * (the hashes of the agent's key and the enclave's verified key, as `pairText`
 * makes it):
 * the owner's own account, a sub-account of it, or the `0s` address of that
 * pair on the published build, computed here. Nothing the API says about an
 * account counts: any other `0s` address is another contract, whatever its
 * `w_public_key` answers. An account the agent named
 * (`PUT /wallet/v1/contract`) is held to the same rule by the API.
 */
export function setupCanName(account: string, owner: string, pair: string): boolean {
  if (/^0s[0-9a-f]{40}$/.test(account)) return account === deterministicAccount(pair);
  return account === owner || account.endsWith(`.${owner}`);
}
