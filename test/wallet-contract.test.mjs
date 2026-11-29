import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { KeyPair } from '@near-js/crypto';
import { actionCreators, createTransaction, decodeSignedTransaction, encodeTransaction } from '@near-js/transactions';
import { sha256 } from '@noble/hashes/sha256';
import {
  AGENT_KEY_NONCE,
  AGENT_KEY_RECIPIENT,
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
  teeKeyStatement,
  verifyTeeKey,
  openAgentKey,
  NEP413_TAG,
  nep413Hash,
  verifyNep413,
  pairText,
  publicKeyOfSeed,
  sealAgentKey,
  signTransaction,
  toHex,
} from '../lib/wallet-contract.ts';

// The Rust implementation's own vector (`custody-core/vectors/keys.json`), byte for byte.
const keys = JSON.parse(readFileSync(new URL('./fixtures/custody-keys.json', import.meta.url), 'utf8'));
// node:crypto's NEP-413 signature of the agent key's message; the coordinator's
// `verify_nep413_signature` accepts it, and the SDK holds its check to the same file.
const NEP413 = JSON.parse(readFileSync(new URL('./fixtures/custody-nep413-agent-key.json', import.meta.url), 'utf8'));

test("the request for the agent's key is the one the enclave's crate derives from", () => {
  assert.equal(agentKeyMessage(keys.owner, keys.wallet_id), keys.agent.nep413_message);
  assert.equal(AGENT_KEY_RECIPIENT, keys.agent.nep413_recipient);
  assert.equal(toHex(AGENT_KEY_NONCE), keys.agent.nep413_nonce);
  assert.equal(AGENT_KEY_NONCE.length, 32);
});

test("the agent's key follows from the owner's signature as in the crate", async () => {
  const seed = await agentKeySeed(fromHex(keys.agent.signature, 64), keys.owner, keys.wallet_id);
  assert.equal(toHex(seed), keys.agent.seed);
  assert.equal(toHex(await publicKeyOfSeed(seed)), keys.agent.public_key);
  await assert.rejects(agentKeySeed(new Uint8Array(63), keys.owner, keys.wallet_id));
});

test('the pair is agent then TEE, and two equal keys are not a pair', () => {
  const agent = fromHex(keys.agent.public_key, 32);
  assert.equal(pairText(agent, keys.tee.public_key), keys.agent.public_key + keys.tee.public_key);
  assert.throws(() => pairText(agent, keys.agent.public_key));
  assert.throws(() => pairText(agent, keys.tee.public_key.toUpperCase()));
});

