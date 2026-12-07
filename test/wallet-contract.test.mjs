import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { KeyPair } from '@near-js/crypto';
import { actionCreators, createTransaction, decodeSignedTransaction, encodeTransaction } from '@near-js/transactions';
import { sha256 } from '@noble/hashes/sha2.js';
import { ml_kem768_x25519 as xwing } from '@noble/post-quantum/hybrid.js';
import {
  AGENT_KEY_NONCE,
  AGENT_KEY_RECIPIENT,
  HANDOVER_RECIPIENT,
  handoverMessage,
  handoverNonce,
  agentKeyMessage,
  agentKeySeed,
  createAccountActions,
  deterministicAccount,
  fundPageKeyActions,
  implicitAccountOf,
  signStateInitTransaction,
  stateBytes,
  stateInitBytes,
  transactionFrame,
  fromBase58,
  fromBase64,
  fromHex,
  installAndDropKeyActions,
  installActions,
  isSubAccountName,
  otherKeyRefusal,
  setupCanName,
  setupLink,
  WALLET_CONTRACT_CODE_HASH,
  WALLET_STANDARD,
  KEY_ROOTS,
  teeKeyStatement,
  verifyTeeKey,
  openAgentKey,
  NEP413_TAG,
  nep413Hash,
  verifyNep413,
  keyHash,
  pairText,
  publicKeyOfSeed,
  recipientKeyOfLink,
  sealAgentKey,
  toBase64,
  signTransaction,
  toHex,
} from '../lib/wallet-contract.ts';

// The Rust implementation's own vector (`custody-core/vectors/keys.json`), byte for byte.
const keys = JSON.parse(readFileSync(new URL('./fixtures/custody-keys.json', import.meta.url), 'utf8'));
// custody-core's NEP-413 signature of the agent key's message (`vectors/nep413_agent_key_vector.json`);
// the coordinator and the SDK hold their checks to the same file.
const NEP413 = JSON.parse(readFileSync(new URL('./fixtures/custody-nep413-agent-key.json', import.meta.url), 'utf8'));
// custody-core's sealed owner's signature (`vectors/seal.json`).
const SEAL = JSON.parse(readFileSync(new URL('./fixtures/custody-seal.json', import.meta.url), 'utf8'));

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
/** Base58 of `bytes`, as NEAR writes keys and hashes. */
function toBase58(bytes) {
  let value = 0n;
  for (const byte of bytes) value = value * 256n + BigInt(byte);
  let out = '';
  for (; value > 0n; value /= 58n) out = BASE58[Number(value % 58n)] + out;
  for (const byte of bytes) {
    if (byte !== 0) break;
    out = `1${out}`;
  }
  return out;
}

test("the request for the agent's key is the one the enclave's crate derives from", () => {
  assert.equal(agentKeyMessage(keys.owner, keys.wallet_id), keys.agent.nep413_message);
  assert.equal(AGENT_KEY_RECIPIENT, keys.agent.nep413_recipient);
  assert.equal(toHex(AGENT_KEY_NONCE), keys.agent.nep413_nonce);
  assert.equal(AGENT_KEY_NONCE.length, 32);
});

test("the agent's key follows from the owner's signature as in the crate", () => {
  const seed = agentKeySeed(fromHex(keys.agent.signature, 64), keys.owner, keys.wallet_id);
  assert.equal(toHex(seed), keys.agent.seed);
  const publicKey = publicKeyOfSeed(seed);
  assert.equal(publicKey.length, 1952);
  assert.equal(toHex(sha256(publicKey)), keys.agent.public_key_sha256);
  assert.equal(toHex(keyHash(publicKey)), keys.agent.key_hash);
  assert.throws(() => agentKeySeed(new Uint8Array(63), keys.owner, keys.wallet_id));
  assert.throws(() => publicKeyOfSeed(seed.slice(1)));
  assert.throws(() => keyHash(publicKey.slice(1)));
});

test("the enclave's key of the vector hashes as in the crate", () => {
  const publicKey = publicKeyOfSeed(fromHex(keys.tee.seed, 32));
  assert.equal(toHex(sha256(publicKey)), keys.tee.public_key_sha256);
  assert.equal(toHex(keyHash(publicKey)), keys.tee.key_hash);
});

