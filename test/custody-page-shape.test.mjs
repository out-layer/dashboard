// The shape of the /wallet/custody page, read as text: the owner's wallet is asked for a
// signature or a transaction only from a click, and the library that builds the actions
// opens no wallet.
//
// These hold the source to a shape. They do not render it.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const read = (path) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8');
/** The source without its comments. */
const code = (path) => read(path).replace(/\/\*[\s\S]*?\*\/|(?<![:'"`\w\\/])\/\/.*$/gm, '');
const PAGE = code('app/wallet/custody/page.tsx');
const SCREENS = code('app/wallet/custody/screens.tsx');
const LIB = code('lib/wallet-contract.ts');

/** The steps that reach a wallet or send a transaction, each a function of the page, and the
 *  prop of the screen whose one button it is. */
const STEPS = ['deriveKey', 'createWallet', 'giveKey'];
const BUTTON_OF = { deriveKey: 'onSign', createWallet: 'onCreate', giveKey: 'onGive' };

/** The page's own work after the owner's click: no wallet, called from the steps that own it. */
const FOLLOWERS = { install: ['createWallet'], handOver: ['createWallet', 'giveKey'] };

/** The body of every `useEffect(() => { … }, [deps])` in the page. */
function effects(text) {
  const found = [];
  for (let at = text.indexOf('useEffect('); at !== -1; at = text.indexOf('useEffect(', at + 1)) {
    let depth = 0;
    let end = at + 'useEffect'.length;
    do {
      if (text[end] === '(') depth += 1;
      if (text[end] === ')') depth -= 1;
      end += 1;
    } while (depth > 0 && end < text.length);
    found.push(text.slice(at, end));
  }
  return found;
}

test('nothing is signed or sent from an effect', () => {
  const all = effects(PAGE);
  assert.ok(all.length >= 1, 'the page reads the setup in an effect');
  for (const effect of all) {
    for (const opens of ['signAndSendTransaction', 'signMessage', 'sendAsAccount', ...STEPS.map((s) => `${s}(`)]) {
      assert.ok(!effect.includes(opens), `an effect calls ${opens}`);
    }
  }
});

test('the library opens no wallet', () => {
  for (const opens of ['signAndSendTransaction', 'signMessage', 'useNearWallet']) {
    assert.ok(!LIB.includes(opens), `lib/wallet-contract.ts names ${opens}`);
  }
});

test("the wallet is asked for the agent's key, for the owner's word on a hand-over and for one transaction", () => {
  assert.equal(PAGE.match(/await signMessage\(/g)?.length, 2);
  assert.equal(PAGE.match(/await signMessage\(\{ message, recipient: AGENT_KEY_RECIPIENT, /g)?.length, 1);
  assert.equal(PAGE.match(/await signMessage\(\{ message, recipient: HANDOVER_RECIPIENT, nonce: toBase64\(handoverNonce\(token\)\) \}\)/g)?.length, 1);
  assert.equal(PAGE.match(/await signAndSendTransaction\(/g)?.length, 1);
  assert.equal(PAGE.match(/await sendAsAccount\(/g)?.length, 1, 'the installing transaction is sent in one place');
});

test('each step is the handler of one button and is called from nowhere else', () => {
  for (const step of STEPS) {
    // The page hands the step to its screen once, and the screen to one button alone.
    const prop = BUTTON_OF[step];
    assert.equal(PAGE.match(new RegExp(`${prop}=\\{${step}\\}`, 'g'))?.length, 1, `${step} is not handed to its screen once`);
    assert.equal(SCREENS.match(new RegExp(`onClick=\\{${prop}\\}`, 'g'))?.length, 1, `${prop} is not one button's handler`);
    assert.equal(SCREENS.match(new RegExp(`\\b${prop}\\(`, 'g')), null, `${prop} is called outside its button`);
    assert.ok(!/signMessage|signAndSendTransaction/.test(SCREENS), 'a screen reaches a wallet itself');
    // Its declaration and its button: no call from a promise chain, a timer or another step.
    assert.equal(PAGE.match(new RegExp(`\\b${step}\\(`, 'g')), null, `${step} is called outside its button`);
  }
});

test("the page's own work follows the owner's transaction inside one step, and opens no wallet", () => {
  const body = (name) => {
    const at = PAGE.indexOf(`const ${name} = `);
    assert.ok(at >= 0, `${name} is declared`);
    const next = PAGE.indexOf('\n  const ', at + 1);
    return PAGE.slice(at, next === -1 ? undefined : next);
  };
  for (const [follower, steps] of Object.entries(FOLLOWERS)) {
    for (const opens of ['signAndSendTransaction', 'signMessage']) {
      assert.ok(!body(follower).includes(opens), `${follower} opens a wallet`);
    }
    const count = (text) => text.match(new RegExp(`\\b${follower}\\(`, 'g'))?.length ?? 0;
    const inSteps = steps.map((step) => count(body(step)));
    assert.equal(count(PAGE), inSteps.reduce((a, b) => a + b, 0), `${follower} is called outside ${steps.join(' and ')}`);
    for (const [i, step] of steps.entries()) assert.ok(inSteps[i] >= 1, `${follower} is not called from ${step}`);
  }
  assert.ok(body('createWallet').indexOf('signAndSendTransaction') < body('createWallet').indexOf('install('), 'the wallet first');
});

test("step 2 and the owner's word open the wallet before they wait on anything", () => {
  for (const [step, opens] of [['createWallet', 'signAndSendTransaction'], ['giveKey', 'signMessage']]) {
    const at = PAGE.indexOf(`const ${step} = `);
    const body = PAGE.slice(at, PAGE.indexOf(opens, at)).replace(/await\s*$/, '');
    assert.ok(!/\bawait\b/.test(body), `an await precedes the wallet in ${step}: the click would lose its activation`);
  }
});

test("a wallet that has a wallet contract hands its key over only with the owner's word", () => {
  const create = PAGE.slice(PAGE.indexOf('const createWallet = '), PAGE.indexOf('const giveKey = '));
  assert.deepEqual(create.match(/handOver\([^)]*\)/g), ['handOver(account, null)', 'handOver(account, null)'], 'createWallet hands over without a word');
  assert.equal(create.match(/if \(hasContract\(\)\) return;|!hasContract\(\)\)/g)?.length, 2, 'each hand-over of createWallet is for a wallet with no contract');
  assert.ok(/\? handOnly && recordedAccount\s*\? 'give'/.test(PAGE), "a wallet with a contract ends step 2 on the owner's word");
  assert.ok(/\.\.\.\(word \? \{ owner_signature: word \} : \{\}\)/.test(PAGE), 'the word goes with the hand-over');
});


test("the agent's key is sealed to the link's key alone, and the enclave's key is the keystore's statement", () => {
  // the API carries the agent's one-time key; the page takes it only through the link's hash
  const reads = PAGE.match(/\S*\.recipient_public_key\S*/g) ?? [];
  assert.equal(reads.length, 2, "the API's recipient key is read on the first answer and before the seal");
  for (const read of reads) assert.ok(/^!?recipientKeyOfLink\(String\(/.test(read), `${read}: the API's key is used unchecked`);
  assert.equal(PAGE.match(/recipientKeyOfLink\([^)]*\), to\)/g)?.length, 2, "the key is held to the link's `to`");
  assert.equal(PAGE.match(/sealAgentKey\(/g)?.length, 1, 'the agent key is sealed in one place');
  assert.ok(/sealAgentKey\(recipient, /.test(PAGE), "the agent's key is sealed to the key the link names");
  const hand = PAGE.slice(PAGE.indexOf('const handOver = async'), PAGE.indexOf('const landed = async'));
  assert.ok(
    hand.indexOf('const recipient = recipientKeyOfLink(') >= 0 &&
      hand.indexOf('if (!recipient) throw new Error(NOT_THE_LINKS_KEY)') < hand.indexOf('sealAgentKey('),
    'a key the link does not name stops the hand-over before anything is sealed',
  );
  assert.ok(PAGE.includes('setupLink('), 'the page reads the link with setupLink');
  assert.ok(!/pairText\([^)]*tee_key_hash/.test(PAGE), "the pair is made from the API's hash unchecked");
  const pairAt = PAGE.indexOf('pairText(');
  const verifyAt = PAGE.indexOf('await verifyTeeKey(');
  assert.ok(verifyAt >= 0 && verifyAt < pairAt, "the enclave's key is verified before the pair is made");
  assert.ok(/pairText\(keyHash\(agentPublicKey\), teeKeyHash\)/.test(PAGE), 'the pair takes the hash of the derived key and the verified hash');
  assert.ok(/const teeKeyHash = await verifyTeeKey\(/.test(PAGE), "the enclave's hash is the verified statement's");
  assert.ok(PAGE.includes('getVaultNetworkConfig(network).keystoreDaoId'), "the DAO is the page's own, by network");
});

test("the page hands over the owner's signature it verified, never a key it derived", () => {
  assert.ok(/sealAgentKey\(recipient, ownerSignature\.signature, ownerSignature\.publicKey, /.test(PAGE), 'the signature and its key are sealed');
  assert.ok(/agent_public_key: toBase64\(agentKey\)/.test(PAGE), "the API is given the agent's public key, never its seed");
  assert.ok(/agentSeed\.fill\(0\)/.test(PAGE), 'the seed is wiped once the public key is made');
  assert.ok(!/setAgentSeed|useState<[^>]*Seed/.test(PAGE), 'the seed is kept in no state');
  const verifyAt = PAGE.indexOf('await verifyNep413(');
  const fullAccessAt = PAGE.indexOf('await isFullAccessKey(');
  const seedAt = PAGE.indexOf('agentKeySeed(signature, ');
  assert.ok(verifyAt >= 0 && fullAccessAt >= 0 && seedAt >= 0, 'the page verifies the signature, checks its key and derives the key');
  assert.ok(verifyAt < seedAt && fullAccessAt < seedAt, 'the signature is verified, and its key checked, before the key is derived');
  assert.ok(/verifyNep413\(signerKey, signature, message, AGENT_KEY_RECIPIENT, AGENT_KEY_NONCE\)/.test(PAGE), 'over the message the page built');
});

test("the owner and the wallet are the first answer's for the whole flow, and the enclave's key is shown once checked", () => {
  assert.ok(PAGE.includes('pinned.current ??='), 'the first answer pins the owner and the wallet');
  const open = PAGE.slice(PAGE.indexOf('const requireOpen = async'), PAGE.indexOf('const deriveKey ='));
  assert.ok(/read\.owner !== pinned\.current\.owner \|\| read\.wallet_id !== pinned\.current\.walletId/.test(open), 'a later answer naming others stops the flow');
  assert.ok(open.indexOf('throw new Error') < open.indexOf('setSetup(read)'), 'the other answer is never taken');
  assert.ok(!PAGE.includes('setup.tee_key_hash'), "the API's enclave key is shown before it is checked");
});

test('the account shown as ready is the one the page computed and read on chain, never one the API names', () => {
  const sets = PAGE.match(/setFinished\(([^)]*)\)/g);
  assert.deepEqual(sets, ['setFinished(account)', 'setFinished(account)'], 'the ready screen takes the page\'s own account');
  const hand = PAGE.slice(PAGE.indexOf('const handOver = async'), PAGE.indexOf('const landed = async'));
  const ruleAt = hand.indexOf('setupCanName(account, setup.owner, pair)');
  const chainAt = hand.indexOf('(await viewPair(rpcUrl, account)) !== pair');
  const openAt = hand.indexOf('await requireOpen(account)');
  assert.ok(ruleAt >= 0 && chainAt > ruleAt && openAt > chainAt, 'the account is held to the rule and to the chain before anything is read or sent');
  assert.ok(/body\.account_id !== account\) \{\s*throw new Error/.test(hand), 'an answer naming another account stops the flow');
  assert.ok(hand.indexOf('body.account_id !== account') < hand.lastIndexOf('setFinished(account)'), 'before anything is shown');
  assert.ok(/setupCanName\(recorded\.account_id, setup\.owner, derived\)/.test(PAGE), 'the account on record is held to the verified pair');
  assert.ok(/const fixed = replacing \? null : target;/.test(PAGE), "the API's account on record names no account of the flow");
});
