import assert from 'node:assert/strict';
import test from 'node:test';
import { teeKeyCheck, teeKeyWarnings } from '../lib/vault-tee-key.ts';

const KEY = 'ed25519:FbGkzT6Q4pQcNmvGihsn8xeRJKKsG44Ssj9mCvFC4359';
const OTHER = 'ed25519:9ZrDj9Nwcay9FeQmarrWmJQSZNVCU5eDdQqvYAAcxEo5';

test('a vault under the keystore\'s key has no warning', () => {
  assert.deepEqual(teeKeyWarnings(false, [KEY], KEY, KEY), []);
});

test('another key on the account is named', () => {
  const w = teeKeyWarnings(false, [OTHER], KEY, KEY);
  assert.equal(w.length, 1);
  assert.match(w[0], /not the keystore's key/);
  assert.ok(w[0].includes(OTHER));
});

test('a second request_master key is named', () => {
  const w = teeKeyWarnings(false, [KEY, OTHER], KEY, KEY);
  assert.ok(w.some((x) => x.includes('holds 2 request_master keys')));
  assert.ok(w.some((x) => x.includes(OTHER)));
});

test('an initial_tee_key that is absent or another key is named', () => {
  for (const initial of [null, OTHER]) {
    const w = teeKeyWarnings(false, [KEY], initial, KEY);
    assert.equal(w.length, 1);
    assert.match(w[0], /^initial_tee_key is/);
  }
});

test('a vault with no request_master key is named', () => {
  assert.ok(teeKeyWarnings(false, [], KEY, KEY).some((x) => x.includes('holds 0 request_master keys')));
});

test('an unlocked vault is held to no TEE key', () => {
  assert.deepEqual(teeKeyWarnings(true, [], null, KEY), []);
});

test('a key that could not be read is not a key that matched', () => {
  const c = teeKeyCheck({ error: 'HTTP 503' }, false, [KEY], KEY);
  assert.equal(c.ok, false);
  assert.match(c.warnings[0], /was not compared/);
});

test('the verdict follows the comparison', () => {
  assert.deepEqual(teeKeyCheck({ key: KEY }, false, [KEY], KEY), { ok: true, warnings: [] });
  assert.equal(teeKeyCheck({ key: KEY }, false, [KEY, OTHER], KEY).ok, false);
  assert.equal(teeKeyCheck({ key: '' }, false, [KEY], KEY).ok, false);
});