test('the pair is the hash of the agent then of the TEE, and two equal hashes are not a pair', () => {
  const agent = fromHex(keys.agent.key_hash, 32);
  assert.equal(pairText(agent, keys.tee.key_hash), keys.agent.key_hash + keys.tee.key_hash);
  assert.throws(() => pairText(agent, keys.agent.key_hash));
  assert.throws(() => pairText(agent, keys.tee.key_hash.toUpperCase()));
  assert.throws(() => pairText(agent.slice(1), keys.tee.key_hash));
});

test("the owner's signature and its key are sealed as the crate seals them", async () => {
  const recipient = recipientKeyOfLink(SEAL.recipient_public_key, SEAL.recipient_key_hash);
  assert.ok(recipient, "the vector's key is the one its hash names");
  assert.equal(recipient.length, 1216);
  const signature = fromHex(SEAL.owner_signature, 64);
  const signer = fromHex(SEAL.owner_public_key, 32);
  const sealed = await sealAgentKey(recipient, signature, signer, SEAL.wallet_id, fromHex(SEAL.encapsulation_randomness, 64));
  assert.equal(toBase64(sealed), SEAL.sealed);
  // and what it holds makes the agent's seed of the vector
  const opened = await openAgentKey(fromHex(SEAL.recipient_secret, 32), fromBase64(SEAL.sealed), SEAL.wallet_id);
  assert.deepEqual(opened, { signature, publicKey: signer });
  assert.equal(toHex(agentKeySeed(opened.signature, SEAL.owner, SEAL.wallet_id)), SEAL.agent_seed);
});

