// An agent with a wallet contract has two policies: the wallet contract's —
// what OutLayer co-signs from the contract — and the agent's own, for its
// working account. What is pinned here: every request names the policy it is
// about (`policy_of`) and an answer for the other one is refused; the
// contract's policy is prepared and verified under its own key; both writes
// go in ONE transaction, one `store_wallet_policy` action each with its own
// deposit, and the store waits until the chain holds every write; the
// contract's protected start; one approval section written into both; the
// owner's list pairs the two entries and freezes, unfreezes and removes both
// in one transaction; and the pages open the wallet only from a click.
//
// Run: npm test

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { untilShown } from '../lib/payment-key-landing.ts';
import { COORDINATOR, api, base64, body, chain, documentOf, keystoreStates, vector, voteHash, withFetch } from './helpers.mjs';
import {
  DEFAULT_APPROVAL_SETTINGS,
  approvalSettingsOf,
  approvalSettingsProblem,
  buildApproval,
  buildPolicyRules,
  notAllStoredReason,
  policyChanged,
  policyFormProblem,
  prepareApprovedPolicy,
  preparePolicyWrite,
  protectedAgentPolicy,
  protectedContractPolicy,
  readChainPolicy,
  readVerifiedPolicy,
  sameApprovers,
  storePreparedPolicies,
} from '../lib/wallet-policy.ts';
import { actionTargets, policyRows, rowEntries, unfreezesAlone } from '../lib/policy-pairs.ts';

const AGENT_KEY = vector.wallet;
const CONTRACT_KEY = `ed25519:${'c0'.repeat(32)}`;
const CIPHERTEXT = base64(Uint8Array.from({ length: 80 }, (_, i) => (i * 11 + 5) & 255));

/** The chain as `chain` of the helpers, pricing the contract's policy apart from the agent's. */
const chainOf = () => chain({ cost: (key) => (key === CONTRACT_KEY ? '11' : '7') });

const policy = { rules: { addresses: { mode: 'whitelist', list: ['alice.testnet'] } } };
const prepare = (viewMethod, policyOf, walletPubkey) =>
  preparePolicyWrite({
    coordinatorUrl: COORDINATOR,
    credential: { bearer: 'os_session', walletId: 'wallet-1' },
    walletId: 'wallet-1',
    policyOf,
    policyJsonText: JSON.stringify(policy),
    contractId: 'outlayer.testnet',
    callerAccountId: 'alice.testnet',
    walletPubkey,
    keystoreDaoId: vector.dao,
    viewMethod,
    chain: { status: 'none' },
    unfreeze: false,
  });

const signed = (policyOf, walletPubkey) => ({
  policy_of: policyOf,
  signature_hex: 'ee'.repeat(64),
  public_key_hex: walletPubkey.slice('ed25519:'.length),
  version: 1,
  locked: false,
  unfreeze: false,
  valid_until: 2_000_000_000,
  policy_hash: voteHash(documentOf(policy)),
});

// ── Each request names its policy ────────────────────────────────────────────

test("the wallet contract's policy is prepared under its own key, and every request names it", async () => {
  const encrypted = { encrypted_base64: CIPHERTEXT, ...(await keystoreStates(CIPHERTEXT, documentOf(policy), { wallet: CONTRACT_KEY, policyOf: 'wallet_contract' })) };
  const { asked, fetch } = api({ '/wallet/v1/encrypt-policy': encrypted, '/wallet/v1/sign-policy': signed('wallet_contract', CONTRACT_KEY) });
  const { asked: views, viewMethod } = chainOf();
  const result = await withFetch(fetch, () => prepare(viewMethod, 'wallet_contract', CONTRACT_KEY));
  assert.equal(result.pending, false);
  assert.equal(result.prepared.policyOf, 'wallet_contract');
  assert.equal(result.prepared.write.walletPubkey, CONTRACT_KEY);
  assert.equal(result.prepared.depositYocto, '11');
  assert.equal(asked[0].body.policy_of, 'wallet_contract');
  assert.equal(asked[0].body.wallet_id, 'wallet-1');
  assert.deepEqual(asked[1].body, { encrypted_data: CIPHERTEXT, caller: 'alice.testnet', unfreeze: false, policy_of: 'wallet_contract' });
  assert.deepEqual(views.find((v) => v.method === 'estimate_wallet_policy_cost').args.wallet_pubkey, CONTRACT_KEY);
});

