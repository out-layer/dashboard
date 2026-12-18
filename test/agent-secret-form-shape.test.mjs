// The agent-secret form: a store and a delete are both prepared for the
// connected NEAR account as payer, and both are sent by that account's wallet
// from the dialog's button — the one place the wallet opens.
//
// These hold the source to a shape. They do not render it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

/** The form's source without its comments. */
const form = readFileSync(new URL('../app/secrets/components/AgentSecretForm.tsx', import.meta.url), 'utf8').replace(
  /\/\*[\s\S]*?\*\/|(?<![:'"`\w\\/])\/\/.*$/gm,
  '',
);

/** The source from `start` up to the next `end`. */
function between(start, end) {
  const from = form.indexOf(start);
  assert.ok(from >= 0, `missing: ${start}`);
  const to = form.indexOf(end, from + start.length);
  assert.ok(to > from, `missing after ${start}: ${end}`);
  return form.slice(from, to);
}

const remove = between('const remove = async () => {', 'const sendPrepared = async');
const sendPrepared = between('const sendPrepared = async', 'const walletOptions');

test('the delete is prepared for the connected account as payer, opening no wallet', () => {
  assert.match(remove, /if \(!isConnected \|\| !accountId\)/);
  assert.match(remove, /\/wallet\/v1\/agent-secret\/delete\/prepare/);
  assert.match(remove, /body: JSON\.stringify\(\{ \.\.\.scopeFields\(scope\), payer: accountId \}\)/);
  assert.ok(!remove.includes('signAndSendTransaction'), 'the delete opens a wallet while preparing');
  assert.match(remove, /checkPrepared\(prepared, \{[\s\S]*method: 'delete_agent_secret'/);
  assert.match(form, /onClick=\{remove\}\s*disabled=\{busy \|\| !isConnected\}/);
});

test('the call goes to our contract, and a delete attaches nothing', () => {
  assert.match(sendPrepared, /await signAndSendTransaction\(\{ receiverId: contractId, actions: \[action\] \}\)/);
  assert.match(sendPrepared, /step\.kind === 'store' \? BigInt\(step\.call\.deposit \|\| DEPOSIT_YOCTO\) : BigInt\(0\)/);
  assert.ok(!sendPrepared.includes('step.call.contract_id'), 'the receiver is taken from the answer');
});

test('the wallet opens from the dialog alone', () => {
  assert.equal([...form.matchAll(/signAndSendTransaction\(\{/g)].length, 1, 'the NEAR wallet opens from more than one place');
  assert.equal([...form.matchAll(/(?<!const )sendPrepared\b/g)].length, 1, 'sendPrepared runs from more than the dialog');
  assert.match(form, /onConfirm=\{sendPrepared\}/);
});
