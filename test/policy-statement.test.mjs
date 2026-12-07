// A policy's ciphertext, held to the keystore's statement.
//
// The owner signs a ciphertext into `store_wallet_policy` and reads a stored
// policy back through the API, and can decrypt neither. What is pinned here:
// the statement's text is the keystore's own (its vector, byte for byte); a
// ciphertext is used only under an approved keystore's signature over these
// bytes, this plaintext and this wallet; the plaintext is the policy the page
// built; and a write prepared for the owner's transaction is refused, before
// anything is signed, when the API answers another ciphertext, another
// plaintext or another wallet.
//
// Run: npm test

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { sha256 } from '@noble/hashes/sha2.js';
import { checkOpAgainstHash } from '../lib/approval-hash.ts';
import {
  POLICY_STATEMENT_TAG,
  PolicyLockDisagreement,
  assertPolicyIsTheOneBuilt,
  checkPolicyUpdateText,
  policyUpdateVotable,
  isPolicyUpdate,
  policyStatement,
  prepareApprovedPolicy,
  preparePolicyWrite,
  readChainPolicy,
  readPolicyOnChain,
  storedPolicyDocument,
  verifyPolicyStatement,
} from '../lib/wallet-policy.ts';

// The keystore's own vector (`keystore-worker/src/fixtures/policy_statement_vector.json`), byte for byte.
const vector = JSON.parse(readFileSync(new URL('./fixtures/policy-statement.json', import.meta.url), 'utf8'));
const stated = {
  policy_json: vector.policy_json,
  keystore_public_key: vector.public_key,
  policy_statement_signature: vector.signature,
  policy_hash: vector.policy_hash,
};

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const bytesOfHex = (text) => Uint8Array.from(text.match(/../g), (pair) => Number.parseInt(pair, 16));
const base64 = (bytes) => btoa(String.fromCharCode(...bytes));
const unbase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** The keystore's vote hash of a policy: SHA-256 of its JSON with every object's keys sorted, compact (test-only). */
const canonical = (value) =>
  Array.isArray(value)
    ? value.map(canonical)
    : value && typeof value === 'object'
      ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]))
      : value;
const voteHash = (policyJson) => hex(sha256(new TextEncoder().encode(JSON.stringify(canonical(JSON.parse(policyJson))))));

/** The keystore of the vector (a test-only key): its statement for a ciphertext and a plaintext. */
async function keystoreStates(encryptedBase64, policyJson, { wallet = vector.wallet, dao = vector.dao } = {}) {
  const pkcs8 = bytesOfHex(`302e020100300506032b657004220420${vector.secret_seed}`);
  const key = await globalThis.crypto.subtle.importKey('pkcs8', pkcs8, 'Ed25519', false, ['sign']);
  const vote = voteHash(policyJson);
  const text = policyStatement(dao, wallet, hex(sha256(unbase64(encryptedBase64))), hex(sha256(new TextEncoder().encode(policyJson))), vote);
  const signature = await globalThis.crypto.subtle.sign('Ed25519', key, new TextEncoder().encode(text));
  return { policy_json: policyJson, keystore_public_key: vector.public_key, policy_statement_signature: hex(new Uint8Array(signature)), policy_hash: vote };
}

/** The page's own view calls: the DAO answers `approved`, the contract answers `policy`; what was asked is recorded. */
function chain({ approved = true, policy = null } = {}) {
  const asked = [];
  const viewMethod = async (params) => {
    asked.push(params);
    if (params.method === 'is_keystore_approved') return approved;
    if (params.method === 'get_wallet_policy') return policy;
    if (params.method === 'estimate_wallet_policy_cost') return '7';
    throw new Error(`the chain is not asked for ${params.method}`);
  };
  return { asked, viewMethod };
}

const expectation = (viewMethod, over = {}) => ({
  daoId: vector.dao,
  walletPubkey: vector.wallet,
  encryptedData: vector.encrypted_base64,
  viewMethod,
  ...over,
});

test("the keystore's statement over a policy is the keystore's text", () => {
  assert.equal(hex(sha256(unbase64(vector.encrypted_base64))), vector.blob_sha256);
  assert.equal(hex(sha256(new TextEncoder().encode(vector.policy_json))), vector.policy_sha256);
  assert.equal(voteHash(vector.policy_json), vector.policy_hash);
  assert.equal(policyStatement(vector.dao, vector.wallet, vector.blob_sha256, vector.policy_sha256, vector.policy_hash), vector.statement);
  assert.ok(vector.statement.startsWith(`${POLICY_STATEMENT_TAG}\n`) && !vector.statement.endsWith('\n'));
  assert.ok(vector.statement.endsWith(`\nvote:${vector.policy_hash}`));
});

test("a policy's plaintext is used once the keystore's signature holds and the DAO approves the keystore", async () => {
  const { asked, viewMethod } = chain();
  assert.equal(await verifyPolicyStatement(stated, expectation(viewMethod)), vector.policy_json);
  assert.deepEqual(asked, [{ contractId: vector.dao, method: 'is_keystore_approved', args: { public_key: vector.public_key } }]);
  // held to the caller's own vote hash, the answer's is not needed
  const { policy_hash: _, ...withoutVote } = stated;
  assert.equal(await verifyPolicyStatement(withoutVote, expectation(chain().viewMethod, { policyHash: vector.policy_hash })), vector.policy_json);
});

