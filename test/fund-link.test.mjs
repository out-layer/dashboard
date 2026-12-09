// The fund link names the network its recipient lives on, and the fund page
// sends nothing while it is on the other one.
//
// Run: npm test

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fundAmountUnits, fundLink, fundLinkNetwork } from '../lib/fund-link.ts';

test('a fund link carries the recipient, the amount and token when given, and the network', () => {
  assert.equal(fundLink({ to: 'hot.near', network: 'mainnet' }), '/wallet/fund?to=hot.near&network=mainnet');
  assert.equal(
    fundLink({ to: '0sabc', network: 'testnet', amount: '0.5', token: 'near' }),
    '/wallet/fund?to=0sabc&amount=0.5&token=near&network=testnet',
  );
  const odd = new URL(fundLink({ to: 'a&b=c.near', network: 'mainnet', amount: '1' }), 'https://x');
  assert.equal(odd.searchParams.get('to'), 'a&b=c.near', 'the recipient is encoded');
  assert.equal(odd.searchParams.get('network'), 'mainnet');
});

test("a link's network is mainnet, testnet, absent, or not a network", () => {
  assert.equal(fundLinkNetwork('mainnet'), 'mainnet');
  assert.equal(fundLinkNetwork('testnet'), 'testnet');
  assert.equal(fundLinkNetwork(null), null);
  for (const value of ['', 'Mainnet', 'betanet', 'mainnet ']) assert.equal(fundLinkNetwork(value), 'invalid', JSON.stringify(value));
});

test('the fund page serves the form only on the network the link names, and the site builds every fund link with its network', () => {
  const page = readFileSync(new URL('../app/wallet/fund/page.tsx', import.meta.url), 'utf8');
  const gate = page.slice(page.indexOf('function FundContent()'), page.indexOf('function FundForm()'));
  assert.ok(gate.includes("fundLinkNetwork(searchParams.get('network'))"));
  assert.ok(gate.includes("if (linkNetwork === 'invalid')"));
  assert.ok(gate.includes('if (linkNetwork && linkNetwork !== network)'));
  assert.ok(gate.includes('onClick={() => switchNetwork(linkNetwork)}'));
  assert.ok(!gate.includes('signAndSendTransaction'), 'the gate sends nothing');
  assert.ok(gate.includes('return <FundForm />;'));
  for (const file of ['../app/wallet/page.tsx', '../components/wallet/AgentMoney.tsx', '../components/wallet/ContractAgentPolicies.tsx']) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.ok(!source.includes('/wallet/fund?'), `${file} spells a fund link by hand`);
    assert.ok(/fundLink\(\{[^}]*network[^}]*\}\)/.test(source), `${file} builds its fund link with the network`);
  }
});

test('an amount is a positive number within the token\'s decimals, read into minimal units exactly', () => {
  assert.equal(fundAmountUnits('1', 24), '1000000000000000000000000');
  assert.equal(fundAmountUnits('0.123456789', 24), '123456789000000000000000', 'NEAR is not rounded to six places');
  assert.equal(fundAmountUnits('10', 6), '10000000');
  assert.equal(fundAmountUnits('.5', 6), '500000');
  assert.equal(fundAmountUnits('5.', 6), '5000000');
  assert.equal(fundAmountUnits(' 2.5 ', 6), '2500000');
  assert.equal(fundAmountUnits('7', 0), '7');
  for (const bad of ['', '.', '0', '0.000', '-1', '1e3', '1,5', 'abc', '1.2.3', '0.0000001']) {
    assert.equal(fundAmountUnits(bad, 6), null, JSON.stringify(bad));
  }
  assert.equal(fundAmountUnits('1.5', 0), null);
});

test('without an amount the fund page asks for one, and sends only what was typed and read', () => {
  const page = readFileSync(new URL('../app/wallet/fund/page.tsx', import.meta.url), 'utf8');
  const form = page.slice(page.indexOf('function FundForm()'));
  assert.ok(form.includes("const linkAmount = searchParams.get('amount') || null;"));
  assert.ok(!/if \(!to \|\| !amount\)/.test(form), 'a link without an amount is no longer refused');
  assert.ok(form.includes('const amount = linkAmount ?? typedAmount.trim();'));
  assert.ok(form.includes('fundAmountUnits(amount, decimals)'), 'the amount is read in the token\'s own decimals');
  assert.ok(form.includes('id="fund-amount"') && form.includes('className={`${FIELD}'), 'the amount input is the house field');
  assert.ok(form.includes('disabled={sending || units === null ||'), 'the button waits for a valid amount');
  assert.ok(form.includes('if (!to || units === null) return;'));
  assert.equal((form.match(/signAndSendTransaction\(/g) ?? []).length, 3, 'the wallet opens only from handleSend');
  assert.ok(form.includes('<Button onClick={handleSend}'));
  assert.ok(!form.includes('nearToYocto(') && !form.includes('toMinimalUnits('), 'no second conversion that rounds');
});

test('every fund link the site builds opens a usable page: a recipient, and an amount only where one is meant', () => {
  for (const link of [
    fundLink({ to: '71b24ed09bd36553f0bb2738ff59683113dd7bd82ed608b451bb1bd29dbdfae0', network: 'mainnet' }),
    fundLink({ to: '0s' + 'ab'.repeat(20), network: 'testnet' }),
    fundLink({ to: 'gas.near', network: 'mainnet', amount: '0.5', token: 'near' }),
  ]) {
    const q = new URL(link, 'https://x').searchParams;
    assert.ok(q.get('to'), link);
    assert.notEqual(fundLinkNetwork(q.get('network')), 'invalid', link);
    const amount = q.get('amount');
    if (amount !== null) assert.notEqual(fundAmountUnits(amount, 24), null, link);
  }
});
