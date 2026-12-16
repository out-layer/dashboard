'use client';

import Link from 'next/link';
import { SyntaxHighlighter, vscDarkPlus } from '@/components/ui/syntax';
import { AnchorHeading, useHashNavigation } from '../sections/utils';

const REFERENCE_DOC = 'https://github.com/out-layer/outlayer/blob/main/docs/ON_CHAIN_CUSTODY.md';
const WALLET_CONTRACT = 'https://github.com/near/intents/tree/main/contracts/wallet';
const WALLET_CONTRACT_VARIANT =
  'https://github.com/out-layer/intents/tree/d2e004de9c5bfbb9f5e2a01bdd17127a3620c405/contracts/wallet/signatures/two-key-ml-dsa-65';

const codeStyle = { borderRadius: '0.5rem', fontSize: '0.875rem' };

function C({ children }: { children: React.ReactNode }) {
  return <code className="bg-card-muted px-1 rounded">{children}</code>;
}

function Table({ head, rows }: { head: React.ReactNode[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto border border-border rounded-lg mb-4">
      <table className="w-full text-sm">
        <thead className="bg-card-muted">
          <tr>
            {head.map((cell, i) => (
              <th key={i} className="text-left px-3 py-2 font-semibold">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="text-foreground">
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-border">
              {row.map((cell, j) => (
                <td key={j} className={`px-3 py-2 align-top${j === 0 ? ' font-medium' : ''}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const MODES: React.ReactNode[][] = [
  [
    'Where the balance lies',
    'the wallet’s own addresses: NEAR, NEAR Intents, EVM, Solana, a confidential balance, venue accounts',
    'the wallet contract: a NEAR account, with its NEAR and its balance inside NEAR Intents',
  ],
  ['Who signs a move', 'the enclave, within the wallet’s policy (agent)', 'the agent’s key and the enclave’s key, both ML-DSA-65; the wallet contract verifies both, and the enclave signs within the wallet contract’s own policy (wallet_contract)'],
  ['What the agent holds', 'an API key; no private key', 'its own ML-DSA-65 key (a 32-byte seed), and the API key of its working account'],
  [
    'Cost of a move',
    'the operation’s own cost; nothing is added per operation',
    'one NEAR transaction to the wallet contract per move, with its gas, paid by the working account',
  ],
  [
    'Operations',
    'every wallet operation: transfers, calls, swaps, withdrawals, limit orders, confidential intents, signing on NEAR, EVM and Solana, connectors',
    'NEAR transfer, contract call, transfer inside NEAR Intents, swap and withdrawal to another chain through 1Click, withdrawal to NEAR',
  ],
  [
    'What the owner does at setup',
    'nothing is required; a policy and the registration for the owner’s exit are the owner’s choice',
    'registers for the owner’s exit and installs the wallet contract on an account; stores the wallet contract’s policy and the working account’s when the agent gets money',
  ],
  [
    'Leaving',
    'the owner’s exit yields the wallet’s keys',
    'the owner’s exit yields the enclave’s key of the wallet contract; the owner derives the agent’s key with their own signature and signs for both sides',
  ],
];

const HOLDERS: React.ReactNode[][] = [
  ['Agent', 'its ML-DSA-65 key: it signs the agent’s requests to the API and the agent’s half of every move', 'move nothing'],
  ['Enclave (Intel TDX)', 'nothing at rest; it derives its key for a wallet contract when it signs', 'move nothing out of the wallet contract'],
  ['Owner account', 'the right to store the two policies, freeze and start an exit; approve while a policy is not locked', 'move nothing out of the wallet contract before an exit completes'],
  ['Wallet contract', 'the agent’s main balance; the hashes of the two public keys in its state', 'nothing: it executes a request that carries both signatures'],
  [
    'The account’s own NEAR access keys',
    'none on a 0s account or a sub-account the setup made; the owner’s own keys when the agent’s account is the owner account',
    'everything on the account, past both signatures and past the policy',
  ],
  [
    'The agent’s OutLayer wallet (working account)',
    'a key in the enclave, as every OutLayer wallet',
    'relay a transaction and pay its gas; hold what the agent took out to work with',
  ],
];

const KINDS: React.ReactNode[][] = [
  [<C key="k">transfer</C>, <><C>to</C>, <C>amount</C></>, 'Sends NEAR from the wallet contract'],
  [
    <C key="k">call</C>,
    <><C>to</C>, <C>method</C>, <C>args_base64</C>, <C>gas</C>, <C>deposit</C></>,
    'A function call from the wallet contract, with at most 250 Tgas',
  ],
  [<C key="k">intents_transfer</C>, <><C>to</C>, <C>amount</C>, <C>token</C></>, 'A token to another account inside NEAR Intents'],
  [<C key="k">withdraw</C>, <><C>to</C>, <C>amount</C>, <C>token</C></>, 'A NEP-141 token out of NEAR Intents to a NEAR account'],
  [
    <C key="k">swap</C>,
    <><C>token_in</C>, <C>amount_in</C>, <C>token_out</C>, <C>min_out</C></>,
    'A swap through 1Click; the output arrives in the wallet contract’s balance inside NEAR Intents',
  ],
  [
    <C key="k">cross_chain_withdraw</C>,
    <><C>to</C>, <C>amount</C>, <C>token</C>, <C>chain</C></>,
    'A withdrawal to another chain through 1Click; a refund arrives in the wallet contract’s balance inside NEAR Intents',
  ],
];

const STATUSES: React.ReactNode[][] = [
  [
    <C key="s">pending_approval</C>,
    <>The wallet contract&rsquo;s policy asks for its approvers; <C>approval_id</C> names the vote</>,
    'Wait, then call run again with the same id and the same operation',
  ],
  [
    <C key="s">awaiting_signature</C>,
    <>Prepared and counted; the request and the enclave’s half are present</>,
    <><C>run</C> checks the request, signs and relays; with <C>ask</C>, call <C>relay</C></>,
  ],
  [<C key="s">relayed</C>, 'The transaction was sent and its outcome is not recorded', <>Read it with <C>get(id)</C>; the read settles it</>],
  [
    <C key="s">success</C>,
    <>The request executed on chain. For a swap or a withdrawal to another chain the input reached 1Click; <C>route_status</C> on a read follows the route</>,
    '—',
  ],
  [<C key="s">failed</C>, <>The chain refused; <C>result</C> carries its failure</>, 'Read the failure; the same thing again is another operation under another id'],
  [
    <C key="s">closed</C>,
    <>Ended with nothing sent, for <C>reason</C>: the vote was rejected or expired, an approval was not used within its 24 hours, a prepared request was not relayed within its ten minutes, its transaction was not on chain fifteen minutes after the request was made, the node refused it three times, or it was refused when it was prepared after its approval</>,
    'Read the reason; the same thing again is another operation under another id',
  ],
];

const WHERE: React.ReactNode[][] = [
  [
    'What',
    'the main balance: NEAR on the account and tokens inside NEAR Intents',
    'a confidential balance; a venue’s trading account (Hyperliquid, Polymarket); a balance kept for limit orders; NEAR for gas',
  ],
  ['Signed by', 'the agent and the enclave, within the wallet contract’s policy', 'the enclave, within the working account’s policy'],
  ['Asked for with', 'a request signed by the agent’s key', 'the wallet’s API key'],
];

const COMPROMISE: React.ReactNode[][] = [
  [
    'The enclave (memory read)',
    'The enclave’s key. No signature of the agent, so no move out of a wallet contract; and no move signed by the agent that the policy did not pass, since the agent signs last. What lies on the working account is under the enclave’s key',
  ],
  [
    'OutLayer’s governance: a hostile build, a hostile upgrade of OutLayer’s own contracts',
    'The enclave’s key, and still no move out of a wallet contract without the agent’s signature. No contract OutLayer can change is on the path of the funds in a wallet contract',
  ],
  [
    'The API in front of the enclave',
    'No move of its own and no request in the agent’s name: the enclave verifies the agent’s signature and reads the wallet contract itself. It carries the hash of the enclave’s key of a setup, which the page and the SDK use only with the keystore’s signed statement of it, by a keystore the DAO approves; it carries the agent’s one-time key the owner’s signature is sealed to, which the page uses only when its hash is the one in the setup link, and the agent makes its key from that signature only after checking it. It supplies the 1Click deposit address, which the agent signs for only when 1Click’s own quote of it is the operation, the request’s nonce and the counters of what was spent',
  ],
  [
    'The agent’s machine',
    'The agent’s key. Every operation still passes the enclave’s policy; the owner freezes both policies (the wallet contract’s freeze is the one that stops moves made with the agent’s key, the working account’s stops the working account), sets up another agent on another account and moves the assets there. Under a lock the owner cannot lift a freeze alone: each policy’s approvers lift its own freeze with a policy write that carries unfreeze and that policy’s policy_of, and the assets move after that',
  ],
  ['A prompt injection into the agent', 'An operation request, which the enclave judges by the wallet contract’s policy'],
  [
    'A setup link',
    'For a wallet with no wallet contract yet, the right to name one once, within 24 hours, and only as the 0s address of a fresh wallet contract on an approved build, the owner account or a sub-account of it, which nobody but the owner can make; the account is taken only when its pair holds this wallet’s enclave key. A holder who finishes first with a 0s contract of their own agent key acts as the agent, within the wallet contract’s policy, until the owner finishes a new setup. The link ends when the setup is finished. A wallet that has a wallet contract is not moved by a link alone: its setup needs the owner’s signature of the hand-over. The owner’s signature is sealed with X-Wing (ML-KEM-768 and X25519) and opens with the agent’s one-time key alone',
  ],
  [
    'The owner account’s key',
    'The agent’s key, by the setup’s signature. Under a lock of both policies: what the wallet contract’s policy allows as it stands; with the working account’s policy unlocked, also the working account’s balance and what the wallet contract’s policy lets move there per period. A policy change, lifting the owner’s freeze and an exit need the approvers, and the owner’s account is not one of them. An approver account that holds the owner’s key votes with the thief. The owner freezes both policies at once; the thief can freeze again, which leaves the funds safe but stuck. If the thief removes the owner’s keys first, there is no brake. Without a lock the owner’s key is the whole authority',
  ],
  [
    'An access key of the wallet contract’s account, where the owner kept one',
    'Everything on that account, at once: the key is above the contract, and neither the policy nor its lock applies',
  ],
  [
    'NEAR MPC',
    'The enclave’s key, through the master; not the agent’s, which comes from the owner’s own signature. No move out of a wallet contract',
  ],
  [
    'A quantum computer',
    'The enclave’s key, through the master, whose root is NEAR MPC’s BLS12-381 key derivation; and the Ed25519 key of the owner account. Not the agent’s key or its signatures: ML-DSA-65. No move out of a wallet contract on an account with no access key, while the owner’s agent-key signature has not leaked. With the agent’s key as well, the wallet contract’s policy is no barrier',
  ],
];

export default function OnChainCustodyPage() {
  useHashNavigation();

  return (
    <div className="max-w-5xl">
      <h1 className="text-4xl font-bold mb-3">On-chain Custody</h1>
      <p className="text-muted-foreground mb-4">
        An agent with on-chain custody keeps its main balance in a <strong>wallet contract</strong>: a NEAR account that runs the{' '}
        <a href={WALLET_CONTRACT_VARIANT} className="text-accent-text hover:underline" target="_blank" rel="noopener noreferrer">
          two-key ML-DSA-65 variant
        </a>{' '}
        of the{' '}
        <a href={WALLET_CONTRACT} className="text-accent-text hover:underline" target="_blank" rel="noopener noreferrer">
          NEAR Intents wallet contract
        </a>
        . The wallet contract executes a request only under two ML-DSA-65 signatures (the standard{' '}
        <C>wallet-two-key-ml-dsa-65</C>): one by the agent&rsquo;s own key and one by a key held in OutLayer&rsquo;s Intel TDX
        enclave, which signs only an operation the wallet contract&rsquo;s own policy allows. The agent&rsquo;s working account is
        judged by the working account&rsquo;s policy.
      </p>
      <p className="text-muted-foreground mb-8">
        ML-DSA-65 (NIST FIPS 204) is a post-quantum signature scheme, verified by NEAR itself. Every move out of an agent&rsquo;s
        wallet contract needs a post-quantum signature of the agent&rsquo;s key; a quantum computer that breaks the
        enclave&rsquo;s key still moves nothing. The conditions are in{' '}
        <a href="#post-quantum" className="text-accent-text hover:underline">
          Post-quantum signatures
        </a>
        .
      </p>

      <section id="choose" className="mb-10 scroll-mt-4">
        <AnchorHeading id="choose">Two modes of custody</AnchorHeading>
        <p className="text-foreground mb-4">
          Every OutLayer wallet keeps its keys in the enclave and signs within its owner&rsquo;s policy: that is TEE custody, described
          on <Link href="/docs/agent-custody" className="text-accent-text hover:underline">Agent Custody</Link>, and it is what an agent
          gets when it registers. On-chain custody is a second place for an agent&rsquo;s funds, added to the same wallet by its owner.
          An agent with on-chain custody uses both: the wallet contract holds the main balance, and the OutLayer wallet is its{' '}
          <strong>working account</strong>.
        </p>
        <Table head={['', 'TEE custody', 'On-chain custody']} rows={MODES} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div className="border border-border rounded-lg p-5">
            <h4 className="font-semibold text-foreground mb-2">What on-chain custody adds</h4>
            <ul className="list-disc list-inside text-sm text-foreground space-y-1">
              <li>The chain itself requires both signatures for anything to leave the wallet contract.</li>
              <li>The policy engine cannot move those funds by itself: the enclave&rsquo;s key is one of two.</li>
              <li>The owner can leave and sign for both sides, with no OutLayer service.</li>
              <li>Every move out needs a post-quantum (ML-DSA-65) signature of the agent&rsquo;s key; a quantum computer that breaks the enclave&rsquo;s key still moves nothing, under the conditions in <a href="#post-quantum">post-quantum signatures</a>.</li>
            </ul>
          </div>
          <div className="border border-border rounded-lg p-5">
            <h4 className="font-semibold text-foreground mb-2">What it costs</h4>
            <ul className="list-disc list-inside text-sm text-foreground space-y-1">
              <li>A NEAR transaction and its gas for every move.</li>
              <li>A signature made on the agent&rsquo;s side, with a key the agent keeps: an ML-DSA-65 library or the OutLayer CLI.</li>
              <li>A setup by the owner.</li>
              <li>A narrower set of operations; the rest run from the working account.</li>
            </ul>
          </div>
        </div>
        <p className="text-foreground mb-4">
          Choose on-chain custody when the owner wants that rule held by the chain for the agent&rsquo;s main balance. An agent that
          needs every operation, no key of its own and no transaction per operation uses its OutLayer wallet alone.
        </p>
        <p className="text-foreground">
          On-chain custody is for a wallet with an owner: an account registered for the{' '}
          <Link href="/docs/leaving" className="text-accent-text hover:underline">owner&rsquo;s exit</Link>. Operations inside NEAR
          Intents (<C>intents_transfer</C>, <C>withdraw</C>, <C>swap</C>, <C>cross_chain_withdraw</C>) work on mainnet only.
        </p>
      </section>

      <section id="who-holds-what" className="mb-10 scroll-mt-4">
        <AnchorHeading id="who-holds-what">Who holds what</AnchorHeading>
        <Table head={['Party', 'Holds', 'Alone it can']} rows={HOLDERS} />
        <ul className="list-disc list-inside text-foreground space-y-2">
          <li>
            <strong>The enclave&rsquo;s key</strong> is derived from the owner&rsquo;s master and the wallet&rsquo;s id when the
            enclave signs. Nothing per wallet is stored, and the key leaves with the owner&rsquo;s exit.
          </li>
          <li>
            <strong>The agent&rsquo;s key</strong> is derived from one signature of the owner&rsquo;s own key over a fixed message
            that names the owner account and the wallet. The owner&rsquo;s wallet makes the same signature again on request, so the
            key needs no backup. Whoever is given that signature holds the agent&rsquo;s key: the message asks the owner to sign it on
            app.outlayer.ai only, and any site can ask a wallet for it, so the owner signs it nowhere else.
          </li>
          <li>
            <strong>The wallet contract has no extension</strong> and takes no other signer. The enclave reads the account&rsquo;s
            code hash, its pair of key hashes and its extensions from the chain before every signature.
          </li>
          <li>
            <strong>The contract&rsquo;s state holds two hashes</strong>, the agent&rsquo;s then the enclave&rsquo;s:{' '}
            <C>SHA3-256(&quot;near:ml-dsa-65-pubkey-hash:v1&quot; ‖ public key)</C>, the handle NEAR stores for an ML-DSA-65 access
            key. A request carries each public key (1952 bytes) with its signature (3309 bytes), and the contract holds each key to
            its hash.
          </li>
        </ul>
      </section>

      <section id="agent-side" className="mb-10 scroll-mt-4">
        <AnchorHeading id="agent-side">The agent&rsquo;s side</AnchorHeading>
        <p className="text-foreground mb-4">
          Give the agent the skill: it takes the agent through the setup, the operations and the refusals, and gives it the
          words for every step that needs its owner. Paste this to the agent:
        </p>
        <SyntaxHighlighter language="text" style={vscDarkPlus} customStyle={codeStyle}>
{`Set up OutLayer on-chain custody for your wallet: https://skills.outlayer.ai/agent-custody/references/on-chain-custody.md`}
        </SyntaxHighlighter>
        <p className="text-foreground mt-4 mb-2">
          The agent makes its half in one of three ways; the steps, the checks, the statuses and the refusals are the same in all three:
        </p>
        <ul className="list-disc list-inside space-y-2 text-foreground mb-4">
          <li>
            <strong><C>@outlayer/sdk</C></strong> (JavaScript, TypeScript), 0.1.0-alpha.6 or later, Node 20.19 or later. The examples on
            this page use it.
          </li>
          <li>
            <strong>The <C>outlayer</C> CLI as a local signer</strong>, 0.2.6 or later: <C>outlayer wallet-contract</C> keeps the seed and
            signs (<C>setup</C>, <C>collect</C>, <C>sign-request</C>, <C>sign</C>); the agent sends the HTTP requests itself. See 
            <a href="https://skills.outlayer.ai/outlayer-cli/references/wallet-contract.md" className="text-accent-text hover:underline" target="_blank" rel="noopener noreferrer">
              the CLI&rsquo;s wallet-contract guide
            </a>
            .
          </li>
          <li>
            <strong>Its own ML-DSA-65 library</strong>, in any language: the headers, the signed bytes, the request&rsquo;s hash and a
            Python sample checked against the test vectors are in 
            <a href="https://skills.outlayer.ai/agent-custody/references/on-chain-custody-signing.md" className="text-accent-text hover:underline" target="_blank" rel="noopener noreferrer">
              the signing guide
            </a>
            .
          </li>
        </ul>
      </section>

      <section id="setup" className="mb-10 scroll-mt-4">
        <AnchorHeading id="setup">Set it up</AnchorHeading>
        <p className="text-foreground mb-4">
          The agent opens a setup and hands its owner a link. The owner finishes it on the{' '}
          <Link href="/wallet/custody" className="text-accent-text hover:underline">setup page</Link>, which opens from that link.
          The agent then collects its account and its key.
        </p>

        <h4 className="text-lg font-semibold mt-2 mb-2">1. The agent opens a setup</h4>
        <SyntaxHighlighter language="typescript" style={vscDarkPlus} customStyle={codeStyle}>
{`import { openSetup, collectSetup } from '@outlayer/sdk';

const options = {
  apiKey: process.env.OUTLAYER_API_KEY!, // the wallet's API key
  owner: 'alice.near', // the wallet's owner account, from the agent's operator: never from an API answer
  walletId, // the agent's OutLayer wallet id, as register() returned it
};

const setup = await openSetup(options);
// setup.url       → the link for the owner: https://app.outlayer.ai/wallet/custody#to=…&setup=…
// setup.expiresAt → the link works for 24 hours
// setup.key       → a one-time X-Wing key; keep it in memory until the setup is collected.
//                   The link's "to" is its SHA3-256: the owner's page seals to no other key`}
        </SyntaxHighlighter>
        <p className="text-sm text-muted-foreground mt-1 mb-4">
          The wallet has to have an owner. Opening a setup again ends the earlier link. The link ends when the setup is finished. For a wallet
          with no wallet contract yet, whoever holds it can name one once, and only as the <C>0s</C> address of a fresh wallet contract on
          an approved build, the owner account or a sub-account of it; an account is taken only when its pair of key hashes on chain holds
          this wallet&rsquo;s enclave key. A wallet that has a wallet contract is set up again only with the owner&rsquo;s signature
          of the hand-over as well (<C>owner_signature</C>), which the page asks for with its own button.
        </p>

        <h4 className="text-lg font-semibold mt-2 mb-2">2. The owner finishes it</h4>
        <ol className="list-decimal list-inside text-foreground space-y-2 mb-4">
          <li>Connects the owner account. The page shows the owner, the agent&rsquo;s OutLayer wallet and the network, and after the signature the hashes of the agent&rsquo;s key and of the enclave&rsquo;s.</li>
          <li>
            Chooses the agent&rsquo;s account: by default a new account with no key at its <C>0s</C> address, made from the
            agent&rsquo;s keys; or a sub-account of theirs created for the agent with 0.5 NEAR for its storage (the page offers{' '}
            <C>agent.&lt;owner&gt;</C>), or the owner account itself.
          </li>
          <li>Signs one message. The agent&rsquo;s key follows from the signature; the page checks it and sends it nowhere but sealed to the agent.</li>
          <li>
            Installs the wallet contract. The owner&rsquo;s wallet signs one plain transaction: a transfer to the page&rsquo;s
            one-time key for a <C>0s</C> account, the creation of the sub-account, or the install itself on the owner&rsquo;s own account. For a
            sub-account the page then points the account at the published build by its code hash (no code is uploaded),
            initialises it with the pair of key hashes and removes the owner&rsquo;s key and its own in the same transaction; for a{' '}
            <C>0s</C> account it closes the one-time key&rsquo;s account back to the owner.
          </li>
          <li>Hands the agent the signature and the key that made it, sealed with X-Wing (ML-KEM-768 and X25519) to the agent&rsquo;s one-time key, the one whose hash is in the link. OutLayer carries them sealed and cannot open them, and records the agent&rsquo;s public key.</li>
          <li>
            Stores the agent&rsquo;s two policies in <Link href="/wallet/manage" className="text-accent-text hover:underline">Wallets</Link>,
            in one transaction (<a href="#policies" className="text-accent-text hover:underline">The two policies</a>), when the
            agent gets money. At the start the agent holds no money and you are not asked: until the wallet contract&rsquo;s policy is
            stored, the built-in default judges it, which allows every operation but a call to the intents contract. The site says
            so where the setup ends and where the wallet contract is funded. Once the wallet contract&rsquo;s policy is stored, the
            enclave signs only what it allows, and only if the wallet&rsquo;s exit owner stored it: stored by any other account,
            every operation of the wallet contract answers <C>403 policy_denied</C>. The working account&rsquo;s policy is enforced
            whoever stored it.
          </li>
        </ol>
        <p className="text-foreground mb-2">
          A NEAR account&rsquo;s own access key acts on the account directly: it moves the balance and replaces the code with no
          signature of the agent or of the enclave, and no policy applies to it. A <C>0s</C> account never has one, and a
          sub-account the setup makes is left with none: nothing moves there without the agent&rsquo;s signature and the
          enclave&rsquo;s, and the owner alone acts on it only through the owner&rsquo;s exit, after its window.
        </p>
        <p className="text-sm text-muted-foreground mb-4">
          With the owner account itself as the agent&rsquo;s account, the owner&rsquo;s key stays on it. While the owner holds a key of
          the account, the setup is undone from the owner&rsquo;s own wallet: another contract deployed on the account, or the account
          deleted.
        </p>
        <p className="text-sm text-muted-foreground mb-4">
          An agent on the owner&rsquo;s own account acts as that account toward every contract its policy lets it call: what the
          account may do there, a vote in a DAO included, the agent does in its name. Calls to OutLayer&rsquo;s own contracts are
          refused, so the agent cannot store the policy it is held to.
        </p>
        <p className="text-sm text-muted-foreground mb-4">
          A key registered for an account in NEAR Intents is an access key for what the account holds there: it signs intents for
          the account with no signature of the agent or of the enclave. A sub-account the setup creates has none. An owner account
          that has used NEAR Intents has its own, as it has its NEAR key.
        </p>

        <h4 className="text-lg font-semibold mt-2 mb-2">3. The agent collects its account and its key</h4>
        <SyntaxHighlighter language="typescript" style={vscDarkPlus} customStyle={codeStyle}>
{`const collected = await collectSetup(
  {
    ...options,
    // called once every check has passed: store the seed, read it back, then return
    store: async ({ seed }) => saveAgentSeed(seed),
  },
  setup.key,
);
if (collected === null) {
  // the owner has not finished; ask again later
} else {
  const { account, key, seed, teeKeyHash } = collected;
  // account    → the wallet contract's account: the agent's address for its main balance
  // key        → an AgentKey (ML-DSA-65): it signs the agent's requests and its half of every move
  // seed       → the key's 32-byte seed: the agent's secret, kept where the agent keeps its secrets
  // teeKeyHash → the hash of the enclave's key in the contract's pair: its half is verified against it
  // collected.sealedKeyDropped → false when OutLayer still holds the sealed key: call dropSealedKey(options) again
}`}
        </SyntaxHighlighter>
        <p className="text-sm text-muted-foreground mt-1">
          <C>collectSetup</C> opens the owner&rsquo;s sealed signature, verifies it over the message it builds for <C>owner</C> and the
          wallet, checks through the NEAR RPC that the key that made it is a full-access key of <C>owner</C>, makes the agent&rsquo;s key
          from it, and takes the account only when it is the <C>0s</C> address of that pair, <C>owner</C> itself or an account
          under <C>owner</C>, and the chain shows it holds the hash of that key and of the enclave&rsquo;s. It takes the enclave&rsquo;s key hash only with the keystore&rsquo;s signed statement of it for <C>owner</C> and this
          wallet, from a keystore the keystore DAO approves. The seed is the agent&rsquo;s own secret, kept outside OutLayer. <C>AgentKey.fromSeed(seed)</C> builds the same key from it. OutLayer
          drops the sealed key only after <C>store</C> returned, so a seed that was not saved can be collected again; without <C>store</C>{' '}
          nothing is dropped until the agent calls <C>dropSealedKey(options)</C>, and a sealed key nobody dropped is removed 24 hours after the owner finished.
        </p>
      </section>

      <section id="operation" className="mb-10 scroll-mt-4">
        <AnchorHeading id="operation">Run an operation</AnchorHeading>
        <p className="text-foreground mb-4">
          The agent asks for an operation in the words every wallet uses. The enclave judges it by the wallet contract&rsquo;s own policy and, if it
          passes, builds the wallet contract&rsquo;s request and signs its half. The agent checks that the request is the operation it
          asked for, signs its half last, and the working account relays both to the wallet contract and pays the gas.
        </p>
        <SyntaxHighlighter language="typescript" style={vscDarkPlus} customStyle={codeStyle}>
{`import { WalletContract } from '@outlayer/sdk';

const contract = new WalletContract({ account, key, teeKeyHash });

const op = { kind: 'transfer', to: 'bob.near', amount: '1000000000000000000000000' } as const;
const state = await contract.run('pay-1', op); // 'pay-1' is the agent's own id of the operation

if (state.status === 'pending_approval') {
  // The policy asks for approvers: they vote on state.approval_id.
  // An approval starts nothing. After they voted, ask again under the same id:
  await contract.run('pay-1', op);
}`}
        </SyntaxHighlighter>
        <ul className="list-disc list-inside text-foreground space-y-2 mt-4">
          <li>
            <strong>The id is the agent&rsquo;s idempotency key</strong>: 1 to 64 letters, digits, <C>-</C> and <C>_</C>. Asking again
            under the same id continues the same operation; the same id with another operation is refused.
          </li>
          <li>
            <strong>The agent signs last, and checks first.</strong> <C>run</C> signs only a request that is the operation that was asked
            for, from this wallet contract: the receiver, the method, the arguments and the amounts. It verifies the enclave&rsquo;s
            half against <C>teeKeyHash</C>, and signs one request under an id. For a swap and a withdrawal to another chain it
            reads 1Click&rsquo;s own quote of the deposit address and signs only when it is the operation. A refused or a waiting operation leaves no
            half of a move anywhere.
          </li>
          <li>
            <strong>The operation routes take no API key.</strong> Each request is signed by the agent&rsquo;s key: an ML-DSA-65
            signature, 3309 bytes in base64, in the <C>x-agent-signature</C> header.{' '}
            <C>ask</C>, <C>relay</C> and <C>get</C> are the steps of <C>run</C>, for an agent that drives them itself.
          </li>
          <li>
            <strong>A refusal is a <C>CustodyError</C></strong>: one of the API&rsquo;s, with its <C>code</C> and <C>status</C> (
            <C>policy_denied</C>, <C>wallet_frozen</C>, <C>wallet_busy</C>, <C>operation_waiting</C>, <C>below_min_amount_out</C>, …), or one of the
            client&rsquo;s own checks, in which case nothing was signed.
          </li>
        </ul>
      </section>

      <section id="operations" className="mb-10 scroll-mt-4">
        <AnchorHeading id="operations">Operations and statuses</AnchorHeading>
        <p className="text-foreground mb-2">
          Amounts are decimal strings in the smallest unit. A token is its id inside NEAR Intents (<C>nep141:&lt;account&gt;</C>).
        </p>
        <Table head={[<C key="h">kind</C>, 'Fields', 'What it does']} rows={KINDS} />
        <p className="text-foreground mb-4">
          A <C>call</C> to a NEAR Intents contract, to the keystore DAO contract or to the OutLayer contract, a call of a method whose name starts with <C>w_execute_</C>, and a call of a vault&apos;s parent-only method (<C>unilateral_initiate_recovery</C>, <C>finalize_recovery</C>, <C>unlocked_add_key</C>, <C>set_exit_window</C>) on any account are refused. For a swap and a withdrawal to another
          chain the state carries <C>quote</C>, what 1Click quoted; the quote waits ten minutes for its input, and an input that arrives
          later is returned by 1Click to the wallet contract.
        </p>
        <Table head={[<C key="h">status</C>, 'Meaning', 'What the agent does']} rows={STATUSES} />
      </section>

      <section id="policies" className="mb-10 scroll-mt-4">
        <AnchorHeading id="policies">The two policies</AnchorHeading>
        <p className="text-foreground mb-4">
          An agent with a wallet contract has two policies, both yours, each stored on chain under its own key:
        </p>
        <ul className="list-disc list-inside text-foreground space-y-2 mb-4">
          <li>
            <strong>The wallet contract&rsquo;s policy</strong> governs what OutLayer co-signs from the wallet contract. Its limits
            are what may leave the contract in a period, a move to the agent&rsquo;s working account included.
          </li>
          <li>
            <strong>The working account&rsquo;s policy</strong> governs what OutLayer signs for the working account alone: everything
            the agent does with its API key.
          </li>
        </ul>
        <p className="text-foreground mb-4">
          Each has its own limits and its own counters, approvers, lock and freeze, and nothing links the two: freezing or locking
          one leaves the other as it was, and keeping them in step is yours to do. On{' '}
          <Link href="/wallet/manage" className="text-accent-text hover:underline">Wallets</Link> the agent&rsquo;s policy page shows
          both and stores them in one transaction, both or neither. It writes the same approvers, threshold and lock into both, and the
          freeze on Wallets freezes and unfreezes both at once. A locked policy&rsquo;s change waits for its approvers; a vote is for
          one policy and releases nothing under the other. The wallet contract&rsquo;s policy may let money move to several
          accounts, several hot wallets; each of them is judged by its own policy.
        </p>
        <p className="text-foreground mb-2">What the protected start (&ldquo;Basic protection&rdquo;) allows:</p>
        <ul className="list-disc list-inside text-foreground space-y-2 mb-4">
          <li>
            <strong>The wallet contract</strong> pays only you and the working account, as a transfer, a withdrawal or a transfer
            inside NEAR Intents on NEAR: no other chain, no contract call, no other capability, and only tokens you give a limit.
            Nothing is outside its limits.
          </li>
          <li>
            <strong>The working account</strong> pays only you, the wallet contract, its own account and the addresses you add, as a
            transfer, a withdrawal or a transfer inside NEAR Intents, and by a withdrawal to another chain: no contract call, every other capability off, and only tokens you
            give a limit. The wallet contract is exempt: money the agent returns to it is outside the working account&rsquo;s limits,
            and still held to its token list.
          </li>
          <li>
            <strong>Both start with a daily limit</strong> of 1 NEAR and, on mainnet, 10 USDC: the amounts are in the form, and you
            change them before you store the policies.
          </li>
        </ul>
        <ul className="list-disc list-inside text-foreground space-y-2">
          <li>
            <strong>Taking money out is limited by the wallet contract&rsquo;s policy.</strong> The agent takes out what a piece of work
            needs, within the wallet contract&rsquo;s limits.
          </li>
          <li>
            <strong>Returning it is never stopped by the working account&rsquo;s daily limit</strong> while the wallet contract is
            exempt there: NEAR, and tokens inside NEAR Intents, go back whatever the agent spent that day. The return is still held
            to the working account&rsquo;s token list: under the protected start, NEAR and the tokens with a limit row; a token
            without one cannot be returned until you add a row.
          </li>
          <li>
            <strong>How a token went out decides how it comes back.</strong> A token the agent takes from the wallet contract into
            NEAR Intents (<C>intents_transfer</C> to the working account) goes back with <C>intents_transfer</C>, outside the
            working account&rsquo;s limits while the wallet contract is exempt. A token taken out onto the working account&rsquo;s
            NEAR account (<C>withdraw</C>) goes back only by an <C>ft_transfer</C> call on the token&rsquo;s contract: the call&rsquo;s
            receiver is the token contract, not the wallet contract, so it is counted in the working account&rsquo;s limits and needs
            the working account&rsquo;s policy to allow calls, which the protected start does not. If the agent&rsquo;s work needs a
            token on its NEAR account, allow &ldquo;Call contracts&rdquo; in the working account&rsquo;s policy, with the token&rsquo;s
            contract on its address list; otherwise the token stays on the working account. The agent is told to take a token it will
            return with <C>intents_transfer</C>.
          </li>
          <li>
            <strong>Set both when the agent gets money.</strong> A wallet contract with no policy of its own is judged by the
            built-in default, whatever the working account&rsquo;s policy says: every operation but a call to the intents contract.
            At the start the agent holds no money and you are not asked; the site says so where the setup ends and where the wallet
            contract is funded.
          </li>
          <li>
            <strong>Keep both locked or neither.</strong> The site locks both together. If one is changed by other means so that only
            the wallet contract&rsquo;s policy is locked, a stolen owner key rewrites the working account&rsquo;s policy at once and
            reaches the working account&rsquo;s balance plus what the wallet contract&rsquo;s policy lets move there per period.
          </li>
        </ul>
      </section>

      <section id="approvals" className="mb-10 scroll-mt-4">
        <AnchorHeading id="approvals">Approvals</AnchorHeading>
        <ul className="list-disc list-inside text-foreground space-y-2">
          <li>
            The wallet contract&rsquo;s policy&rsquo;s approval rules apply to a wallet contract&rsquo;s operation as any policy&rsquo;s
            apply to the same kind of operation of a wallet, and its approvers decide it. An operation that needs approvers is
            answered <C>pending_approval</C> with <C>approval_id</C>; the vote lives 24 hours, and the agent asks again within them or
            the operation is closed.
          </li>
          <li>
            The wallet contract&rsquo;s policy&rsquo;s <C>webhook_url</C> receives <C>approval_needed</C> with <C>operation_id</C> (the agent&rsquo;s id),{' '}
            <C>approval_id</C>, <C>type</C> (<C>wallet_contract</C>) and <C>required</C>.
          </li>
          <li>
            <strong>An approval starts nothing.</strong> Once the approvers have voted, the agent asks again under the same id with the
            same operation. An approved operation is then prepared; a vote that ended any other way closes it with the reason.
          </li>
        </ul>
      </section>

      <section id="limits" className="mb-10 scroll-mt-4">
        <AnchorHeading id="limits">Limits and usage</AnchorHeading>
        <ul className="list-disc list-inside text-foreground space-y-2">
          <li>
            <strong>Each policy counts its own.</strong> An operation of the wallet contract, a move to the working account included,
            counts against the wallet contract&rsquo;s limits; what the working account does counts against its own policy&rsquo;s.
          </li>
          <li>
            <strong>Usage is counted when the request is prepared</strong>, with the answer that hands out the enclave&rsquo;s half. It
            is not given back: not when the request is never relayed, and not when it fails on chain.
          </li>
          <li>
            <strong>A <C>call</C> is judged by where it goes and by the NEAR it attaches.</strong> The policy reads its receiver and its{' '}
            <C>deposit</C>; the method and the arguments are the called contract&rsquo;s. An <C>ft_transfer</C> attaches one yoctoNEAR
            whatever amount it names, so a token the wallet contract holds on a token contract directly (not inside NEAR Intents) moves
            under the <C>call</C> kind, past <C>allowed_tokens</C> and the amount limits. What bounds a <C>call</C> is whether the kind is
            allowed at all, the address list on its receiver, and the approvers: a <C>call</C> never runs on <C>auto_up_to</C> alone.
          </li>
          <li>
            <strong>A prepared request that is not relayed within its ten minutes is closed.</strong> The wallet contract accepts a request for
            ten minutes from its <C>created_at_ns</C>, which the enclave sets 60 seconds back: nine minutes from the answer.
          </li>
          <li>
            <strong>A freeze stops new requests, not the one already prepared.</strong> A prepared request carries the
            enclave&rsquo;s half, and the wallet contract accepts it with the agent&rsquo;s half until its ten minutes end. A wallet
            has one prepared request at a time, so that is one request at most.
          </li>
          <li>
            <strong>Each policy has its own freeze.</strong> <C>freeze_wallet</C> freezes the entry it names. The wallet
            contract&rsquo;s entry (<C>contract_policy_pubkey</C>) stops what leaves the wallet contract; the agent&rsquo;s entry stops
            the working account. Freezing one leaves the other running. The freeze on{' '}
            <Link href="/wallet/manage" className="text-accent-text hover:underline">Wallets</Link> freezes both in one transaction;
            from anywhere else, send one <C>freeze_wallet</C> action per key in one transaction. If the agent&rsquo;s key may have
            leaked, the wallet contract&rsquo;s entry is the one that stops moves made with that key. The same holds for a lock: each
            policy is locked or unlocked on its own; the site sets both together.
          </li>
          <li>
            <strong>Two freezes of one policy.</strong> <C>freeze_wallet</C> on the policy contract is the owner&rsquo;s instant
            brake: one transaction from the owner account. <C>unfreeze_wallet</C> lifts it, except under a lock: then only a policy
            write filed with <C>&quot;unfreeze&quot;: true</C> and that policy&rsquo;s <C>policy_of</C> on <C>sign-policy</C> and
            approved by that policy&rsquo;s quorum lifts it, and the lock stays. A freeze moves the policy&rsquo;s version on, which voids every policy signature made before it, and votes on
            a change are bound to the state of the policy on chain, so any later write or freeze voids them. The policy&rsquo;s
            own <C>frozen</C> is part of the policy: under a lock, setting or clearing it needs the quorum. The account that
            stores a lock is never among its approvers. While either freeze holds, nothing is prepared (
            <C>403 wallet_frozen</C>).
          </li>
          <li>
            <strong>A wallet has one prepared request at a time.</strong> While another operation was handed the enclave&rsquo;s half,
            did not succeed (a <C>failed</C> or <C>closed</C> one included), and is within its ten minutes and 30 seconds more, a
            new id is refused with <C>409 operation_waiting</C>; the{' '}
            <C>CustodyError</C>&rsquo;s <C>waitingOperationId</C> names that operation. Read it with <C>get(id)</C>, relay it if it is
            still wanted, or ask again once its time has ended; there is no cancel. The same id continues.
          </li>
          <li>One operation of a wallet runs at a time; a second one is refused with <C>wallet_busy</C>.</li>
          <li>
            The working account pays the gas of every relay and keeps 0.5 NEAR for it. Before a relay runs, the
            node checks that the account could pay the relay&apos;s 300 Tgas at ten times the current gas price:
            0.3 NEAR today, checked and not spent. A transfer burns under 6 Tgas in the wallet contract, 0.0006 NEAR (the
            ceiling the contract&apos;s tests hold it to), a call at most 0.03 NEAR; the
            0.2 above the check pays for about 300 transfers. Top it up to 0.5 once it is under 0.35 NEAR; a relay it
            cannot cover answers <C>402 wallet_underfunded</C>.
          </li>
        </ul>
      </section>

      <section id="working-account" className="mb-10 scroll-mt-4">
        <AnchorHeading id="working-account">The working account</AnchorHeading>
        <p className="text-foreground mb-4">
          Two signatures guard what lies in the wallet contract. Work that needs a key that signs by itself runs from the agent&rsquo;s
          OutLayer wallet, whose key is in the enclave like every OutLayer wallet&rsquo;s.
        </p>
        <Table head={['', 'In the wallet contract', 'On the working account']} rows={WHERE} />
        <p className="text-foreground mb-4">
          Funds reach the working account by a move out of the wallet contract, under both signatures, and return to the wallet contract
          by an ordinary operation of the working account. How much stays on the working account is the agent&rsquo;s choice.
        </p>
        <p className="text-foreground">
          <strong>Running a program as the wallet contract&rsquo;s account.</strong> A call that sets <C>use_bound_identity</C>, over
          HTTPS or in <C>request_execution</C> on chain, runs the program with <C>NEAR_SENDER_ID</C> set to the caller&rsquo;s wallet
          contract; <C>NEAR_USER_ACCOUNT_ID</C> stays the account that paid. Before the program is given the name, the enclave confirms
          that the caller&rsquo;s wallet is the wallet of that wallet contract. A call from a wallet with neither an active binding nor a wallet contract is refused
          with <C>no_bound_identity</C>. The flag changes a name: a move out of the wallet contract is still an operation under both
          signatures.
        </p>
      </section>

      <section id="leaving" className="mb-10 scroll-mt-4">
        <AnchorHeading id="leaving">Leaving</AnchorHeading>
        <ul className="list-disc list-inside text-foreground space-y-2">
          <li>
            The <Link href="/docs/leaving" className="text-accent-text hover:underline">owner&rsquo;s exit</Link> yields the
            owner&rsquo;s master, and the enclave&rsquo;s key of every wallet contract of that owner is derived under it. The
            agent&rsquo;s key comes from the owner&rsquo;s own signature. After the exit the owner holds both keys.
          </li>
          <li>
            <C>customer-recovery wallet-contract</C> builds a request with both signatures and prints the near-cli command that sends
            it. It talks to no service and to no chain, and any NEAR account sends the call. See{' '}
            <a
              href="https://github.com/out-layer/outlayer/blob/main/scripts/customer-recovery/README.md#a-wallet-contract-after-an-exit"
              className="text-accent-text hover:underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              scripts/customer-recovery/README.md
            </a>
            .
          </li>
          <li>
            The pair of a wallet contract is set once, when it is installed, and both keys are derived for the owner and the
            wallet: the same wallet always has the same pair. The enclave&rsquo;s key comes from the root the keystore states
            with it (<C>ckd-bls12-381:0</C>); a wallet contract under another root is a wallet contract of the owner&rsquo;s
            next generation, on another account. Another agent key is another agent: a new OutLayer wallet with a
            wallet contract on another account. The owner moves the assets there with their key of the old account, or through
            the exit where the keys were removed.
          </li>
          <li>An owner who keeps a key on the account acts on it at any time with that key, without an exit.</li>
        </ul>
      </section>

      <section id="compromise" className="mb-10 scroll-mt-4">
        <AnchorHeading id="compromise">What a compromise reaches</AnchorHeading>
        <Table head={['What is compromised', 'What it reaches']} rows={COMPROMISE} />
        <h4 className="text-lg font-semibold mt-4 mb-2">The owner&rsquo;s key is stolen: without a lock, with a lock, and what a delay would add</h4>
        <ul className="list-disc list-inside text-foreground space-y-2 mb-4">
          <li>
            <strong>Without a lock</strong> the owner&rsquo;s key is the whole authority over both policies: one transaction
            replaces them. The lock is the owner&rsquo;s choice, because it needs approvers who are not the owner and cannot be undone without
            them: a policy locked under approvers who are gone stays locked, and a freeze under it stays.
          </li>
          <li>
            <strong>With a lock</strong> a change of a policy, its unlock, its delete, lifting the owner&rsquo;s freeze and the
            owner&rsquo;s exit need the approvers&rsquo; quorum, and the owner&rsquo;s account has no vote. The owner freezes both policies in one
            transaction; the stolen key gets what the two policies allow until the freeze lands. The approvers must be keys the
            owner&rsquo;s key does not reach, which nothing checks. The thief can freeze again, which leaves the funds safe but
            stuck. A thief who removes the owner&rsquo;s keys first leaves no brake. A wallet contract on the owner&rsquo;s own
            account is under that account&rsquo;s keys.
          </li>
          <li>
            <strong>An owner alone</strong> locks the policy under a second key of their own on another device: a Ledger, or
            a passkey on a phone. The stolen key then changes nothing without that device, and nothing waits. The second key
            must be one the first does not reach; nothing checks that.
          </li>
          <li>
            <strong>A delay on the owner&rsquo;s actions</strong> would turn &ldquo;at once&rdquo; into &ldquo;after N days unless
            cancelled&rdquo; with no second key. It holds only while the owner learns of the change over a channel the thief does
            not control and answers within the delay; the key that cancels is the stolen one; and every change the owner wants
            waits the same days. A lock decides up front with a key the thief lacks. The policy has no delay rule.
          </li>
        </ul>
      </section>

      <section id="post-quantum" className="mb-10 scroll-mt-4">
        <AnchorHeading id="post-quantum">Post-quantum signatures</AnchorHeading>
        <p className="text-foreground mb-4">
          Every move out of an agent&rsquo;s wallet contract needs a post-quantum (ML-DSA-65) signature of the agent&rsquo;s key; a
          quantum computer that breaks the enclave&rsquo;s key still moves nothing. That holds under these conditions:
        </p>
        <ul className="list-disc list-inside text-foreground space-y-2 mb-4">
          <li>
            <strong>The account has no access key</strong>: a <C>0s</C> account, or a sub-account the setup made. An access key is
            above the contract, and an Ed25519 access key is not post-quantum.
          </li>
          <li>
            <strong>The owner&rsquo;s agent-key signature has not leaked.</strong> The agent&rsquo;s key is derived from that
            signature with HMAC-SHA256; whoever holds the signature holds the key. It travels once, sealed with X-Wing to the
            agent&rsquo;s one-time key.
          </li>
          <li>
            <strong>The agent keeps its seed outside OutLayer</strong>: in its own secret store, not in an OutLayer secret and
            not on the working account.
          </li>
          <li>
            <strong>For a swap and a withdrawal to another chain</strong> the destination the agent signs for is 1Click&rsquo;s
            deposit address, read from 1Click over TLS, which is not post-quantum: an attacker who breaks that connection and the
            enclave&rsquo;s key can have the agent sign a move to an address of their own.
          </li>
        </ul>
        <p className="text-foreground">
          The enclave&rsquo;s key is an ML-DSA-65 key too, but its seed comes from a master whose root is NEAR MPC&rsquo;s key
          derivation on BLS12-381, which a quantum computer computes. Against a quantum attacker who also holds the agent&rsquo;s
          key, the wallet contract&rsquo;s policy is therefore no barrier. The owner account&rsquo;s own Ed25519 key stores both policies and
          starts an exit, as on every NEAR account.
        </p>
      </section>

      <section id="reference" className="mb-10 scroll-mt-4">
        <AnchorHeading id="reference">Reference</AnchorHeading>
        <ul className="list-disc list-inside text-foreground space-y-2">
          <li>
            <a href={REFERENCE_DOC} className="text-accent-text hover:underline" target="_blank" rel="noopener noreferrer">
              docs/ON_CHAIN_CUSTODY.md
            </a>
            : every route with its request and response, the agent&rsquo;s signed request, the byte formats and their test vectors,
            the operator&rsquo;s configuration.
          </li>
          <li>
            <a href="https://api.outlayer.ai/openapi.json" className="text-accent-text hover:underline" target="_blank" rel="noopener noreferrer">
              OpenAPI specification
            </a>
            , tag &ldquo;On-chain custody&rdquo;.
          </li>
          <li>
            <a
              href="https://skills.outlayer.ai/agent-custody/references/on-chain-custody.md"
              className="text-accent-text hover:underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              The agent&rsquo;s guide
            </a>{' '}
            in the Agent Custody skill.
          </li>
          <li>
            The owner&rsquo;s page: <Link href="/wallet/custody" className="text-accent-text hover:underline">/wallet/custody</Link>,
            opened from the link the agent gives.
          </li>
        </ul>
      </section>
    </div>
  );
}
