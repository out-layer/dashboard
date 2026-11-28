// A view call's answer, read off the RPC's JSON body.
//
// What is pinned here: an RPC error, a contract execution error and an answer
// with no result bytes are thrown, never read as "nothing there"; a view that
// returns `None` answers the bytes of `null` and reads as `null`.
//
// Run: npm test

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { viewQueryValue } from '../lib/near-rpc.ts';

const bytes = (text) => Array.from(new TextEncoder().encode(text));
const answer = (result) => ({ jsonrpc: '2.0', id: 'dontcare', result: { result, logs: [], block_height: 1, block_hash: 'h' } });

test("a view's value is the JSON its result bytes spell", () => {
  assert.equal(viewQueryValue(answer(bytes('true')), 'is_keystore_approved'), true);
  assert.equal(viewQueryValue(answer(bytes('"7"')), 'estimate_wallet_policy_cost'), '7');
  assert.deepEqual(viewQueryValue(answer(bytes('{"owner":"alice.testnet","locked":false}')), 'get_wallet_policy'), {
    owner: 'alice.testnet',
    locked: false,
  });
  assert.deepEqual(viewQueryValue(answer(bytes('[]')), 'list_user_projects'), []);
});

test('a view that returns None reads as null', () => {
  assert.equal(viewQueryValue(answer(bytes('null')), 'get_wallet_policy'), null);
});

test('a view that failed or answered no value is thrown, not read as null', () => {
  const failures = [
    ['an RPC error', { jsonrpc: '2.0', id: 'dontcare', error: { name: 'HANDLER_ERROR', code: -32000, message: 'Server error', data: 'UNKNOWN_ACCOUNT' } }, /Server error/],
    ['an RPC error with no message', { error: { code: -32000 } }, /View method call failed/],
    [
      'a contract execution error, legacy form',
      { jsonrpc: '2.0', id: 'dontcare', result: { error: 'wasm execution failed with error: MethodNotFound', logs: [], block_height: 1, block_hash: 'h' } },
      /The view get_wallet_policy failed: wasm execution failed with error: MethodNotFound/,
    ],
    ['a contract execution error beside empty bytes', { result: { error: 'Smart contract panicked', result: [] } }, /failed: Smart contract panicked/],
    ['no result', { jsonrpc: '2.0', id: 'dontcare' }, /answered no value/],
    ['no result bytes', { result: { logs: [] } }, /answered no value/],
    ['empty result bytes', answer([]), /answered no value/],
    ['result bytes as a string', answer('bnVsbA=='), /answered no value/],
    ['result bytes as an object', answer({ 0: 110 }), /answered no value/],
    ['a number that is not a byte', answer([110, 256]), /answered no value/],
    ['a fraction', answer([110.5]), /answered no value/],
    ['a negative number', answer([-1]), /answered no value/],
    ['bytes that are not JSON', answer(bytes('nul')), /not JSON/],
    ['bytes that are not UTF-8', answer([0x22, 0xff, 0x22]), /not JSON/],
    ['no body', null, /answered no value/],
  ];
  for (const [name, data, why] of failures) {
    assert.throws(() => viewQueryValue(data, 'get_wallet_policy'), why, name);
  }
});

test("the wallet context's viewMethod reads its answer through viewQueryValue", () => {
  const context = readFileSync(new URL('../contexts/NearWalletContext.tsx', import.meta.url), 'utf8');
  const view = context.slice(context.indexOf('const viewMethod = useCallback('), context.indexOf('}, [config.rpcUrl]);'));
  assert.ok(view.includes('return viewQueryValue(await response.json(), params.method);'), 'viewMethod reads the RPC body by itself');
  assert.ok(!/return null/.test(view), 'viewMethod answers null of its own');
});
