// rules.recipients through the form and back: addresses a payment on NEAR to
// which is not counted in the limits (`exempt`). The engine's rule is
// shared-tee-helpers `RecipientRule`; the store-time checks mirrored here are
// its `policy_is_storable`.
//
// Run: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPolicyRules,
  exemptProblems,
  parsePolicyResponse,
  protectedAgentPolicy,
  summarizePolicy,
  DEFAULT_POLICY,
} from '../lib/wallet-policy.ts';

const build = (form) => buildPolicyRules({ ...DEFAULT_POLICY, ...form });

test('no exempt address: the policy carries no recipients key', () => {
  const stored = build({ daily_limit: '5', address_mode: 'whitelist', addresses: 'bob.near' });
  assert.equal('recipients' in stored.rules, false);
  const parsed = parsePolicyResponse(stored);
  assert.equal(parsed.form.exempt_addresses, '');
  assert.equal(JSON.stringify(buildPolicyRules(parsed.form)), JSON.stringify(stored));
});

test('exempt addresses round-trip', () => {
  const stored = build({ address_mode: 'whitelist', addresses: '0scold, o.near', exempt_addresses: '0scold, o.near' });
  assert.deepEqual(stored.rules.recipients, [
    { address: '0scold', exempt: true },
    { address: 'o.near', exempt: true },
  ]);
  const parsed = parsePolicyResponse(stored);
  assert.equal(parsed.form.exempt_addresses, '0scold, o.near');
  assert.equal(JSON.stringify(buildPolicyRules(parsed.form)), JSON.stringify(stored));
});

test('the submit check names what the keystore would refuse', () => {
  const form = (exempt_addresses, extra = {}) => ({ ...DEFAULT_POLICY, address_mode: 'whitelist', addresses: 'x.near', exempt_addresses, ...extra });
  assert.deepEqual(exemptProblems(form('x.near')), []);
  assert.match(exemptProblems(form('y.near')).join(' '), /not on the address list/);
  assert.match(exemptProblems(form('x.near, x.near')).join(' '), /twice/);
  assert.match(exemptProblems(form('x.near', { address_mode: 'blacklist' })).join(' '), /on the block list/);
});

test('the protected start of an agent with a wallet contract lists it and leaves it out of the limits', () => {
  const plain = protectedAgentPolicy({ ownerAccount: 'o.near', walletAccount: 'hot.near' });
  assert.equal(plain.exempt_addresses, '');
  const custody = protectedAgentPolicy({ ownerAccount: 'o.near', walletAccount: 'hot.near', walletContract: '0scold' });
  assert.equal(custody.addresses, 'o.near, 0scold, hot.near');
  assert.equal(custody.exempt_addresses, '0scold');
  assert.deepEqual(exemptProblems(custody), []);
});

test('the policy in words names each exempt address, and cautions on any but the wallet contract', () => {
  const form = {
    ...protectedAgentPolicy({ ownerAccount: 'o.near', walletAccount: 'hot.near', walletContract: '0scold' }),
    exempt_addresses: '0scold, sink.near',
  };
  const summary = summarizePolicy(form, { approval: true, walletContract: '0scold' });
  assert.match(summary.can.join('\n'), /Pay 0scold on NEAR without counting it in the limits/);
  const cautions = summary.cautions.join('\n');
  assert.doesNotMatch(cautions, /0scold is outside/);
  assert.match(cautions, /sink\.near is outside every limit/);
});
