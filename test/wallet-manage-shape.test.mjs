// The wallets page opens the wallet for freeze, unfreeze and the removal of a
// policy only from the button of the dialog that said what follows.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getAllWalletKeys, getWalletKey, maskedWalletKey, removeWalletKey, saveWalletKey } from '../lib/wallet-keys.ts';

const page = readFileSync(new URL('../app/wallet/manage/page.tsx', import.meta.url), 'utf8');

test('freeze, unfreeze and removal run from the dialog\'s confirmation alone', () => {
  for (const handler of ['handleFreeze', 'handleUnfreeze', 'handleRemovePolicy']) {
    const calls = [...page.matchAll(new RegExp(`await ${handler}\\(`, 'g'))].length;
    const anywhere = [...page.matchAll(new RegExp(`(?<!const )${handler}\\(`, 'g'))].length;
    assert.equal(calls, 1, `${handler} is awaited once`);
    assert.equal(anywhere, 1, `${handler} is called nowhere but confirmAction`);
  }
  const confirm = page.slice(page.indexOf('const confirmAction = async () => {'), page.indexOf('/** Get the API key for a wallet'));
  assert.match(confirm, /await handleRemovePolicy\(walletPubkey\)/);
  assert.match(page, /onConfirm=\{\(\) => void confirmAction\(\)\}/);
  // The removal says that the registration key works again, before anything is signed.
  assert.match(page, /the key the wallet was registered with works again/);
  assert.match(page, /'delete_wallet_policy'/);
});

test('a list of wallets that could not be read is said, not shown as empty', () => {
  for (const [path, empty] of [
    ['../app/wallet/manage/page.tsx', 'wallets.length === 0 && !apiKeyWallet ? ('],
    ['../app/wallet/approvals/page.tsx', '!hasPolicies ? ('],
    ['../contexts/InboxContext.tsx', null],
  ]) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    const read = source.slice(source.indexOf("'get_wallet_policies_by_owner'"), source.indexOf("'get_wallet_policies_by_owner'") + 400);
    assert.ok(!/\.catch\(\(\) => \[\]\)/.test(read), `${path} reads a failed list as no wallets`);
    assert.match(read, /if \(!Array\.isArray\((result|listed)\)\) throw new Error\(/, `${path} takes an answer that is not a list`);
    if (empty) {
      const unreadAt = source.indexOf(') : walletsUnread ? (');
      assert.ok(unreadAt > 0 && unreadAt < source.indexOf(empty), `${path} shows the empty list before the read error`);
    }
  }
});

test('a saved key is shown by its first 4 characters and its length, never the rest', () => {
  const key = `wk_${'7f'.repeat(32)}`;
  assert.equal(maskedWalletKey(key), 'wk_7… (67 characters)');
  assert.ok(!maskedWalletKey(key).includes(key.slice(4, 8)), 'the mask shows more than 4 characters');
});

test('removing one saved entry removes it and no other, the same key under another wallet included', () => {
  const memory = new Map();
  globalThis.window = {};
  globalThis.localStorage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
  try {
    const [a, b, c] = ['ab', 'cd', 'ef'].map((x) => `ed25519:${x.repeat(32)}`);
    saveWalletKey(a, 'wk_a');
    saveWalletKey(b, 'wk_a');
    saveWalletKey(c, 'wk_c');
    removeWalletKey(a);
    assert.deepEqual(Object.keys(getAllWalletKeys()).sort(), [b, c].sort());
    assert.equal(getWalletKey(b), 'wk_a');
  } finally {
    delete globalThis.window;
    delete globalThis.localStorage;
  }
});

test('every entry this browser saved is listed, masked, with its own removal that asks nothing', () => {
  const section = page.slice(page.indexOf('function SavedInThisBrowser('), page.indexOf('/** A small button that is an icon'));
  // every entry as saved: not filtered by the wallets the chain lists or the API answers
  assert.match(section, /const entries = Object\.entries\(savedKeys\);/);
  assert.ok(!/wallets|unprotected|apiKeyWallet|fetch\(|viewMethod/.test(section), 'the list depends on the API or the chain');
  // the key is shown only through the mask
  assert.equal([...section.matchAll(/\{apiKey\}/g)].length, 0, 'a saved key is rendered whole');
  assert.equal([...section.matchAll(/maskedWalletKey\(/g)].length, 2);
  assert.ok(!/clipboard|revealedKeys/.test(section), 'the list reveals or copies a key');
  // the removal runs from the dialog's button, and removes that entry alone
  assert.match(section, /onClick=\{\(\) => onAsk\(walletPubkey\)\}/);
  assert.match(section, /onConfirm=\{\(\) => onForget\(forgetting\)\}/);
  const forget = page.slice(page.indexOf('const forgetSaved = '), page.indexOf('const savedInThisBrowser = '));
  assert.match(forget, /removeWalletKey\(walletPubkey\);/);
  assert.ok(!/fetch\(|await |viewMethod|signAndSendTransaction/.test(forget), 'removing an entry asks the network');
  // shown whether or not an account is connected
  const notConnected = page.slice(page.indexOf('if (!isConnected) {'), page.indexOf('\n  return (\n', page.indexOf('if (!isConnected) {')));
  assert.ok(notConnected.includes('{savedInThisBrowser}'), 'the list needs a connected account');
  assert.equal([...page.matchAll(/\{savedInThisBrowser\}/g)].length, 2);
});
