// The browser-side check an approver's signature waits on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkOpAgainstHash, voteText } from '../lib/approval-hash.ts';
import { readFileSync } from 'node:fs';

// The same pair is pinned in shared-tee-helpers
// (`the_hash_an_approver_signs_is_pinned_to_a_vector_the_dashboard_shares`):
// the keystore's canonical form and hash, byte for byte.
const CANONICAL =
  '{"amount":"5","kind":"limit_order","min_amount_out":"1","to":"me","to_type":"intents","token":"nep141:wrap.near","token_out":"nep141:usdc.near"}';
const HASH = '78e16d304ba33901ea4a41eef1abd675e8a9d33ae0edb489e90158ffa9ad5491';

test('the operation shown is the operation signed', async () => {
  const r = await checkOpAgainstHash(CANONICAL, HASH);
  assert.equal(r.status, 'match');
  assert.equal(r.op.to, 'me');
  assert.equal(r.op.amount, '5');
  // Hex case is not a difference.
  assert.equal((await checkOpAgainstHash(CANONICAL, HASH.toUpperCase())).status, 'match');
});

test('a hash that belongs to another operation is caught before anyone signs', async () => {
  // The substitution this exists for: same hash, a different payee on screen.
  const shown = CANONICAL.replace('"to":"me"', '"to":"attacker.near"');
  assert.equal((await checkOpAgainstHash(shown, HASH)).status, 'mismatch');
  // One byte is enough — whitespace included: the hash is of the exact string.
  assert.equal((await checkOpAgainstHash(CANONICAL + ' ', HASH)).status, 'mismatch');
  assert.equal((await checkOpAgainstHash('', HASH)).status, 'mismatch');
});

test('a row with no canonical op is reported as unchecked, never as verified', async () => {
  assert.equal((await checkOpAgainstHash(null, HASH)).status, 'absent');
  assert.equal((await checkOpAgainstHash(undefined, HASH)).status, 'absent');
});

/** The end as the API shows it: `expires_at`, with the sub-second part the database keeps. */
const shownAt = (secs) => new Date(secs * 1000 + 250).toISOString();
/** An approval ending at `secs`, both ways the API names it. */
const ending = (secs) => ({ valid_until: secs, expires_at: shownAt(secs) });

// The same string is pinned in shared-tee-helpers (`the_vote_message_is_one_string_for_every_proof`).
test('the vote text is the one the keystore rebuilds, bound to the approval end', () => {
  const approval = {
    id: '11111111-2222-4333-8444-555555555555',
    wallet_pubkey: 'ed25519:abababababababababababababababababababababababababababababababab',
    request_hash: 'cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd',
    ...ending(1800086400),
  };
  const now = 1800000000;
  assert.equal(voteText('approve', approval, now), 'approve:11111111-2222-4333-8444-555555555555:ed25519:abababababababababababababababababababababababababababababababab:cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd:1800086400');
  assert.equal(voteText('reject', { ...approval, id: '11111111-2222-4333-8444-555555555555', wallet_pubkey: 'ed25519:abababababababababababababababababababababababababababababababab', request_hash: 'cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd', ...ending(now + 7) }, now), `reject:11111111-2222-4333-8444-555555555555:ed25519:abababababababababababababababababababababababababababababababab:cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd:${now + 7}`);
});

test('a vote is signed only for the end the page shows', () => {
  const now = 1800000000;
  const approval = { id: '11111111-2222-4333-8444-555555555555', wallet_pubkey: 'ed25519:abababababababababababababababababababababababababababababababab', request_hash: 'cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd', valid_until: now + 3600 };
  // an API that shows a near end and asks for a vote that lasts the day
  for (const expires_at of [shownAt(now + 600), shownAt(now + 3601), undefined, 'soon', 1800003600]) {
    assert.throws(() => voteText('approve', { ...approval, expires_at }, now), /other than the one the vote names/, String(expires_at));
  }
  assert.doesNotThrow(() => voteText('approve', { ...approval, expires_at: new Date((now + 3600) * 1000).toISOString() }, now));
});

test('a vote is not built without the wallet key or a whole end time', () => {
  const now = 1800000000;
  const approval = { id: '11111111-2222-4333-8444-555555555555', wallet_pubkey: 'ed25519:abababababababababababababababababababababababababababababababab', request_hash: 'cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd', ...ending(now + 3600) };
  for (const valid_until of [undefined, null, '1800086400', 1800086400.5, 0, -1, Number.MAX_SAFE_INTEGER + 2]) {
    assert.throws(() => voteText('approve', { ...approval, valid_until }, now), /no end time/, String(valid_until));
  }
  assert.throws(() => voteText('approve', { ...approval, wallet_pubkey: '' }, now), /no wallet key/);
  for (const odd of [{ id: 'a:b' }, { id: 'AAAAAAAA-2222-4333-8444-555555555555' }, { wallet_pubkey: 'ed25519:w' }, { wallet_pubkey: 'ed25519:abababababababababababababababababababababababababababababababab:x' }, { request_hash: 'h' }, { request_hash: 'cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd0' }]) {
    assert.throws(() => voteText('approve', { ...approval, ...odd }, now), /not in its form/, JSON.stringify(odd));
  }
});

test('a vote is signed only for an end an approval can have: after now, within its day', () => {
  const now = 1800000000;
  const approval = { id: '11111111-2222-4333-8444-555555555555', wallet_pubkey: 'ed25519:abababababababababababababababababababababababababababababababab', request_hash: 'cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd' };
  assert.doesNotThrow(() => voteText('approve', { ...approval, ...ending(now + 1) }, now));
  assert.doesNotThrow(() => voteText('approve', { ...approval, ...ending(now + 86400 + 300) }, now));
  assert.throws(() => voteText('approve', { ...approval, valid_until: now }, now), /has ended/);
  assert.throws(() => voteText('approve', { ...approval, valid_until: now - 60 }, now), /has ended/);
  // an API that asks for a vote good for a month asks for one it could hold back and use later
  assert.throws(() => voteText('approve', { ...approval, valid_until: now + 30 * 86400 }, now), /further ahead than an approval lives/);
  assert.throws(() => voteText('approve', { ...approval, valid_until: now + 86400 + 301 }, now), /further ahead/);
});

test('both approval pages sign the text voteText builds, and no other', () => {
  for (const path of ['../app/wallet/approvals/page.tsx', '../app/wallet/approvals/[id]/page.tsx']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.ok(source.includes('const message = voteText(vote,'), `${path} builds the vote text itself`);
    assert.ok(!/`\$\{vote\}:/.test(source), `${path} spells the vote text by hand`);
  }
});
