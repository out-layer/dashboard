// `rules.execution_deposits`: what the agent may put on its own payment keys,
// apart from the limits. The form reads it into rows and writes it back, and the
// limits never carry it. Run: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_POLICY, buildPolicyRules, parsePolicyResponse, policyFormProblem, summarizePolicy } from '../lib/wallet-policy.ts';

const USDC = 'nep141:usdc.near';

test('a stored deposit cap comes back as rows and is written as it was', () => {
  const stored = {
    rules: {
      limits: { daily: { native: '5' } },
      execution_deposits: { per_transaction: { [USDC]: '2000000' }, daily: { native: '100', [USDC]: '5000000' } },
    },
  };
  const { form } = parsePolicyResponse(stored);
  assert.deepEqual(form.execution_deposit_limits, [
    { token: USDC, per_transaction: '2000000', hourly: '', daily: '5000000', monthly: '' },
    { token: 'native', per_transaction: '', hourly: '', daily: '100', monthly: '' },
  ]);
  const { rules } = buildPolicyRules(form);
  assert.deepEqual(rules.execution_deposits, stored.rules.execution_deposits);
  assert.deepEqual(rules.limits, { daily: { native: '5' } }, 'the limits never carry a deposit cap');
});

test('no row writes no rule: a top-up is then not capped', () => {
  const policy = buildPolicyRules({ ...DEFAULT_POLICY });
  assert.equal(policy.rules?.execution_deposits, undefined);
});

test('the form edits the caps with NEAR among the tokens', () => {
  const form = readFileSync(new URL('../components/wallet/WalletPolicyForm.tsx', import.meta.url), 'utf8');
  assert.match(form, /rows=\{policyForm\.execution_deposit_limits\}/);
  assert.match(form, /key: 'native', symbol: 'NEAR'/);
});

test('a deposit cap does not put its token on the list "only limited tokens" writes', () => {
  const policy = buildPolicyRules({
    ...DEFAULT_POLICY,
    only_limited_tokens: true,
    execution_deposit_limits: [{ token: USDC, per_transaction: '', hourly: '', daily: '5000000', monthly: '' }],
  });
  assert.deepEqual(policy.rules.allowed_tokens, ['native'], 'a deposit cap is not a limit on what moves');
});

test('a NEAR row is a deposit cap of its own, and still not a token limit row', () => {
  const nearRow = { token: 'native', per_transaction: '', hourly: '', daily: '100', monthly: '' };
  assert.equal(policyFormProblem({ ...DEFAULT_POLICY, execution_deposit_limits: [nearRow] }, false), null);
  assert.match(policyFormProblem({ ...DEFAULT_POLICY, token_limits: [nearRow] }, false) ?? '', /its own fields/);
});

test('the summary says a whitelist has to list the OutLayer contract for a top-up', () => {
  const listed = summarizePolicy({ ...DEFAULT_POLICY, address_mode: 'whitelist', addresses: 'bob.near' }, { approval: false });
  assert.ok(listed.cautions.some((c) => /OutLayer contract is on the list|unless that contract is on the list/.test(c)), listed.cautions.join(' | '));
  const open = summarizePolicy({ ...DEFAULT_POLICY }, { approval: false });
  assert.ok(!open.cautions.some((c) => /unless that contract is on the list/.test(c)));
});

test('the summary says a blacklist naming the OutLayer contract refuses every top-up', () => {
  const listed = summarizePolicy({ ...DEFAULT_POLICY, address_mode: 'blacklist', addresses: 'outlayer.near' }, { approval: false });
  assert.ok(listed.cautions.some((c) => /blacklist names the OutLayer contract/.test(c)), listed.cautions.join(' | '));
});
