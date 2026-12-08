// Storing a policy: what counts as stored, and what stops a store.
//
// What is pinned here: a transaction that comes back with a failure is a
// store that did not happen; the policy is stored only when the chain holds
// the ciphertext that was sent under the connected account, and only then is
// the key kept in this browser and shown for the agent; a storage deposit the
// contract does not answer stops the store instead of being guessed; the page
// refuses a wallet other than the one this browser saved the key for, and
// nothing read for one key or account survives into another's page.
//
// Run: npm test

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { untilShown } from '../lib/payment-key-landing.ts';
import { holdsWrite, notStoredReason, prepareApprovedPolicy, readChainPolicy, storePreparedPolicies } from '../lib/wallet-policy.ts';
import { saveWalletKey, walletsSavedForKey } from '../lib/wallet-keys.ts';

const COORDINATOR = 'https://api.test';
const WALLET = `ed25519:${'cd'.repeat(32)}`;
const SENT = 'c2VudA==';
const OTHER = 'b3RoZXI=';
const write = { walletPubkey: WALLET, encryptedData: SENT, walletSignature: 'ee'.repeat(64), version: 2, locked: false, validUntil: 2_000_000_000 };

async function withFetch(fetch, run) {
  const before = globalThis.fetch;
  globalThis.fetch = fetch;
  try {
    return await run();
  } finally {
    globalThis.fetch = before;
  }
}

/** The API: records the routes asked, answers `answers[route]`. */
function api(answers = {}) {
  const asked = [];
  const fetch = async (url) => {
    const route = String(url).slice(COORDINATOR.length);
    asked.push(route);
    return new Response(JSON.stringify(answers[route] ?? {}));
  };
  return { asked, fetch };
}

/** One write of the wallet's policy, the chain's reads after it answered at once. */
const storeOne = (prepared, signAndSendTransaction) =>
  storePreparedPolicies({
    coordinatorUrl: COORDINATOR,
    walletId: 'wallet-1',
    contractId: 'outlayer.testnet',
    writes: [{ policyOf: 'agent', depositYocto: '7', ...prepared }],
    signAndSendTransaction,
    owner: 'alice.testnet',
    viewMethod: async () => null,
    current: () => true,
    wait: async () => ({ kind: 'left' }),
  });

const store = (outcome) => {
  const sent = [];
  const signAndSendTransaction = async (tx) => {
    sent.push(tx);
    return outcome;
  };
  return { sent, run: () => storeOne({ write }, signAndSendTransaction) };
};

test('a transaction that comes back with a failure is a policy that was not stored', async () => {
  for (const failure of [{ ActionError: { index: 0, kind: { FunctionCallError: { ExecutionError: 'Smart contract panicked: Policy version must increase' } } } }, 'Exceeded the prepaid gas']) {
    const { asked, fetch } = api();
    const { sent, run } = store({ status: { Failure: failure }, transaction: { hash: 'h' } });
    await assert.rejects(withFetch(fetch, run), /The transaction failed, and no policy was stored: .*(Policy version must increase|Exceeded the prepaid gas)/);
    assert.equal(sent.length, 1);
    assert.deepEqual(asked, [], 'the coordinator was told to re-read a policy that was not stored');
  }
  const { asked, fetch } = api();
  await withFetch(fetch, store({ status: { SuccessValue: '' }, transaction: { hash: 'h' } }).run);
  assert.deepEqual(asked, ['/wallet/v1/invalidate-cache']);
});

test('the transaction carries the signed unfreeze, as the contract rebuilds the signed message with it', async () => {
  for (const unfreeze of [false, true]) {
    const sent = [];
    const signAndSendTransaction = async (tx) => {
      sent.push(tx);
      return { status: { SuccessValue: '' } };
    };
    await withFetch(api().fetch, () =>
      storeOne({ write: { ...write, unfreeze } }, signAndSendTransaction),
    );
    const args = JSON.parse(new TextDecoder().decode(sent[0].actions[0].functionCall.args));
    assert.equal(args.unfreeze, unfreeze);
    assert.equal(args.locked, write.locked);
  }
});

/** The page's own view of the contract, answering each read with the next of `answers`. */
function chainAnswers(...answers) {
  let n = 0;
  return async (params) => {
    assert.equal(params.method, 'get_wallet_policy');
    const answer = answers[Math.min(n++, answers.length - 1)];
    if (answer instanceof Error) throw answer;
    return answer;
  };
}

