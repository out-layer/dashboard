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
import { METHOD_NOT_FOUND, isMethodNotFound, needsStorageRegistration, viewQueryValue } from '../lib/near-rpc.ts';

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

// What the NEAR RPC answers (nearcore, FastNEAR alike) for `storage_balance_of`
// on a contract that has no such method, as recorded.
const NO_SUCH_METHOD = {
  jsonrpc: '2.0',
  id: 'x',
  result: {
    block_hash: 'Fz2stWWv9QAjJ4Lq4ubExwPYgGQ2v2uioaLte2zonDJe',
    block_height: 226631191,
    error: 'wasm execution failed with error: MethodResolveError(MethodNotFound)',
    logs: [],
  },
};

/** A view of the token answering `storage_balance_of` with the RPC body `data`. */
const tokenView = (data) => async (params) => {
  assert.deepEqual([params.contractId, params.method, params.args], ['usdt.tether-token.near', 'storage_balance_of', { account_id: 'agent.near' }]);
  return viewQueryValue(data, params.method);
};

test('a token without NEP-145 needs no storage registration; any other failed read still stops the deposit', async () => {
  assert.equal(METHOD_NOT_FOUND, NO_SUCH_METHOD.result.error);
  assert.throws(() => viewQueryValue(NO_SUCH_METHOD, 'storage_balance_of'), (e) => isMethodNotFound(e));
  assert.equal(await needsStorageRegistration(tokenView(NO_SUCH_METHOD), 'usdt.tether-token.near', 'agent.near'), false);

  assert.equal(await needsStorageRegistration(tokenView(answer(bytes('null'))), 'usdt.tether-token.near', 'agent.near'), true);
  assert.equal(
    await needsStorageRegistration(tokenView(answer(bytes('{"total":"1250000000000000000000","available":"0"}'))), 'usdt.tether-token.near', 'agent.near'),
    false,
  );

  const others = [
    ['a panic in the method', { result: { error: 'wasm execution failed with error: FunctionCallError(HostError(GuestPanic { panic_msg: "MethodNotFound" }))', logs: [] } }],
    ['another wording of a missing method', { result: { error: 'wasm execution failed with error: FunctionCallError(MethodResolveError(MethodNotFound))', logs: [] } }],
    ['a missing method with more after it', { result: { error: `${METHOD_NOT_FOUND} `, logs: [] } }],
    ['a contract with no code', { result: { error: 'wasm execution failed with error: CompilationError(CodeDoesNotExist { account_id: "usdt.tether-token.near" })', logs: [] } }],
    ['an RPC error naming the method', { error: { code: -32000, message: 'MethodResolveError(MethodNotFound)' } }],
    ['no answer', { jsonrpc: '2.0', id: 'x' }],
  ];
  for (const [name, data] of others) {
    await assert.rejects(needsStorageRegistration(tokenView(data), 'usdt.tether-token.near', 'agent.near'), (e) => !isMethodNotFound(e), name);
  }
  await assert.rejects(
    needsStorageRegistration(async () => {
      throw new TypeError('fetch failed');
    }, 'usdt.tether-token.near', 'agent.near'),
    /fetch failed/,
  );
});

test('the fund page asks for storage through needsStorageRegistration', () => {
  const page = readFileSync(new URL('../app/wallet/fund/page.tsx', import.meta.url), 'utf8');
  assert.ok(page.includes('setNeedsStorage(await needsStorageRegistration(viewMethod, tokenParam, storageTarget));'));
  assert.ok(!page.includes("method: 'storage_balance_of'"), 'the fund page reads storage_balance_of by itself');
});