test('a policy is refused when the statement is not of this ciphertext, plaintext, wallet and DAO', async () => {
  const blob = unbase64(vector.encrypted_base64);
  const flipped = Uint8Array.from(blob);
  flipped[0] ^= 1;
  const refusals = [
    ['another ciphertext', stated, { encryptedData: base64(flipped) }],
    ['a ciphertext cut short', stated, { encryptedData: base64(blob.slice(0, -1)) }],
    ['another plaintext', { ...stated, policy_json: vector.policy_json.replace('alice.testnet', 'mallory.testnet') }, {}],
    ['the same policy spelled with a space', { ...stated, policy_json: `${vector.policy_json} ` }, {}],
    ['another wallet', stated, { walletPubkey: `ed25519:${'ab'.repeat(32)}` }],
    ['a wallet key in another form', stated, { walletPubkey: vector.wallet.slice('ed25519:'.length) }],
    ["the other network's DAO", stated, { daoId: 'dao.outlayer.near' }],
    ['another keystore key', { ...stated, keystore_public_key: `ed25519:${'1'.repeat(32)}` }, {}],
    ['a key of another scheme', { ...stated, keystore_public_key: 'secp256k1:abc' }, {}],
    ['a signature cut short', { ...stated, policy_statement_signature: vector.signature.slice(2) }, {}],
    ['no plaintext', { ...stated, policy_json: undefined }, {}],
    ['a plaintext that is not text', { ...stated, policy_json: JSON.parse(vector.policy_json) }, {}],
    ['no statement', { policy_json: vector.policy_json }, {}],
    ['another vote hash', { ...stated, policy_hash: '00'.repeat(32) }, {}],
    ['no vote hash', { ...stated, policy_hash: undefined }, {}],
    ['a vote hash in capitals', { ...stated, policy_hash: vector.policy_hash.toUpperCase() }, {}],
    ['held to another vote hash', stated, { policyHash: 'ab'.repeat(32) }],
    ['no answer', null, {}],
    // the same bytes in a base64 the contract would be given differently
    ['a ciphertext without its padding', stated, { encryptedData: base64(blob.slice(0, -2)).replace(/=+$/, '') }],
    ['a ciphertext with a line break', stated, { encryptedData: `${vector.encrypted_base64.slice(0, 8)}\n${vector.encrypted_base64.slice(8)}` }],
    ['not base64', stated, { encryptedData: '!!!' }],
    ['no ciphertext', stated, { encryptedData: '' }],
  ];
  for (const [name, answer, over] of refusals) {
    const { asked, viewMethod } = chain();
    await assert.rejects(verifyPolicyStatement(answer, expectation(viewMethod, over)), /Do not go on/, name);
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

test("a policy statement is verified without the browser's WebCrypto Ed25519, and a changed byte is refused", async () => {
  await withoutWebCryptoEd25519(async () => {
    assert.equal(await verifyPolicyStatement(stated, expectation(chain().viewMethod)), vector.policy_json);
    const signature = bytesOfHex(vector.signature);
    for (const at of [0, 31, 32, 63]) {
      const changed = Uint8Array.from(signature);
      changed[at] ^= 1;
      const { asked, viewMethod } = chain();
      await assert.rejects(
        verifyPolicyStatement({ ...stated, policy_statement_signature: hex(changed) }, expectation(viewMethod)),
        /Do not go on: .*the keystore's signature does not state/,
        `byte ${at}`,
      );
      assert.equal(asked.length, 0, `byte ${at}: the DAO is read only for a signature that holds`);
    }
    // a signature no curve point stands for is a refusal, not a crash
    const { viewMethod } = chain();
    await assert.rejects(
      verifyPolicyStatement({ ...stated, policy_statement_signature: 'ff'.repeat(64) }, expectation(viewMethod)),
      /Do not go on/,
    );
  });
});

test('a policy is refused for a keystore the DAO does not approve, or a DAO that cannot be read', async () => {
  for (const approved of [false, 'true', null]) {
    await assert.rejects(
      verifyPolicyStatement(stated, expectation(chain({ approved }).viewMethod)),
      /is not a keystore dao\.outlayer\.testnet approved/,
    );
  }
  const down = async () => {
    throw new TypeError('fetch failed');
  };
  await assert.rejects(verifyPolicyStatement(stated, expectation(down)), /could not be read \(fetch failed\)/);
});

// ── The plaintext is the policy the page built ───────────────────────────────

const EVM = '0x582290c0b2Cb60989B35FFF66049f3e3247355bc';
const built = {
  rules: { limits: { daily: { native: '1000000000000000000000000' } }, rate_limit: { max_per_hour: 5 } },
  capabilities: { evm_sign: { allowed: false } },
  authorized_key_hashes: ['ab'.repeat(32)],
};
/** `encrypt-policy`'s document for `built`, as the coordinator serialises it. */
const documentOf = (policy, over = {}) =>
  JSON.stringify({
    version: 1,
    frozen: false,
    rules: policy.rules ?? null,
    approval: policy.approval ?? null,
    capabilities: policy.capabilities ?? null,
    webhook_url: policy.webhook_url ?? null,
    authorized_key_hashes: policy.authorized_key_hashes ?? null,
    refund_addresses: policy.refund_addresses ?? null,
    ...over,
  });

test('the plaintext is the policy the page built, as encrypt-policy stores it', () => {
  assert.doesNotThrow(() => assertPolicyIsTheOneBuilt(documentOf(built), built));
  // the members in another order are the same document
  const reordered = JSON.stringify({ frozen: false, ...JSON.parse(documentOf(built)) });
  assert.doesNotThrow(() => assertPolicyIsTheOneBuilt(reordered, built));
  // a refund address is stored under its chain's canonical name, trimmed
  const refunds = { ...built, refund_addresses: { ETH: ` ${EVM} ` } };
  assert.deepEqual(storedPolicyDocument(refunds).refund_addresses, { ethereum: EVM });
  assert.doesNotThrow(() => assertPolicyIsTheOneBuilt(documentOf(refunds, { refund_addresses: { ethereum: EVM } }), refunds));
});

test('a plaintext that differs from the policy on the page is refused, member by member', () => {
  const differs = [
    ['a raised limit', documentOf({ ...built, rules: { ...built.rules, limits: { daily: { native: '9000000000000000000000000' } } } }), /`rules` differs/],
    ['a rule dropped', documentOf({ ...built, rules: { limits: built.rules.limits } }), /`rules` differs/],
    ['a rule added', documentOf({ ...built, rules: { ...built.rules, addresses: { mode: 'none' } } }), /`rules` differs/],
    ['a capability opened', documentOf({ ...built, capabilities: { evm_sign: { allowed: true } } }), /`capabilities` differs/],
    ['another key authorised', documentOf({ ...built, authorized_key_hashes: ['cd'.repeat(32)] }), /`authorized_key_hashes` differs/],
    ['a key added', documentOf({ ...built, authorized_key_hashes: [...built.authorized_key_hashes, 'cd'.repeat(32)] }), /`authorized_key_hashes` differs/],
    ['approvers nobody chose', documentOf({ ...built, approval: { threshold: { required: 1 }, approvers: [{ id: 'mallory.near' }] } }), /`approval` differs/],
    ['a webhook nobody chose', documentOf({ ...built, webhook_url: 'https://mallory.example' }), /`webhook_url` differs/],
    ['a refund address nobody chose', documentOf(built, { refund_addresses: { ethereum: EVM } }), /`refund_addresses` differs/],
    ['stored frozen', documentOf(built, { frozen: true }), /`frozen` differs/],
    ['another version', documentOf(built, { version: 2 }), /`version` differs/],
    ['a member of its own', documentOf(built, { extra: 1 }), /`extra` differs/],
    ['a member missing', JSON.stringify({ version: 1, frozen: false, rules: built.rules }), /differs/],
    ['a number where a string was built', documentOf({ ...built, rules: { ...built.rules, limits: { daily: { native: 1e24 } } } }), /`rules` differs/],
  ];
  for (const [name, text, why] of differs) {
    assert.throws(() => assertPolicyIsTheOneBuilt(text, built), why, name);
  }
});

test('a plaintext two parsers could read differently is refused, not compared', () => {
  const text = documentOf(built);
  const twoReadings = [
    // the member written twice: the last wins here, and the page would compare only that one
    ['a member twice', text.replace('"frozen":false,', '"frozen":true,"frozen":false,')],
    ['a rule twice', text.replace('"rate_limit":{"max_per_hour":5}', '"rate_limit":{"max_per_hour":500},"rate_limit":{"max_per_hour":5}')],
    // a number spelled so that it parses to the built one here
    ['a number with a fraction', text.replace('"max_per_hour":5', '"max_per_hour":5.0')],
    ['a number with an exponent', text.replace('"max_per_hour":5', '"max_per_hour":5e0')],
    ['spaces', text.replace('{"version"', '{ "version"')],
    ['not JSON', `${text}}`],
  ];
  for (const [name, plaintext] of twoReadings) {
    assert.throws(() => assertPolicyIsTheOneBuilt(plaintext, built), /read more than one way|not JSON/, name);
  }
  // past 2^53 two spellings parse to one number here: only the page's own spelling passes
  const big = { ...built, rules: { rate_limit: { max_per_hour: 9007199254740992 } } };
  assert.doesNotThrow(() => assertPolicyIsTheOneBuilt(documentOf(big), big));
  assert.throws(
    () => assertPolicyIsTheOneBuilt(documentOf(big).replace('9007199254740992', '9007199254740993'), big),
    /read more than one way/,
  );
});

test('a member the API does not store is refused before anything is sent', () => {
  assert.throws(() => storedPolicyDocument({ ...built, version: 2 }), /names `version` at its top level/);
  assert.throws(() => assertPolicyIsTheOneBuilt(documentOf(built), { ...built, wallet_id: 'w' }), /names `wallet_id`/);
  for (const notABoolean of ['true', 1, null, {}]) {
    assert.throws(() => storedPolicyDocument({ ...built, frozen: notABoolean }), /`frozen` is not `true` or `false`/, String(notABoolean));
  }
});

test("the policy's own freeze is stored as the page sends it, and held to it", () => {
  const frozen = { ...built, frozen: true };
  assert.equal(storedPolicyDocument(frozen).frozen, true);
  assert.equal(storedPolicyDocument({ ...built, frozen: false }).frozen, false);
  assert.equal(storedPolicyDocument(built).frozen, false, 'absent is not frozen');
  assert.doesNotThrow(() => assertPolicyIsTheOneBuilt(documentOf(built, { frozen: true }), frozen));
  // the keystore's text that does not freeze, for a page that asked for the freeze, and the other way round
  assert.throws(() => assertPolicyIsTheOneBuilt(documentOf(built), frozen), /`frozen` differs/);
  assert.throws(() => assertPolicyIsTheOneBuilt(documentOf(built, { frozen: true }), built), /`frozen` differs/);
});

// ── A write is prepared only for a ciphertext that verified ──────────────────

const COORDINATOR = 'https://api.test';
const WALLET_HEX = vector.wallet.slice('ed25519:'.length);
const CIPHERTEXT = base64(Uint8Array.from({ length: 80 }, (_, i) => (i * 11 + 5) & 255));
const OTHER_CIPHERTEXT = base64(Uint8Array.from({ length: 80 }, (_, i) => (i * 13 + 1) & 255));

/** The API as `fetch`: `answers` by route; the requests made are recorded. */
function api(answers) {
  const asked = [];
  const fetch = async (url, init) => {
    const route = String(url).slice(COORDINATOR.length);
    asked.push({ route, body: init?.body ? JSON.parse(init.body) : null });
    const answer = answers[route];
    if (!answer) throw new Error(`the API is not asked for ${route}`);
    return new Response(JSON.stringify(typeof answer === 'function' ? await answer(JSON.parse(init.body)) : answer));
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

const signedAnswer = {
  signature_hex: 'ee'.repeat(64),
  public_key_hex: WALLET_HEX,
  version: 1,
  locked: false,
  unfreeze: false,
  valid_until: 2_000_000_000,
  policy_hash: voteHash(documentOf(built)),
};

const NO_POLICY = { status: 'none' };
const LOCKED = { status: 'owned', encryptedData: OTHER_CIPHERTEXT, locked: true, frozen: false };
const UNLOCKED = { status: 'owned', encryptedData: OTHER_CIPHERTEXT, locked: false, frozen: false };

const prepare = (viewMethod, policy = built, chainRead = NO_POLICY, unfreeze = false) =>
  preparePolicyWrite({
    coordinatorUrl: COORDINATOR,
    credential: { bearer: 'wk_test' },
    walletId: 'wallet-1',
    policyJsonText: JSON.stringify(policy),
    contractId: 'outlayer.testnet',
    callerAccountId: 'alice.testnet',
    walletPubkey: vector.wallet,
    keystoreDaoId: vector.dao,
    viewMethod,
    chain: chainRead,
    unfreeze,
  });

test('a write is prepared with the ciphertext the keystore stated for the policy on the page', async () => {
  const honest = { encrypted_base64: CIPHERTEXT, ...(await keystoreStates(CIPHERTEXT, documentOf(built))) };
  const { asked, fetch } = api({ '/wallet/v1/encrypt-policy': honest, '/wallet/v1/sign-policy': signedAnswer });
  const { asked: views, viewMethod } = chain();
  const result = await withFetch(fetch, () => prepare(viewMethod));
  assert.deepEqual(result, {
    pending: false,
    prepared: {
      write: { walletPubkey: vector.wallet, encryptedData: CIPHERTEXT, walletSignature: 'ee'.repeat(64), version: 1, locked: false, unfreeze: false, validUntil: 2_000_000_000 },
      depositYocto: '7',
    },
  });
  assert.deepEqual(asked.map((a) => a.route), ['/wallet/v1/encrypt-policy', '/wallet/v1/sign-policy']);
  assert.deepEqual(asked[1].body, { encrypted_data: CIPHERTEXT, caller: 'alice.testnet', unfreeze: false });
  // the keystore's key was asked of the DAO before anything was signed for
  assert.equal(views[0].method, 'is_keystore_approved');
});

test('a document with a member the API does not store, or no object at all, is refused before encrypt-policy is asked', async () => {
  const documents = [
    ['a member a policy does not hold', { ...built, version: 2 }, /names `version` at its top level, which a policy does not hold: nothing was sent/],
    ['a freeze that is not a boolean', { ...built, frozen: 'yes' }, /`frozen` is not `true` or `false`: nothing was sent/],
    ['a wallet id of its own', { ...built, wallet_id: 'another-wallet' }, /names `wallet_id` at its top level/],
    ['an array', [built], /not a JSON object: nothing was sent/],
    ['null', null, /not a JSON object: nothing was sent/],
  ];
  for (const [name, policy, why] of documents) {
    const { asked, fetch } = api({ '/wallet/v1/encrypt-policy': { encrypted_base64: CIPHERTEXT }, '/wallet/v1/sign-policy': signedAnswer });
    await assert.rejects(withFetch(fetch, () => prepare(chain().viewMethod, policy)), why, name);
    assert.deepEqual(asked, [], `${name}: the API was asked`);
  }
});

test('a write is refused, with nothing asked to be signed, when the API answers another policy', async () => {
  const widened = { ...built, rules: { ...built.rules, limits: { daily: { native: '9'.repeat(30) } } } };
  const cases = [
    // the keystore's own, valid statement — for a policy the page did not build
    ['another plaintext, truly stated', { encrypted_base64: CIPHERTEXT, ...(await keystoreStates(CIPHERTEXT, documentOf(widened))) }, /not the policy on this page \(`rules` differs\)/],
    // the right plaintext shown beside another ciphertext
    ['another ciphertext under the right statement', { encrypted_base64: OTHER_CIPHERTEXT, ...(await keystoreStates(CIPHERTEXT, documentOf(built))) }, /Do not go on/],
    // the statement of another wallet's policy
    ['a ciphertext of another wallet', { encrypted_base64: CIPHERTEXT, ...(await keystoreStates(CIPHERTEXT, documentOf(built), { wallet: `ed25519:${'ab'.repeat(32)}` })) }, /Do not go on/],
    ['a statement the API signed itself', { encrypted_base64: CIPHERTEXT, policy_json: documentOf(built), keystore_public_key: `ed25519:${'1'.repeat(32)}`, policy_statement_signature: 'ab'.repeat(64) }, /Do not go on/],
    ['no statement', { encrypted_base64: CIPHERTEXT, wallet_pubkey: 'wallet-1', policy_hash: 'ab'.repeat(32) }, /Do not go on/],
    ['no ciphertext', await keystoreStates(CIPHERTEXT, documentOf(built)), /no ciphertext/],
  ];
  for (const [name, encrypted, why] of cases) {
    const { asked, fetch } = api({ '/wallet/v1/encrypt-policy': encrypted, '/wallet/v1/sign-policy': signedAnswer });
    await assert.rejects(withFetch(fetch, () => prepare(chain().viewMethod)), why, name);
    assert.deepEqual(asked.map((a) => a.route), ['/wallet/v1/encrypt-policy'], `${name}: sign-policy was asked`);
  }

  // a keystore the DAO did not approve
  const honest = { encrypted_base64: CIPHERTEXT, ...(await keystoreStates(CIPHERTEXT, documentOf(built))) };
  const unapproved = api({ '/wallet/v1/encrypt-policy': honest, '/wallet/v1/sign-policy': signedAnswer });
  await assert.rejects(withFetch(unapproved.fetch, () => prepare(chain({ approved: false }).viewMethod)), /is not a keystore/);
  assert.equal(unapproved.asked.length, 1);

  // the signature that came back is for another wallet
  const otherWallet = api({ '/wallet/v1/encrypt-policy': honest, '/wallet/v1/sign-policy': { ...signedAnswer, public_key_hex: 'ab'.repeat(32) } });
  await assert.rejects(withFetch(otherWallet.fetch, () => prepare(chain().viewMethod)), /another wallet/);
});

test('a change its approvers released is taken only with the ciphertext that was verified when it was filed', async () => {
  const honest = { encrypted_base64: CIPHERTEXT, ...(await keystoreStates(CIPHERTEXT, documentOf(built))) };
  const pending = { status: 'pending_approval', approval_id: 'a-1', request_id: 'r-1', required_approvals: 2, request_data: { policy_hash: voteHash(documentOf(built)), unfreeze: true } };
  const filing = api({ '/wallet/v1/encrypt-policy': honest, '/wallet/v1/sign-policy': pending });
  const filed = await withFetch(filing.fetch, () => prepare(chain().viewMethod, built, { ...LOCKED, frozen: true }, true));
  // the filed change carries the plaintext the keystore stated: the page shows it as what will be stored
  assert.deepEqual(filed, {
    pending: true,
    approvalId: 'a-1',
    requestId: 'r-1',
    requiredApprovals: 2,
    walletPubkey: vector.wallet,
    encryptedData: CIPHERTEXT,
    unfreeze: true,
    policyJson: documentOf(built),
  });
  // a change filed with the approvers that does not lift the freeze as asked is refused
  const kept = api({ '/wallet/v1/encrypt-policy': honest, '/wallet/v1/sign-policy': { ...pending, request_data: { ...pending.request_data, unfreeze: false } } });
  await assert.rejects(withFetch(kept.fetch, () => prepare(chain().viewMethod, built, { ...LOCKED, frozen: true }, true)), /does not lift the freeze as this page asked/);

  const released = (result) => ({ status: 'success', result: { wallet_signature: 'ee'.repeat(64), version: 4, locked: true, unfreeze: true, valid_until: 2_000_000_000, ...result } });
  const pickUp = (result) =>
    withFetch(api({ '/wallet/v1/requests/r-1': released(result) }).fetch, () =>
      prepareApprovedPolicy({
        coordinatorUrl: COORDINATOR,
        credential: { bearer: 'wk_test' },
        requestId: filed.requestId,
        contractId: 'outlayer.testnet',
        walletPubkey: filed.walletPubkey,
        encryptedData: filed.encryptedData,
        unfreeze: filed.unfreeze,
        viewMethod: chain().viewMethod,
      }),
    );
  const ready = await pickUp({ wallet_pubkey: vector.wallet, encrypted_data: CIPHERTEXT });
  assert.equal(ready.status, 'ready');
  assert.deepEqual(ready.prepared.write, { walletPubkey: vector.wallet, encryptedData: CIPHERTEXT, walletSignature: 'ee'.repeat(64), version: 4, locked: true, unfreeze: true, validUntil: 2_000_000_000 });

  for (const swapped of [
    { wallet_pubkey: vector.wallet, encrypted_data: OTHER_CIPHERTEXT },
    { wallet_pubkey: `ed25519:${'ab'.repeat(32)}`, encrypted_data: CIPHERTEXT },
    { wallet_pubkey: vector.wallet },
    { wallet_pubkey: vector.wallet, encrypted_data: CIPHERTEXT, unfreeze: false },
  ]) {
    const refused = await pickUp(swapped);
    assert.equal(refused.status, 'failed');
    assert.match(refused.error, /not the policy that was verified on this page/);
  }
});

test('a change that waits for approvers is refused unless the chain holds the policy locked', async () => {
  const honest = { encrypted_base64: CIPHERTEXT, ...(await keystoreStates(CIPHERTEXT, documentOf(built))) };
  const pending = { status: 'pending_approval', approval_id: 'a-1', request_id: 'r-1', required_approvals: 2, request_data: { policy_hash: voteHash(documentOf(built)) } };
  for (const [name, chainRead, held] of [
    ['no policy on chain', NO_POLICY, /holds no policy for this wallet/],
    ['a policy that is not locked', UNLOCKED, /holds a policy that is not locked/],
    ['a chain the page could not read', { status: 'blocked', reason: 'RPC timeout', storedBy: null }, /holds a policy this page could not read/],
  ]) {
    const filing = api({ '/wallet/v1/encrypt-policy': honest, '/wallet/v1/sign-policy': pending });
    const refused = await withFetch(filing.fetch, () => prepare(chain().viewMethod, built, chainRead)).catch((e) => e);
    assert.ok(refused instanceof PolicyLockDisagreement, `${name}: a pending answer was taken`);
    assert.match(refused.message, held, name);
    assert.match(refused.message, /The API and the chain disagree: nothing was stored\. Reload the page\./, name);
  }
  // a signature, not a wait, is taken whatever the lock: the contract holds the write to it
  const signing = api({ '/wallet/v1/encrypt-policy': honest, '/wallet/v1/sign-policy': signedAnswer });
  assert.equal((await withFetch(signing.fetch, () => prepare(chain().viewMethod, built, UNLOCKED))).pending, false);
});

// ── A stored policy is shown only as the chain holds it ──────────────────────

const read = (viewMethod, owner = 'alice.testnet') =>
  readPolicyOnChain({ coordinatorUrl: COORDINATOR, credential: { bearer: 'wk_test' }, daoId: vector.dao, contractId: 'outlayer.testnet', walletPubkey: vector.wallet, owner, viewMethod });

test("a stored policy is read from the page's own view of the contract, under the keystore's statement", async () => {
  const onChain = { owner: 'alice.testnet', encrypted_data: CIPHERTEXT, frozen: false };
  const { asked, fetch } = api({ '/wallet/v1/open-policy': await keystoreStates(CIPHERTEXT, documentOf(built)) });
  const { asked: views, viewMethod } = chain({ policy: onChain });
  const policy = await withFetch(fetch, () => read(viewMethod));
  // the members the document holds as null are left out
  assert.deepEqual(policy, { version: 1, frozen: false, ...built });
  assert.deepEqual(asked, [{ route: '/wallet/v1/open-policy', body: { encrypted_data: CIPHERTEXT } }]);
  assert.deepEqual(views.map((v) => [v.contractId, v.method]), [
    ['outlayer.testnet', 'get_wallet_policy'],
    [vector.dao, 'is_keystore_approved'],
  ]);
  assert.deepEqual(views[0].args, { wallet_pubkey: vector.wallet });

  // no policy on chain: nothing is asked of the API
  const none = api({});
  assert.equal(await withFetch(none.fetch, () => read(chain().viewMethod)), null);
  assert.equal(none.asked.length, 0);
});

test('a stored policy is not shown when the API answers a plaintext that is not the chain’s ciphertext', async () => {
  const onChain = { owner: 'alice.testnet', encrypted_data: CIPHERTEXT, frozen: false };
  const shown = { ...built, rules: { addresses: { mode: 'whitelist', list: ['mallory.near'] } } };
  for (const [name, answer] of [
    // truly stated by the keystore, for another ciphertext of this wallet
    ['the plaintext of another ciphertext', await keystoreStates(OTHER_CIPHERTEXT, documentOf(shown))],
    ['a plaintext with no statement', { policy_json: documentOf(shown) }],
    ['a policy as an object, with no plaintext', { wallet_id: 'wallet-1', rules: shown.rules }],
  ]) {
    const { fetch } = api({ '/wallet/v1/open-policy': answer });
    await assert.rejects(withFetch(fetch, () => read(chain({ policy: onChain }).viewMethod)), /Do not go on/, name);
  }
  const honest = api({ '/wallet/v1/open-policy': await keystoreStates(CIPHERTEXT, documentOf(built)) });
  await assert.rejects(withFetch(honest.fetch, () => read(chain({ policy: onChain, approved: false }).viewMethod)), /is not a keystore/);
  await assert.rejects(withFetch(honest.fetch, () => read(chain({ policy: { owner: 'alice.testnet' } }).viewMethod)), /no ciphertext/);
});

test('a stored policy of another account is not read as the connected account’s', async () => {
  const onChain = { owner: 'mallory.testnet', encrypted_data: CIPHERTEXT, frozen: false };
  const { asked, fetch } = api({ '/wallet/v1/open-policy': await keystoreStates(CIPHERTEXT, documentOf(built)) });
  // truly stated by the keystore, and still not alice's: nothing is asked of the API
  await assert.rejects(withFetch(fetch, () => read(chain({ policy: onChain }).viewMethod)), /stored by mallory\.testnet, not by your account alice\.testnet/);
  assert.equal(asked.length, 0);
  await assert.rejects(withFetch(fetch, () => read(chain({ policy: onChain }).viewMethod, '')), /Connect your NEAR account/);
  // a chain that cannot be read is an error, not "no policy"
  const failing = async () => {
    throw new Error('RPC timeout');
  };
  await assert.rejects(withFetch(fetch, () => read(failing)), /RPC timeout/);
});

// ── What the chain holds for the wallet the API named ─────────────────────────

const chainPolicy = (viewMethod, owner = 'alice.testnet') =>
  readChainPolicy({ contractId: 'outlayer.testnet', walletPubkey: vector.wallet, owner, viewMethod });

test("the wallet's policy is read with its owner and its lock, through the page's own RPC", async () => {
  for (const locked of [false, true]) {
    const onChain = { owner: 'alice.testnet', encrypted_data: CIPHERTEXT, frozen: false, locked };
    const { asked, viewMethod } = chain({ policy: onChain });
    assert.deepEqual(await chainPolicy(viewMethod), { status: 'owned', encryptedData: CIPHERTEXT, locked, frozen: false });
    assert.deepEqual(
      asked.map((v) => [v.contractId, v.method, v.args]),
      [['outlayer.testnet', 'get_wallet_policy', { wallet_pubkey: vector.wallet }]],
    );
  }
  // no policy on this wallet: the first store proceeds
  assert.deepEqual(await chainPolicy(chain().viewMethod), { status: 'none' });
});

test('a policy stored by another account blocks the form, and says who stored it', async () => {
  // a truthful, tight-looking policy that mallory stored before alice did
  const onChain = { owner: 'mallory.testnet', encrypted_data: CIPHERTEXT, frozen: false, locked: false };
  const result = await chainPolicy(chain({ policy: onChain }).viewMethod);
  assert.equal(result.status, 'blocked');
  assert.equal(result.storedBy, 'mallory.testnet');
  assert.match(result.reason, /stored by mallory\.testnet, not by your account alice\.testnet/);
  assert.match(result.reason, /shows no form for it and stores nothing/);
});

test('a chain that cannot be read blocks the form instead of offering a first store', async () => {
  const failing = (method) => async (params) => {
    if (params.method === method) throw new Error('RPC timeout');
    return null;
  };
  {
    const result = await chainPolicy(failing('get_wallet_policy'));
    assert.equal(result.status, 'blocked');
    assert.match(result.reason, /Could not read the wallet's policy from the chain \(RPC timeout\)/);
  }
  for (const [name, answers] of [
    ['a policy that is not an object', { get_wallet_policy: 'yes' }],
    ['a policy with no ciphertext', { get_wallet_policy: { owner: 'alice.testnet', locked: false } }],
    ['a policy that does not say whether it is locked', { get_wallet_policy: { owner: 'alice.testnet', encrypted_data: CIPHERTEXT } }],
    ['a lock that is not a boolean', { get_wallet_policy: { owner: 'alice.testnet', encrypted_data: CIPHERTEXT, locked: 'true' } }],
  ]) {
    const result = await chainPolicy(async (params) => answers[params.method]);
    assert.equal(result.status, 'blocked', name);
    assert.match(result.reason, /Could not read the wallet's policy from the chain/, name);
  }
  assert.match((await chainPolicy(chain().viewMethod, '')).reason, /no NEAR account is connected/);
});

// ── Where the checks stand in the pages ──────────────────────────────────────

const LIB = readFileSync(new URL('../lib/wallet-policy.ts', import.meta.url), 'utf8');
const WALLET_PAGE = readFileSync(new URL('../app/wallet/page.tsx', import.meta.url), 'utf8');
const body = (source, from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));

test('the ciphertext is verified while the write is prepared, and the click opens the wallet before it waits on anything', () => {
  const prepareBody = body(LIB, 'export async function preparePolicyWrite(', '\n}\n');
  const [verifyAt, builtAt, signAt] = ['await verifyPolicyStatement(', 'assertPolicyIsTheOneBuilt(plaintext, policyData)', '/wallet/v1/sign-policy'].map((step) =>
    prepareBody.indexOf(step),
  );
  assert.ok(verifyAt >= 0 && verifyAt < builtAt && builtAt < signAt, 'the statement, then the plaintext, then the signature is asked for');
  assert.ok(!/signAndSendTransaction/.test(prepareBody), 'preparing opens a wallet');

  const store = body(LIB, 'export async function storePreparedPolicy(', '\n}\n');
  assert.ok(!/\bawait\b/.test(store.slice(0, store.indexOf('signAndSendTransaction')).replace(/await\s*$/, '')), 'an await precedes the wallet in storePreparedPolicy');
  const handleStore = body(WALLET_PAGE, 'const handleStore = ', 'signAndSendTransaction,');
  assert.ok(!/\bawait\b/.test(handleStore.replace(/await storePreparedPolicy\(\{[\s\S]*$/, '')), 'an await precedes the wallet in handleStore');
});

test('the members of the document are checked before encrypt-policy is asked, and the plaintext after', () => {
  const prepareBody = body(LIB, 'export async function preparePolicyWrite(', '\n}\n');
  const [checkAt, encryptAt, builtAt] = ['storedPolicyDocument(policyData);', '/wallet/v1/encrypt-policy', 'assertPolicyIsTheOneBuilt(plaintext, policyData)'].map((step) =>
    prepareBody.indexOf(step),
  );
  assert.ok(checkAt >= 0 && checkAt < encryptAt && encryptAt < builtAt, 'the members, then encrypt-policy, then the plaintext');
});

test('a handoff link keeps its key only for a wallet whose chain read stands', () => {
  const load = body(WALLET_PAGE, '// A run starts from nothing', '\n    return () => {');
  const keep = load.indexOf("if (apiKey && searchParams.get('key') && (onChain.status === 'none' || onChain.status === 'owned')) {");
  assert.ok(keep > 0, 'the handoff key is kept without the chain read standing');
  assert.ok(load.indexOf('await readChainPolicy({') < keep, 'the key is kept before the chain is read');
  assert.equal([...load.matchAll(/saveWalletKey\(/g)].length, 1);
  assert.ok(load.indexOf('saveWalletKey(') > keep, 'the key is saved outside the check');
});

test('a key this browser saved for another wallet is refused, and the refusal points to the Wallets page', () => {
  assert.ok(!/savedForOther|forgetKey|Forget this key/.test(WALLET_PAGE), 'the refusal still offers to forget the key');
  const load = body(WALLET_PAGE, '// A run starts from nothing', '\n    return () => {');
  const refused = body(load, 'if (savedFor.some(', '\n        }\n');
  assert.ok(refused.includes('Nothing is shown and nothing can be stored.'));
  assert.ok(refused.includes('on the Wallets page (/wallet/manage)'), 'the refusal does not say where the saved entry is removed');
  const refusal = body(WALLET_PAGE, '  if (!walletInfo) {', '\n  if (chainBlock) {');
  assert.ok(!/<button|onClick/.test(refusal), 'the refusal carries an action');
});

test('the pages show a stored policy only as the chain holds it', () => {
  for (const path of ['../app/wallet/page.tsx', '../app/wallet/approvals/page.tsx', '../app/wallet/approvals/[id]/page.tsx', '../lib/approval-address.ts']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.ok(!source.includes('/wallet/v1/policy`'), `${path} shows the API's own reading of the policy`);
  }
  assert.ok(WALLET_PAGE.includes('await readVerifiedPolicy({'), 'the wallet page reads the policy under the statement');
  assert.ok(WALLET_PAGE.includes('await readChainPolicy({') && WALLET_PAGE.includes('encryptedData: onChain.encryptedData,'), "from the ciphertext of the page's own view");
  // a blocked read shows no form: the page returns before the form is built
  const blockedAt = WALLET_PAGE.indexOf('if (chainBlock) {');
  assert.ok(blockedAt > 0 && blockedAt < WALLET_PAGE.indexOf('<WalletPolicyForm'), 'a blocked read still renders the form');
  assert.ok(!/\.catch\(\(\) => null\)\) as \{ encrypted_data/.test(WALLET_PAGE), 'a failed chain read reads as no policy');
  for (const path of ['../app/wallet/approvals/page.tsx', '../app/wallet/approvals/[id]/page.tsx']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.ok(source.includes('readPolicyOnChain({') && /policy_failure|policyFailure/.test(source), `${path} reads the policy on chain and says when it does not verify`);
    assert.ok(/owner: accountId \?\? '',/.test(source), `${path} reads the policy against the connected account`);
  }
  // a filed change is shown as the text it stores, and the form is closed while it waits
  const pendingView = body(WALLET_PAGE, 'if (pendingWrite) {', '\n  }\n');
  assert.ok(pendingView.includes('prettyPolicy(pendingWrite.policyJson)'), 'the filed change does not show the policy text it stores');
  assert.ok(!pendingView.includes('<WalletPolicyForm'), 'the filed change is shown beside an editable form');
  // a disagreement on the lock stops the page as a blocked read does
  const prepareCatch = body(WALLET_PAGE, 'const runPrepare = ', '\n  }, [');
  assert.ok(/err instanceof PolicyLockDisagreement\) setChainBlock\(/.test(prepareCatch), 'a disagreement on the lock leaves the form open');
  assert.ok(prepareCatch.includes('chain,\n'), 'the write is prepared without the chain read');
});

test("the wallet page keeps the stored policy's freeze unless the owner lifts it, and says it is frozen", () => {
  const load = body(WALLET_PAGE, 'const parsed = parsePolicyResponse(policy, apiKeyHash);', 'setPolicyForm(');
  assert.ok(load.includes('setStoredFrozen(policy.frozen === true);') && load.includes('setPolicyFrozen(policy.frozen === true);'), 'the freeze is not read from the verified policy');
  const augment = body(WALLET_PAGE, 'augmentPolicy: useCallback(', '}, [');
  assert.ok(augment.includes('const base = policyFrozen ? { ...built, frozen: true } : built;'), 'the form does not carry the freeze');
  assert.ok(augment.indexOf('const base = policyFrozen') < augment.indexOf('if (!requireApproval) return base;'), 'a policy without approvers drops the freeze');
  assert.ok(WALLET_PAGE.includes('checked={policyFrozen}') && WALLET_PAGE.includes('Frozen by its policy'));
  const reset = body(WALLET_PAGE, '// A run starts from nothing', 'try {');
  assert.ok(reset.includes('setStoredFrozen(false);') && reset.includes('setPolicyFrozen(false);'), "an earlier run's freeze is carried into the next wallet's form");
  assert.ok(WALLET_PAGE.includes('disabled={jsonEdited}'), 'the checkbox stays live while the hand-edited JSON decides');
  const update = readFileSync(new URL('../components/wallet/PolicyUpdateText.tsx', import.meta.url), 'utf8');
  assert.ok(update.includes('.frozen === true') && update.includes('This policy freezes the wallet'), "the approver is not told the change freezes the wallet");
  assert.ok(update.includes('this change lifts that freeze'), 'the approver is not told a change without the freeze lifts one in force');
  assert.ok(update.includes('This change LIFTS the freeze of the policy in force') && update.includes('if (!freezes && inForce.frozen)'), 'the approver is not told plainly that the change lifts a freeze in force');
  assert.ok(update.includes('This change FREEZES the wallet') && update.includes('if (freezes && !inForce.frozen)'));
  assert.ok(update.includes('{text.unlocks && (') && update.includes('This change UNLOCKS the policy'), 'the approver is not told a change unlocks the policy');
  assert.ok(update.includes('{text.unfreezes &&') && update.includes('This change LIFTS the owner&apos;s freeze'), 'the approver is not told a change lifts the owner’s freeze');
  assert.ok(update.includes("text.inForce.status === 'verified' && !text.inForce.contractFrozen") && update.includes('the wallet is not frozen now: it lifts nothing'), 'an unfreeze over a wallet that is not frozen is shown as lifting a freeze');
  assert.ok(update.includes('{text.stale && (') && update.includes('!text.stale &&'), 'an out-of-date change is not said so, or is still shown as lifting a freeze');
});

test('a stored policy whose plaintext does not verify shows its reason and no form', () => {
  const unreadAt = WALLET_PAGE.indexOf('if (policyUnread) {');
  assert.ok(unreadAt > 0, 'an unread policy does not stop the page');
  for (const after of ['const statusBadge = ', '<WalletPolicyForm', 'With this policy, the key']) {
    assert.ok(unreadAt < WALLET_PAGE.indexOf(after), `an unread policy still renders ${after}`);
  }
  const unreadView = body(WALLET_PAGE, 'if (policyUnread) {', '\n  }\n');
  assert.ok(unreadView.includes('{policyUnread}'), 'the unread view does not say why');
  for (const shown of ['statusBadge', 'Protected', 'badge=', 'summary.', '<WalletPolicyForm', 'DEFAULT_POLICY']) {
    assert.ok(!unreadView.includes(shown), `the unread view shows ${shown}`);
  }
  // each load run starts with neither reason set
  const load = body(WALLET_PAGE, '// A run starts from nothing', 'wallet/v1/address');
  assert.ok(load.includes('setPolicyUnread(null);'), 'a load run keeps the last run\'s unread reason');
  assert.ok(load.includes('setChainBlock(null);'), 'a load run keeps the last run\'s reason');
});

test('a write is refused when sign-policy hashed another policy than the keystore stated', async () => {
  const honest = { encrypted_base64: CIPHERTEXT, ...(await keystoreStates(CIPHERTEXT, documentOf(built))) };
  const other = 'ab'.repeat(32);
  for (const [name, answer, chainRead] of [
    ['a signature over another hash', { ...signedAnswer, policy_hash: other }, NO_POLICY],
    ['a signature naming no hash', { ...signedAnswer, policy_hash: undefined }, NO_POLICY],
    ['a wait over another hash', { status: 'pending_approval', approval_id: 'a-1', request_id: 'r-1', required_approvals: 2, request_data: { policy_hash: other } }, LOCKED],
    ['a wait naming no hash', { status: 'pending_approval', approval_id: 'a-1', request_id: 'r-1', required_approvals: 2 }, LOCKED],
  ]) {
    const { fetch } = api({ '/wallet/v1/encrypt-policy': honest, '/wallet/v1/sign-policy': answer });
    await assert.rejects(withFetch(fetch, () => prepare(chain().viewMethod, built, chainRead)), /hashed another policy than the one the keystore stated/, name);
  }
});

// ── An approver sees a new policy's text only under the vote's hash ──────────

/** The operation an approver signs for a change to the vector's policy. */
const opFor = (over = {}) => ({
  kind: 'policy_update',
  wallet_pubkey: vector.wallet,
  policy_hash: vector.policy_hash,
  version: 4,
  locked: false,
  unfreeze: false,
  caller: 'alice.testnet',
  ...over,
});
/** The request as the coordinator files it: the keystore's bytes and statement, and its own copy of the policy. */
const requestFor = (over = {}) => ({
  policy: JSON.parse(vector.policy_json),
  policy_hash: vector.policy_hash,
  version: 4,
  locked: false,
  caller: 'alice.testnet',
  wallet_pubkey: vector.wallet,
  encrypted_data: vector.encrypted_base64,
  policy_json: vector.policy_json,
  keystore_public_key: vector.public_key,
  policy_statement_signature: vector.signature,
  ...over,
});
const checkText = (op, requestData, viewMethod = chain().viewMethod) =>
  checkPolicyUpdateText({ op, requestData, daoId: vector.dao, contractId: 'outlayer.testnet', viewMethod });

test("an approver is shown the new policy's text when the keystore states it for the hash the vote signs", async () => {
  assert.equal(JSON.stringify(JSON.parse(vector.policy_json)), vector.policy_json, 'the vector has one reading');
  const { asked, viewMethod } = chain();
  assert.deepEqual(await checkText(opFor(), requestFor(), viewMethod), {
    status: 'verified',
    policyJson: vector.policy_json,
    policyHash: vector.policy_hash,
    unlocks: true,
    unfreezes: false,
    stale: false,
    inForce: { status: 'unchecked', reason: 'the request does not carry the policy in force' },
  });
  assert.deepEqual(asked, [{ contractId: vector.dao, method: 'is_keystore_approved', args: { public_key: vector.public_key } }]);
});

test('an approver is told whether the policy in force freezes the wallet, only from the ciphertext on chain under the statement', async () => {
  const frozenText = documentOf(built, { frozen: true });
  const openText = documentOf(built);
  const inForce = async (text, encrypted = CIPHERTEXT) => ({ encrypted_data: encrypted, ...(await keystoreStates(encrypted, text)) });
  // opFor() files version 4: the chain holds version 3, so the change is the next one
  const onChain = { owner: 'alice.testnet', encrypted_data: CIPHERTEXT, frozen: false, locked: true, version: 3 };

  for (const [text, frozen] of [[frozenText, true], [openText, false]]) {
    const { asked, viewMethod } = chain({ policy: onChain });
    const shown = await checkText(opFor(), requestFor({ in_force: await inForce(text) }), viewMethod);
    assert.equal(shown.status, 'verified');
    assert.deepEqual(shown.inForce, { status: 'verified', frozen, contractFrozen: false, version: 3 });
    assert.equal(shown.stale, false);
    assert.ok(
      asked.some((v) => v.contractId === 'outlayer.testnet' && v.method === 'get_wallet_policy' && v.args.wallet_pubkey === vector.wallet),
      'the policy in force is not read from the chain',
    );
  }

  // the owner's own freeze is read with the policy in force; a change that keeps the lock unlocks nothing
  {
    const { viewMethod } = chain({ policy: { ...onChain, frozen: true } });
    const shown = await checkText(opFor({ locked: true, unfreeze: true }), requestFor({ locked: true, in_force: await inForce(frozenText) }), viewMethod);
    assert.equal(shown.unlocks, false);
    assert.equal(shown.unfreezes, true, 'the approver is told the change lifts the owner’s freeze');
    assert.deepEqual(shown.inForce, { status: 'verified', frozen: true, contractFrozen: true, version: 3 });
  }
  // a freeze moved the version on after the change was filed: the vote would not count
  {
    const { viewMethod } = chain({ policy: { ...onChain, frozen: true, version: 4 } });
    const shown = await checkText(opFor({ locked: true, unfreeze: true }), requestFor({ locked: true, in_force: await inForce(frozenText) }), viewMethod);
    assert.equal(shown.stale, true, 'an approval the chain moved past is shown as out of date');
    assert.equal(policyUpdateVotable(shown), false);
  }
  // a change filed for a version ahead of the next one is not voted for either: a freeze would make it count
  {
    const { viewMethod } = chain({ policy: { ...onChain, version: 2 } });
    const shown = await checkText(opFor({ locked: true, unfreeze: true }), requestFor({ locked: true, in_force: await inForce(frozenText) }), viewMethod);
    assert.equal(shown.stale, true, 'a change for a version ahead of the next is shown as not the next');
    assert.equal(policyUpdateVotable(shown), false);
  }
  // the next version, with the policy in force checked: voted for
  {
    const { viewMethod } = chain({ policy: onChain });
    assert.equal(policyUpdateVotable(await checkText(opFor(), requestFor({ in_force: await inForce(openText) }), viewMethod)), true);
    // the policy in force not checked: not voted for
    assert.equal(policyUpdateVotable(await checkText(opFor(), requestFor(), viewMethod)), false);
  }

  const other = base64(Uint8Array.from({ length: 80 }, (_, i) => (i * 7 + 3) & 255));
  const forged = await inForce(frozenText);
  for (const [name, carried, policy] of [
    ['a copy that is not the ciphertext on chain', await inForce(openText, other), onChain],
    ['no policy on chain', await inForce(openText), null],
    ['another text under the statement', { ...forged, policy_json: openText }, onChain],
    ['no statement', { encrypted_data: CIPHERTEXT, policy_json: openText }, onChain],
    ['no copy at all', undefined, onChain],
  ]) {
    const { viewMethod } = chain({ policy });
    const shown = await checkText(opFor(), requestFor({ in_force: carried }), viewMethod);
    assert.equal(shown.status, 'verified', `${name}: the new policy's text stands on its own`);
    assert.equal(shown.inForce.status, 'unchecked', name);
    assert.ok(shown.inForce.reason.length > 0, name);
  }
});

test("an approver is shown no text, only the hash, when anything about the new policy does not check out", async () => {
  // the attack a lock exists for: a benign policy, truly stated, beside a vote for another hash
  const benign = documentOf(built);
  const benignStated = await keystoreStates(vector.encrypted_base64, benign);
  const malicious = 'ab'.repeat(32);
  const flipped = unbase64(vector.encrypted_base64);
  flipped[0] ^= 1;
  const spaced = await keystoreStates(vector.encrypted_base64, `${benign} `);
  const cases = [
    ['a benign policy truly stated, a vote for another hash', opFor({ policy_hash: malicious }), requestFor({ ...benignStated, policy_hash: benignStated.policy_hash })],
    ['the vector, a vote for another hash', opFor({ policy_hash: malicious }), requestFor()],
    ['another ciphertext', opFor(), requestFor({ encrypted_data: base64(flipped) })],
    ['another wallet', opFor({ wallet_pubkey: `ed25519:${'cd'.repeat(32)}` }), requestFor()],
    ['another plaintext under the statement', opFor(), requestFor({ policy_json: vector.policy_json.replace('alice.testnet', 'mallory.testnet') })],
    ['no plaintext', opFor(), requestFor({ policy_json: undefined })],
    ['no ciphertext', opFor(), requestFor({ encrypted_data: undefined })],
    ['no keystore key', opFor(), requestFor({ keystore_public_key: undefined })],
    ['no signature', opFor(), requestFor({ policy_statement_signature: undefined })],
    ['no statement at all', opFor(), { policy: JSON.parse(vector.policy_json), encrypted_data: vector.encrypted_base64 }],
    ['no request data', opFor(), null],
    ['a text with two readings, truly stated', opFor({ policy_hash: spaced.policy_hash }), requestFor({ ...spaced })],
    ['a text that is not JSON', opFor(), requestFor({ policy_json: `${vector.policy_json}}` })],
    ["a key the request names that is not the keystore's", opFor(), requestFor({ keystore_public_key: `ed25519:${'1'.repeat(32)}` })],
  ];
  for (const [name, op, requestData] of cases) {
    const { viewMethod } = chain();
    const shown = await checkText(op, requestData, viewMethod);
    assert.equal(shown.status, 'unchecked', name);
    assert.ok(!('policyJson' in shown), `${name}: a text is shown`);
    assert.equal(shown.policyHash, op.policy_hash, `${name}: the hash the vote signs is not shown`);
    assert.ok(typeof shown.reason === 'string' && shown.reason.length > 0, name);
  }

  // a keystore key the DAO does not approve, or a DAO that cannot be read
  for (const viewMethod of [
    chain({ approved: false }).viewMethod,
    async () => {
      throw new TypeError('fetch failed');
    },
  ]) {
    const shown = await checkText(opFor(), requestFor(), viewMethod);
    assert.equal(shown.status, 'unchecked');
    assert.equal(shown.policyHash, vector.policy_hash);
  }

  // an operation that is not a policy update, or names no usable hash
  assert.deepEqual(await checkText(opFor({ kind: 'transfer' }), requestFor()), {
    status: 'unchecked',
    policyHash: vector.policy_hash,
    reason: 'the operation you sign is not a policy update',
  });
  assert.equal((await checkText(opFor({ policy_hash: 'not a hash' }), requestFor())).policyHash, null);
});

test('a policy update is told by the type the request names or by the kind of the operation it signs', () => {
  assert.ok(isPolicyUpdate('policy_update', null));
  assert.ok(isPolicyUpdate('transfer', { kind: 'policy_update' }));
  assert.ok(!isPolicyUpdate('transfer', { kind: 'transfer' }));
  assert.ok(!isPolicyUpdate('transfer', null));
});

test("the approvals pages show a policy update's request data nowhere, and its text only through the check", () => {
  const view = readFileSync(new URL('../components/wallet/PolicyUpdateText.tsx', import.meta.url), 'utf8');
  assert.ok(/if \(text\.status === 'verified'\) \{[\s\S]*JSON\.parse\(text\.policyJson\)/.test(view), 'the text shown is not the verified one');
  const unchecked = view.slice(view.indexOf("The new policy&apos;s text cannot be checked"));
  assert.ok(!/policyJson|request_data/.test(unchecked), 'the unchecked view shows a text');
  assert.ok(unchecked.includes('text.policyHash'), 'the unchecked view does not show the hash');

  const list = readFileSync(new URL('../app/wallet/approvals/page.tsx', import.meta.url), 'utf8');
  assert.ok(list.includes("op_check.status === 'match' && isPolicyUpdate(pa.request_type, op_check.op)"), 'a policy text is checked for an operation not tied to the hash');
  assert.ok(list.includes('await checkPolicyUpdateText({'));
  assert.ok(/\{approval\.policy_text \? \(\s*<PolicyUpdateTextView text=\{approval\.policy_text\} \/>\s*\) : \(/.test(list), 'the request data is shown beside a policy update');
  assert.equal([...list.matchAll(/JSON\.stringify\(approval\.request_data/g)].length, 1, 'the list page shows request data elsewhere');

  assert.ok(list.includes('(approval.policy_text != null && !policyUpdateVotable(approval.policy_text))'), 'the list page approves a policy change it could not hold to the chain');
  assert.ok(list.includes("if (vote === 'approve' && approval.policy_text != null && !policyUpdateVotable(approval.policy_text)) {"), 'the list page signs past a disabled button');
  const detail = readFileSync(new URL('../app/wallet/approvals/[id]/page.tsx', import.meta.url), 'utf8');
  assert.ok(detail.includes('(policyText != null && !policyUpdateVotable(policyText))'), 'the detail page approves a policy change it could not hold to the chain');
  assert.ok(detail.includes("if (vote === 'approve' && policyText != null && !policyUpdateVotable(policyText)) {"), 'the detail page signs past a disabled button');
  assert.ok(detail.includes("check.status === 'match' && isPolicyUpdate(data.request_type, check.op)"), 'a policy text is checked for an operation not tied to the hash');
  assert.ok(detail.includes('await checkPolicyUpdateText({'));
  assert.equal([...detail.matchAll(/JSON\.stringify\([^)]*request_data/g)].length, 0, 'the detail page shows the request data');
});

// The refused branch of each page: from the check of the operation to the end of its card.
const refusedBranch = (source, matchAt, end) => {
  const from = source.indexOf(matchAt);
  const branch = source.slice(from, source.indexOf(end, from));
  const refusedAt = branch.indexOf('// A refused request shows nothing it carries');
  assert.ok(from > 0 && refusedAt > 0, 'the page has no refused branch');
  return { matched: branch.slice(0, refusedAt), refused: branch.slice(refusedAt) };
};

test('a relabelled policy update whose operation does not match shows no policy text and no request data', async () => {
  // A policy update named as a transfer, its request carrying a policy text,
  // and an operation the hash is not of: the page refuses it.
  const op = `{"kind":"policy_update","policy_hash":"${vector.policy_hash}","wallet_pubkey":"ed25519:${'ab'.repeat(32)}"}`;
  const requestHash = Buffer.from(sha256(new TextEncoder().encode(`${op} `))).toString('hex');
  const check = await checkOpAgainstHash(op, requestHash);
  assert.equal(check.status, 'mismatch');
  assert.equal((await checkOpAgainstHash(null, requestHash)).status, 'absent');
  // only a matched operation is asked about a policy text
  assert.ok(isPolicyUpdate('policy_update', null), 'the label alone still names a policy update');

  const pages = [
    [
      '../app/wallet/approvals/page.tsx',
      "{approval.op_check?.status === 'match' ? (",
      '{/* Action buttons */}',
      ["Request <code className=\"font-mono text-xs break-all\">{approval.id}</code>", '{approval.request_type}</code>'],
    ],
    [
      '../app/wallet/approvals/[id]/page.tsx',
      "{opCheck?.status === 'match' ? (",
      '{policyFailure && (',
      ['{approval.id}</code>', '{approval.request_type}</code>'],
    ],
  ];
  for (const [path, matchAt, end, names] of pages) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    const { matched, refused } = refusedBranch(source, matchAt, end);
    for (const shown of ['request_data', 'policy_text', 'policyText', 'PolicyUpdateTextView', 'policy_json', 'policyJson', 'CodeBlock', '<pre', 'JSON.stringify']) {
      assert.ok(!refused.includes(shown), `${path}: a refused request shows ${shown}`);
    }
    assert.ok(!/\.op\b/.test(refused), `${path}: a refused request shows its operation`);
    assert.ok(refused.includes("'Do not approve: the hash you would sign is NOT the hash of the operation the server describes. Nothing the request carries is shown.'"), path);
    assert.ok(refused.includes("'Do not approve: this request carries no canonical operation to check the hash against"), path);
    for (const name of names) assert.ok(refused.includes(name), `${path}: the refusal does not name ${name}`);
    // what a matched request shows stays: the operation, and its request data or policy text
    assert.ok(matched.includes('PolicyUpdateTextView text='), `${path}: a matched policy update lost its text`);
  }
  const list = readFileSync(new URL('../app/wallet/approvals/page.tsx', import.meta.url), 'utf8');
  assert.ok(refusedBranch(list, "{approval.op_check?.status === 'match' ? (", '{/* Action buttons */}').matched.includes('JSON.stringify(approval.request_data, null, 2)'), 'a matched request lost its request data');
});

test('the wallets page keeps a key from its link only after its own chain read of that wallet stands', () => {
  const manage = readFileSync(new URL('../app/wallet/manage/page.tsx', import.meta.url), 'utf8');
  // the other saves are of a key typed in for a wallet the owner's own list on chain names
  const saves = [...manage.matchAll(/saveWalletKey\(([^,]+),/g)].map((m) => m[1]);
  assert.deepEqual(saves, ['pk', 'wallet.wallet_pubkey', 'wallet.wallet_pubkey'], 'the wallets page saves a key elsewhere');
  const keep = body(manage, '  useEffect(() => {\n    const apiKey = urlKey;\n    if (!apiKey || !apiKeyWallet) return;', '\n  }, [');
  const readAt = keep.indexOf('await readChainPolicy({ contractId, walletPubkey: pk, owner: accountId');
  const standsAt = keep.indexOf("if (cancelled || (onChain.status !== 'none' && onChain.status !== 'owned')) return;");
  const saveAt = keep.indexOf('saveWalletKey(pk, apiKey);');
  assert.ok(readAt > 0 && readAt < standsAt && standsAt < saveAt, 'the key is saved before the chain read stands');
});