const afterStore = (viewMethod, owner = 'alice.testnet') =>
  untilShown({
    read: () => readChainPolicy({ contractId: 'outlayer.testnet', walletPubkey: WALLET, owner, viewMethod }),
    shows: (onChain) => holdsWrite(onChain, write),
    current: () => true,
    pause: async () => {},
  });

test('a policy is stored only when the chain holds the ciphertext that was sent, under the connected account', async () => {
  const mine = (encrypted_data) => ({ owner: 'alice.testnet', encrypted_data, frozen: false, locked: false });
  // the wallet answers before the block is final: the policy before this store is read first
  const landed = await afterStore(chainAnswers(null, mine(OTHER), mine(SENT)));
  assert.equal(landed.kind, 'shown');
  assert.deepEqual(landed.state, { status: 'owned', encryptedData: SENT, locked: false, frozen: false });

  const cases = [
    ['another ciphertext stays on chain', chainAnswers(mine(OTHER)), /another policy for this wallet than the one this transaction sent/],
    ['no policy is on chain', chainAnswers(null), /holds no policy for this wallet/],
    ['the sent ciphertext under another account', chainAnswers({ ...mine(SENT), owner: 'mallory.testnet' }), /stored by mallory\.testnet, not by your account alice\.testnet/],
    ['the chain cannot be read', chainAnswers(new Error('RPC timeout')), /Could not read the wallet's policy from the chain \(RPC timeout\)/],
  ];
  for (const [name, viewMethod, why] of cases) {
    const result = await afterStore(viewMethod);
    assert.equal(result.kind, 'not_shown', name);
    assert.match(notStoredReason(result), why, name);
  }
  assert.equal(holdsWrite({ status: 'owned', encryptedData: SENT, locked: true }, write), true);
  assert.equal(holdsWrite({ status: 'blocked', reason: 'x', storedBy: 'mallory.testnet' }, write), false);
  assert.match(notStoredReason({ kind: 'unread', error: new Error('down') }), /could not be read \(down\)/);
});

test('a storage deposit the contract does not answer stops the store, and is never guessed', async () => {
  const released = { status: 'success', result: { wallet_pubkey: WALLET, encrypted_data: SENT, wallet_signature: 'ee'.repeat(64), version: 2, locked: false, unfreeze: false, valid_until: 2_000_000_000 } };
  const pickUp = (estimate) =>
    withFetch(api({ '/wallet/v1/requests/r-1': released }).fetch, () =>
      prepareApprovedPolicy({
        coordinatorUrl: COORDINATOR,
        credential: { bearer: 'wk_test' },
        requestId: 'r-1',
        contractId: 'outlayer.testnet',
        walletPubkey: WALLET,
        encryptedData: SENT,
        unfreeze: false,
        viewMethod: async (params) => {
          assert.equal(params.method, 'estimate_wallet_policy_cost');
          return estimate();
        },
      }),
    );
  assert.equal((await pickUp(() => '1230000000000000000000')).prepared.depositYocto, '1230000000000000000000');
  await assert.rejects(
    pickUp(() => {
      throw new Error('The view estimate_wallet_policy_cost failed: Smart contract panicked');
    }),
    /storage deposit for this policy could not be read \(The view estimate_wallet_policy_cost failed: Smart contract panicked\)\. Nothing was sent/,
  );
  for (const answer of [null, '', '0.1', 7, '1e23', { amount: '7' }]) {
    await assert.rejects(pickUp(() => answer), /not an amount in yoctoNEAR\. Nothing was sent/, JSON.stringify(answer));
  }
  const LIB = readFileSync(new URL('../lib/wallet-policy.ts', import.meta.url), 'utf8');
  assert.ok(!LIB.includes("'100000000000000000000000'"), 'a default storage deposit is still in the library');
});

test('the wallets this browser saved a key for are the ones it names', () => {
  const memory = new Map();
  globalThis.window = {};
  globalThis.localStorage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
  try {
    assert.deepEqual(walletsSavedForKey('wk_a'), []);
    saveWalletKey(WALLET, 'wk_a');
    saveWalletKey(`ed25519:${'ab'.repeat(32)}`, 'wk_b');
    assert.deepEqual(walletsSavedForKey('wk_a'), [WALLET]);
    assert.deepEqual(walletsSavedForKey('wk_c'), []);
  } finally {
    delete globalThis.window;
    delete globalThis.localStorage;
  }
});

// ── Where the checks stand in the page ───────────────────────────────────────

const PAGE = readFileSync(new URL('../app/wallet/page.tsx', import.meta.url), 'utf8');
const body = (source, from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));