test("the owner's signature and its key are sealed to the agent and to this wallet alone", async () => {
  const secret = fromHex('5f'.repeat(32), 32);
  const recipient = xwing.keygen(secret).publicKey;
  const signature = fromHex(NEP413.signature_hex, 64);
  const signer = fromHex(NEP413.owner_public_key_hex, 32);

  const sealed = await sealAgentKey(recipient, signature, signer, keys.wallet_id);
  assert.equal(sealed.length, 1233);
  assert.equal(sealed[0], 0x04);
  assert.deepEqual(await openAgentKey(secret, sealed, keys.wallet_id), { signature, publicKey: signer });

  await assert.rejects(openAgentKey(secret, sealed, 'another-wallet'));
  await assert.rejects(openAgentKey(fromHex('5e'.repeat(32), 32), sealed, keys.wallet_id));
  // sealed again, it is other bytes: a fresh encapsulation each time
  assert.notDeepEqual(await sealAgentKey(recipient, signature, signer, keys.wallet_id), sealed);
  // another first byte, another length and a changed byte are refused
  for (const first of [0x01, 0x02, 0x03]) {
    await assert.rejects(openAgentKey(secret, Uint8Array.from([first, ...sealed.slice(1)]), keys.wallet_id), /not a sealed/);
  }
  await assert.rejects(openAgentKey(secret, sealed.slice(0, -1), keys.wallet_id), /not a sealed owner's signature/);
  for (const at of [1, 1120, 1121, 1232]) {
    const changed = sealed.slice();
    changed[at] ^= 1;
    await assert.rejects(openAgentKey(secret, changed, keys.wallet_id), `byte ${at}`);
  }
  await assert.rejects(sealAgentKey(recipient, signature.slice(0, 32), signer, keys.wallet_id));
  await assert.rejects(sealAgentKey(recipient.slice(1), signature, signer, keys.wallet_id), /X-Wing public key is 1216 bytes/);
  await assert.rejects(sealAgentKey(recipient, signature, signer, keys.wallet_id, new Uint8Array(32)), /64 random bytes/);
});

test("the page seals only to the key the link names by its hash", () => {
  const key = SEAL.recipient_public_key;
  const to = SEAL.recipient_key_hash;
  assert.ok(recipientKeyOfLink(key, to));
  const other = toBase64(xwing.keygen(fromHex('5f'.repeat(32), 32)).publicKey);
  assert.equal(recipientKeyOfLink(other, to), null, "another key, as an API that swapped it would carry");
  assert.equal(recipientKeyOfLink(key, 'ab'.repeat(32)), null, 'another hash');
  assert.equal(recipientKeyOfLink(key.slice(0, -4), to), null, 'a key cut short');
  // the same bytes in another spelling: the last character before the padding has unused bits
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const respelled = `${key.slice(0, -3)}${B64[B64.indexOf(key.at(-3)) ^ 1]}==`;
  assert.deepEqual(fromBase64(respelled), fromBase64(key));
  assert.equal(recipientKeyOfLink(respelled, to), null, 'not the one spelling of base64');
  assert.equal(recipientKeyOfLink('not base64!', to), null);
  assert.equal(recipientKeyOfLink('undefined', to), null);
});

test("the page's NEP-413 check is the coordinator's, on the vector both hold", async () => {
  const nonce = fromHex(NEP413.nonce_hex, 32);
  assert.equal(NEP413_TAG, 2147484061);
  assert.equal(agentKeyMessage(NEP413.owner, NEP413.wallet_id), NEP413.message);
  assert.equal(AGENT_KEY_RECIPIENT, NEP413.recipient);
  assert.equal(toHex(AGENT_KEY_NONCE), NEP413.nonce_hex);
  assert.equal(toHex(nep413Hash(NEP413.message, NEP413.recipient, nonce)), NEP413.signed_hash_hex);
  assert.equal(toHex(fromBase58(NEP413.owner_public_key.slice('ed25519:'.length))), NEP413.owner_public_key_hex);
  const key = fromHex(NEP413.owner_public_key_hex, 32);
  const signature = fromBase64(NEP413.signature_base64);
  assert.equal(await verifyNep413(key, signature, NEP413.message, NEP413.recipient, nonce), true);
  // another owner's message, another recipient, another key, a changed signature: no
  const other = agentKeyMessage('bob.near', NEP413.wallet_id);
  assert.equal(await verifyNep413(key, signature, other, NEP413.recipient, nonce), false);
  assert.equal(await verifyNep413(key, signature, NEP413.message, 'outlayer.near', nonce), false);
  assert.equal(await verifyNep413(fromHex(SEAL.owner_public_key, 32), signature, NEP413.message, NEP413.recipient, nonce), false);
  const flipped = signature.slice();
  flipped[63] ^= 1;
  assert.equal(await verifyNep413(key, flipped, NEP413.message, NEP413.recipient, nonce), false);
  // the agent's key the vector names follows from the signature
  const seed = agentKeySeed(signature, NEP413.owner, NEP413.wallet_id);
  assert.equal(toHex(seed), NEP413.agent_seed);
  assert.equal(toHex(sha256(publicKeyOfSeed(seed))), NEP413.agent_public_key_sha256);
  assert.equal(toHex(keyHash(publicKeyOfSeed(seed))), NEP413.agent_key_hash);
});

test('base58 reads a code hash as its 32 bytes', () => {
  assert.equal(
    toHex(fromBase58('7kAGM1qsPXaU2dL7vaUxwM3K4UhHmsq68HPtpbuUvga9')),
    '643492638ab7a0ff336f28dec2e9cfb03070104365f7f6646ffe32d3730a1076',
  );
  assert.equal(fromBase58('11111111111111111111111111111111').length, 32);
  assert.throws(() => fromBase58('0OIl'));
});

test('a sub-account name is one segment', () => {
  for (const name of ['agent', 'trader-1', 'a_b', '7']) assert.ok(isSubAccountName(name), name);
  for (const name of ['', 'Agent', 'a.b', '-a', 'a-', 'a--b', 'a b']) assert.ok(!isSubAccountName(name), name);
});

test("the owner's transaction creates the account with the page's key and the owner's", () => {
  const page = KeyPair.fromRandom('ed25519').getPublicKey().toString();
  const owner = KeyPair.fromRandom('ed25519').getPublicKey().toString();
  const actions = createAccountActions(page, owner);
  assert.deepEqual(actions.map((a) => a.enum), ['createAccount', 'transfer', 'addKey', 'addKey']);
  assert.equal(actions[2].addKey.publicKey.toString(), page);
  assert.equal(actions[3].addKey.publicKey.toString(), owner);
});

test("the owner's own account installs the contract with no key added", () => {
  const pair = keys.agent.public_key + keys.tee.public_key;
  const actions = installActions(pair);
  assert.deepEqual(actions.map((a) => a.enum), ['useGlobalContract', 'functionCall']);
  assert.equal(actions[1].functionCall.methodName, 'w_init');
  assert.equal(actions[1].functionCall.deposit, 1n);
});

test("the new account's own transaction installs the contract and drops both keys", async () => {
  const pageKey = KeyPair.fromRandom('ed25519');
  const page = pageKey.getPublicKey().toString();
  const owner = KeyPair.fromRandom('ed25519').getPublicKey().toString();
  const pair = keys.agent.key_hash + keys.tee.key_hash;

  const actions = installAndDropKeyActions(pair, page, owner);
  assert.deepEqual(actions.map((a) => a.enum), ['useGlobalContract', 'functionCall', 'deleteKey', 'deleteKey']);
  assert.equal(actions[2].deleteKey.publicKey.toString(), owner);
  assert.equal(actions[1].functionCall.methodName, 'w_init');
  assert.deepEqual(JSON.parse(new TextDecoder().decode(actions[1].functionCall.args)), { public_key: pair });
  assert.equal(actions[1].functionCall.deposit, 1n);
  assert.equal(actions[3].deleteKey.publicKey.toString(), page);

  // signed by the page's key, it is a transaction of the account to itself
  const signed = await signTransaction(pageKey, 'agent.alice.testnet', 'agent.alice.testnet', 8n, new Uint8Array(32), actions);
  const decoded = decodeSignedTransaction(fromBase64(signed));
  assert.equal(decoded.transaction.signerId, 'agent.alice.testnet');
  assert.equal(decoded.transaction.receiverId, 'agent.alice.testnet');
  assert.equal(decoded.transaction.nonce, 8n);
  assert.equal(decoded.transaction.actions.length, 4);
});

const deterministic = JSON.parse(readFileSync(new URL('./fixtures/custody-deterministic.json', import.meta.url), 'utf8'));

test("a 0s wallet contract's state, StateInit and address are custody-core's", () => {
  assert.equal(deterministic.cases.length, 3);
  for (const c of deterministic.cases) {
    assert.equal(toHex(stateBytes(c.pair)), c.state, `${c.name}: state`);
    const codeHash = toBase58(fromHex(c.code_hash_hex, 32));
    assert.equal(toHex(stateInitBytes(c.pair, codeHash)), c.state_init, `${c.name}: state_init`);
    assert.equal(deterministicAccount(c.pair, codeHash), c.account_id, `${c.name}: address`);
  }
  // the build this page installs is the one the crate knows
  assert.equal(toHex(fromBase58(WALLET_CONTRACT_CODE_HASH)), deterministic.cases[0].code_hash_hex);
  assert.equal(deterministicAccount(deterministic.cases[0].pair), deterministic.cases[0].account_id);
  assert.ok(deterministic.cases.some((c) => c.account_id === '0scaf38f4da73c18308919d2f94e5445cd4131e2a5'));
});

test("the owner's transaction for a 0s account is one transfer to the page's key", () => {
  const actions = fundPageKeyActions();
  assert.deepEqual(actions.map((a) => a.enum), ['transfer']);
  const key = KeyPair.fromRandom('ed25519');
  assert.match(implicitAccountOf(key), /^[0-9a-f]{64}$/);
});

test('the StateInit transaction is framed as the library frames a transaction, and signed over it', () => {
  const key = KeyPair.fromRandom('ed25519');
  const signer = implicitAccountOf(key);
  const blockHash = new Uint8Array(32).fill(7);
  // the frame, against the library's own encoding of a transaction with one transfer of 5
  const u128 = (n) => { const b = new Uint8Array(16); new DataView(b.buffer).setBigUint64(0, n, true); return b; };
  const library = encodeTransaction(createTransaction(signer, key.getPublicKey(), 'bob.testnet', 9n, [actionCreators.transfer(5n)], blockHash));
  const ours = transactionFrame(key.getPublicKey().data, signer, 'bob.testnet', 9n, blockHash, Uint8Array.of(3, ...u128(5n)));
  assert.equal(toHex(ours), toHex(library));

  const pair = deterministic.cases[0].pair;
  const signed = fromBase64(signStateInitTransaction(key, signer, 9n, blockHash, pair));
  const tx = signed.slice(0, signed.length - 65);
  const action = Uint8Array.of(11, ...stateInitBytes(pair), ...new Uint8Array(16));
  assert.equal(toHex(tx), toHex(transactionFrame(key.getPublicKey().data, signer, deterministicAccount(pair), 9n, blockHash, action)));
  assert.equal(signed[signed.length - 65], 0, 'an ed25519 signature');
  assert.ok(key.verify(sha256(tx), signed.slice(signed.length - 64)), 'signed over the transaction');
});


test("a signature of another key is stopped before anything is sent, and the contract's own key is the measure", () => {
  const current = { account_id: '0s90462efa84e2dbabb27993c5968fa87eb20eb57f', agent_public_key: 'AAAA', agent_key_hash: 'ab'.repeat(32) };
  assert.equal(otherKeyRefusal(null, 'cd'.repeat(32), 'alice.testnet', 'ed25519:K'), null, 'a wallet with no contract');
  assert.equal(otherKeyRefusal(current, 'ab'.repeat(32), 'alice.testnet', 'ed25519:K'), null, 'the key that made it');
  const why = otherKeyRefusal(current, 'cd'.repeat(32), 'alice.testnet', 'ed25519:K');
  assert.ok(why, 'another key');
  for (const part of ['ed25519:K', 'alice.testnet', current.account_id, 'Nothing was sent']) assert.ok(why.includes(part), part);
});

test('a setup hands over for the accounts a setup can name, and no other', () => {
  const [mine, other] = deterministic.cases;
  assert.equal(deterministicAccount(mine.pair), mine.account_id, 'the published build is the default');
  for (const ok of ['alice.testnet', 'agent.alice.testnet', 'a.b.alice.testnet', mine.account_id]) {
    assert.ok(setupCanName(ok, 'alice.testnet', mine.pair), ok);
  }
  // A 0s address is taken only as the address of this pair: one of another
  // pair is another contract, whatever its `w_public_key` answers.
  for (const no of [
    'bob.testnet',
    'xalice.testnet',
    'alice.testnet.evil',
    '0sam.near',
    'agent-cli.coin-toss.testnet',
    other.account_id,
    '0s90462efa84e2dbabb27993c5968fa87eb20eb57f',
    mine.account_id.toUpperCase(),
  ]) {
    assert.ok(!setupCanName(no, 'alice.testnet', mine.pair), no);
  }
  assert.ok(!setupCanName(mine.account_id, 'alice.testnet', other.pair), 'the address of another pair');
});

// custody-core's vector (`vectors/statement.json`), the one the keystore holds its statement to.
const statement = JSON.parse(readFileSync(new URL('./fixtures/custody-tee-key-statement.json', import.meta.url), 'utf8'));
const KEYSTORE_KEY = `ed25519:${toBase58(fromHex(statement.keystore_public_key, 32))}`;
const stated = {
  tee_key_hash: statement.tee_hash,
  standard: statement.standard,
  root: statement.root,
  scope: statement.scope,
  keystore_public_key: KEYSTORE_KEY,
  tee_key_signature: statement.signature,
};

/** The NEAR RPC as `fetch`: `is_keystore_approved` answers `approved`; the views asked are recorded. */
function rpcAnswering(approved) {
  const asked = [];
  const fetch = async (url, init) => {
    assert.equal(url, 'https://rpc.test');
    const { params } = JSON.parse(init.body);
    asked.push({ ...params, args: JSON.parse(atob(params.args_base64)) });
    const result = Array.from(new TextEncoder().encode(JSON.stringify(approved)));
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 'x', result: { result, logs: [] } }));
  };
  return { asked, fetch };
}