test('an answer for the other policy, or for none, is refused before anything is signed', async () => {
  // encrypt-policy answered for the agent's policy, truly stated for the contract's key
  for (const [name, named] of [['the agent', 'agent'], ['no policy', undefined]]) {
    const encrypted = { encrypted_base64: CIPHERTEXT, ...(await keystoreStates(CIPHERTEXT, documentOf(policy), { wallet: CONTRACT_KEY })), policy_of: named };
    const { asked, fetch } = api({ '/wallet/v1/encrypt-policy': encrypted, '/wallet/v1/sign-policy': signed('wallet_contract', CONTRACT_KEY) });
    await assert.rejects(withFetch(fetch, () => prepare(chainOf().viewMethod, 'wallet_contract', CONTRACT_KEY)), /encrypt-policy answered for .*not for the wallet contract's policy\. Nothing was sent\./, name);
    assert.deepEqual(asked.map((a) => a.route), ['/wallet/v1/encrypt-policy'], name);
  }
  // sign-policy answered for the agent's policy
  const encrypted = { encrypted_base64: CIPHERTEXT, ...(await keystoreStates(CIPHERTEXT, documentOf(policy), { wallet: CONTRACT_KEY, policyOf: 'wallet_contract' })) };
  const { fetch } = api({ '/wallet/v1/encrypt-policy': encrypted, '/wallet/v1/sign-policy': signed('agent', CONTRACT_KEY) });
  await assert.rejects(withFetch(fetch, () => prepare(chainOf().viewMethod, 'wallet_contract', CONTRACT_KEY)), /sign-policy answered for `agent`/);
  // the statement of the agent's key does not hold for the contract's policy
  const agentStated = { encrypted_base64: CIPHERTEXT, ...(await keystoreStates(CIPHERTEXT, documentOf(policy), { wallet: AGENT_KEY, policyOf: 'wallet_contract' })) };
  const swapped = api({ '/wallet/v1/encrypt-policy': agentStated, '/wallet/v1/sign-policy': signed('wallet_contract', CONTRACT_KEY) });
  await assert.rejects(withFetch(swapped.fetch, () => prepare(chainOf().viewMethod, 'wallet_contract', CONTRACT_KEY)), /Do not go on/);
  assert.equal(swapped.asked.length, 1);
});

test("a stored policy is opened for the policy it is, and an answer for the other is not shown", async () => {
  const answer = await keystoreStates(CIPHERTEXT, documentOf(policy), { wallet: CONTRACT_KEY, policyOf: 'wallet_contract' });
  const read = (fetch, policyOf) =>
    withFetch(fetch, () =>
      readVerifiedPolicy({ coordinatorUrl: COORDINATOR, credential: { bearer: 'os_session', walletId: 'wallet-1' }, daoId: vector.dao, walletPubkey: CONTRACT_KEY, encryptedData: CIPHERTEXT, viewMethod: chainOf().viewMethod, policyOf }),
    );
  const honest = api({ '/wallet/v1/open-policy': answer });
  assert.deepEqual(await read(honest.fetch, 'wallet_contract'), { version: 1, frozen: false, rules: policy.rules });
  assert.deepEqual(honest.asked[0].body, { encrypted_data: CIPHERTEXT, policy_of: 'wallet_contract' });
  await assert.rejects(read(api({ '/wallet/v1/open-policy': { ...answer, policy_of: 'agent' } }).fetch, 'wallet_contract'), /open-policy answered for `agent`.*Nothing is shown\./);
  // without a policy named, the agent's is asked for, and an answer for the contract's is refused
  const agent = api({ '/wallet/v1/open-policy': answer });
  await assert.rejects(read(agent.fetch, undefined), /open-policy answered for `wallet_contract`, not for the working account's policy/);
  assert.equal(agent.asked[0].body.policy_of, 'agent');
});

test("the chain's read of the contract's policy says which policy it could not read", async () => {
  const failing = async () => {
    throw new Error('RPC timeout');
  };
  const contract = await readChainPolicy({ contractId: 'outlayer.testnet', walletPubkey: CONTRACT_KEY, owner: 'alice.testnet', viewMethod: failing, policyOf: 'wallet_contract' });
  assert.match(contract.reason, /Could not read the wallet contract's policy from the chain \(RPC timeout\)/);
  const another = await readChainPolicy({
    contractId: 'outlayer.testnet',
    walletPubkey: CONTRACT_KEY,
    owner: 'alice.testnet',
    viewMethod: async () => ({ owner: 'mallory.testnet', encrypted_data: CIPHERTEXT, locked: false, frozen: false }),
    policyOf: 'wallet_contract',
  });
  assert.equal(another.storedBy, 'mallory.testnet');
  assert.match(another.reason, /The wallet contract's policy on chain was stored by mallory\.testnet/);
});

test('a change its approvers released carries the policy it was filed for', async () => {
  const released = { status: 'success', result: { wallet_pubkey: CONTRACT_KEY, encrypted_data: CIPHERTEXT, wallet_signature: 'ee'.repeat(64), version: 3, locked: true, unfreeze: false, valid_until: 2_000_000_000 } };
  const outcome = await withFetch(api({ '/wallet/v1/requests/r-1': released }).fetch, () =>
    prepareApprovedPolicy({
      coordinatorUrl: COORDINATOR,
      credential: { bearer: 'os_session', walletId: 'wallet-1' },
      requestId: 'r-1',
      contractId: 'outlayer.testnet',
      policyOf: 'wallet_contract',
      walletPubkey: CONTRACT_KEY,
      encryptedData: CIPHERTEXT,
      unfreeze: false,
      viewMethod: chainOf().viewMethod,
    }),
  );
  assert.equal(outcome.status, 'ready');
  assert.equal(outcome.prepared.policyOf, 'wallet_contract');
  assert.equal(outcome.prepared.depositYocto, '11');
});

// ── Both writes in one transaction ───────────────────────────────────────────

const write = (walletPubkey, encryptedData) => ({ walletPubkey, encryptedData, walletSignature: 'ee'.repeat(64), version: 2, locked: false, unfreeze: false, validUntil: 2_000_000_000 });
const CONTRACT_WRITE = { policyOf: 'wallet_contract', write: write(CONTRACT_KEY, 'Y29udHJhY3Q='), depositYocto: '11' };
const AGENT_WRITE = { policyOf: 'agent', write: write(AGENT_KEY, 'YWdlbnQ='), depositYocto: '7' };
const mine = (encrypted_data) => ({ owner: 'alice.testnet', encrypted_data, frozen: false, locked: false });

/** The chain's answers per key, one per read, the last repeated. */
function chainOver(answers) {
  const n = {};
  return async (params) => {
    assert.equal(params.method, 'get_wallet_policy');
    const key = params.args.wallet_pubkey;
    const list = answers[key];
    const i = Math.min((n[key] = (n[key] ?? -1) + 1), list.length - 1);
    return list[i];
  };
}

const storeBoth = ({ outcome = { status: { SuccessValue: '' } }, viewMethod, writes = [CONTRACT_WRITE, AGENT_WRITE] } = {}) => {
  const order = [];
  const sent = [];
  const { asked, fetch } = api({ '/wallet/v1/invalidate-cache': {} });
  const run = () =>
    withFetch(
      async (url, init) => {
        order.push('api');
        return fetch(url, init);
      },
      () =>
        storePreparedPolicies({
          coordinatorUrl: COORDINATOR,
          walletId: 'wallet-1',
          contractId: 'outlayer.testnet',
          writes,
          signAndSendTransaction: async (tx) => {
            order.push('wallet');
            sent.push(tx);
            return outcome;
          },
          owner: 'alice.testnet',
          viewMethod: async (params) => {
            order.push('chain');
            return viewMethod(params);
          },
          current: () => true,
          wait: (p) => untilShown({ ...p, pause: async () => {} }),
        }),
    );
  return { run, sent, asked, order };
};

test("both policies go in one transaction, one action each with its own deposit, and the wallet opens first", async () => {
  const viewMethod = chainOver({ [CONTRACT_KEY]: [null, mine('Y29udHJhY3Q=')], [AGENT_KEY]: [mine('b2xk'), mine('YWdlbnQ=')] });
  const { run, sent, asked, order } = storeBoth({ viewMethod });
  const landed = await run();
  assert.equal(order[0], 'wallet', 'something was awaited before the wallet opened');
  assert.equal(sent.length, 1, 'more than one transaction');
  assert.equal(sent[0].receiverId, 'outlayer.testnet');
  assert.equal(sent[0].actions.length, 2);
  const actions = sent[0].actions.map((a) => ({ ...a.functionCall, args: JSON.parse(new TextDecoder().decode(a.functionCall.args)) }));
  assert.deepEqual(actions.map((a) => [a.methodName, a.args.wallet_pubkey, String(a.deposit)]), [
    ['store_wallet_policy', CONTRACT_KEY, '11'],
    ['store_wallet_policy', AGENT_KEY, '7'],
  ]);
  assert.equal(actions[0].args.encrypted_data, 'Y29udHJhY3Q=');
  assert.deepEqual(asked.map((a) => a.route), ['/wallet/v1/invalidate-cache']);
  assert.equal(landed.kind, 'shown');
  assert.deepEqual(landed.state.map((s) => s.encryptedData), ['Y29udHJhY3Q=', 'YWdlbnQ=']);
});

test('the store waits for every write, and names the policy the chain does not show', async () => {
  const viewMethod = chainOver({ [CONTRACT_KEY]: [mine('Y29udHJhY3Q=')], [AGENT_KEY]: [mine('b2xk')] });
  const { run } = storeBoth({ viewMethod });
  const landed = await run();
  assert.equal(landed.kind, 'not_shown');
  assert.match(
    notAllStoredReason(landed, [CONTRACT_WRITE, AGENT_WRITE]),
    /^the working account's policy: the chain holds another policy for this wallet than the one this transaction sent$/,
  );
  assert.match(notAllStoredReason({ kind: 'unread', error: new Error('down') }, [CONTRACT_WRITE]), /could not be read \(down\)/);
});

test('a transaction that comes back with a failure stored neither policy, and the chain is not read', async () => {
  const { run, asked, order } = storeBoth({ outcome: { status: { Failure: { ActionError: { index: 1 } } } }, viewMethod: chainOver({}) });
  await assert.rejects(run(), /The transaction failed, and no policy was stored/);
  assert.deepEqual(asked, []);
  assert.deepEqual(order, ['wallet']);
});

test('two writes for one policy, or none, are refused before the wallet opens', async () => {
  for (const writes of [[AGENT_WRITE, AGENT_WRITE], []]) {
    const { run, sent } = storeBoth({ writes, viewMethod: chainOver({}) });
    await assert.rejects(run(), /Nothing was sent/);
    assert.equal(sent.length, 0);
  }
});

test('a policy is written when its text stores something other than the policy on chain', () => {
  const text = JSON.stringify(policy);
  const onChain = { version: 1, frozen: false, rules: policy.rules };
  assert.equal(policyChanged(onChain, text), false);
  assert.equal(policyChanged({ ...onChain, frozen: true }, text), true);
  assert.equal(policyChanged(onChain, JSON.stringify({ rules: { addresses: { mode: 'whitelist', list: ['bob.testnet'] } } })), true);
  assert.equal(policyChanged(null, text), true, 'no policy on chain: the first is written');
  assert.equal(policyChanged(onChain, '{'), true, 'a text that is not a policy is prepared, and says why');
  assert.equal(policyChanged(onChain, JSON.stringify({ ...policy, version: 2 })), true);
});

// ── The contract's protected start ───────────────────────────────────────────

test("the wallet contract's protected start pays only the owner and the working account, 1 NEAR and 10 USDC a day, with nothing exempt", () => {
  const USDC = 'nep141:usdc.near';
  const form = protectedContractPolicy({ ownerAccount: 'alice.near', workingAccount: 'hot.near', usdc: { key: USDC, decimals: 6 } });
  assert.equal(form.address_mode, 'whitelist');
  assert.equal(form.addresses, 'alice.near, hot.near');
  assert.equal(form.transaction_types, 'transfer,intents_withdraw,intents_transfer');
  assert.equal(form.cross_chain_withdraw_enabled, false);
  assert.equal(form.only_limited_tokens, true);
  assert.equal(form.daily_limit, '1');
  assert.deepEqual(form.token_limits, [{ token: USDC, per_transaction: '', hourly: '', daily: '10000000', monthly: '' }]);
  assert.equal(form.exempt_addresses, '');
  const built = buildPolicyRules(form);
  assert.deepEqual(built.rules.addresses, { mode: 'whitelist', list: ['alice.near', 'hot.near'] });
  assert.deepEqual(built.rules.transaction_types, ['transfer', 'intents_withdraw', 'intents_transfer']);
  assert.deepEqual(built.rules.allowed_tokens, ['native', USDC]);
  assert.deepEqual(built.rules.limits, { daily: { native: '1000000000000000000000000', [USDC]: '10000000' } });
  assert.equal('recipients' in built.rules, false);
  assert.equal(built.capabilities.cross_chain_withdraw, undefined);
  for (const capability of ['swap', 'payment_check', 'limit_order', 'confidential', 'raw_sign', 'intents_call']) {
    assert.equal(built.capabilities[capability], undefined, capability);
  }
  // the working account's start is as it was: the contract listed, and outside the limits
  const agent = protectedAgentPolicy({ ownerAccount: 'alice.near', walletAccount: 'hot.near', walletContract: '0scold' });
  assert.equal(agent.addresses, 'alice.near, 0scold, hot.near');
  assert.equal(agent.exempt_addresses, '0scold');
  assert.equal(agent.cross_chain_withdraw_enabled, true);
  assert.equal(agent.daily_limit, '1', 'the working account starts at 1 NEAR a day as well');
  assert.deepEqual(agent.token_limits, [], 'no USDC row without USDC in the catalog');
});

// ── One approval section, written into both ──────────────────────────────────

test('the approval section reads back what it writes, and the same section goes into both policies', () => {
  const settings = {
    ...DEFAULT_APPROVAL_SETTINGS,
    require: true,
    required: '2',
    additional: 'bob.near, signer\ncarol.near, signer, ed25519:abc',
    locked: true,
    types: new Set(['transfer', 'intents_withdraw']),
  };
  const contract = { approval: buildApproval(settings, 'alice.near', { note: 'kept' }) };
  const agent = { approval: buildApproval(settings, 'alice.near', null) };
  assert.equal(contract.approval.note, 'kept', 'a stored member the form has no field for is dropped');
  assert.equal(contract.approval.locked, true);
  assert.deepEqual(contract.approval.approvers.map((a) => a.id), ['bob.near', 'carol.near'], 'under a lock the owner is no approver');
  assert.ok(sameApprovers(contract, agent));
  const back = approvalSettingsOf(contract, 'alice.near');
  assert.equal(back.require, true);
  assert.equal(back.required, '2');
  assert.equal(back.locked, true);
  assert.deepEqual([...back.types].sort(), ['intents_withdraw', 'transfer']);
  assert.equal(approvalSettingsOf({}, 'alice.near'), DEFAULT_APPROVAL_SETTINGS);
  // a lock on one and not the other, or another approver, is not the same section
  assert.equal(sameApprovers(contract, { approval: { ...agent.approval, locked: false } }), false);
  assert.equal(sameApprovers(contract, { approval: { ...agent.approval, approvers: [{ id: 'bob.near' }] } }), false);
  assert.equal(sameApprovers(contract, null), false);
  assert.equal(sameApprovers(null, {}), true);
});

test('what stops a save is said in the words of the form', () => {
  const tooMany = { ...DEFAULT_APPROVAL_SETTINGS, require: true, additional: Array.from({ length: 16 }, (_, i) => `a${i}.near`).join('\n') };
  assert.match(approvalSettingsProblem(tooMany, 'alice.near'), /Too many approvers: 17 \(limit 16/);
  const badAmount = { ...DEFAULT_APPROVAL_SETTINGS, require: true, auto: { window: 'daily', amounts: { native: '1.5' } } };
  assert.match(approvalSettingsProblem(badAmount, 'alice.near'), /not a whole number of minimal units/);
  assert.equal(approvalSettingsProblem(badAmount, 'alice.near', false), null, 'a hand-edited policy carries its own amounts');
  assert.equal(approvalSettingsProblem(DEFAULT_APPROVAL_SETTINGS, 'alice.near'), null);
  const start = protectedContractPolicy({ ownerAccount: 'alice.near', workingAccount: 'hot.near' });
  assert.equal(policyFormProblem(start, false), null);
  assert.match(policyFormProblem({ ...start, addresses: '' }, false), /The address list is empty/);
  assert.match(policyFormProblem({ ...start, ask_unlisted: true }, false), /needs the second factor on/);
  assert.match(policyFormProblem({ ...start, exempt_addresses: 'mallory.near' }, false), /not on the address list/);
});

// ── The owner's list: one row, both entries ──────────────────────────────────

test("the owner's list shows an agent's two entries as one row, and acts on both", () => {
  const entry = (wallet_pubkey, over = {}) => ({ wallet_pubkey, frozen: false, locked: false, ...over });
  const agent = entry(AGENT_KEY);
  const contract = entry(CONTRACT_KEY, { frozen: true });
  const plain = entry(`ed25519:${'ab'.repeat(32)}`);
  const pairs = { [AGENT_KEY]: CONTRACT_KEY };
  const rows = policyRows([contract, plain, agent], pairs);
  assert.deepEqual(rows.map((r) => [r.entry.wallet_pubkey, r.contract?.wallet_pubkey ?? null, r.contractOf]), [
    [plain.wallet_pubkey, null, null],
    [AGENT_KEY, CONTRACT_KEY, null],
  ]);
  const both = rows[1];
  assert.deepEqual(rowEntries(both), [agent, contract]);
  assert.deepEqual(actionTargets(both, 'freeze'), [AGENT_KEY, CONTRACT_KEY]);
  assert.deepEqual(actionTargets(both, 'remove'), [AGENT_KEY, CONTRACT_KEY]);
  assert.deepEqual(actionTargets(both, 'unfreeze'), [CONTRACT_KEY], 'an unfreeze lifts the frozen entries');
  assert.equal(unfreezesAlone(both), true);
  assert.equal(unfreezesAlone(policyRows([agent, { ...contract, locked: true }], pairs)[0]), false, 'a locked, frozen entry is lifted by its approvers');
  // the contract's entry without its agent's is a row of its own, named by its agent
  const alone = policyRows([contract], pairs);
  assert.deepEqual(alone.map((r) => [r.entry.wallet_pubkey, r.contractOf]), [[CONTRACT_KEY, AGENT_KEY]]);
  assert.deepEqual(actionTargets(alone[0], 'freeze'), [CONTRACT_KEY]);
  // no pairing known: every entry is its own row
  assert.equal(policyRows([agent, contract], {}).length, 2);
});

// ── Where the checks stand in the pages ──────────────────────────────────────

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const TWO = read('../components/wallet/ContractAgentPolicies.tsx');
const PAGE = read('../app/wallet/page.tsx');

test('the two-policy page opens the wallet from a click alone, with both writes in one transaction', () => {
  const handleStore = body(TWO, 'const handleStore = ', '\n  };\n');
  const at = handleStore.indexOf('await storePreparedPolicies({');
  assert.ok(at > 0, 'the store is not one storePreparedPolicies');
  assert.ok(!/\bawait\b/.test(handleStore.slice(0, at)), 'an await precedes the wallet in handleStore');
  assert.ok(handleStore.includes('writes: sending,'));
  assert.equal([...TWO.matchAll(/handleStore\(/g)].length, 1, 'handleStore is called from more than the button');
  assert.ok(/onClick=\{\(\) => void handleStore\(writes\)\}/.test(TWO));
  assert.ok(!/signAndSendTransaction\(/.test(TWO), 'the page opens the wallet itself');
  // every prepare names its policy and its key, and a lock disagreement stops the page
  const prepare = body(TWO, 'const runPrepare = ', '\n  };\n');
  assert.ok(prepare.includes('policyOf,') && prepare.includes('walletPubkey: pubkey[policyOf],') && prepare.includes('chain: chains[policyOf] as ChainPolicy,'));
  assert.ok(/err instanceof PolicyLockDisagreement\) setChainBlock\(/.test(prepare));
  // a blocked read or a policy that did not verify shows no form
  const blockedAt = TWO.indexOf('if (chainBlock || policyUnread');
  assert.ok(blockedAt > 0 && blockedAt < TWO.indexOf('<WalletPolicyForm'));
  // the contract's policy reads its key from the API and is opened as the contract's
  assert.ok(TWO.includes("wallet_contract: wallet.contractPolicyPubkey, agent: `ed25519:${wallet.address}`"));
  assert.ok(TWO.includes('readVerifiedPolicy({') && TWO.includes('encryptedData: chain.encryptedData,') && TWO.includes('policyOf,\n          }).catch('));
});

test('the two-policy page speaks to the owner: the contract first, the working account second, no key names', () => {
  const contractAt = TWO.indexOf('What OutLayer co-signs from the wallet contract</h2>');
  const agentAt = TWO.indexOf('>Working account</span>');
  assert.ok(contractAt > 0 && agentAt > contractAt, 'the contract policy is not first');
  assert.ok(TWO.includes('It moves only with the agent&apos;s signature and OutLayer&apos;s.'));
  assert.ok(TWO.includes('OutLayer signs it alone; keep it small: gas and what a piece of work needs.'));
  for (const said of [/wk_/, /TEE wallet/i, /custody wallet/i]) assert.ok(!said.test(TWO), `the page says ${said}`);
  assert.ok(TWO.includes('<ApprovalSection\n      both'), 'the approval section is not written into both');
  // the coordinator applies the API keys from the working account's policy alone: the contract's names none
  assert.ok(TWO.includes('delete unkeyed.authorized_key_hashes;\n        return withApproval(unkeyed, \'wallet_contract\');'));
  assert.ok(!/agentKeyHashes|Both policies name it/.test(TWO), "the contract's policy is given the agent's keys");
  // a policy waiting for votes is said so, per policy
  assert.ok(TWO.includes('is locked: its change waits for the approvers&apos; votes'));
});

test('an agent with a wallet contract gets the two-policy page, and one without keeps the single one', () => {
  const load = body(PAGE, '// A run starts from nothing', '\n    return () => {');
  const branch = load.indexOf('if (info.contract) {');
  assert.ok(branch > 0 && branch < load.indexOf('await readChainPolicy({'), 'an agent with a contract reads the single policy first');
  assert.ok(body(load, 'if (info.contract) {', 'return;\n').includes("throw new Error("), 'a contract without its policy key is not refused');
  assert.ok(PAGE.includes('<ContractAgentPolicies'));
  assert.ok(PAGE.includes("policyOf: 'agent',"), 'the single page does not name its policy');
});

test('the wallets page acts on every entry of a row, one action each, from the dialog', () => {
  const manage = read('../app/wallet/manage/page.tsx');
  assert.ok(manage.includes('targets.map((walletPubkey) => actionCreators.functionCall(method, { wallet_pubkey: walletPubkey }'));
  assert.ok(manage.includes('actions: actionsOn(ACTIONS[action].method, targets),'));
  for (const method of ['freeze_wallet', 'unfreeze_wallet', 'delete_wallet_policy']) {
    assert.ok(manage.includes(`method: '${method}'`), method);
  }
  assert.ok(manage.includes('targets: actionTargets(row, action)'));
  assert.ok(manage.includes('disabled={submitting || !unfreezesAlone(row)}'));
});

test('the end of the setup leads to both policies, on the policy page of the owner', () => {
  const screens = read('../app/wallet/custody/screens.tsx');
  const ready = body(screens, 'export function ReadyScreen(', '\n}\n');
  assert.ok(ready.includes('href={`/wallet?owner_wallet=${encodeURIComponent(walletId)}`}'));
  assert.ok(ready.includes('Set both policies'));
  assert.ok(ready.includes('what OutLayer co-signs from this wallet contract, and what the') && ready.includes('working account may spend'));
});