test('the key is kept and shown for the agent only once the chain holds the policy that was sent', () => {
  const handleStore = body(PAGE, 'const handleStore = ', '\n  };\n');
  const at = (text) => {
    const i = handleStore.indexOf(text);
    assert.ok(i >= 0, `handleStore has no ${text}`);
    return i;
  };
  assert.equal([...handleStore.matchAll(/saveWalletKey\(/g)].length, 1, 'the key is saved more than once');
  // the chain is read after the transaction, inside storePreparedPolicies
  assert.ok(at('landed = await storePreparedPolicies({') < at('wait: untilShown,'));
  assert.ok(at('writes: [write],') > 0);
  const notShown = at("if (landed.kind !== 'shown') {");
  for (const after of ['saveWalletKey(', 'setStored(true)', 'setExistingPolicy(true)']) {
    assert.ok(notShown < at(after), `${after} comes before the check`);
  }
  const unseen = body(handleStore, "if (landed.kind !== 'shown') {", 'return;');
  // sent with no failure: it may still land, so it is not called "not stored",
  // the prepared write stays and a key this write adds stays on screen
  assert.ok(unseen.includes('The transaction was sent, but the chain does not show this policy yet: ${notStoredReason(unseen)}'));
  assert.ok(unseen.includes('setUnconfirmedKey(nextBrowserKey)'), 'the new key is dropped while the write may still land');
  for (const dropped of ['setPrepared(null)', 'setApprovedPrepared(null)', 'setPendingWrite(null)']) {
    assert.ok(!unseen.includes(dropped), `${dropped} while the write may still land`);
  }
  assert.ok(PAGE.includes('<CopyText value={unconfirmedKey} />'), 'the unconfirmed key is not shown');
  // "Give the key to the agent" is the stored view's, and `stored` is set nowhere else
  assert.equal([...PAGE.matchAll(/setStored\(true\)/g)].length, 1);
  assert.ok(body(PAGE, 'if (stored) {', '\n  }\n').includes('Give the key to the agent'));
  assert.equal([...PAGE.matchAll(/Give the key to the agent/g)].length, 1);
});

test('a wallet other than the one this browser saved the key for is refused before anything is shown', () => {
  const load = body(PAGE, '// A run starts from nothing', '\n    return () => {');
  const check = load.indexOf('walletsSavedForKey(apiKey)');
  assert.ok(check > 0, 'the load does not compare the wallet with the saved key');
  assert.ok(/savedFor\.some\(\(pubkey\) => pubkey !== `ed25519:\$\{info\.address\}`\)\) \{\n\s+throw new Error\(/.test(load), 'a different saved wallet does not throw');
  for (const after of ['await readChainPolicy({', 'setWalletInfo(info);', 'saveWalletKey(']) {
    assert.ok(check < load.indexOf(after), `${after} comes before the saved-key check`);
  }
});

test('nothing read for one key or account survives into the next', () => {
  assert.ok(PAGE.includes('<AgentPolicy key={apiKey} apiKey={apiKey} credential={{ bearer: apiKey }} />'), 'the policy view is not keyed by the API key');
  assert.ok(PAGE.includes('<AgentPolicy key={`owner:${ownerWallet}`} apiKey={null}'), "an owner's wallet view is not keyed by the wallet");
  const reset = body(PAGE, '// A run starts from nothing', 'try {');
  for (const setter of ['setLoading(true)', 'setChain(null)', 'setExistingPolicy(null)', 'setStoredPolicy(null)', 'setPendingWrite(null)', 'setStored(false)', 'setWalletInfo(null)']) {
    assert.ok(reset.includes(setter), `a load run does not start with ${setter}`);
  }
  assert.ok(/current: \(\) => accountNow\.current === sentBy,/.test(PAGE), 'the reads after a store are kept for another account');
});