async function withFetch(fetch, run) {
  const before = globalThis.fetch;
  globalThis.fetch = fetch;
  try {
    return await run();
  } finally {
    globalThis.fetch = before;
  }
}

const verify = (answer, { owner = 'alice.near', wallet = statement.wallet_id, dao = statement.dao } = {}) =>
  verifyTeeKey('https://rpc.test', dao, owner, wallet, answer);

test("the keystore's statement of the enclave's key is the keystore's text", () => {
  assert.equal(
    teeKeyStatement(statement.dao, statement.scope, statement.wallet_id, statement.standard, statement.root, statement.tee_hash),
    statement.text,
  );
  assert.equal(statement.standard, WALLET_STANDARD);
  assert.deepEqual(KEY_ROOTS, [statement.root]);
});

test("the enclave's key is used once the keystore's signature holds and the DAO approves the keystore", async () => {
  const { asked, fetch } = rpcAnswering(true);
  assert.equal(await withFetch(fetch, () => verify(stated)), statement.tee_hash);
  assert.deepEqual(asked, [
    {
      request_type: 'call_function',
      finality: 'final',
      account_id: statement.dao,
      method_name: 'is_keystore_approved',
      args_base64: asked[0].args_base64,
      args: { public_key: KEYSTORE_KEY },
    },
  ]);
});