test("the owner's signature and its key are sealed to the agent and to this wallet alone", async () => {
  const recipient = await crypto.subtle.generateKey({ name: 'X25519' }, true, ['deriveBits']);
  const recipientHex = toHex(new Uint8Array(await crypto.subtle.exportKey('raw', recipient.publicKey)));
  const signature = fromHex(NEP413.signature_hex, 64);
  const signer = fromHex(NEP413.owner_public_key_hex, 32);

  const sealed = await sealAgentKey(recipientHex, signature, signer, keys.wallet_id);
  assert.equal(sealed.length, 1 + 32 + 96 + 16);
  assert.equal(sealed[0], 0x03);
  assert.deepEqual(await openAgentKey(recipient, sealed, keys.wallet_id), { signature, publicKey: signer });

  await assert.rejects(openAgentKey(recipient, sealed, 'another-wallet'));
  const other = await crypto.subtle.generateKey({ name: 'X25519' }, true, ['deriveBits']);
  await assert.rejects(openAgentKey(other, sealed, keys.wallet_id));
  // sealed again, it is other bytes: a fresh key pair each time
  assert.notDeepEqual(await sealAgentKey(recipientHex, signature, signer, keys.wallet_id), sealed);
  // the earlier format, a seed under the byte 0x02, is refused unopened
  const old = Uint8Array.from([0x02, ...sealed.slice(1, 1 + 32 + 32 + 16)]);
  await assert.rejects(openAgentKey(recipient, old, keys.wallet_id), /not a sealed owner's signature/);
  await assert.rejects(openAgentKey(recipient, Uint8Array.from([0x02, ...sealed.slice(1)]), keys.wallet_id), /not a sealed/);
  await assert.rejects(sealAgentKey(recipientHex, signature.slice(0, 32), signer, keys.wallet_id));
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
  assert.equal(await verifyNep413(fromHex(keys.tee.public_key, 32), signature, NEP413.message, NEP413.recipient, nonce), false);
  const flipped = signature.slice();
  flipped[63] ^= 1;
  assert.equal(await verifyNep413(key, flipped, NEP413.message, NEP413.recipient, nonce), false);
  // the agent's key the vector names follows from the signature
  const seed = await agentKeySeed(signature, NEP413.owner, NEP413.wallet_id);
  assert.equal(toHex(seed), NEP413.agent_seed);
  assert.equal(toHex(await publicKeyOfSeed(seed)), NEP413.agent_public_key);
});

test('base58 reads a code hash as its 32 bytes', () => {
  assert.equal(
    toHex(fromBase58('651XC7DH8J4Xczf8JKXH9pyveBY8ZuNCfy5HZ3SvuSiL')),
    '4b5158b0d1e911e86575ec7aa3cd07d5df23b5aa5572544aa981b5e154eb6771',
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
  const pair = keys.agent.public_key + keys.tee.public_key;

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
    assert.equal(toHex(stateInitBytes(c.pair, deterministic.code_hash)), c.state_init, `${c.name}: state_init`);
    assert.equal(deterministicAccount(c.pair, deterministic.code_hash), c.account_id, `${c.name}: address`);
  }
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
  const current = { account_id: '0s90462efa84e2dbabb27993c5968fa87eb20eb57f', agent_public_key: 'ab'.repeat(32) };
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

// The keystore's own vector (`keystore-worker/src/fixtures/tee_key_statement_vector.json`), byte for byte.
const statement = JSON.parse(readFileSync(new URL('./fixtures/custody-tee-key-statement.json', import.meta.url), 'utf8'));
const stated = {
  tee_public_key: statement.tee,
  scope: statement.scope,
  keystore_public_key: statement.public_key,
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

const verify = (answer, { owner = 'alice.testnet', wallet = statement.wallet, dao = statement.dao } = {}) =>
  verifyTeeKey('https://rpc.test', dao, owner, wallet, answer);

test("the keystore's statement of the enclave's key is the keystore's text", () => {
  assert.equal(teeKeyStatement(statement.dao, statement.scope, statement.wallet, statement.tee), statement.statement);
});

test("the enclave's key is used once the keystore's signature holds and the DAO approves the keystore", async () => {
  const { asked, fetch } = rpcAnswering(true);
  assert.equal(await withFetch(fetch, () => verify(stated)), statement.tee);
  assert.deepEqual(asked, [
    {
      request_type: 'call_function',
      finality: 'final',
      account_id: statement.dao,
      method_name: 'is_keystore_approved',
      args_base64: asked[0].args_base64,
      args: { public_key: statement.public_key },
    },
  ]);
});

test("the enclave's key is refused when the statement is not of this DAO, owner, wallet and key", async () => {
  const refusals = [
    ['another enclave key', { ...stated, tee_public_key: 'ab'.repeat(32) }, {}],
    ['another generation', { ...stated, scope: 'owner:alice.testnet:2' }, {}],
    ['a generation 0', { ...stated, scope: 'owner:alice.testnet:0' }, {}],
    ['a generation with a leading zero', { ...stated, scope: 'owner:alice.testnet:01' }, {}],
    ['a scope of no generation', { ...stated, scope: 'owner:alice.testnet' }, {}],
    ['another owner', stated, { owner: 'bob.testnet' }],
    ['another wallet', stated, { wallet: '00000000-0000-0000-0000-000000000000' }],
    ["the other network's DAO", stated, { dao: 'dao.outlayer.near' }],
    ['another keystore key', { ...stated, keystore_public_key: `ed25519:${'1'.repeat(32)}` }, {}],
    ['a key not in base58', { ...stated, keystore_public_key: 'ed25519:0OIl' }, {}],
    ['a key of another scheme', { ...stated, keystore_public_key: 'secp256k1:abc' }, {}],
    ['a signature cut short', { ...stated, tee_key_signature: statement.signature.slice(2) }, {}],
    ['no statement', { tee_public_key: statement.tee }, {}],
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
    assert.equal(await withFetch(rpcAnswering(true).fetch, () => verify(stated)), statement.tee);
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
    await assert.rejects(withFetch(rpcAnswering(approved).fetch, () => verify(stated)), /is not a keystore dao\.outlayer\.testnet approved/);
  }
  const failing = async () => new Response(JSON.stringify({ error: { message: 'UNKNOWN_ACCOUNT' } }));
  await assert.rejects(withFetch(failing, () => verify(stated)), /could not be read/);
  const down = async () => {
    throw new TypeError('fetch failed');
  };
  await assert.rejects(withFetch(down, () => verify(stated)), /could not be read/);
});

test("a setup link names the token and the agent's one-time key, and a link without the key is refused", () => {
  const token = 'ab'.repeat(32);
  const to = 'cd'.repeat(32);
  assert.deepEqual(setupLink(`setup=${token}&to=${to}`), { token, to, refusal: null });
  assert.deepEqual(setupLink(`to=${to}&setup=${token}`), { token, to, refusal: null });
  assert.deepEqual(setupLink(''), { token: '', to: null, refusal: null }, 'no link');
  assert.deepEqual(setupLink(`to=${to}`), { token: '', to: null, refusal: null }, 'no token: no link');
  assert.match(setupLink(`setup=${token}`).refusal ?? '', /older agent setup/);
  for (const bad of [`setup=${token.slice(2)}&to=${to}`, `setup=${token}&to=${to.slice(2)}`, `setup=${token}&to=${to.toUpperCase()}`, `setup=${token}&to=`]) {
    assert.match(setupLink(bad).refusal ?? '', /cut short/, bad);
  }
});
