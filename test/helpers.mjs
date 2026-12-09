// What the policy tests share: the keystore's vector and a keystore that
// states with its key, the chain and the API as the page sees them, and the
// document `encrypt-policy` stores. Test-only.

import { readFileSync } from 'node:fs';
import { sha256 } from '@noble/hashes/sha2.js';
import { policyStatement } from '../lib/wallet-policy.ts';

// The keystore's own vector (`keystore-worker/src/fixtures/policy_statement_vector.json`), byte for byte.
export const vector = JSON.parse(readFileSync(new URL('./fixtures/policy-statement.json', import.meta.url), 'utf8'));

export const COORDINATOR = 'https://api.test';

export const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
export const bytesOfHex = (text) => Uint8Array.from(text.match(/../g), (pair) => Number.parseInt(pair, 16));
export const base64 = (bytes) => btoa(String.fromCharCode(...bytes));
export const unbase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** The keystore's vote hash of a policy: SHA-256 of its JSON with every object's keys sorted, compact. */
export const canonical = (value) =>
  Array.isArray(value)
    ? value.map(canonical)
    : value && typeof value === 'object'
      ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]))
      : value;
export const voteHash = (policyJson) => hex(sha256(new TextEncoder().encode(JSON.stringify(canonical(JSON.parse(policyJson))))));

/** The keystore of the vector (a test-only key): its statement for a ciphertext and a plaintext, answering for `policyOf`. */
export async function keystoreStates(encryptedBase64, policyJson, { wallet = vector.wallet, dao = vector.dao, policyOf = 'agent' } = {}) {
  const pkcs8 = bytesOfHex(`302e020100300506032b657004220420${vector.secret_seed}`);
  const key = await globalThis.crypto.subtle.importKey('pkcs8', pkcs8, 'Ed25519', false, ['sign']);
  const vote = voteHash(policyJson);
  const text = policyStatement(dao, wallet, hex(sha256(unbase64(encryptedBase64))), hex(sha256(new TextEncoder().encode(policyJson))), vote);
  const signature = await globalThis.crypto.subtle.sign('Ed25519', key, new TextEncoder().encode(text));
  return { policy_json: policyJson, keystore_public_key: vector.public_key, policy_statement_signature: hex(new Uint8Array(signature)), policy_hash: vote, policy_of: policyOf };
}

/**
 * The page's own view calls: the DAO answers `approved`, the contract answers
 * `policy` and prices a policy by its key with `cost`; what was asked is recorded.
 */
export function chain({ approved = true, policy = null, cost = () => '7' } = {}) {
  const asked = [];
  const viewMethod = async (params) => {
    asked.push(params);
    if (params.method === 'is_keystore_approved') return approved;
    if (params.method === 'get_wallet_policy') return policy;
    if (params.method === 'estimate_wallet_policy_cost') return cost(params.args.wallet_pubkey);
    throw new Error(`the chain is not asked for ${params.method}`);
  };
  return { asked, viewMethod };
}

/** The API as `fetch`: `answers` by route, a function answering the request's body; the requests made are recorded. */
export function api(answers) {
  const asked = [];
  const fetch = async (url, init) => {
    const route = String(url).slice(COORDINATOR.length);
    asked.push({ route, body: init?.body ? JSON.parse(init.body) : null });
    const answer = answers[route];
    if (answer == null) throw new Error(`the API is not asked for ${route}`);
    return new Response(JSON.stringify(typeof answer === 'function' ? await answer(JSON.parse(init.body)) : answer));
  };
  return { asked, fetch };
}

export async function withFetch(fetch, run) {
  const before = globalThis.fetch;
  globalThis.fetch = fetch;
  try {
    return await run();
  } finally {
    globalThis.fetch = before;
  }
}

/** `encrypt-policy`'s document for `policy`, as the coordinator serialises it. */
export const documentOf = (policy, over = {}) =>
  JSON.stringify({
    version: 1,
    frozen: false,
    rules: policy.rules ?? null,
    approval: policy.approval ?? null,
    capabilities: policy.capabilities ?? null,
    webhook_url: policy.webhook_url ?? null,
    authorized_key_hashes: policy.authorized_key_hashes ?? null,
    refund_addresses: policy.refund_addresses ?? null,
    ...over,
  });

/** The text of `source` from `from` up to the first `to` after it. */
export const body = (source, from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));