test("the enclave's key is refused when the statement is not of this DAO, owner, wallet and key", async () => {
  const refusals = [
    ['another enclave key', { ...stated, tee_key_hash: 'ab'.repeat(32) }, {}],
    ['a key in place of its hash', { ...stated, tee_key_hash: 'ab'.repeat(1952) }, {}],
    ['another standard', { ...stated, standard: 'wallet-two-key' }, {}],
    ['no standard', { ...stated, standard: undefined }, {}],
    ['a root this page does not know', { ...stated, root: 'ckd-bls12-381:1' }, {}],
    ['no root', { ...stated, root: undefined }, {}],
    ['another generation', { ...stated, scope: 'owner:alice.near:2' }, {}],
    ['a generation 0', { ...stated, scope: 'owner:alice.near:0' }, {}],
    ['a generation with a leading zero', { ...stated, scope: 'owner:alice.near:01' }, {}],
    ['a scope of no generation', { ...stated, scope: 'owner:alice.near' }, {}],
    ['another owner', stated, { owner: 'bob.near' }],
    ['another wallet', stated, { wallet: '00000000-0000-0000-0000-000000000000' }],
    ['a wallet id that carries a line of its own', stated, { wallet: `${statement.wallet_id}\nroot:other` }],
    ["the other network's DAO", stated, { dao: 'dao.outlayer.testnet' }],
    ['another keystore key', { ...stated, keystore_public_key: `ed25519:${'1'.repeat(32)}` }, {}],
    ['a key not in base58', { ...stated, keystore_public_key: 'ed25519:0OIl' }, {}],
    ['a key of another scheme', { ...stated, keystore_public_key: 'secp256k1:abc' }, {}],
    ['a signature cut short', { ...stated, tee_key_signature: statement.signature.slice(2) }, {}],
    ['no statement', { tee_key_hash: statement.tee_hash }, {}],
  ];
  for (const [name, answer, against] of refusals) {
    const { asked, fetch } = rpcAnswering(true);
    await assert.rejects(withFetch(fetch, () => verify(answer, against)), /Do not go on/, name);
    assert.equal(asked.length, 0, `${name}: the DAO is read only for a signature that holds`);
  }
});


