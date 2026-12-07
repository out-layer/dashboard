// rules.recipients through the form and back: an address held to terms of its
// own (not counted in the limits, limits of its own, refuse or ask past them).
// The engine's rules are in shared-tee-helpers `RecipientRule`; the store-time
// checks mirrored here are its `policy_is_storable`.
//
// Run: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPolicyRules,
  parsePolicyResponse,
  protectedAgentPolicy,
  recipientsProblems,
  summarizePolicy,
  withHotWalletCap,
  DEFAULT_POLICY,
} from '../lib/wallet-policy.ts';

const build = (form) => buildPolicyRules({ ...DEFAULT_POLICY, ...form });
const USDC = 'nep141:usdc.near';

test('no rows: the policy carries no recipients key', () => {
  const stored = build({ daily_limit: '5', address_mode: 'whitelist', addresses: 'bob.near' });
  assert.equal('recipients' in stored.rules, false);
  const parsed = parsePolicyResponse(stored);
  assert.deepEqual(parsed.form.recipients, []);
  assert.equal(JSON.stringify(buildPolicyRules(parsed.form)), JSON.stringify(stored));
});

test('rows round-trip: exempt, own limits, over', () => {
  const recipients = [
    { address: '0scold', exempt: true, limits: [], over: 'refuse' },
    {
      address: 'hot.near',
      exempt: true,
      limits: [{ token: USDC, per_transaction: '', hourly: '', daily: '500000000', monthly: '' }],
      over: 'ask',
    },
    {
      address: 'risky.near',
      exempt: false,
      limits: [{ token: 'native', per_transaction: '1000', hourly: '', daily: '', monthly: '' }],
      over: 'refuse',
    },
  ];
  const stored = build({ address_mode: 'whitelist', addresses: '0scold, hot.near, risky.near', recipients });
  assert.deepEqual(stored.rules.recipients, [
    { address: '0scold', exempt: true },
    { address: 'hot.near', exempt: true, limits: { daily: { [USDC]: '500000000' } }, over: 'ask' },
    { address: 'risky.near', limits: { per_transaction: { native: '1000' } } },
  ]);
  const parsed = parsePolicyResponse(stored);
  assert.deepEqual(parsed.form.recipients, recipients);
  assert.equal(JSON.stringify(buildPolicyRules(parsed.form)), JSON.stringify(stored));
});

test('the submit check names what the keystore would refuse', () => {
  const form = (recipients, extra = {}) => ({ ...DEFAULT_POLICY, address_mode: 'whitelist', addresses: 'x.near', recipients, ...extra });
  const row = (patch) => ({ address: 'x.near', exempt: true, limits: [], over: 'refuse', ...patch });
  const capped = [{ token: 'native', per_transaction: '', hourly: '', daily: '5', monthly: '' }];
  assert.deepEqual(recipientsProblems(form([row({})]), false), []);
  assert.match(recipientsProblems(form([row({ address: ' ' })]), false).join(' '), /no address/);
  assert.match(recipientsProblems(form([row({ address: 'y.near' })]), false).join(' '), /not on the address list/);
  assert.match(recipientsProblems(form([row({ exempt: false })]), false).join(' '), /remove the row/);
  assert.match(recipientsProblems(form([row({}), row({ address: 'X.NEAR' })]), false).join(' '), /twice/);
  assert.match(recipientsProblems(form([row({ limits: capped, over: 'ask' })]), false).join(' '), /needs approvers/);
  assert.deepEqual(recipientsProblems(form([row({ limits: capped, over: 'ask' })]), true), []);
  assert.match(
    recipientsProblems(form([row({})], { address_mode: 'blacklist' }), false).join(' '),
    /on the block list/,
  );
});

test('the protected start of an agent with a wallet contract lists it and leaves it out of the limits', () => {
  const plain = protectedAgentPolicy({ ownerAccount: 'o.near', walletAccount: 'hot.near' });
  assert.deepEqual(plain.recipients, []);
  const custody = protectedAgentPolicy({ ownerAccount: 'o.near', walletAccount: 'hot.near', walletContract: '0scold' });
  assert.equal(custody.addresses, 'o.near, 0scold, hot.near');
  assert.deepEqual(custody.recipients, [{ address: '0scold', exempt: true, limits: [], over: 'refuse' }]);
  assert.deepEqual(recipientsProblems(custody, false), []);
});

test('the hot-wallet amount writes the working account row, and an empty one removes it', () => {
  const start = protectedAgentPolicy({ ownerAccount: 'o.near', walletAccount: 'hot.near', walletContract: '0scold' });
  const capped = withHotWalletCap(start, 'hot.near', { native: '', [USDC]: '500000000' }, 'ask');
  assert.deepEqual(capped.recipients[1], {
    address: 'hot.near',
    exempt: true,
    limits: [{ token: USDC, per_transaction: '', hourly: '', daily: '500000000', monthly: '' }],
    over: 'ask',
  });
  assert.deepEqual(withHotWalletCap(capped, 'hot.near', { [USDC]: '' }, 'ask').recipients, start.recipients);
});

test('the policy in words names each address with terms', () => {
  const form = {
    ...protectedAgentPolicy({ ownerAccount: 'o.near', walletAccount: 'hot.near', walletContract: '0scold' }),
    recipients: [
      { address: '0scold', exempt: true, limits: [], over: 'refuse' },
      { address: 'hot.near', exempt: true, limits: [{ token: 'native', per_transaction: '', hourly: '', daily: '2000000000000000000000000', monthly: '' }], over: 'ask' },
      { address: 'sink.near', exempt: true, limits: [], over: 'refuse' },
    ],
  };
  const summary = summarizePolicy(form, { approval: true, walletContract: '0scold' });
  const can = summary.can.join('\n');
  assert.match(can, /Send to 0scold with no limit/);
  assert.match(can, /Send to hot\.near: NEAR up to 2 \(2000000000000000000000000 minimal units\) per day, outside the limits above; past that it asks you/);
  const cautions = summary.cautions.join('\n');
  assert.doesNotMatch(cautions, /0scold is outside/);
  assert.match(cautions, /sink\.near is outside every limit/);
});
