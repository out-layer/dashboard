import { ChaCha20Poly1305 } from '@stablelib/chacha20poly1305';
import { randomBytes } from '@stablelib/random';
import { generateKeyPair, sharedKey } from '@stablelib/x25519';
import { HKDF } from '@stablelib/hkdf';
import { SHA256 } from '@stablelib/sha256';
import { PrivateKey, decrypt as eciesjsDecrypt } from 'eciesjs';

/**
 * Two directions, two constructions, kept apart on purpose.
 *
 * Browser → enclave (`eciesEncrypt`): the keystore's own ECIES, X25519 + HKDF +
 * ChaCha20-Poly1305, which the keystore implements and opens.
 *
 * Enclave → browser (`generateReplyKeypair`, `openReply`): the pair near.email
 * runs on — the `ecies` crate in the guest, `eciesjs` here — secp256k1 ECDH +
 * HKDF-SHA256 + AES-256-GCM, in a format the two libraries keep compatible with
 * each other. A connector seals an answer to a key made here, for a run whose
 * output lands on chain where anyone could read it.
 */

const HKDF_INFO = new TextEncoder().encode('outlayer-keystore-v1');
const ECIES_VERSION = 0x01;

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().replace(/^0x/, '');
  if (clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) {
    throw new Error(`Not hex: ${clean.length} characters`);
  }
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < clean.length; i += 2) {
    bytes[i / 2] = parseInt(clean.substring(i, i + 2), 16);
  }
  return bytes;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * ECIES encrypt for the keystore: X25519 ECDH + HKDF-SHA256 + ChaCha20-Poly1305
 *
 * Format: [0x01 | ephemeral_x25519_pubkey(32) | nonce(12) | ciphertext | tag(16)]
 */
export function eciesEncrypt(pubkeyHex: string, plaintext: Uint8Array): Uint8Array {
  const recipientPub = hexToBytes(pubkeyHex);
  if (recipientPub.length !== 32) {
    throw new Error(`Invalid public key length: ${recipientPub.length}, expected 32`);
  }
  const ephemeral = generateKeyPair();
  const shared = sharedKey(ephemeral.secretKey, recipientPub);
  const derived = new HKDF(SHA256, shared, undefined, HKDF_INFO).expand(32);
  const cipher = new ChaCha20Poly1305(derived);
  const nonce = randomBytes(12);
  const ciphertextWithTag = cipher.seal(nonce, plaintext);
  const result = new Uint8Array(1 + 32 + 12 + ciphertextWithTag.length);
  result[0] = ECIES_VERSION;
  result.set(ephemeral.publicKey, 1);
  result.set(nonce, 33);
  result.set(ciphertextWithTag, 45);
  return result;
}

/**
 * A key for one answer. The secret half lives in the calling page's memory (or
 * its tab's session, for the length of a wallet round trip) and nowhere else;
 * the public half — 33 bytes compressed, the form `eciesjs` gives — goes into
 * the request as `reply_pubkey`.
 */
export function generateReplyKeypair(): { publicKeyHex: string; secretKey: Uint8Array } {
  const key = new PrivateKey();
  return { publicKeyHex: key.publicKey.toHex(), secretKey: key.secret };
}

/**
 * Open an answer a connector sealed to a reply key. Throws on a blob sealed to
 * another key, a truncated one, or a changed byte — the tag check catches every
 * one of those the same way, and there is nothing useful to say beyond "this
 * did not open".
 */
export function openReply(secretKey: Uint8Array, blob: Uint8Array): Uint8Array {
  try {
    return new Uint8Array(eciesjsDecrypt(secretKey, blob));
  } catch {
    throw new Error('The sealed answer did not open with the key this page holds.');
  }
}

/**
 * A connector's `status`, run on chain with a `reply_pubkey`, as the owner's
 * page opens it with the secret half of that key.
 *
 * On chain the result is public for ever, so the connector seals what names
 * the owner's payees, budgets and accounts to the page's key: the policy in
 * `policy_sealed`, and — where the connector has one — the budget block in
 * `budget_sealed`, with only `budget: {"sealed": true}` in the open part. Both
 * are `openReply` blobs over the JSON text of an object, base64 in the output.
 *
 * Returns the opened policy, and the output with `budget` replaced by the
 * opened budget and `budget_sealed` dropped, so a status view reads the budget
 * from `budget` whichever way the run travelled.
 */
export function openStatusAnswer(
  output: Record<string, unknown>,
  secretKey: Uint8Array,
): { policy: Record<string, unknown>; output: Record<string, unknown> } {
  const sealedPolicy = output.policy_sealed;
  if (typeof sealedPolicy !== 'string') throw new Error('The connector answered without a sealed policy.');
  const policy = openSealedObject(secretKey, sealedPolicy, 'policy');
  const sealedBudget = output.budget_sealed;
  if (sealedBudget === undefined) return { policy, output };
  if (typeof sealedBudget !== 'string') throw new Error('The connector answered with a sealed budget that is not base64 text.');
  const opened: Record<string, unknown> = { ...output, budget: openSealedObject(secretKey, sealedBudget, 'budget') };
  delete opened.budget_sealed;
  return { policy, output: opened };
}

function openSealedObject(secretKey: Uint8Array, sealedBase64: string, what: string): Record<string, unknown> {
  const opened: unknown = JSON.parse(new TextDecoder().decode(openReply(secretKey, Buffer.from(sealedBase64, 'base64'))));
  if (!opened || typeof opened !== 'object' || Array.isArray(opened)) {
    throw new Error(`The sealed ${what} opened to something that is not an object.`);
  }
  return opened as Record<string, unknown>;
}