/** Run `run` in a browser whose WebCrypto has no Ed25519: importing or verifying with it throws. */
async function withoutWebCryptoEd25519(run) {
  const subtle = globalThis.crypto.subtle;
  const named = (algorithm) => (typeof algorithm === 'string' ? algorithm : algorithm?.name);
  const refuse = (method) => {
    const original = subtle[method];
    subtle[method] = function (...args) {
      const algorithm = method === 'importKey' ? args[2] : args[0];
      if (named(algorithm) === 'Ed25519') return Promise.reject(new DOMException('Unrecognized name.', 'NotSupportedError'));
      return original.apply(this, args);
    };
    return () => delete subtle[method];
  };
  const restore = [refuse('importKey'), refuse('verify')];
  try {
    return await run();
  } finally {
    for (const undo of restore) undo();
  }
}

test("the enclave's key and an owner's NEP-413 signature are verified without the browser's WebCrypto Ed25519", async () => {
  await withoutWebCryptoEd25519(async () => {
    assert.equal(await withFetch(rpcAnswering(true).fetch, () => verify(stated)), statement.tee_hash);
    const signature = fromHex(statement.signature, 64);
    for (const at of [0, 31, 32, 63]) {
      const changed = signature.slice();
      changed[at] ^= 1;
      const { asked, fetch } = rpcAnswering(true);
      await assert.rejects(
        withFetch(fetch, () => verify({ ...stated, tee_key_signature: toHex(changed) })),
        /Do not go on: .*the keystore's signature does not state/,
        `byte ${at}`,
      );
      assert.equal(asked.length, 0, `byte ${at}: the DAO is read only for a signature that holds`);
    }
    await assert.rejects(withFetch(rpcAnswering(true).fetch, () => verify({ ...stated, tee_key_signature: 'ff'.repeat(64) })), /Do not go on/);

    const nonce = fromHex(NEP413.nonce_hex, 32);
    const key = fromHex(NEP413.owner_public_key_hex, 32);
    const owners = fromBase64(NEP413.signature_base64);
    assert.equal(await verifyNep413(key, owners, NEP413.message, NEP413.recipient, nonce), true);
    for (const at of [0, 31, 32, 63]) {
      const changed = owners.slice();
      changed[at] ^= 1;
      assert.equal(await verifyNep413(key, changed, NEP413.message, NEP413.recipient, nonce), false, `byte ${at}`);
    }
    // what no verifier can take is a `false`, not a crash
    assert.equal(await verifyNep413(key, new Uint8Array(64).fill(0xff), NEP413.message, NEP413.recipient, nonce), false);
    assert.equal(await verifyNep413(new Uint8Array(32).fill(0xff), owners, NEP413.message, NEP413.recipient, nonce), false);
    assert.equal(await verifyNep413(key, owners, NEP413.message, NEP413.recipient, nonce.slice(1)), false);
  });
});

test("the enclave's key is refused for a keystore the DAO does not approve, or a DAO that cannot be read", async () => {
  for (const approved of [false, 'true', null]) {
    await assert.rejects(withFetch(rpcAnswering(approved).fetch, () => verify(stated)), /is not a keystore dao\.outlayer\.near approved/);
  }
  const failing = async () => new Response(JSON.stringify({ error: { message: 'UNKNOWN_ACCOUNT' } }));
  await assert.rejects(withFetch(failing, () => verify(stated)), /could not be read/);
  const down = async () => {
    throw new TypeError('fetch failed');
  };
  await assert.rejects(withFetch(down, () => verify(stated)), /could not be read/);
});

// The coordinator's `handover_message` and its test name the same text, recipient and nonce.
test("the owner's word on a hand-over is the coordinator's message, for this setup alone", () => {
  assert.equal(HANDOVER_RECIPIENT, 'outlayer-wallet-contract-setup');
  assert.equal(
    handoverMessage('alice.near', 'w-1', '0s90462efa84e2dbabb27993c5968fa87eb20eb57f', 'ab'.repeat(32)),
    `Give your OutLayer agent the wallet contract 0s90462efa84e2dbabb27993c5968fa87eb20eb57f. Sign it only on app.outlayer.ai, when you set up an agent of yours.\nOwner: alice.near\nWallet: w-1\nAgent key: ${'ab'.repeat(32)}`,
  );
  assert.equal(toHex(handoverNonce('f'.repeat(64))), toHex(sha256(new TextEncoder().encode('f'.repeat(64)))));
  assert.notEqual(toHex(handoverNonce('a')), toHex(handoverNonce('b')));
});

test("a setup link names the token and the hash of the agent's one-time key, and a link without it is refused", () => {
  const token = 'ab'.repeat(32);
  const to = 'cd'.repeat(32);
  assert.deepEqual(setupLink(`setup=${token}&to=${to}`), { token, to, refusal: null });
  assert.deepEqual(setupLink(`to=${to}&setup=${token}`), { token, to, refusal: null });
  assert.deepEqual(setupLink(''), { token: '', to: null, refusal: null }, 'no link');
  assert.deepEqual(setupLink(`to=${to}`), { token: '', to: null, refusal: null }, 'no token: no link');
  assert.match(setupLink(`setup=${token}`).refusal ?? '', /cut short/);
  // a name given twice, or a third name, is no link: the first `to` is not taken over the second
  const other = 'ef'.repeat(32);
  assert.match(setupLink(`setup=${token}&to=${other}&to=${to}`).refusal ?? '', /cut short/);
  assert.match(setupLink(`setup=${token}&setup=${token}&to=${to}`).refusal ?? '', /cut short/);
  assert.match(setupLink(`to=${to}&setup=${token}&x=1`).refusal ?? '', /cut short/);
  for (const bad of [`setup=${token.slice(2)}&to=${to}`, `setup=${token}&to=${to.slice(2)}`, `setup=${token}&to=${to.toUpperCase()}`, `setup=${token}&to=`]) {
    assert.match(setupLink(bad).refusal ?? '', /cut short/, bad);
  }
});
