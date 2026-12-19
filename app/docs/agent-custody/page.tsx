'use client';

import Link from 'next/link';
import { SyntaxHighlighter, vscDarkPlus } from '@/components/ui/syntax';
import { AnchorHeading, useHashNavigation } from '../sections/utils';

export default function AgentCustodyPage() {
  useHashNavigation();

  return (
 <div className="max-w-5xl">
 <h1 className="text-4xl font-bold mb-3">Agent Custody</h1>
 <p className="text-muted-foreground mb-8">
        Institutional-grade custody for AI agents. Give your agent a multi-chain wallet with full policy controls &mdash;
        the agent can send and receive tokens, but it physically cannot lose or leak the private key because it never has one.
        You stay in control of how your agent spends crypto: set spending limits, whitelists, require manual confirmations for large transactions, or freeze the wallet instantly.
      </p>

      {/* Key Value Props */}
 <section className="mb-10">
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
 <div className="border border-border rounded-lg p-5">
 <div className="text-2xl mb-2">&#128274;</div>
 <h3 className="font-semibold text-foreground mb-1">No Private Key Exposure</h3>
 <p className="text-sm text-muted-foreground">The agent never sees or stores a private key. It authenticates with an API key. All transaction signing happens inside a TEE (Trusted Execution Environment) &mdash; even if the agent is fully compromised, the key stays safe.</p>
          </div>
 <div className="border border-border rounded-lg p-5">
 <div className="text-2xl mb-2">&#127760;</div>
 <h3 className="font-semibold text-foreground mb-1">Cross-Chain Value</h3>
 <p className="text-sm text-muted-foreground">One NEAR-native wallet that deposits from and withdraws to NEAR, Ethereum, Bitcoin, Solana, and other chains via the <strong>NEAR Intents</strong> protocol. No bridges, no wrapping. EVM signing (EIP-712 / EIP-191 / raw tx) and Solana signing (messages / transaction messages, ed25519) are supported — you broadcast, the TEE only signs.</p>
          </div>
 <div className="border border-border rounded-lg p-5">
 <div className="text-2xl mb-2">&#128220;</div>
 <h3 className="font-semibold text-foreground mb-1">Policy Engine</h3>
 <p className="text-sm text-muted-foreground">Per-transaction limits, daily/hourly/monthly caps, address whitelists, time restrictions, rate limits, and multisig approval. All policy checks happen inside the TEE &mdash; the agent cannot bypass or tamper with them.</p>
          </div>
 <div className="border border-border rounded-lg p-5">
 <div className="text-2xl mb-2">&#9981;&#65039;</div>
 <h3 className="font-semibold text-foreground mb-1">Gasless Transactions</h3>
 <p className="text-sm text-muted-foreground">Swaps and cross-chain transfers work without the agent holding gas tokens on the destination chain. The NEAR Intents protocol handles gas abstraction.</p>
          </div>
        </div>

 <div className="bg-card-muted border-l-4 border-border p-4 mb-6">
 <p className="text-sm text-foreground">
 <strong>Security foundation:</strong> The keystore that holds wallet keys runs inside Intel TDX enclaves (TEE).
 Its master secret is derived from the <strong>NEAR Protocol MPC network</strong> &mdash; the same distributed key infrastructure
            that secures billions of dollars across the NEAR ecosystem.
            All critical operations &mdash; key derivation, transaction signing, and policy evaluation &mdash; happen exclusively inside the TEE.
            No single party, not even the infrastructure operator, can extract keys or bypass policy rules.
          </p>
        </div>

 <div className="bg-card-muted border-l-4 border-border p-4 mb-6">
 <p className="text-sm text-foreground">
 <strong>Optional: sovereign vaults.</strong> Custody wallets are derived from a shared OutLayer master by default
            &mdash; convenient and recovery-free. If your application&rsquo;s value-at-risk justifies an extra setup step,
            you can deploy a per-customer <Link href="/docs/vaults" className="text-accent-text hover:underline">
              sovereign vault
            </Link>
            : the wallet&rsquo;s keys are then derived from a master that&rsquo;s recoverable by you through DAO cessation
            or your own unilateral exit, even if OutLayer ceases. The agent code does not change &mdash; the API key
            fully determines which master is used.
          </p>
        </div>
 <div className="bg-card-muted border-l-4 border-border p-4 mb-6">
 <p className="text-sm text-foreground">
 <strong>Optional: on-chain custody.</strong> An owner can also give the agent a wallet contract on NEAR for its
            main balance. The contract executes a request only under two signatures, the agent&rsquo;s own key and a key in
            the enclave, so the chain itself holds that rule; each move is a NEAR transaction, and the wallet described on
            this page stays the agent&rsquo;s working account. The wallet contract then has a policy of its own beside the working
            account&rsquo;s: it judges what leaves the contract, and the working account&rsquo;s judges the working account. Each
            has its own freeze and lock, and freezing one leaves the other running; the freeze on Wallets freezes both. You
            store both together when the agent gets money; until then the built-in default judges the wallet contract, which allows
            every operation but a call to the intents contract. See{' '}
            <Link href="/docs/on-chain-custody" className="text-accent-text hover:underline">
              On-chain Custody
            </Link>
            .
          </p>
        </div>
      </section>

      {/* How It Works */}
 <section id="how-it-works" className="mb-10 scroll-mt-4">
 <AnchorHeading id="how-it-works">How It Works</AnchorHeading>

        {/* Canvas-style visual architecture diagram */}
 <div className="bg-card-muted rounded-lg border border-border p-6 mb-6 overflow-x-auto">
 <div className="min-w-[700px]">

            {/* Row 1: Agent and Wallet Owner on the sides */}
 <div className="grid grid-cols-[1fr_2fr_1fr] gap-0 items-start">
              {/* Agent */}
 <div className="bg-card rounded-lg border-2 border-border p-3 text-center">
 <div className="text-lg mb-1">&#129302;</div>
 <div className="text-xs font-bold text-foreground">AI Agent</div>
 <div className="text-xs text-muted-foreground mt-1">Has API key only</div>
              </div>

              {/* Spacer for the middle */}
              <div />

              {/* Wallet Owner */}
 <div className="bg-card rounded-lg border-2 border-border p-3 text-center">
 <div className="text-lg mb-1">&#128100;</div>
 <div className="text-xs font-bold text-muted-foreground">Wallet Owner</div>
 <div className="text-xs text-muted-foreground mt-1">Controls policy</div>
              </div>
            </div>

            {/* Row 2: Arrows down from Agent and Owner */}
 <div className="grid grid-cols-[1fr_2fr_1fr] gap-0">
 <div className="flex flex-col items-center py-1">
 <svg width="24" height="32" className="text-blue-400"><path d="M12 0 L12 24 M6 18 L12 24 L18 18" stroke="currentColor" strokeWidth="2" fill="none"/></svg>
 <span className="text-[10px] text-accent-text font-medium">transfer, swap, call</span>
              </div>
              <div />
 <div className="flex flex-col items-center py-1">
 <svg width="24" height="32" className="text-muted-foreground"><path d="M12 0 L12 24 M6 18 L12 24 L18 18" stroke="currentColor" strokeWidth="2" fill="none"/></svg>
 <span className="text-[10px] text-muted-foreground font-medium">set policy, freeze</span>
              </div>
            </div>

            {/* Row 3: TEE box in the center spanning full width */}
 <div className="relative border-2 border-border rounded-lg p-4 bg-card-muted/50">
 <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-card-muted0 text-white text-xs font-bold px-3 py-0.5 rounded-full whitespace-nowrap">TEE (Intel TDX) &mdash; all security here</span>
 <div className="grid grid-cols-3 gap-4 mt-2">
 <div className="bg-card rounded-lg border border-border p-3 text-center">
 <div className="text-lg mb-1">&#128273;</div>
 <div className="text-xs font-semibold text-foreground">Key Derivation</div>
 <div className="text-xs text-muted-foreground mt-1">MPC master secret + HMAC</div>
 <div className="text-xs text-muted-foreground">Keys leave only to their owner</div>
                </div>
 <div className="bg-card rounded-lg border border-border p-3 text-center">
 <div className="text-lg mb-1">&#9997;&#65039;</div>
 <div className="text-xs font-semibold text-foreground">Transaction Signing</div>
 <div className="text-xs text-muted-foreground mt-1">Signs transfer, intents_withdraw, intents_swap, call, delete</div>
 <div className="text-xs text-muted-foreground">inside secure enclave</div>
                </div>
 <div className="bg-card rounded-lg border border-border p-3 text-center">
 <div className="text-lg mb-1">&#128737;</div>
 <div className="text-xs font-semibold text-foreground">Policy Evaluation</div>
 <div className="text-xs text-muted-foreground mt-1">Decrypts policy from chain</div>
 <div className="text-xs text-muted-foreground">Enforces all limits &amp; rules</div>
                </div>
              </div>
            </div>

            {/* Row 4: Arrows down + up from TEE to blockchain */}
 <div className="flex justify-center py-1">
 <div className="flex flex-col items-center">
 <div className="flex items-center gap-2">
 <svg width="24" height="32" className="text-muted-foreground"><path d="M12 0 L12 24 M6 18 L12 24 L18 18" stroke="currentColor" strokeWidth="2" fill="none"/></svg>
 <span className="text-[10px] text-muted-foreground font-medium leading-tight">submit signed tx<br/>read encrypted policy</span>
 <svg width="24" height="32" className="text-muted-foreground"><path d="M12 24 L12 0 M6 6 L12 0 L18 6" stroke="currentColor" strokeWidth="2" fill="none"/></svg>
                </div>
              </div>
            </div>

            {/* Row 5: NEAR Blockchain + NEAR Intents */}
 <div className="grid grid-cols-2 gap-4">
 <div className="bg-card rounded-lg border-2 border-border p-3 text-center">
 <div className="text-lg mb-1">&#9939;&#65039;</div>
 <div className="text-xs font-bold text-muted-foreground">NEAR Blockchain</div>
 <div className="text-xs text-muted-foreground mt-1">Encrypted policy storage</div>
 <div className="text-xs text-muted-foreground">Freeze / unfreeze on-chain</div>
              </div>
 <div className="bg-card rounded-lg border-2 border-border p-3 text-center">
 <div className="text-lg mb-1">&#128256;</div>
 <div className="text-xs font-bold text-muted-foreground">NEAR Intents</div>
 <div className="text-xs text-muted-foreground mt-1">Gasless cross-chain transfers</div>
 <div className="text-xs text-muted-foreground">NEAR, ETH, BTC, SOL</div>
              </div>
            </div>

          </div>
        </div>

 <p className="text-foreground mb-4">
          The API gateway authenticates the API key, keeps operational state (usage, pending approvals) and forwards
          requests to the TEE. Keys and signing live inside the Trusted Execution Environment, which reads the wallet&apos;s
          policy from the chain and checks it before every signature.
        </p>

 <ol className="list-decimal list-inside text-foreground space-y-2 mt-4">
 <li><strong>Register</strong> &mdash; one API call creates a wallet and returns an API key. The TEE derives the private key from the MPC master secret and returns the public key. No blockchain transaction needed.</li>
 <li><strong>Operate</strong> &mdash; the agent uses the API key to transfer NEAR, swap tokens, call smart contracts, or withdraw cross-chain. The TEE checks the policy, signs the transaction, and broadcasts it to the NEAR network.</li>
 <li><strong>Control</strong> &mdash; the wallet owner configures policies for the agent via the dashboard: spending limits, address whitelists, transaction confirmations, multisig, or instant freeze.</li>
        </ol>
      </section>

      {/* Agent ID */}
 <section id="agent-id" className="mb-10 scroll-mt-4">
 <AnchorHeading id="agent-id">Agent ID</AnchorHeading>

 <p className="text-foreground mb-4">
 Every wallet is identified by its <strong>Agent ID</strong> &mdash; a public key derived deterministically inside the TEE from the MPC master secret.
          The agent receives an API key for authentication, while the Agent ID serves as the on-chain identity.
        </p>

 <div className="overflow-x-auto mb-4">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
              <tr>
 <th className="px-4 py-2 text-left font-semibold border-b">Concept</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Description</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Example</th>
              </tr>
            </thead>
            <tbody>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono">Agent ID</td>
 <td className="px-4 py-2">Public key (wallet identity)</td>
 <td className="px-4 py-2 font-mono text-xs">ed25519:9a65d26b...</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono">API Key</td>
 <td className="px-4 py-2">Secret token for API auth</td>
 <td className="px-4 py-2 font-mono text-xs">wk_15807dbda492...</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono">NEAR address</td>
 <td className="px-4 py-2">Derived implicit account</td>
 <td className="px-4 py-2 font-mono text-xs">36842e2f73d0b7...</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono">Intents balance</td>
 <td className="px-4 py-2">Cross-chain value, held on <code className="bg-card-muted px-1 rounded">intents.near</code></td>
 <td className="px-4 py-2 font-mono text-xs">USDC, USDT, ETH, SOL...</td>
              </tr>
            </tbody>
          </table>
        </div>

 <p className="text-foreground">
 The agent uses the <code className="bg-card-muted px-1 rounded">API Key</code> to authenticate all requests.
 The private key behind the Agent ID <strong>never leaves the TEE</strong> &mdash; transactions are signed inside the secure enclave and the agent never has access to it.
        </p>
      </section>

      {/* Multi-Chain */}
 <section id="multi-chain" className="mb-10 scroll-mt-4">
 <AnchorHeading id="multi-chain">Multi-Chain Support</AnchorHeading>

 <p className="text-foreground mb-4">
 The wallet is <strong>NEAR-native</strong>: its identity and signing key live on NEAR, and its cross-chain value is custodied
 on <code className="bg-card-muted px-1 rounded">intents.near</code>. You move value across chains the way you would with a
          centralized exchange &mdash; deposit in, operate, withdraw out to an external address &mdash; all via the
 <strong> NEAR Intents protocol</strong> and the 1Click solver network. No bridges, and no gas tokens needed on the destination chain.
        </p>
 <p className="text-foreground mb-4">
 The wallet signs EVM payloads directly. <code className="bg-card-muted px-1 rounded">GET /wallet/v1/address</code> returns the NEAR address
 and a single shared secp256k1 <code className="bg-card-muted px-1 rounded">0x</code> address (the same across all EVM chains), and the wallet signs
 EIP-712 typed data, EIP-191 messages, and raw EVM transactions via <code className="bg-card-muted px-1 rounded">/wallet/v1/evm/*</code> &mdash; you build
 and broadcast the transaction; the TEE only keccak-hashes and signs. Typed data may define at most 64 struct types
          (<code className="bg-card-muted px-1 rounded">EIP712Domain</code> included) and at most 1024 fields across them; every struct
          type name, field name and field type is at most 256 bytes, and a struct names each field at most once. Past any of these the
          request is refused with <code className="bg-card-muted px-1 rounded">400 bad_request</code> before anything is hashed. Solana works the same way via <code className="bg-card-muted px-1 rounded">/wallet/v1/solana/*</code>:
          the wallet has its own base58 ed25519 address and signs off-chain messages and serialized transaction messages (base58 signature); you assemble and
          broadcast. Cross-chain deposits and withdrawals via NEAR Intents do not need any of this.
        </p>

 <div className="overflow-x-auto mb-4">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
              <tr>
 <th className="px-4 py-2 text-left font-semibold border-b">Chain</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Deposit</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Withdraw</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Native address / contract calls</th>
              </tr>
            </thead>
            <tbody>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">NEAR</td>
 <td className="px-4 py-2 text-foreground">&#10003; direct to Intents balance</td>
 <td className="px-4 py-2 text-foreground">&#10003; via Intents (gasless)</td>
 <td className="px-4 py-2 text-foreground">&#10003; NEAR address + direct contract calls</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Ethereum</td>
 <td className="px-4 py-2 text-foreground">&#10003; cross-chain (1Click)</td>
 <td className="px-4 py-2 text-foreground">&#10003; via Intents (gasless)</td>
 <td className="px-4 py-2 text-foreground">&#10003; shared 0x address + signing via /wallet/v1/evm/* (client broadcasts)</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Bitcoin</td>
 <td className="px-4 py-2 text-foreground">&#10003; cross-chain (1Click)</td>
 <td className="px-4 py-2 text-foreground">&#10003; via Intents (gasless)</td>
 <td className="px-4 py-2 text-faint-foreground">&mdash; (planned)</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Solana</td>
 <td className="px-4 py-2 text-foreground">&#10003; cross-chain (1Click)</td>
 <td className="px-4 py-2 text-foreground">&#10003; via Intents (gasless)</td>
 <td className="px-4 py-2 text-foreground">&#10003; base58 address + signing via /wallet/v1/solana/* (client broadcasts)</td>
              </tr>
              <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Base, Arbitrum, BSC, Polygon, Optimism, Avalanche</td>
 <td className="px-4 py-2 text-foreground">&#10003; cross-chain (1Click)</td>
 <td className="px-4 py-2 text-foreground">&#10003; via Intents (gasless)</td>
 <td className="px-4 py-2 text-foreground">&#10003; same shared 0x address + /wallet/v1/evm/* signing</td>
              </tr>
              <tr>
 <td className="px-4 py-2 font-semibold">Every other chain in the 1Click catalog (TON, XRP, Tron, Aptos, Sui, Stellar, Zcash, Dogecoin, Litecoin, Cardano, &hellip;)</td>
 <td className="px-4 py-2 text-foreground">&#10003; cross-chain (1Click)</td>
 <td className="px-4 py-2 text-foreground">&#10003; via Intents (gasless)</td>
 <td className="px-4 py-2 text-faint-foreground">&mdash; no derived address; <code className="bg-card-muted px-1 rounded">to</code> is judged by 1Click at the quote</td>
              </tr>
            </tbody>
          </table>
        </div>

 <div className="bg-card-muted border-l-4 border-border p-4 mb-4">
 <p className="text-sm text-foreground">
 <strong>Gasless cross-chain:</strong> When the agent calls <code className="bg-card-muted px-1 rounded">POST /wallet/v1/intents/withdraw</code> to send tokens to Ethereum or Solana,
            it does not need ETH or SOL for gas. The NEAR Intents protocol handles execution and fee settlement natively.
          </p>
        </div>

 <p className="text-foreground mb-4">
 <strong>The chains are the catalog&apos;s.</strong> The deposit and withdraw endpoints accept every chain the 1Click token catalog
          lists (<code className="bg-card-muted px-1 rounded">GET /wallet/v1/tokens</code>, the <code className="bg-card-muted px-1 rounded">chains</code> of its entries &mdash; 37 chains on 2026-10-14),
          read from 1Click every hour, so a chain 1Click adds is served without a release. Spell <code className="bg-card-muted px-1 rounded">chain</code> as 1Click&apos;s id
          (<code className="bg-card-muted px-1 rounded">eth</code>, <code className="bg-card-muted px-1 rounded">sol</code>, <code className="bg-card-muted px-1 rounded">ton</code>) or, where one exists, the long name
          (<code className="bg-card-muted px-1 rounded">ethereum</code>, <code className="bg-card-muted px-1 rounded">solana</code>, <code className="bg-card-muted px-1 rounded">zcash</code>). A chain the catalog does not list answers
          <code className="bg-card-muted px-1 rounded">400 unsupported_chain</code>, naming what it does list. On the chains the wallet derives an address on (EVM, Solana, NEAR, Bitcoin) the
          destination address is checked for shape before anything is quoted; on any other chain 1Click judges it at the quote, before anything moves, and a refusal comes back as
          <code className="bg-card-muted px-1 rounded">upstream_rejected</code> in 1Click&apos;s words.
        </p>
 <p className="text-foreground mb-4">
 <strong>Asset ids.</strong> A source asset (<code className="bg-card-muted px-1 rounded">token</code>, <code className="bg-card-muted px-1 rounded">token_in</code>) is named by its id on
          <code className="bg-card-muted px-1 rounded">intents.near</code> as the catalog lists it: <code className="bg-card-muted px-1 rounded">nep141:&hellip;</code>, <code className="bg-card-muted px-1 rounded">nep245:&hellip;</code> (HOT-bridged), or its NEAR-side 1Click id
          <code className="bg-card-muted px-1 rounded">1cs_v1:near:nep141:&hellip;</code>, which is the same balance. A <code className="bg-card-muted px-1 rounded">1cs_v1:</code> id on another chain names a delivery, not a balance: as a
          source it is refused (<code className="bg-card-muted px-1 rounded">unsupported_token</code>); as a destination (<code className="bg-card-muted px-1 rounded">token_out</code>, a withdraw&apos;s delivery) it goes to 1Click as given, and 1Click
          decides which id lands on <code className="bg-card-muted px-1 rounded">intents.near</code>.
        </p>

 <div className="overflow-x-auto mb-4">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
              <tr>
 <th className="px-4 py-2 text-left font-semibold border-b">Refusal (<code>error</code>)</th>
 <th className="px-4 py-2 text-left font-semibold border-b">HTTP</th>
 <th className="px-4 py-2 text-left font-semibold border-b">What it means, and what to do</th>
              </tr>
            </thead>
            <tbody>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono text-xs">unsupported_chain</td>
 <td className="px-4 py-2">400</td>
 <td className="px-4 py-2">The chain is not in the 1Click catalog right now; the message names what is. Do not retry the same request.</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono text-xs">unsupported_token</td>
 <td className="px-4 py-2">400</td>
 <td className="px-4 py-2">The asset is not one this route carries: not in the catalog, no listing of its symbol on that chain, or a <code className="bg-card-muted px-1 rounded">1cs_v1:</code> id on another chain given as a source.</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono text-xs">no_liquidity</td>
 <td className="px-4 py-2">400</td>
 <td className="px-4 py-2">1Click found no route with liquidity for this pair at this amount. Try another amount or route.</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono text-xs">upstream_rejected</td>
 <td className="px-4 py-2">400</td>
 <td className="px-4 py-2">1Click refused on grounds of its own (an amount under the bridge minimum, for one); <code className="bg-card-muted px-1 rounded">message</code> is its text, verbatim. The same request fails the same way again.</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono text-xs">below_min_amount_out</td>
 <td className="px-4 py-2">400</td>
 <td className="px-4 py-2">The fresh quote guarantees less than your <code className="bg-card-muted px-1 rounded">min_amount_out</code>. Nothing was signed. The body carries <code className="bg-card-muted px-1 rounded">quoted_min_amount_out</code>: re-price from it, or lower the floor.</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono text-xs">above_max_amount_in</td>
 <td className="px-4 py-2">400</td>
 <td className="px-4 py-2">An exact output whose fresh quote needs more input than your <code className="bg-card-muted px-1 rounded">max_amount_in</code>. Nothing was signed. The body carries <code className="bg-card-muted px-1 rounded">quoted_amount_in</code>.</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono text-xs">memo_not_supported</td>
 <td className="px-4 py-2">400</td>
 <td className="px-4 py-2">A withdrawal body with <code className="bg-card-muted px-1 rounded">memo</code>. No route delivers a memo or a destination tag to the recipient; do not withdraw to an address that needs one.</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono text-xs">route_unavailable</td>
 <td className="px-4 py-2">503 + <code className="bg-card-muted px-1 rounded">Retry-After</code></td>
 <td className="px-4 py-2">1Click did not answer (a 5xx, a timeout, &ldquo;Failed to get quote&rdquo;). Nothing is known about the route; retry after the header.</td>
              </tr>
              <tr>
 <td className="px-4 py-2 font-mono text-xs">operation_limit_reached</td>
 <td className="px-4 py-2">429 + <code className="bg-card-muted px-1 rounded">Retry-After</code></td>
 <td className="px-4 py-2">The wallet&apos;s custody ceiling: the free tier allows <strong>1000 custody operations per wallet per rolling 24 h</strong>: dry-runs, swap quotes and NEP-413/EVM/Solana signing included; reads are not counted. The body carries <code className="bg-card-muted px-1 rounded">limit</code>, <code className="bg-card-muted px-1 rounded">window</code>, <code className="bg-card-muted px-1 rounded">operation</code> and <code className="bg-card-muted px-1 rounded">retry_after_seconds</code>. Wait it out, or lift it with a subscription on the wallet&apos;s own key: a deposit to the wallet&apos;s own payment key (<code className="bg-card-muted px-1 rounded">create-payment-key</code>, <code className="bg-card-muted px-1 rounded">payment-key/top-up</code>) is counted but never refused by the ceiling.</td>
              </tr>
            </tbody>
          </table>
        </div>
 <p className="text-sm text-muted-foreground mb-4">
 A withdraw dry-run reports a bridge refusal as <code className="bg-card-muted px-1 rounded">would_succeed: false</code> with the same name in <code className="bg-card-muted px-1 rounded">reason</code>; a 1Click that did not answer, or a reached ceiling, is the error itself, since nothing was learned about the route. For a cross-chain withdrawal the dry-run carries the bridge quote as fields, with 1Click&apos;s own values: <code className="bg-card-muted px-1 rounded">amount_in</code>, <code className="bg-card-muted px-1 rounded">min_amount_in</code>, <code className="bg-card-muted px-1 rounded">amount_out</code>, <code className="bg-card-muted px-1 rounded">min_amount_out</code>, <code className="bg-card-muted px-1 rounded">withdraw_fee</code>, <code className="bg-card-muted px-1 rounded">refund_fee</code>, <code className="bg-card-muted px-1 rounded">amount_in_usd</code>, <code className="bg-card-muted px-1 rounded">amount_out_usd</code>, <code className="bg-card-muted px-1 rounded">time_estimate_seconds</code>. Read the fields, not the sentence in <code className="bg-card-muted px-1 rounded">message</code>.
        </p>
 <p className="text-sm text-muted-foreground mb-4">
 A withdraw, swap or <code className="bg-card-muted px-1 rounded">/intents/transfer</code> body with a field the endpoint does not define is <code className="bg-card-muted px-1 rounded">400 bad_request</code> naming the field: a request that moves money never runs with part of it unread.
        </p>

 <div className="bg-destructive/10 border-l-4 border-red-500 p-4 mb-4">
 <p className="text-sm text-foreground font-semibold mb-1"> Only send whitelisted Intents assets &mdash; anything else is lost permanently</p>
 <p className="text-sm text-foreground">
 Deposits only work for assets in the NEAR Intents / 1Click token catalog (<code className="bg-destructive/15 px-1 rounded">GET /wallet/v1/tokens</code>),
            sent on the exact chain the deposit address was issued for. If you send an unsupported token, the wrong token, a token on the wrong chain,
 an NFT, or a native gas coin that is not a listed asset, <strong>it cannot be credited or recovered</strong>. Deposit addresses from
 <code className="bg-destructive/15 px-1 rounded">/wallet/v1/intents/deposit/cross-chain</code> (legacy alias <code className="bg-destructive/15 px-1 rounded">/wallet/v1/deposit-intent</code>) are per-request and expire (30 min) &mdash; never reuse an old one or send after expiry.
          </p>
        </div>
      </section>

      {/* Policy Engine */}
 <section id="policy-engine" className="mb-10 scroll-mt-4">
 <AnchorHeading id="policy-engine">Policy Engine</AnchorHeading>

 <p className="text-foreground mb-4">
          The wallet owner controls the agent&apos;s permissions through a policy &mdash; a set of rules that are encrypted and stored on-chain.
          The policy is decrypted and evaluated inside the TEE on every transaction. The agent cannot bypass or modify it.
        </p>

 <div className="overflow-x-auto mb-4">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
              <tr>
 <th className="px-4 py-2 text-left font-semibold border-b">Rule</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Description</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Example</th>
              </tr>
            </thead>
            <tbody>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Per-transaction limit</td>
 <td className="px-4 py-2">Max amount per single transaction, per token</td>
 <td className="px-4 py-2 font-mono text-xs">native: 10 NEAR, USDT: $1,000</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Hourly limit</td>
 <td className="px-4 py-2">Total spending cap per hour</td>
 <td className="px-4 py-2 font-mono text-xs">*: 50 NEAR/hour</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Daily limit</td>
 <td className="px-4 py-2">Total spending cap per day</td>
 <td className="px-4 py-2 font-mono text-xs">*: 500 NEAR/day</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Monthly limit</td>
 <td className="px-4 py-2">Total spending cap per month</td>
 <td className="px-4 py-2 font-mono text-xs">*: 5,000 NEAR/month</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Address whitelist</td>
 <td className="px-4 py-2">Only allow transfers to approved addresses</td>
 <td className="px-4 py-2 font-mono text-xs">bob.near, dex.near</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Exempt addresses</td>
 <td className="px-4 py-2"><code className="bg-card-muted px-1 rounded">rules.recipients</code>: a payment on NEAR (a transfer, a withdrawal to that account, a transfer inside NEAR Intents) to a listed address is outside the limits, the hourly count and the approvals. The kinds, tokens, address list, hours, capabilities and freeze still apply; a withdrawal to another chain and a contract call to it (a token sent from the wallet&apos;s NEAR account included) are counted. The address must also pass the address list</td>
 <td className="px-4 py-2 font-mono text-xs">the agent&apos;s wallet contract</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Money for calls</td>
 <td className="px-4 py-2"><code className="bg-card-muted px-1 rounded">rules.execution_deposits</code>: what the agent may put on its own payment keys (<code className="bg-card-muted px-1 rounded">create-payment-key</code>, <code className="bg-card-muted px-1 rounded">payment-key/top-up</code>), per transaction, hour, day and month, per token, apart from the limits, which neither count nor cap it. Absent, not capped. While it is set, a contract call that pays into OutLayer is refused, a deposit for <code className="bg-card-muted px-1 rounded">attached_usd</code> included</td>
 <td className="px-4 py-2 font-mono text-xs">$20 a day</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Address blacklist</td>
 <td className="px-4 py-2">Block transfers to specific addresses</td>
 <td className="px-4 py-2 font-mono text-xs">scammer.near</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Time restrictions</td>
 <td className="px-4 py-2">Allow operations only during business hours. <code className="bg-card-muted px-1 rounded">allowed_hours</code> is <code className="bg-card-muted px-1 rounded">[start, end]</code> in UTC, each an hour from 0 to 23, the end not included; a window may run over midnight (<code className="bg-card-muted px-1 rounded">[22, 6]</code>). For the whole day omit it: <code className="bg-card-muted px-1 rounded">[0, 24]</code> is not a window the wallet can read and <code className="bg-card-muted px-1 rounded">[2, 2]</code> holds no hour, and under either nothing is signed. <code className="bg-card-muted px-1 rounded">allowed_days</code> are 1 (Monday) to 7 (Sunday)</td>
 <td className="px-4 py-2 font-mono text-xs">Mon-Fri 9:00-17:00 UTC</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Rate limit</td>
 <td className="px-4 py-2">Max transactions per hour</td>
 <td className="px-4 py-2 font-mono text-xs">60 tx/hour</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Multisig approval</td>
 <td className="px-4 py-2">Require human approval above a threshold</td>
 <td className="px-4 py-2 font-mono text-xs">2-of-3 above $1,000</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Transaction types</td>
 <td className="px-4 py-2">Restrict allowed operations: <code className="bg-card-muted px-1 rounded">transfer</code>, <code className="bg-card-muted px-1 rounded">call</code> (incl. deposits to Intents), <code className="bg-card-muted px-1 rounded">withdraw</code>, <code className="bg-card-muted px-1 rounded">swap</code>, <code className="bg-card-muted px-1 rounded">cross_chain_withdraw</code> (separate, default-deny), <code className="bg-card-muted px-1 rounded">limit_order</code> (separate, default-deny), <code className="bg-card-muted px-1 rounded">delete</code></td>
 <td className="px-4 py-2 font-mono text-xs">call, swap only</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Capabilities</td>
 <td className="px-4 py-2">Opt-in gates for powerful primitives, all <strong>default-deny</strong> under a policy except <code className="bg-card-muted px-1 rounded">sign_message</code> (default-allow): <code className="bg-card-muted px-1 rounded">raw_sign</code> (+ per-chain allowlist; <code className="bg-card-muted px-1 rounded">near</code> only when listed, with or without a policy), <code className="bg-card-muted px-1 rounded">swap</code>, <code className="bg-card-muted px-1 rounded">cross_chain_withdraw</code>, <code className="bg-card-muted px-1 rounded">limit_order</code>, <code className="bg-card-muted px-1 rounded">confidential</code>, <code className="bg-card-muted px-1 rounded">payment_check</code>, <code className="bg-card-muted px-1 rounded">sign_message</code> (+ recipient allowlist), <code className="bg-card-muted px-1 rounded">evm_sign</code> (EVM EIP-712/EIP-191/raw-tx; <strong>default-DENY</strong> — set <code className="bg-card-muted px-1 rounded">allowed:true</code> to permit, with a <code className="bg-card-muted px-1 rounded">raw_tx</code> sub-flag default-OFF), <code className="bg-card-muted px-1 rounded">solana_sign</code> (Solana messages/transactions; same model as <code className="bg-card-muted px-1 rounded">evm_sign</code> — default-DENY with a <code className="bg-card-muted px-1 rounded">raw_tx</code> sub-flag default-OFF), <code className="bg-card-muted px-1 rounded">intents_call</code> (a <code className="bg-card-muted px-1 rounded">call</code> to <code className="bg-card-muted px-1 rounded">intents.near</code> itself, or an Agent Connect promise aimed at it; <strong>denied with or without a policy</strong>: it acts as the wallet&apos;s intents account and can add a key that signs for it outside the TEE for good, so open it only to hand that account over). A wallet with <strong>no policy</strong> is unrestricted, except <code className="bg-card-muted px-1 rounded">intents_call</code>. Each may also set <code className="bg-card-muted px-1 rounded">requires_approval</code></td>
 <td className="px-4 py-2 font-mono text-xs">swap: allowed</td>
              </tr>
              <tr>
 <td className="px-4 py-2 font-semibold">Emergency freeze</td>
 <td className="px-4 py-2">Instantly halt all operations</td>
 <td className="px-4 py-2 font-mono text-xs">One-click from dashboard</td>
              </tr>
            </tbody>
          </table>
        </div>

 <p className="text-foreground mb-4">
 Policies are stored <strong>encrypted on-chain</strong> (on the NEAR blockchain). Only the controller can change them, and the
          TEE evaluates them before every signature, so the API gateway operator cannot tamper with the rules. The gateway keeps a
          readable copy to show the policy to the owner and the agent. The keystore signs, with its key in the OutLayer keystore
          DAO, a statement that a ciphertext encrypts exactly a policy text for the wallet: the dashboard stores a policy only once
          that statement verifies and the text is the policy it built, and shows a stored policy only from the ciphertext it read on
          chain itself.
        </p>

 <p className="text-foreground mb-2">
 <strong>A locked policy.</strong> With <code className="bg-card-muted px-1 rounded">approval.locked</code> set, the policy is
          changed only with its approvers&apos; quorum, counted inside the TEE.
        </p>
        <ul className="list-disc list-inside text-foreground space-y-2 mb-4">
          <li>
            <strong>What waits for the quorum.</strong> Every later write, including the one that clears the lock, every delete,
            and lifting the contract&apos;s freeze. The controller alone can set the lock (a tightening) and cannot lift it.
          </li>
          <li>
            <strong>The approvers.</strong> The controller is not one of them: a lock that names the controller&apos;s account
            among its approvers is refused when it is stored. Only that exact account is refused: an approver account that
            holds the controller&apos;s key votes with it, so name approvers whose keys the controller&apos;s key does not reach.
            A lock already on chain keeps its approvers until its next write.
          </li>
          <li>
            <strong>Two freezes.</strong> The contract&apos;s freeze is the controller&apos;s instant brake. Under a lock the
            controller cannot lift it alone: a policy change the quorum approves lifts it, and the lock stays. A controller
            whose key is stolen freezes first; the thief can freeze again, which leaves the funds safe but stuck until the
            key is replaced. The policy&apos;s own <code className="bg-card-muted px-1 rounded">frozen</code> freezes the wallet too,
            and under a lock setting it and lifting it both wait for the quorum. With a wallet contract the agent has two
            policies, each with its own freeze: <code className="bg-card-muted px-1 rounded">freeze_wallet</code> freezes the
            entry it names, and freezing one leaves the other running. The freeze on Wallets freezes both in one transaction;
            from anywhere else, send one <code className="bg-card-muted px-1 rounded">freeze_wallet</code> action per key in one
            transaction.
          </li>
          <li>
            <strong>Filing an approved change.</strong> Signing a policy for a locked wallet answers 
            <code className="bg-card-muted px-1 rounded">pending_approval</code>; once the threshold is met the signature appears on
            the request and the controller sends it to the contract. File it within a day of the approval&apos;s end: the
            signature carries <code className="bg-card-muted px-1 rounded">valid_until</code>, and the contract refuses it after. Every
            policy write carries a <code className="bg-card-muted px-1 rounded">version</code>, so a signature is good for one write,
            and a freeze or a write in between voids it.
          </li>
          <li>
            <strong>The approver&apos;s page.</strong> It shows the new policy&apos;s text only when the keystore&apos;s statement
            ties it to the hash the vote signs, and offers Approve only when that text and the policy in force check out
            against the chain and the change is for the policy&apos;s next version; otherwise it says why, and a reject is still
            possible. It says when a change unlocks the policy or lifts the controller&apos;s freeze. Votes are bound to the
            state of the policy they were cast over: a write or a freeze after them leaves them counting for nothing.
          </li>
        </ul>

 <p className="text-foreground mb-4">
 <strong>Sponsored storage.</strong> Storing a policy takes a NEAR storage deposit, attached to{' '}
 <code className="bg-card-muted px-1 rounded">store_wallet_policy</code> on the OutLayer contract. When someone else
          pays it for the owner &mdash; a relayer, or an app that funds the owner&apos;s account &mdash; the owner names that
          payer in <code className="bg-card-muted px-1 rounded">storage_refund_to</code> when the policy is created. Every
          refund of the deposit then goes to the payer: the excess at creation, the difference when the policy shrinks, and
          the deposit held when it is deleted (the version record charged with the first policy is not refunded). The owner still updates, freezes and deletes the policy as its controller, but
          cannot change where the deposit goes; only the payer can, with{' '}
 <code className="bg-card-muted px-1 rounded">set_storage_refund_to</code>, for example to hand it to the owner. A payer
          can only be named when the policy is created.{' '}
 <code className="bg-card-muted px-1 rounded">get_wallet_policy</code> shows the payer and the deposit held. Without
          the argument, refunds go to the owner.
        </p>

 <div className="rounded-lg border border-border bg-card-muted p-4 mb-4">
 <p className="text-sm font-semibold text-foreground mb-1">Velocity limits are best-effort under concurrency</p>
 <p className="text-sm text-foreground">
            Per-transaction limits, whitelists, time windows, capabilities, freeze, and the multisig
 trigger are enforced <strong>exactly</strong> inside the TEE on every signature.
 The <strong>cumulative</strong> limits &mdash; daily / hourly / monthly spend and the
 hourly transaction-count (<code>rate_limit</code>) &mdash; are checked against a usage
            counter the API gateway supplies; the TEE keeps no state of its own. If you fire several
 requests <strong>concurrently</strong>, they can each read the same pre-spend counter and
            all pass, so the cumulative caps may be exceeded by the in-flight batch (e.g. a
            &ldquo;60&nbsp;tx/hour&rdquo; cap could admit a few extra under a burst). Single-threaded
            agents (one request at a time) are unaffected.
          </p>
 <p className="text-sm text-foreground mt-2">
 If exact cumulative enforcement matters to you, either <strong>serialize</strong> your
            agent&rsquo;s spending requests (don&rsquo;t issue the next until the previous returns),
 or leave a <strong>safety margin</strong> in the limit to absorb the maximum number of
            requests you might have in flight at once. For hard stops use the per-transaction limit,
            multisig, or freeze &mdash; those are exact.
          </p>
        </div>

 <h4 className="text-base font-semibold mt-6 mb-2">What the counters are fed</h4>
 <p className="text-foreground mb-3">
 Two rules decide what a call costs you against the cumulative caps, and neither is
          guessable from the outside.
        </p>
 <p className="text-foreground mb-3">
 <strong>The attached deposit is the spend.</strong> A call that attaches 0.1 NEAR and costs
 0.0025 spends <strong>0.1</strong> against your daily and hourly caps. Most contracts refund
          the unused part, and the refund is <em>not</em> credited back &mdash; attach what you mean
          to spend. The same holds for a call that fails: the protocol returns the deposit, the
          counter keeps it. This is deliberate, and it errs the safe way: a limit that under-counts
          stops being a limit.
        </p>
 <p className="text-foreground mb-3">
 <strong>A 1-yoctoNEAR marker is not a spend.</strong> The single yocto a payable method
          requires is protocol overhead, and it is deducted before anything is counted &mdash; so a
          token transfer through a bound account moves the token and nothing native. That also
          decides what <code className="bg-card-muted px-1 rounded">rate_limit.max_per_hour</code>{' '}
          counts: it counts <strong>money movements</strong>, not requests. A token transfer is one.
          A request moving NEAR <em>and</em> a token is two. A request the chain refused is still
          one &mdash; the cap is on what reached the chain, not on what succeeded, or a caller
          could walk past it by failing on purpose. A request refused <em>before</em> it was sent
          &mdash; by this policy, or by a pre-flight check &mdash; costs nothing at all.
        </p>

 <h3 className="text-lg font-semibold mt-6 mb-2">Example Policy</h3>
        <SyntaxHighlighter language="json" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`{
  "rules": {
    "transaction_types": ["transfer", "call", "withdraw", "swap", "delete"],
    "allowed_tokens": ["*"],
    "addresses": {
      "mode": "whitelist",
      "list": ["bob.near", "dex.near"]
    },
    "limits": {
      "per_transaction": { "native": "10000000000000000000000000" },
      "daily": { "*": "100000000000000000000000000" },
      "hourly": { "*": "50000000000000000000000000" }
    },
    "rate_limit": { "max_per_hour": 60 },
    "time_restrictions": {
      "timezone": "UTC",
      "allowed_hours": [9, 17],
      "allowed_days": [1, 2, 3, 4, 5]
    }
  },
  "approval": {
    "threshold": { "required": 2 },
    "approvers": [
      { "id": "alice.near", "role": "admin",  "pubkey": "ed25519:<base58>" },
      { "id": "bob.near",   "role": "signer", "pubkey": "ed25519:<base58>" },
      { "id": "carol.near", "role": "signer" }
    ]
  },
  "capabilities": {
    "raw_sign":     { "allowed": false, "chains": ["ethereum", "solana"], "requires_approval": true },
    "confidential": { "allowed": false },
    "sign_message": { "allowed": true,  "allowed_recipients": [] },
    "swap":         { "allowed": false },
    "cross_chain_withdraw": { "allowed": false },
    "limit_order":  { "allowed": false },
    "payment_check": { "allowed": false },
    "evm_sign":     { "allowed": true,  "raw_tx": false },
    "solana_sign":  { "allowed": false, "raw_tx": false },
    "intents_call": { "allowed": false }
  }
}`}
        </SyntaxHighlighter>
      </section>

      {/* Multisig */}
 <section id="multisig" className="mb-10 scroll-mt-4">
 <AnchorHeading id="multisig">Multisig Approval</AnchorHeading>

 <p className="text-foreground mb-4">
          On a wallet with an approval threshold, fund-moving operations go into a pending state.
          Designated approvers sign the request using their NEAR wallet (NEP-413 signature). Once the required number of signatures is collected, the transaction executes automatically.
        </p>

 <p className="text-foreground mb-4">
          An approver is a NEAR account. A <code className="bg-card-muted px-1 rounded">pubkey</code> in its
          policy entry pins it to that key: only a signature by it counts. Without one, any full-access key of the
          account can sign, and the key is checked on chain when the vote arrives and again before anything
          executes. A vote from an account the policy does not name is refused when it arrives
          (<code className="bg-card-muted px-1 rounded">403 not_approver</code>) and never counts.
        </p>

 <p className="text-foreground mb-4">
          An approver can also be an account <strong>without access keys</strong>: a wallet contract owned by an
          EVM key or a passkey. Such an approver votes through its wallet&apos;s own app, which sends{' '}
 <code className="bg-card-muted px-1 rounded">{'{account_id, authorization}'}</code> to the same{' '}
 <code className="bg-card-muted px-1 rounded">approve</code> and <code className="bg-card-muted px-1 rounded">reject</code>{' '}
          endpoints. The authorization is checked by calling the approver&apos;s own contract, which must resolve
          it to the exact vote string below; the keystore makes the same call again before signing. Only wallet
          builds this deployment lists can vote this way, and an approver with a pinned{' '}
 <code className="bg-card-muted px-1 rounded">pubkey</code> never can.
        </p>

 <div className="bg-card-muted border-l-4 border-border p-4 mb-4">
 <p className="text-sm text-foreground">
 <strong>Multisig also covers NEAR Intents operations.</strong> On a multisig wallet, a
 swap &mdash; or any NEAR Intents <em>Trusted</em> operation (<code className="bg-card-muted px-1 rounded">swap</code>,
 <code className="bg-card-muted px-1 rounded">confidential</code>, <code className="bg-card-muted px-1 rounded">cross_chain_withdraw</code>, <code className="bg-card-muted px-1 rounded">limit_order</code>) &mdash;
 executes only after the required approvers confirm it. Approval controls <em>whether</em> the
            operation happens: the TEE verifies the approver signatures and pins the signed message to the intents verifier. It does
 <strong>not</strong> itself re-check the token or amount &mdash; for these Trusted operations the
            gateway builds the 1Click artifact (quote &rarr; deposit address) at execution and the TEE signs it,
            trusting the gateway to have built it from the approved operation. The off-chain destination (the
            1Click deposit address) is the same way: provided by the gateway at execution and
 <strong>not independently verifiable</strong> by the TEE. So a compromised gateway could substitute
            the token, amount, or routing after approval &mdash; the on-chain guarantees are the recipient pin
            and the approver signatures, not the value terms (a documented tradeoff).
 Claimable links (<code className="bg-card-muted px-1 rounded">payment_check</code>) are held to the same threshold:
            the check is created <code className="bg-card-muted px-1 rounded">pending_approval</code> with its key, its account stays empty, and it is funded
            once the approvers confirm; a <code className="bg-card-muted px-1 rounded">batch-create</code> on such a wallet is refused.
          </p>
        </div>

 <h3 id="approval-rules" className="text-xl font-semibold text-foreground mt-8 mb-3 scroll-mt-4">When an operation waits</h3>
 <p className="text-foreground mb-3">
          With a threshold set, every operation that moves money waits, except the types listed in{' '}
 <code className="bg-card-muted px-1 rounded">approval.excluded_types</code>. Two rules narrow or widen that:
        </p>
        <SyntaxHighlighter language="json" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`{
  "rules": {
    "addresses": { "mode": "whitelist", "list": ["owner.near"], "unlisted": "ask" },
    "limits": { "daily": { "nep141:<usdc>": "300000000" } }
  },
  "approval": {
    "threshold": { "required": 1 },
    "approvers": [{ "id": "owner.near", "role": "admin" }],
    "auto_up_to": { "daily": { "nep141:<usdc>": "50000000" } }
  }
}`}
        </SyntaxHighlighter>
 <ul className="list-disc list-inside text-foreground mt-3 mb-4 space-y-2">
          <li>
 <code className="bg-card-muted px-1 rounded">approval.auto_up_to</code> &mdash; per window
            (<code className="bg-card-muted px-1 rounded">hourly</code>, <code className="bg-card-muted px-1 rounded">daily</code>,{' '}
 <code className="bg-card-muted px-1 rounded">monthly</code>) and token, the total that leaves without the approvers. It covers three operations: a native NEAR transfer from the wallet&apos;s
            account (token <code className="bg-card-muted px-1 rounded">native</code>), a withdrawal out of NEAR Intents and a
            transfer inside NEAR Intents. A token other than NEAR is therefore covered only when it leaves the wallet&apos;s
            Intents balance: sent from the wallet&apos;s NEAR account it is a contract call, which always waits. NEAR inside
            Intents is wNEAR, <code className="bg-card-muted px-1 rounded">nep141:wrap.near</code>, and needs its own entry &mdash;
            in <code className="bg-card-muted px-1 rounded">rules.limits</code> as well. For example,{' '}
 <code className="bg-card-muted px-1 rounded">{'"daily": { "native": "…", "nep141:wrap.near": "…", "nep141:<usdc>": "…" }'}</code>{' '}
            sets NEAR on the account, NEAR inside Intents and USDC inside Intents apart. On the policy page the NEAR row is{' '}
 <code className="bg-card-muted px-1 rounded">native</code>; wNEAR and USDC are added in &quot;How much?&quot;.
            Such an operation runs at once while what the wallet already spent in the token in that window, plus this amount, is at most the entry;
            the payment that would cross it waits. Above: $50 of USDC a day without asking, up to $300 a day with approval,
            nothing past that. The windows are the limits&apos; own &mdash; the clock hour, the UTC day, the calendar month &mdash;
            and count what the limits count, approved payments included. A token with no entry always waits; there is no{' '}
 <code className="bg-card-muted px-1 rounded">*</code>. Every other operation is outside this rule and waits as before: swaps, limit orders, payment checks,
            confidential flows, sends to another chain, contract calls, account deletion. An approval never raises a limit.
          </li>
          <li>
 <code className="bg-card-muted px-1 rounded">rules.addresses.unlisted: &quot;ask&quot;</code> &mdash; under a whitelist, a payment to
            an address off the list waits for the approvers instead of being refused, however small its amount; its type, its
            token and the limits still refuse it first. Only a payment is
            asked about; the table below is the whole rule. The approver signs over the exact address. Approving pays it once and does not list it; the approval page offers to add it,
            which is a policy change of its own. It needs a threshold and enough named approvers to meet it, or the policy is
            not stored. Addresses inside a <code className="bg-card-muted px-1 rounded">w_execute_extension</code> request are refused as before.
          </li>
        </ul>
 <div className="overflow-x-auto mb-4">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
              <tr>
 <th className="px-4 py-2 text-left font-semibold border-b">Aimed at an address off the list</th>
 <th className="px-4 py-2 text-left font-semibold border-b">With <code>unlisted: &quot;ask&quot;</code></th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b">
 <td className="px-4 py-2"><code className="bg-card-muted px-1 rounded">transfer</code> <span className="text-muted-foreground">(native NEAR)</span></td>
 <td className="px-4 py-2 text-foreground">waits for approval</td>
              </tr>
              <tr className="border-b">
 <td className="px-4 py-2"><code className="bg-card-muted px-1 rounded">withdraw</code> <span className="text-muted-foreground">(out of NEAR Intents)</span></td>
 <td className="px-4 py-2 text-foreground">waits for approval</td>
              </tr>
              <tr className="border-b">
 <td className="px-4 py-2"><code className="bg-card-muted px-1 rounded">intents_transfer</code> <span className="text-muted-foreground">(inside NEAR Intents)</span></td>
 <td className="px-4 py-2 text-foreground">waits for approval</td>
              </tr>
              <tr className="border-b">
 <td className="px-4 py-2"><code className="bg-card-muted px-1 rounded">cross_chain_withdraw</code> <span className="text-muted-foreground">(to another chain; its capability must be on)</span></td>
 <td className="px-4 py-2 text-foreground">waits for approval</td>
              </tr>
              <tr className="border-b">
 <td className="px-4 py-2"><code className="bg-card-muted px-1 rounded">call</code> <span className="text-muted-foreground">(a contract call, w_execute_extension and the accounts inside it included)</span></td>
 <td className="px-4 py-2 text-foreground">refused</td>
              </tr>
              <tr className="border-b">
 <td className="px-4 py-2"><code className="bg-card-muted px-1 rounded">delete</code> <span className="text-muted-foreground">(the beneficiary)</span></td>
 <td className="px-4 py-2 text-foreground">refused</td>
              </tr>
              <tr className="border-b">
 <td className="px-4 py-2"><code className="bg-card-muted px-1 rounded">limit_order</code> <span className="text-muted-foreground">(the recipient)</span></td>
 <td className="px-4 py-2 text-foreground">refused</td>
              </tr>
              <tr className="border-b">
 <td className="px-4 py-2"><code className="bg-card-muted px-1 rounded">intents_storage_deposit</code> <span className="text-muted-foreground">(the token contract)</span></td>
 <td className="px-4 py-2 text-foreground">refused</td>
              </tr>
              <tr className="border-b">
 <td className="px-4 py-2"><code className="bg-card-muted px-1 rounded">confidential</code> <span className="text-muted-foreground">(the recipient)</span></td>
 <td className="px-4 py-2 text-foreground">refused</td>
              </tr>
            </tbody>
          </table>
        </div>
 <p className="text-foreground mb-4">
          Both are evaluated in the enclave. The amount rule reads the same spend counters as the daily limit, which the
          service keeps and supplies with each request; when they cannot be read, nothing runs without the approvers.
        </p>

        <SyntaxHighlighter language="text" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`Agent: POST /wallet/v1/intents/withdraw { amount: "$5,000" }
  -> Response: { status: "pending_approval", required: 2, approved: 0 }

Approver 1: Signs approval via NEAR wallet (dashboard)
  -> { approved: 1, required: 2 }

Approver 2: Signs approval via NEAR wallet (dashboard)
  -> Threshold met -> auto-execute -> { status: "success", tx_hash: "..." }`}
        </SyntaxHighlighter>

 <div className="overflow-x-auto mt-4 mb-4">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
              <tr>
 <th className="px-4 py-2 text-left font-semibold border-b">Who</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Approve operations</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Change the policy</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Freeze the wallet</th>
              </tr>
            </thead>
            <tbody>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">The owner <span className="font-normal text-muted-foreground">(the NEAR account that stored the policy)</span></td>
 <td className="px-4 py-2 text-foreground">only if also an approver, and never under a lock</td>
 <td className="px-4 py-2 text-foreground">&#10003; (a locked policy: only with the approvers&apos; quorum)</td>
 <td className="px-4 py-2 text-foreground">&#10003;</td>
              </tr>
              <tr>
 <td className="px-4 py-2 font-semibold">An approver <span className="font-normal text-muted-foreground">(any account the policy lists)</span></td>
 <td className="px-4 py-2 text-foreground">&#10003;</td>
 <td className="px-4 py-2 text-foreground">votes on a change to a locked policy</td>
 <td className="px-4 py-2 text-destructive-text">&#10007;</td>
              </tr>
            </tbody>
          </table>
        </div>
 <p className="text-foreground mb-4">
          All approvers are equal. An approver entry may carry a <code className="bg-card-muted px-1 rounded">role</code>{' '}
          (<code className="bg-card-muted px-1 rounded">admin</code>, <code className="bg-card-muted px-1 rounded">signer</code>): it is a label
          stored with the policy and nothing reads it.
        </p>

 <h3 id="verify-approval" className="text-xl font-semibold text-foreground mt-8 mb-3 scroll-mt-4">What you sign when you approve</h3>
 <p className="text-foreground mb-3">
 <em>&ldquo;When I sign a confirmation of my agent&apos;s action, I want to be sure the request came from the
          TEE.&rdquo;</em> The direct answer: a request never comes <em>from</em> the TEE. It comes from your
          agent, through our server, and no signature could tell you otherwise &mdash; anyone able to submit an
          operation would receive the same &ldquo;genuine&rdquo; stamp. What the TEE guarantees is the part that
          matters: <strong>nothing executes unless your policy allows it and your approvers signed this exact
          operation.</strong> So you do not need to trust where a request came from &mdash; only to read the
          operation in front of you. Four things make that true:
        </p>
 <ol className="list-decimal list-inside space-y-2 text-foreground mb-4">
          <li><strong>Your signature is bound to the operation itself.</strong> A vote signs{' '}
            <code className="bg-card-muted px-1 rounded">{'approve:{approval_id}:{wallet_pubkey}:{request_hash}:{valid_until}'}</code>, where{' '}
            <code className="bg-card-muted px-1 rounded">request_hash</code> is the SHA-256 of the operation in canonical form (recipient, token,
            amount, and for an order its output terms and recipient type) and{' '}
            <code className="bg-card-muted px-1 rounded">valid_until</code> is the end of the approval, 24 hours after it was opened. It cannot be
            replayed for another wallet or under the wallet&apos;s other policy (<code className="bg-card-muted px-1 rounded">wallet_pubkey</code> is
            the key of the policy the approval is about), stretched to another operation, or used after its approval has ended (by the keystore&apos;s
            clock, which its host supplies). Until then it
            counts: within that day a compromised API could present the same votes again and have the same operation signed
            more than once, each time within the per-transaction limit. A wallet contract&apos;s operation is signed once.</li>
          <li><strong>Your browser checks that before you can sign.</strong> The approvals page hashes the
            canonical operation itself and compares it with the hash you are about to sign. What is on screen is
            the parse of that exact string. If they differ &mdash; or the operation is missing &mdash; Approve is
            disabled. So the operation you read is the one your signature covers, whatever the agent or the
            server claims. (That check is this site&apos;s code; the command at the end of this section does
            the same without it.)</li>
          <li><strong>The TEE decides again at execution.</strong> Inside Intel TDX the keystore decrypts your
            policy (stored encrypted on chain; nothing else can read it), evaluates the operation against it
            once more, and verifies that enough signatures from the approvers <em>your policy names</em> cover{' '}
            <em>this</em> hash. Only then does it sign. An operation your policy forbids is refused however many
            approvals it carries.</li>
          <li><strong>The keystore itself is verifiable.</strong> Its TDX measurements are approved on chain by
            the keystore DAO, and its master secret is released only to an approved measurement &mdash; see{' '}
            <Link href="/docs/trust-verification#ckd" className="text-accent-text hover:underline">Trust &amp; Verification</Link>.</li>
        </ol>
 <p className="text-foreground mb-3">
          The consequence: a request that somebody <em>invented</em> has exactly the power of a genuine one &mdash;
          none beyond what your policy allows and you knowingly approved. There is nothing a forged request can
          make the wallet do that a real one could not.
        </p>
 <p className="text-foreground mb-3">
 <strong>What this does not cover.</strong> The agent chose the operation; approving is your judgement of
          it. Judge the operation shown, not any text the agent attached to it. And for the NEAR Intents{' '}
          <em>Trusted</em> operations described above, the off-chain routing is built at execution time.
        </p>
 <p className="text-foreground mb-2">Check the hash yourself, without this site:</p>
        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.8rem' }}>
{`A=https://api.outlayer.ai/wallet/v1/approval/$APPROVAL_ID
curl -s $A | jq -j .op_canonical | shasum -a 256   # the hash of the operation
curl -s $A | jq -r .request_hash                   # the hash your vote signs — must be equal`}
        </SyntaxHighlighter>
      </section>

      {/* Quick Start */}
 <section id="quick-start" className="mb-10 scroll-mt-4">
 <AnchorHeading id="quick-start">Quick Start</AnchorHeading>

 <h3 className="text-lg font-semibold mt-2 mb-2">1. Register a wallet</h3>
        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`curl -s -X POST https://api.outlayer.ai/register

# Response:
# {
#   "api_key": "wk_15807dbda492...",
#   "near_account_id": "36842e2f73d0...",
#   "handoff_url": "https://app.outlayer.ai/wallet?key=wk_..."
# }`}
        </SyntaxHighlighter>
 <p className="text-sm text-muted-foreground mt-1 mb-4">The <code className="bg-card-muted px-1 rounded">api_key</code> is shown only once. Store it securely.</p>

 <h3 className="text-lg font-semibold mt-4 mb-2">2. Get address</h3>
        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`# NEAR address (wallet identity; chain=near only — native ETH/SOL
# addresses are not issued, see Multi-Chain Support above)
curl -s -H "Authorization: Bearer $API_KEY" \\
  "https://api.outlayer.ai/wallet/v1/address?chain=near"

# To fund from another chain, request a cross-chain deposit address
# (via 1Click / NEAR Intents). Pass a defuse \`source_asset\` from
# GET /wallet/v1/tokens — the source chain is derived from its prefix
# (e.g. \`eth-…\` → Ethereum).
#  Only send the exact whitelisted token on the exact chain below —
#    any other asset sent to this address is lost permanently.
# (Legacy alias /wallet/v1/deposit-intent still works.)
curl -s -X POST -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $API_KEY" \\
  -d '{"source_asset":"nep141:eth-0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48.omft.near","amount":"10000000"}' \\
  "https://api.outlayer.ai/wallet/v1/intents/deposit/cross-chain"

# Returned \`deposit_address\` format depends on the source chain:
# NEAR — 64-char hex implicit account; EVM — 0x + 40 hex;
# Solana — base58; Bitcoin — bc1…/1…/3….
# For NEAR-source funds prefer POST /wallet/v1/intents/deposit
# (one direct ft_transfer_call, ~3s, no solver hop).`}
        </SyntaxHighlighter>

 <h3 className="text-lg font-semibold mt-4 mb-2">3. Check balance</h3>
        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`# Native NEAR balance
curl -s -H "Authorization: Bearer $API_KEY" \\
  "https://api.outlayer.ai/wallet/v1/balance?chain=near"

# FT token balance (e.g. USDT)
curl -s -H "Authorization: Bearer $API_KEY" \\
  "https://api.outlayer.ai/wallet/v1/balance?chain=near&token=usdt.tether-token.near"`}
        </SyntaxHighlighter>

 <h3 className="text-lg font-semibold mt-4 mb-2">4. Transfer NEAR</h3>
        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`curl -s -X POST -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $API_KEY" \\
  -d '{"to":"bob.near","amount":"1000000000000000000000000"}' \\
  "https://api.outlayer.ai/wallet/v1/transfer"`}
        </SyntaxHighlighter>

 <h3 className="text-lg font-semibold mt-4 mb-2">5. Swap tokens</h3>
        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`# Swap wNEAR -> USDT (handles deposit, storage, and settlement automatically)
curl -s -X POST -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $API_KEY" \\
  -d '{"token_in":"nep141:wrap.near","token_out":"nep141:usdt.tether-token.near","amount_in":"1000000000000000000000000"}' \\
  "https://api.outlayer.ai/wallet/v1/intents/swap"

# Receive exactly 0.1 wNEAR, spending at most 0.30 USDC:
curl -s -X POST -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $API_KEY" \\
  -d '{"token_in":"nep141:17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1","token_out":"nep141:wrap.near","amount_out":"100000000000000000000000","max_amount_in":"300000"}' \\
  "https://api.outlayer.ai/wallet/v1/intents/swap"`}
        </SyntaxHighlighter>
 <p className="text-foreground mt-3 mb-2">
 A swap is sized by its input (<code className="bg-card-muted px-1 rounded">amount_in</code>, with an optional <code className="bg-card-muted px-1 rounded">min_amount_out</code> floor) or by its output (<code className="bg-card-muted px-1 rounded">amount_out</code> with <code className="bg-card-muted px-1 rounded">max_amount_in</code>). The swap takes a fresh quote and holds your bound to it before anything is signed: the floor to the output 1Click <strong>guarantees</strong> (<code className="bg-card-muted px-1 rounded">min_amount_out</code> of a quote, 1% under its <code className="bg-card-muted px-1 rounded">amount_out</code> estimate), the ceiling to the input the quote needs. Leave the market room between a preview and your bound; a miss is <code className="bg-card-muted px-1 rounded">below_min_amount_out</code> or <code className="bg-card-muted px-1 rounded">above_max_amount_in</code> with the quote&apos;s figure, and nothing moves. On an exact output the unused input returns to the wallet, and your spending limit counts <code className="bg-card-muted px-1 rounded">max_amount_in</code>. The wallet must hold the whole <code className="bg-card-muted px-1 rounded">max_amount_in</code>, not only the quoted input. Every amount is decimal digits only: no sign, no leading zero.
        </p>

 <h3 className="text-lg font-semibold mt-4 mb-2">6. Call a NEAR contract</h3>
        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`curl -s -X POST -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $API_KEY" \\
  -d '{"receiver_id":"wrap.near","method_name":"near_deposit","args":{},"deposit":"10000000000000000000000"}' \\
  "https://api.outlayer.ai/wallet/v1/call"`}
        </SyntaxHighlighter>

 <p className="text-foreground mt-2">
 If the transaction is broadcast but its execution <em>reverts on-chain</em> (contract panic,
 out of gas), the response is <strong>HTTP 422</strong> with
 <code className="bg-card-muted px-1 rounded">error: onchain_tx_failed</code>, the decoded
 execution error, and the real <code className="bg-card-muted px-1 rounded">tx_hash</code> &mdash;
 the transaction <em>is</em> on chain, so do <strong>not</strong> retry it. Same contract on
 <code className="bg-card-muted px-1 rounded">/transfer</code>,
 <code className="bg-card-muted px-1 rounded">/delete</code>,
 <code className="bg-card-muted px-1 rounded">/storage-deposit</code> and
 <code className="bg-card-muted px-1 rounded">/intents/deposit</code>.
 For operations that go through <strong>multisig approval</strong>, execution happens in the
          background after the threshold is met &mdash; a revert there surfaces as
 <code className="bg-card-muted px-1 rounded">status: "failed"</code> via
 <code className="bg-card-muted px-1 rounded">GET /wallet/v1/requests/&#123;id&#125;</code> and the
 <code className="bg-card-muted px-1 rounded">request_completed</code> webhook, not as a
          synchronous 422.
        </p>
        <p className="text-sm text-foreground mt-3">
          A webhook sent to the <code className="bg-card-muted px-1 rounded">webhook_url</code> of the policy is signed by
          OutLayer (<code className="bg-card-muted px-1 rounded">X-Webhook-Signature-Ed25519</code>). Verify it with the public
          keys of <code className="bg-card-muted px-1 rounded">GET /wallet/v1/webhook-keys</code>, as described under{' '}
          <Link href="/docs/tasks#events" className="text-accent-text underline">
            Being told
          </Link>
          , and check that <code className="bg-card-muted px-1 rounded">X-Wallet-Id</code> is your wallet&apos;s id: a
          signature says OutLayer sent the event, not that it is about your wallet. Where money depends on it, read the
          request (<code className="bg-card-muted px-1 rounded">GET /wallet/v1/requests/&#123;id&#125;</code>) before acting.
        </p>

 <h3 className="text-lg font-semibold mt-4 mb-2">7. Withdraw (gasless cross-chain via Intents)</h3>
        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`# Tokens must be in Intents balance first (use /intents/deposit or /swap).
# Only whitelisted Intents assets can be withdrawn (see GET /wallet/v1/tokens).

# Withdraw NATIVE NEAR (default for chain=near): intents.near unwraps your wNEAR
# and sends native NEAR. Gasless, and the recipient needs NO wrap.near storage.
# amount is in yoctoNEAR (24 decimals) — 1 NEAR = 1000000000000000000000000.
curl -s -X POST -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $API_KEY" \\
  -d '{"to":"receiver.near","amount":"1000000000000000000000000","token":"near","chain":"near"}' \\
  "https://api.outlayer.ai/wallet/v1/intents/withdraw"

# Withdraw wNEAR (NEP-141) instead — explicit opt-in; recipient must be
# storage-registered on wrap.near (POST /wallet/v1/storage-deposit):
curl -s -X POST -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $API_KEY" \\
  -d '{"to":"receiver.near","amount":"1000000000000000000000000","token":"nep141:wrap.near","chain":"near"}' \\
  "https://api.outlayer.ai/wallet/v1/intents/withdraw"

# Withdraw USDT (NEP-141) to a NEAR account (recipient must have usdt storage):
curl -s -X POST -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $API_KEY" \\
  -d '{"to":"receiver.near","amount":"1000000","token":"usdt.tether-token.near","chain":"near"}' \\
  "https://api.outlayer.ai/wallet/v1/intents/withdraw"

# Withdraw cross-chain to an external address (1Click bridges + delivers native):
curl -s -X POST -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $API_KEY" \\
  -d '{"to":"0xRecipient...","amount":"1000000","token":"usdt.tether-token.near","chain":"ethereum"}' \\
  "https://api.outlayer.ai/wallet/v1/intents/withdraw"

# Pay an invoice: the recipient receives exactly 0.30 USDC on Solana, the wallet spends at most 0.50.
curl -s -X POST -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $API_KEY" \\
  -d '{"to":"<solana address>","amount_out":"300000","max_amount_in":"500000","token":"nep141:17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1","chain":"solana","async":true}' \\
  "https://api.outlayer.ai/wallet/v1/intents/withdraw"`}
        </SyntaxHighlighter>

 <p className="text-foreground mt-3 mb-2">
 <strong>What leaves and what arrives.</strong> <code className="bg-card-muted px-1 rounded">amount</code> is what leaves the wallet: the recipient gets it less the bridge&apos;s fees, and on a chain that charges to open the recipient&apos;s account (a fresh Solana token account, about 0.18 USDC) that cost comes out of it too. On a cross-chain withdrawal you can fix what arrives instead: <code className="bg-card-muted px-1 rounded">amount_out</code> with <code className="bg-card-muted px-1 rounded">max_amount_in</code> delivers exactly <code className="bg-card-muted px-1 rounded">amount_out</code>, sends the fresh quote&apos;s <code className="bg-card-muted px-1 rounded">amount_in</code>, and 1Click returns the unused input to the wallet. A quote that needs more than the ceiling is refused before signing (<code className="bg-card-muted px-1 rounded">above_max_amount_in</code>). Your policy, spending limits and approvers judge <code className="bg-card-muted px-1 rounded">max_amount_in</code>, and the limit counts it. With <code className="bg-card-muted px-1 rounded">amount</code>, an optional <code className="bg-card-muted px-1 rounded">min_amount_out</code> is the least the recipient may receive, held to the quote&apos;s guarantee (<code className="bg-card-muted px-1 rounded">below_min_amount_out</code>). Price either with <code className="bg-card-muted px-1 rounded">/intents/withdraw/dry-run</code> first, and leave the market room between the preview and your bound. A withdrawal on NEAR delivers <code className="bg-card-muted px-1 rounded">amount</code> exactly and takes neither. The balance must cover the whole <code className="bg-card-muted px-1 rounded">max_amount_in</code>. A request refused at its quote after the call returned (an <code className="bg-card-muted px-1 rounded">async</code> withdrawal, an approved request) ends <code className="bg-card-muted px-1 rounded">failed</code> with <code className="bg-card-muted px-1 rounded">result.error_code</code> and the quote&apos;s figure; nothing moved.
        </p>
 <p className="text-foreground mt-3 mb-2">
 <strong>No memo, no destination tag.</strong> A withdrawal delivers neither, on any chain, and a body with <code className="bg-card-muted px-1 rounded">memo</code> is refused (<code className="bg-card-muted px-1 rounded">memo_not_supported</code>). Do not withdraw to an exchange address that needs one. The request&apos;s <code className="bg-card-muted px-1 rounded">result.quote</code> is the quote the withdrawal ran with, and <code className="bg-card-muted px-1 rounded">result.refunded_amount</code> what 1Click returned.
        </p>

 <p className="text-foreground mt-3 mb-2">
 <strong>Cross-chain withdrawals: prefer <code className="bg-card-muted px-1 rounded">&quot;async&quot;: true</code>.</strong>          The 1Click bridge can take longer than the synchronous response window, so add <code className="bg-card-muted px-1 rounded">&quot;async&quot;: true</code> to the body. The call then returns
 immediately with <code className="bg-card-muted px-1 rounded">status: &quot;processing&quot;</code> and a <code className="bg-card-muted px-1 rounded">poll_url</code>; poll <code className="bg-card-muted px-1 rounded">GET /wallet/v1/requests/&#123;request_id&#125;</code> until terminal.
 Same-chain NEAR usually settles in seconds, so <code className="bg-card-muted px-1 rounded">async</code> is optional there; when the solver relay is slow a synchronous call still answers <code className="bg-card-muted px-1 rounded">processing</code> with a <code className="bg-card-muted px-1 rounded">poll_url</code>, so branch on the status and poll it.
 A withdrawal runs to its outcome even if your client disconnects. Send <code className="bg-card-muted px-1 rounded">X-Answer-Within: &lt;seconds&gt;</code> (0–80) below your own timeout, and the call answers <code className="bg-card-muted px-1 rounded">processing</code> with a <code className="bg-card-muted px-1 rounded">request_id</code> and <code className="bg-card-muted px-1 rounded">poll_url</code> within that many seconds; without it, give a synchronous call at least 90&nbsp;s. If your client gives up first, re-send with the same <code className="bg-card-muted px-1 rounded">X-Idempotency-Key</code> rather than submitting a new withdrawal: the answer is <code className="bg-card-muted px-1 rounded">duplicate_idempotency_key</code> (HTTP 200) carrying the request it belongs to — <code className="bg-card-muted px-1 rounded">request_id</code>, <code className="bg-card-muted px-1 rounded">status</code>, <code className="bg-card-muted px-1 rounded">poll_url</code> — and nothing runs twice.
        </p>

 <div className="bg-card-muted border-l-4 border-border p-4 mb-4">
 <p className="text-sm text-foreground mb-1">
 <strong>Status values (exact).</strong> The withdraw/swap row returned by <code className="bg-card-muted px-1 rounded">GET /wallet/v1/requests/&#123;id&#125;</code> holds only these <code className="bg-card-muted px-1 rounded">status</code> strings: <code className="bg-card-muted px-1 rounded">processing</code> (keep polling), <code className="bg-card-muted px-1 rounded">success</code>, <code className="bg-card-muted px-1 rounded">failed</code> (a 1Click refund/expiry is normalized to <code className="bg-card-muted px-1 rounded">failed</code>; reason in <code className="bg-card-muted px-1 rounded">result.reason</code>), and <code className="bg-card-muted px-1 rounded">needs_review</code>. On a multisig wallet the submit can
 return <code className="bg-card-muted px-1 rounded">pending_approval</code> / <code className="bg-card-muted px-1 rounded">approved</code> / <code className="bg-card-muted px-1 rounded">rejected</code> instead. Do <strong>not</strong> invent synonym
 sets (<code className="bg-card-muted px-1 rounded">settled</code>/<code className="bg-card-muted px-1 rounded">completed</code>/&hellip;) — none of those are emitted.
          </p>
 <p className="text-sm text-foreground">
 <strong><code className="bg-card-muted px-1 rounded">needs_review</code> is terminal but special:</strong>            execution was interrupted or unresolved and the fund state is unknown. Surface it as &ldquo;needs manual
 review&rdquo; &mdash; <strong>do not auto-retry</strong> (the transfer may have fired, so a retry can
            double-spend). Without handling it you would poll forever.
          </p>
        </div>

 <h3 className="text-lg font-semibold mt-4 mb-2">8. Transfer inside Intents (to another account)</h3>
 <p className="text-foreground mb-2">
 Move a token from your Intents balance to <strong>another account&apos;s</strong> Intents balance, gasless, staying <strong>inside</strong> <code className="bg-card-muted px-1 rounded">intents.near</code> &mdash; the recipient is credited there, nothing lands on the public chain. This is <strong>not</strong> a withdrawal: use it when the recipient also holds an Intents balance (e.g. another OutLayer custody wallet); use <code className="bg-card-muted px-1 rounded">/intents/withdraw</code> to deliver to a plain on-chain account instead. NEAR-only (no <code className="bg-card-muted px-1 rounded">chain</code> field); <code className="bg-card-muted px-1 rounded">token</code> is required (to send NEAR, transfer <code className="bg-card-muted px-1 rounded">nep141:wrap.near</code>). The recipient need not exist on-chain.
        </p>
        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`# Transfer 1 USDT to another account's Intents balance (gasless, stays inside Intents):
curl -s -X POST -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $API_KEY" \\
  -d '{"to":"partner.near","amount":"1000000","token":"nep141:usdt.tether-token.near"}' \\
  "https://api.outlayer.ai/wallet/v1/intents/transfer"`}
        </SyntaxHighlighter>
 <p className="text-foreground mt-3 mb-2">
 The response is usually <code className="bg-card-muted px-1 rounded">status: &quot;success&quot;</code>. When the solver relay is slow it is <code className="bg-card-muted px-1 rounded">processing</code> with a <code className="bg-card-muted px-1 rounded">poll_url</code>: poll it, and do not send the transfer again.
        </p>

 <h3 className="text-lg font-semibold mt-4 mb-2">9. Delete wallet (irreversible)</h3>
 <p className="text-foreground mb-2">Delete the on-chain account, send all NEAR to a beneficiary, and revoke all API keys. Refused while the wallet&apos;s policy has any limit on <code className="bg-card-muted px-1 rounded">native</code> (or <code className="bg-card-muted px-1 rounded">*</code>): a deletion moves the whole balance, which no limit can measure.</p>
        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`curl -s -X POST -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $API_KEY" \\
  -d '{"beneficiary":"receiver.near","chain":"near"}' \\
  "https://api.outlayer.ai/wallet/v1/delete"`}
        </SyntaxHighlighter>
 <div className="bg-destructive/10 border-l-4 border-red-500 p-4 mt-2 mb-4">
 <p className="text-sm text-foreground">
 <strong>Warning:</strong> Only native NEAR tokens are sent to the beneficiary. FT tokens (USDT, wNEAR, etc.) and Intents balances
 are <strong>lost permanently</strong> because the account is deleted from the network. Withdraw or transfer those assets <strong>before</strong> deleting.
          </p>
        </div>

 <h3 className="text-lg font-semibold mt-4 mb-2">10. The owner&apos;s policy</h3>
 <p className="text-foreground mb-2">
          A wallet with no policy does whatever its key asks. The owner sets the policy on the dashboard, with one
          transaction from their NEAR account. It opens protected: money leaves only to the addresses the policy lists
          (the owner&apos;s account and the wallet&apos;s own to begin with), contract calls and every other capability are
          off until the owner switches them on, and each token has its own limit. A leaked key then pays only the listed
          addresses, within the limits.
        </p>
 <p className="text-foreground mb-2">
          An owner starts from <a href="/wallet/new" className="text-accent-text underline">New agent</a>: the wallet is
          created, the policy is stored, and the key is handed to the agent as <code className="bg-card-muted px-1 rounded">OUTLAYER_WK</code>.
          An agent that registered itself shares its handoff URL instead:
        </p>
        <SyntaxHighlighter language="text" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`https://app.outlayer.ai/wallet?key=wk_...`}
        </SyntaxHighlighter>
 <p className="text-foreground mt-3 mb-2">
          A payment to an address the list does not hold is refused with <code className="bg-card-muted px-1 rounded">403 policy_denied</code> and
          the address in the message. The agent asks the owner to add it with a link that names the address and carries no key;
          the owner checks the address and signs:
        </p>
        <SyntaxHighlighter language="text" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`https://app.outlayer.ai/wallet?wallet=<agent account>&add_address=<address>`}
        </SyntaxHighlighter>
 <p className="text-foreground mt-3 mb-2">
          An owner who would rather be asked than edit the list turns on &quot;Ask me about a new address&quot;: the payment
          then waits for an approval that shows the address. &quot;Without asking me, up to&quot; sets how much the agent may
          pay in an hour, a day or a month before each payment waits. Both are described under{' '}
 <a href="#approval-rules" className="text-accent-text underline">When an operation waits</a>.
        </p>
 <p className="text-foreground mt-3 mb-2">
          Under an address list an agent pays by transfer. An x402 payment is an EIP-3009 signature made through{' '}
 <code className="bg-card-muted px-1 rounded">evm_sign</code>, which is off in a protected wallet: that signature pays any
          address, so switching it on lifts the list for whatever the wallet holds on its EVM address.
        </p>
      </section>

      {/* API Reference */}
 <section id="api-reference" className="mb-10 scroll-mt-4">
 <AnchorHeading id="api-reference">API Reference</AnchorHeading>

 <p className="text-foreground mb-4">All endpoints except <code className="bg-card-muted px-1 rounded">/register</code> require the <code className="bg-card-muted px-1 rounded">Authorization: Bearer &lt;api_key&gt;</code> header.</p>

 <div className="overflow-x-auto mb-4">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
              <tr>
 <th className="px-4 py-2 text-left font-semibold border-b">Action</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Method</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Endpoint</th>
              </tr>
            </thead>
            <tbody>
 <tr className="border-b">
 <td className="px-4 py-2">Register wallet</td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/register</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Get address</td>
 <td className="px-4 py-2 font-mono">GET</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/address?chain=&#123;chain&#125;</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Check balance</td>
 <td className="px-4 py-2 font-mono">GET</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/balance?chain=near&amp;token=&#123;token&#125;</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Transfer NEAR</td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/transfer</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Call NEAR contract</td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/call</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Swap tokens</td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/intents/swap</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Sign EVM typed data (EIP-712)</td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/evm/sign-typed-data</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Sign EVM message (EIP-191)</td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/evm/sign-message</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Sign raw EVM transaction <span className="text-faint-foreground">(needs <code className="bg-card-muted px-1 rounded">evm_sign.raw_tx</code>; client serializes &amp; broadcasts)</span></td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/evm/sign-transaction</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Sign Solana message <span className="text-faint-foreground">(raw-bytes ed25519, base58 sig; rejects bytes that parse as a tx message)</span></td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/solana/sign-message</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Sign Solana transaction <span className="text-faint-foreground">(needs <code className="bg-card-muted px-1 rounded">solana_sign.raw_tx</code>; client sends base64 serialized tx message, assembles &amp; broadcasts)</span></td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/solana/sign-transaction</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Deposit to Intents</td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/intents/deposit</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Withdraw (cross-chain)</td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/intents/withdraw</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Dry-run withdraw</td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/intents/withdraw/dry-run</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Transfer inside Intents (to another account&apos;s intents balance)</td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/intents/transfer</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Rest a limit order</td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/limit-orders</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">List limit orders</td>
 <td className="px-4 py-2 font-mono">GET</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/limit-orders?open=&amp;limit=&amp;offset=</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Read one limit order</td>
 <td className="px-4 py-2 font-mono">GET</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/limit-orders/&#123;order_id&#125;</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Cancel one limit order</td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/limit-orders/&#123;order_id&#125;/cancel</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Cancel every resting order</td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/limit-orders/cancel-all?offset=&amp;limit=</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Delete wallet</td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/delete</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Request status</td>
 <td className="px-4 py-2 font-mono">GET</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/requests/&#123;request_id&#125;</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">List requests</td>
 <td className="px-4 py-2 font-mono">GET</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/requests</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">List tokens</td>
 <td className="px-4 py-2 font-mono">GET</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/tokens</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">View policy (with a wallet contract, <code className="bg-card-muted px-1 rounded">?of=wallet_contract</code> reads the wallet contract&apos;s own; <code className="bg-card-muted px-1 rounded">400</code> without one)</td>
 <td className="px-4 py-2 font-mono">GET</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/policy</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2">Audit log</td>
 <td className="px-4 py-2 font-mono">GET</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/audit</td>
              </tr>
 <tr className="border-b bg-card-muted/30">
 <td className="px-4 py-2">Register (deterministic)</td>
 <td className="px-4 py-2 font-mono">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/register (with NEAR sig body)</td>
              </tr>
 <tr className="border-b bg-card-muted/30">
 <td className="px-4 py-2">Register delegate key</td>
 <td className="px-4 py-2 font-mono">PUT</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/api-key</td>
              </tr>
 <tr className="bg-card-muted/30">
 <td className="px-4 py-2">Revoke delegate key</td>
 <td className="px-4 py-2 font-mono">DELETE</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/api-key/&#123;key_hash&#125;</td>
              </tr>
            </tbody>
          </table>
        </div>

 <p className="text-foreground mb-3">
 Base URL: <code className="bg-card-muted px-1 rounded">https://api.outlayer.ai</code> (mainnet)
          {' · '}
 <code className="bg-card-muted px-1 rounded">https://testnet-api.outlayer.ai</code> (testnet)
        </p>

 <div className="bg-card-muted border-l-4 border-border p-4 text-sm text-foreground">
 <strong>NEAR Intents is mainnet-only.</strong> There are no testnet Intents solvers, so on
 testnet the coordinator returns <strong>HTTP 503</strong> for every intents-dependent
          endpoint — namely <code className="bg-card-muted px-1 rounded">/wallet/v1/intents/*</code>          (deposit, withdraw, swap, cross-chain deposit, payment-check, and their quote / dry-run
          variants), cross-chain gasless withdrawals, <code className="bg-card-muted px-1 rounded">/wallet/v1/limit-orders</code>, and all <code className="bg-card-muted px-1 rounded">/wallet/v1/confidential/*</code> routes.
 Test these against the <strong>mainnet</strong> API only. Account, address,
 balance, transfer, contract <code className="bg-card-muted px-1 rounded">call</code>,
          message signing, policy, approval, and delete endpoints work on both networks.
        </div>
      </section>

      {/* Limit Orders */}
 <section id="limit-orders" className="mb-10 scroll-mt-4">
 <AnchorHeading id="limit-orders">Limit Orders</AnchorHeading>

 <p className="text-foreground mb-4">
          A limit order is a swap that waits for your price. The wallet says what it sells (or buys),
          how much, and at what price; the order rests on 1Click and fills &mdash; possibly in several
          slices &mdash; when the market reaches it. It ends when it is filled, cancelled, or reaches its
          deadline (7 days unless you set one). <strong>Mainnet only</strong>, funded from the wallet&apos;s
          intents balance &mdash; or, with <code className="bg-card-muted px-1 rounded">deposit_type: &quot;confidential_intents&quot;</code>,
          from its confidential balance, paying out and refunding there.
        </p>

 <div className="bg-card-muted border-l-4 border-yellow-500 p-4 mb-6 text-sm text-foreground">
 <strong>Authorised once, paid out later.</strong> Every other operation here is signed as money
          moves; a resting order is not. The policy decides when the order is created, and the payout
          happens later &mdash; possibly days later &mdash; with no further signature. Two consequences:
          a price through the market fills <em>immediately</em>, so an order is gated as the exit it can
          become; and freezing the wallet stops new orders but does not cancel resting ones. Cancelling
          is never frozen &mdash; call <code className="bg-card-muted px-1 rounded">cancel-all</code> after a freeze, with the same API key.
        </div>

 <h3 className="text-xl font-semibold text-foreground mt-8 mb-3">Endpoints</h3>
 <div className="overflow-x-auto mb-6">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
              <tr>
 <th className="px-4 py-2 text-left font-semibold border-b">Method</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Endpoint</th>
 <th className="px-4 py-2 text-left font-semibold border-b">What it does</th>
              </tr>
            </thead>
            <tbody>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono text-xs">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/limit-orders</td>
 <td className="px-4 py-2">Rest an order. Answers the created order, or <code className="bg-card-muted px-1 rounded">pending_approval</code> on a multisig wallet.</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono text-xs">GET</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/limit-orders</td>
 <td className="px-4 py-2">This wallet&apos;s orders as last recorded. <code className="bg-card-muted px-1 rounded">open=true</code> for unfinished only; <code className="bg-card-muted px-1 rounded">limit</code> 1&ndash;100, <code className="bg-card-muted px-1 rounded">offset</code>. Does not refresh them &mdash; poll the order, not the list.</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono text-xs">GET</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/limit-orders/&#123;order_id&#125;</td>
 <td className="px-4 py-2">One order, read live from 1Click while it is working. <code className="bg-card-muted px-1 rounded">404</code> for an order that is not yours.</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono text-xs">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/limit-orders/&#123;order_id&#125;/cancel</td>
 <td className="px-4 py-2">Cancel one order.</td>
              </tr>
              <tr>
 <td className="px-4 py-2 font-mono text-xs">POST</td>
 <td className="px-4 py-2 font-mono text-xs">/wallet/v1/limit-orders/cancel-all</td>
 <td className="px-4 py-2">Cancel every unfinished order of this wallet, 50 per call, oldest first.</td>
              </tr>
            </tbody>
          </table>
        </div>

 <h3 className="text-xl font-semibold text-foreground mt-8 mb-3">Request</h3>
 <div className="overflow-x-auto mb-6">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
              <tr>
 <th className="px-4 py-2 text-left font-semibold border-b">Field</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Req.</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Meaning</th>
              </tr>
            </thead>
            <tbody>
 <tr className="border-b"><td className="px-4 py-2 font-mono text-xs">base_asset</td><td className="px-4 py-2">yes</td><td className="px-4 py-2">Asset <code className="bg-card-muted px-1 rounded">quantity</code> is denominated in.</td></tr>
 <tr className="border-b"><td className="px-4 py-2 font-mono text-xs">quote_asset</td><td className="px-4 py-2">yes</td><td className="px-4 py-2">Asset <code className="bg-card-muted px-1 rounded">price</code> is denominated in.</td></tr>
 <tr className="border-b"><td className="px-4 py-2 font-mono text-xs">side</td><td className="px-4 py-2">yes</td><td className="px-4 py-2"><code className="bg-card-muted px-1 rounded">sell</code> spends the base asset, <code className="bg-card-muted px-1 rounded">buy</code> spends the quote asset.</td></tr>
 <tr className="border-b"><td className="px-4 py-2 font-mono text-xs">quantity</td><td className="px-4 py-2">yes</td><td className="px-4 py-2">Base amount in its <strong>smallest units</strong> &mdash; digits only.</td></tr>
 <tr className="border-b"><td className="px-4 py-2 font-mono text-xs">price</td><td className="px-4 py-2">yes</td><td className="px-4 py-2">Quote per <strong>one whole</strong> base, a positive decimal string (<code className="bg-card-muted px-1 rounded">&quot;5&quot;</code>, <code className="bg-card-muted px-1 rounded">&quot;0.25&quot;</code>, <code className="bg-card-muted px-1 rounded">&quot;1.2e1&quot;</code>).</td></tr>
 <tr className="border-b"><td className="px-4 py-2 font-mono text-xs">recipient</td><td className="px-4 py-2">no</td><td className="px-4 py-2">Where filled output is paid. Omitted &rarr; this wallet&apos;s own intents balance. The policy&apos;s address rules apply either way.</td></tr>
 <tr className="border-b"><td className="px-4 py-2 font-mono text-xs">recipient_type</td><td className="px-4 py-2">no</td><td className="px-4 py-2"><code className="bg-card-muted px-1 rounded">intents</code> (default), <code className="bg-card-muted px-1 rounded">destination_chain</code> (an address on the output asset&apos;s chain, then required), or <code className="bg-card-muted px-1 rounded">confidential_intents</code> (also needs the <code className="bg-card-muted px-1 rounded">confidential</code> capability). With <code className="bg-card-muted px-1 rounded">deposit_type: confidential_intents</code> only <code className="bg-card-muted px-1 rounded">confidential_intents</code> (or nothing) is accepted.</td></tr>
 <tr className="border-b"><td className="px-4 py-2 font-mono text-xs">deposit_type</td><td className="px-4 py-2">no</td><td className="px-4 py-2">Which of the wallet&apos;s balances funds the order and gets the remainder back: <code className="bg-card-muted px-1 rounded">intents</code> (default, the public intents balance) or <code className="bg-card-muted px-1 rounded">confidential_intents</code> (the confidential balance; the order then pays out to the confidential balance too, needs the <code className="bg-card-muted px-1 rounded">confidential</code> capability, and is funded through 1Click&apos;s own funding intent, held to the authorised terms before the wallet signs it). Mixed routing is not offered.</td></tr>
 <tr><td className="px-4 py-2 font-mono text-xs">deadline</td><td className="px-4 py-2">no</td><td className="px-4 py-2">RFC 3339 expiry. Omitted &rarr; 7 days.</td></tr>
            </tbody>
          </table>
        </div>
 <p className="text-sm text-muted-foreground mb-6">
          Minimum order value is <strong>0.1 USD</strong>. The wallet&apos;s balance &mdash; the one <code className="bg-card-muted px-1 rounded">deposit_type</code> names &mdash; is checked before
          anything is created &mdash; short of it, the call answers <code className="bg-card-muted px-1 rounded">insufficient_balance</code>.
        </p>

 <h3 className="text-xl font-semibold text-foreground mt-8 mb-3">Reading an order</h3>
 <p className="text-foreground mb-3">
          The answer is 1Click&apos;s own order: field names in snake_case, enumerated values in lower case,
          nothing renamed or left out. Only <code className="bg-card-muted px-1 rounded">transfer_intent_hash</code> and{' '}
 <code className="bg-card-muted px-1 rounded">request_id</code> are OutLayer&apos;s.
        </p>
 <div className="overflow-x-auto mb-4">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
              <tr>
 <th className="px-4 py-2 text-left font-semibold border-b">Field</th>
 <th className="px-4 py-2 text-left font-semibold border-b">What it tells you</th>
              </tr>
            </thead>
            <tbody>
 <tr className="border-b"><td className="px-4 py-2 font-mono text-xs">is_payout_status_final</td><td className="px-4 py-2"><strong>The only signal that the order is over.</strong> <code className="bg-card-muted px-1 rounded">fill_status</code> alone is not &mdash; a <code className="bg-card-muted px-1 rounded">pending_cancel</code> order may still fill a last slice.</td></tr>
 <tr className="border-b"><td className="px-4 py-2 font-mono text-xs">fill_status</td><td className="px-4 py-2">Matching state: <code className="bg-card-muted px-1 rounded">awaiting_deposit</code>, <code className="bg-card-muted px-1 rounded">open</code>, <code className="bg-card-muted px-1 rounded">partially_filled</code>, <code className="bg-card-muted px-1 rounded">filled</code>, <code className="bg-card-muted px-1 rounded">pending_cancel</code>, <code className="bg-card-muted px-1 rounded">canceled</code>, <code className="bg-card-muted px-1 rounded">expired</code>.</td></tr>
 <tr className="border-b"><td className="px-4 py-2 font-mono text-xs">partial_fills</td><td className="px-4 py-2">The fills so far, while the order is <code className="bg-card-muted px-1 rounded">partially_filled</code>.</td></tr>
 <tr className="border-b"><td className="px-4 py-2 font-mono text-xs">payouts</td><td className="px-4 py-2">The withdrawal and refund legs, once there are any.</td></tr>
 <tr className="border-b"><td className="px-4 py-2 font-mono text-xs">app_fees</td><td className="px-4 py-2">1Click&apos;s own fee, taken from the input, in basis points. OutLayer does not set it.</td></tr>
 <tr className="border-b"><td className="px-4 py-2 font-mono text-xs">deposit_type, refund_type</td><td className="px-4 py-2">The balance that funded the order and takes the remainder back: <code className="bg-card-muted px-1 rounded">intents</code> or <code className="bg-card-muted px-1 rounded">confidential_intents</code>, always the same value.</td></tr>
 <tr><td className="px-4 py-2 font-mono text-xs">transfer_intent_hash</td><td className="px-4 py-2">The intent that funded the order.</td></tr>
            </tbody>
          </table>
        </div>
 <p className="text-foreground mb-6">
          The unfilled remainder always comes back to this wallet, on the balance the order was funded from. If 1Click&apos;s own figures are worse
          than the terms the policy authorised, the still-unfunded order is cancelled and nothing is sent.
        </p>
 <p className="text-foreground mb-6">
          When the funding transfer is not confirmed in time, the answer is <code className="bg-card-muted px-1 rounded">status: &quot;processing&quot;</code> 
          with the <code className="bg-card-muted px-1 rounded">order_id</code> and a <code className="bg-card-muted px-1 rounded">poll_url</code>. Do not place the order again: the transfer may land.
          The request settles on its own &mdash; from the chain for a publicly funded order, from the order itself for a confidentially funded one &mdash; <code className="bg-card-muted px-1 rounded">success</code>, or <code className="bg-card-muted px-1 rounded">failed</code> with 
          <code className="bg-card-muted px-1 rounded">never_executed</code> once the funding is known never to have run, and only then is the order cancelled.
        </p>

 <h3 className="text-xl font-semibold text-foreground mt-8 mb-3">Policy</h3>
 <p className="text-foreground mb-6">
 <strong>Default-deny.</strong> Under a policy an order needs both the <code className="bg-card-muted px-1 rounded">limit_order</code>{' '}
          capability and the <code className="bg-card-muted px-1 rounded">limit_order</code> transaction type &mdash; the policy form&apos;s single
          switch sets both. <code className="bg-card-muted px-1 rounded">swap</code> and <code className="bg-card-muted px-1 rounded">cross_chain_withdraw</code> neither imply it
          nor stand in for it. The address rules apply to <code className="bg-card-muted px-1 rounded">recipient</code>, the amount limits to what
          the wallet sends. On a multisig wallet, approvers sign the order&apos;s exact terms &mdash; what is
          sent, and the least it must return.
        </p>

 <details className="border border-border rounded-lg p-4 mb-4">
 <summary className="font-semibold cursor-pointer text-foreground">
            Example: rest an order, read it, cancel it (curl)
          </summary>
 <p className="text-sm text-foreground mt-3 mb-3">
            Three steps. <strong>1</strong> rests a sell of 1 wNEAR at 5 USDC per NEAR and keeps the{' '}
 <code className="bg-card-muted px-1 rounded">order_id</code> it answers with; the order comes back{' '}
 <code className="bg-card-muted px-1 rounded">awaiting_deposit</code> and turns <code className="bg-card-muted px-1 rounded">open</code> within seconds, once 1Click sees
            the funding transfer OutLayer already sent. <strong>2</strong> reads it back. <strong>3</strong> cancels
            it &mdash; first that one order, then everything still resting, which is what you call after a freeze.
          </p>
          <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`API=https://api.outlayer.ai/wallet/v1/limit-orders

# 1. Rest the order.
#    quantity = base asset, smallest units, digits only
#    price    = quote per one WHOLE base
ORDER=$(curl -s -X POST "$API" \\
  -H "Authorization: Bearer $API_KEY" \\
  -H "Content-Type: application/json" \\
  -H "X-Idempotency-Key: $(uuidgen)" \\
  -d '{"base_asset": "nep141:wrap.near",
       "quote_asset": "nep141:17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1",
       "side": "sell",
       "quantity": "1000000000000000000000000",
       "price": "5"}')
ORDER_ID=$(echo "$ORDER" | jq -r .order_id)

# 2. Read it back. Poll in minutes, not seconds: an order can rest for days.
#    It is over only when is_payout_status_final is true.
curl -s "$API/$ORDER_ID" -H "Authorization: Bearer $API_KEY"

# 3. Cancel this one, then everything still resting.
#    Never policy-gated, and works on a frozen wallet with the same key.
curl -s -X POST "$API/$ORDER_ID/cancel" -H "Authorization: Bearer $API_KEY"
curl -s -X POST "$API/cancel-all" -H "Authorization: Bearer $API_KEY"
# -> {"known":2,"cancelled":2,"failed":0,"remaining":0,"complete":true}
#    complete:false -> some are still resting, call it again`}
          </SyntaxHighlighter>
 <p className="text-sm text-muted-foreground">
            Cancelling is asynchronous: what already filled is still paid out, the rest is refunded to the
            wallet&apos;s intents balance.
          </p>
        </details>
      </section>

      {/* Confidential Intents */}
 <section id="confidential-intents" className="mb-10 scroll-mt-4">
 <AnchorHeading id="confidential-intents">Confidential Intents</AnchorHeading>

 <p className="text-foreground mb-4">
 Move balances between your <strong>public</strong> intents shard, a <strong>confidential</strong> shielded-pool shard, and external chains — same
          TEE-mediated signing, a different shard. The <code className="bg-card-muted px-1 rounded">/wallet/v1/confidential/*</code> routes mirror <code className="bg-card-muted px-1 rounded">/wallet/v1/intents/*</code>. Like all Intents
 flows they are <strong>mainnet-only</strong> — they return <code className="bg-card-muted px-1 rounded">HTTP 503</code> on testnet (no testnet solvers)
          or wherever the deployment has not enabled confidential intents. The confidential shard is the <code className="bg-card-muted px-1 rounded">intents.far</code> contract on a private NEAR
 shard with no public RPC: balances are <strong>real on-chain state</strong> there, just
          not publicly readable. Full integration guide: <a className="text-accent-text underline" href="https://github.com/out-layer/coordinator/blob/main/docs/CONFIDENTIAL_INTENTS.md">
            CONFIDENTIAL_INTENTS.md
          </a>.
        </p>

 <ul className="list-disc list-inside text-foreground space-y-1 mb-4">
 <li><code className="bg-card-muted px-1 rounded">POST /confidential/shield</code> — SHIELD: public intents → confidential (legacy alias <code className="bg-card-muted px-1 rounded">/confidential/deposit</code>, still works)</li>
 <li><code className="bg-card-muted px-1 rounded">POST /confidential/unshield</code> — confidential → public intents</li>
 <li><code className="bg-card-muted px-1 rounded">POST /confidential/withdraw</code> — confidential → external chain (or <code className="bg-card-muted px-1 rounded">chain=&quot;near&quot;</code> for native NEAR delivery via <code className="bg-card-muted px-1 rounded">native_withdraw</code>)</li>
 <li><code className="bg-card-muted px-1 rounded">POST /confidential/transfer</code> — private confidential → confidential transfer</li>
 <li><code className="bg-card-muted px-1 rounded">POST /confidential/swap</code> (+ <code className="bg-card-muted px-1 rounded">/swap/quote</code>, <code className="bg-card-muted px-1 rounded">/withdraw/dry-run</code>) &mdash; on a multisig wallet, like a public swap, approval controls <em>whether</em> it runs (the TEE does not itself re-check the swap&apos;s token/amount against the artifact &mdash; that relies on gateway trust)</li>
 <li><code className="bg-card-muted px-1 rounded">POST /confidential/deposit/cross-chain</code> — cross-chain deposit (via 1Click / NEAR Intents; legacy alias <code className="bg-card-muted px-1 rounded">/confidential/deposit-intent</code>, still works)</li>
 <li><code className="bg-card-muted px-1 rounded">GET /confidential/balance</code> — read confidential balances</li>
        </ul>

 <p className="text-foreground mb-4">
          Action routes are asynchronous — they return <code className="bg-card-muted px-1 rounded">request_id</code> with status <code className="bg-card-muted px-1 rounded">pending_deposit</code>; poll <code className="bg-card-muted px-1 rounded">GET /wallet/v1/requests/&#123;id&#125;</code> until terminal.
          A call whose submit went out but whose answer was lost returns <code className="bg-card-muted px-1 rounded">processing</code> with a <code className="bg-card-muted px-1 rounded">poll_url</code> instead: do not retry it, the request settles on its own.
        </p>

 <div className="bg-card-muted border-l-4 border-border p-4 mb-4">
 <p className="text-sm text-foreground">
 <strong>Privacy is nuanced.</strong> Confidential balances are <strong>real on-chain
 state on a private shard</strong> (<code className="bg-card-muted px-1 rounded">intents.far</code>)
            with no public RPC — chain-graph bots cannot read them. <strong>SHIELD/UNSHIELD link
            your wallet on the public chain</strong> (entry/exit reveal). Cross-chain
            deposit/withdraw keep your NEAR wallet off the public chain — only the external-chain
 sender/receiver is public, on that chain. <strong>Never hidden:</strong> the shard
            itself is an auditable smart contract — the Defuse/1Click solver layer (sees plaintext
            intents), the partner mapping, your source-chain identity, and the shard operator /
            auditors / law enforcement with a warrant can all see confidential state. <strong>For unlinkability</strong>, fund via cross-chain deposit and exit via
            cross-chain withdraw rather than SHIELD/UNSHIELD — only one confidential identity per
            wallet, so multi-op unlinkability is not achievable today.
          </p>
        </div>

        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`# SHIELD 0.01 wNEAR into the confidential shard
# (legacy alias /wallet/v1/confidential/deposit still works)
curl -s -X POST -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $API_KEY" \\
  -d '{"token":"nep141:wrap.near","amount":"10000000000000000000000"}' \\
  "https://api.outlayer.ai/wallet/v1/confidential/shield"

# Read confidential balances
curl -s -H "Authorization: Bearer $API_KEY" \\
  "https://api.outlayer.ai/wallet/v1/confidential/balance"`}
        </SyntaxHighlighter>
      </section>

      {/* Delete Wallet */}
 <section id="delete-wallet" className="mb-10 scroll-mt-4">
 <AnchorHeading id="delete-wallet">Delete Wallet</AnchorHeading>

 <p className="text-foreground mb-4">
 Permanently delete the wallet&apos;s on-chain NEAR account using the native <code className="bg-card-muted px-1 rounded">DeleteAccount</code> action.
          All remaining native NEAR balance is automatically sent to the beneficiary. All API keys are revoked.
        </p>

 <div className="bg-destructive/10 border-l-4 border-red-500 p-4 mb-4">
 <p className="text-sm text-foreground">
 <strong>Warning:</strong> Only native NEAR tokens are sent to the beneficiary (handled by NEAR&apos;s <code className="bg-destructive/15 px-1 rounded">DeleteAccount</code>).
 FT tokens (USDT, wNEAR, etc.) and Intents balances are <strong>lost permanently</strong> because the account is deleted from the network.
 Withdraw or transfer those assets <strong>before</strong> deleting the wallet.
          </p>
        </div>

 <h3 className="text-lg font-semibold mt-4 mb-2">Before deleting</h3>
 <ol className="list-decimal list-inside text-foreground space-y-2 mb-4">
 <li>Transfer all FT tokens via <code className="bg-card-muted px-1 rounded">POST /wallet/v1/call</code> with <code className="bg-card-muted px-1 rounded">ft_transfer</code></li>
 <li>Withdraw Intents balances via <code className="bg-card-muted px-1 rounded">POST /wallet/v1/intents/withdraw</code></li>
 <li>Move any other on-chain assets to another account</li>
        </ol>

 <h3 className="text-lg font-semibold mt-4 mb-2">Request</h3>
        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`curl -s -X POST -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $API_KEY" \\
  -d '{"beneficiary":"receiver.near","chain":"near"}' \\
  "https://api.outlayer.ai/wallet/v1/delete"`}
        </SyntaxHighlighter>

 <h3 className="text-lg font-semibold mt-4 mb-2">Response</h3>
        <SyntaxHighlighter language="json" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`{
  "request_id": "uuid",
  "status": "success",
  "tx_hash": "...",
  "beneficiary": "receiver.near"
}`}
        </SyntaxHighlighter>

 <p className="text-foreground mt-4">
 After deletion, the on-chain account no longer exists and all API keys are revoked. Subsequent API requests will return <code className="bg-card-muted px-1 rounded">invalid_api_key</code>.
        </p>
      </section>

      {/* Bind Your Own Account */}
 <section id="account-binding" className="mb-10 scroll-mt-4">
 <AnchorHeading id="account-binding">Bind Your Own Account</AnchorHeading>
 <p className="text-foreground mb-4">
 Letting an agent act as an account it does not own — yours, or one leased to it — now has a page
 of its own: <Link href="/docs/account-binding" className="text-accent-text underline">Personal Account Binding</Link>,
 with the partner lease programme on <Link href="/docs/agent-connect" className="text-accent-text underline">Agent Connect</Link>.
 It covers both modes, the transaction the account holder signs, and how an agent asks to run under
 the bound name.
 </p>
 <p className="text-foreground mb-4">
 It moved because it is the one part of custody a non-developer has to carry out, and it was the
 least findable thing on this page.
 </p>
 </section>

      {/* Sign Message (NEP-413) */}

      {/* Sign Message (NEP-413) */}
 <section id="sign-message" className="mb-10 scroll-mt-4">
 <AnchorHeading id="sign-message">Sign Message (NEP-413)</AnchorHeading>

 <p className="text-foreground mb-4">
 Sign an arbitrary message using the wallet&apos;s NEAR private key following the <strong>NEP-413</strong> standard.
          Use this to authenticate your agent to external services that verify NEAR signatures &mdash; no on-chain transaction needed.
        </p>

 <h3 className="text-lg font-semibold mt-4 mb-2">Request</h3>
        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`curl -s -X POST -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $API_KEY" \\
  -d '{"message":"Login to example.com","recipient":"example.com"}' \\
  "https://api.outlayer.ai/wallet/v1/sign-message"`}
        </SyntaxHighlighter>

 <h3 className="text-lg font-semibold mt-4 mb-2">Response</h3>
        <SyntaxHighlighter language="json" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`{
  "account_id": "aabbccdd11223344...",
  "public_key": "ed25519:...",
  "signature": "ed25519:...",
  "nonce": "base64-encoded-32-bytes"
}`}
        </SyntaxHighlighter>

 <h3 className="text-lg font-semibold mt-4 mb-2">Parameters</h3>
 <div className="overflow-x-auto mb-4">
 <table className="min-w-full text-sm">
 <thead><tr className="border-b"><th className="text-left py-2 px-3">Field</th><th className="text-left py-2 px-3">Required</th><th className="text-left py-2 px-3">Description</th></tr></thead>
            <tbody>
 <tr className="border-b"><td className="py-2 px-3"><code className="bg-card-muted px-1 rounded">message</code></td><td className="py-2 px-3">Yes</td><td className="py-2 px-3">Text to sign (max 10,000 bytes)</td></tr>
 <tr className="border-b"><td className="py-2 px-3"><code className="bg-card-muted px-1 rounded">recipient</code></td><td className="py-2 px-3">Yes</td><td className="py-2 px-3">Service that will verify the signature (1&ndash;128 chars)</td></tr>
 <tr className="border-b"><td className="py-2 px-3"><code className="bg-card-muted px-1 rounded">nonce</code></td><td className="py-2 px-3">No</td><td className="py-2 px-3">Base64-encoded 32 bytes. Auto-generated if omitted</td></tr>
            </tbody>
          </table>
        </div>

 <div className="bg-card-muted border-l-4 border-border p-4 mb-4">
 <p className="text-sm text-foreground">
 <strong>Verification:</strong> The signature follows NEP-413. For implicit accounts, the verifier can confirm
 identity without RPC: <code className="bg-card-muted px-1 rounded">account_id == hex(public_key_bytes)</code>.
          </p>
        </div>
      </section>

      {/* Deterministic Wallets */}
 <section id="deterministic-wallets" className="mb-10 scroll-mt-4">
 <AnchorHeading id="deterministic-wallets">Deterministic Wallets</AnchorHeading>

 <p className="text-foreground mb-4">
 For servers, bots, and agents with a NEAR account: create wallets that require <strong>zero per-user key storage</strong>.
 The wallet ID is derived from <code className="bg-card-muted px-1 rounded">(account_id, seed, vault_or_none)</code> &mdash; same inputs always produce the same wallet, and different vault scopes legitimately mint independent sub-wallets under the same seed.
          Auth uses NEAR ed25519 signatures on every request instead of stored API keys.
 Seed format: <code className="bg-card-muted px-1 rounded">[a-zA-Z0-9._-]</code>, 1-256 chars.
        </p>

 <div className="bg-card-muted border-l-4 border-border p-4 mb-6">
 <p className="text-sm text-foreground">
 <strong>Zero stored secrets.</strong> The coordinator stores no auth credentials for deterministic wallets. Key revocation = remove the key from your NEAR account.
            Access is revoked within 60 seconds (cache TTL). No coordinator action needed.
          </p>
        </div>

 <div className="bg-card-muted border-l-4 border-yellow-500 p-4 mb-6">
 <p className="text-sm text-foreground">
 <strong>NEAR signature auth</strong> is for integrators who have their own NEAR account key (bots, servers).
 Custody wallets (<code className="bg-card-muted px-1 rounded">wk_</code> API key) can also create sub-agents &mdash; just pass your Bearer header to <code className="bg-card-muted px-1 rounded">PUT /wallet/v1/api-key</code> with <code className="bg-card-muted px-1 rounded">seed</code> and <code className="bg-card-muted px-1 rounded">key_hash</code> in body, no NEAR signatures needed.
          </p>
        </div>

 <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
 <div className="border border-border rounded-lg p-4">
 <h4 className="font-semibold text-foreground mb-1">Telegram / Discord Bot</h4>
 <p className="text-xs text-muted-foreground">One NEAR key in env. <code className="bg-card-muted px-0.5 rounded text-xs">seed = SHA256(user_id)</code>. Creates wallets for thousands of users. Zero per-user DB.</p>
          </div>
 <div className="border border-border rounded-lg p-4">
 <h4 className="font-semibold text-foreground mb-1">Web App (OAuth)</h4>
 <p className="text-xs text-muted-foreground">Server has one NEAR key. <code className="bg-card-muted px-0.5 rounded text-xs">seed = SHA256(provider:user_id)</code>. Google login &rarr; instant wallet.</p>
          </div>
 <div className="border border-border rounded-lg p-4">
 <h4 className="font-semibold text-foreground mb-1">Sub-agents</h4>
 <p className="text-xs text-muted-foreground">Parent derives <code className="bg-card-muted px-0.5 rounded text-xs">wk_</code> keys from NEAR key + seed. Sub-agent uses simple Bearer token &mdash; no crypto.</p>
          </div>
        </div>

 <h3 className="text-lg font-semibold mt-6 mb-2">Two auth methods</h3>
 <div className="overflow-x-auto mb-4">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
              <tr>
 <th className="px-4 py-2 text-left font-semibold border-b">Header</th>
 <th className="px-4 py-2 text-left font-semibold border-b">For</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Stored secrets</th>
              </tr>
            </thead>
            <tbody>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono text-xs">Bearer wk_...</td>
 <td className="px-4 py-2">Random wallets, sub-agents</td>
 <td className="px-4 py-2">API key hash in DB</td>
              </tr>
              <tr>
 <td className="px-4 py-2 font-mono text-xs">Bearer near:&lt;base64url&gt;</td>
 <td className="px-4 py-2">Deterministic wallets</td>
 <td className="px-4 py-2">Nothing &mdash; verified via NEAR RPC</td>
              </tr>
            </tbody>
          </table>
        </div>

 <h3 className="text-lg font-semibold mt-6 mb-2">Signature format</h3>
 <p className="text-foreground mb-2">
 All signatures are <strong>raw ed25519</strong> &mdash; sign the message string bytes directly with your NEAR key, then base58-encode the 64-byte result.
 The key must be a <strong>full-access</strong> key of the account (or the key of an implicit account not created yet): a function-call key, the kind applications hold after you log in to them, is refused.
 This is <strong>NOT</strong> NEP-413 (the <code className="bg-card-muted px-1 rounded">/sign-message</code> endpoint returns NEP-413 signatures, which are a different format and won&apos;t work here).
        </p>
 <div className="overflow-x-auto mb-4">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
              <tr>
 <th className="px-4 py-2 text-left font-semibold border-b">Field</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Format</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Example</th>
              </tr>
            </thead>
            <tbody>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono text-xs">pubkey</td>
 <td className="px-4 py-2">With <code className="bg-card-muted px-1 rounded">ed25519:</code> prefix</td>
 <td className="px-4 py-2 font-mono text-xs">ed25519:6E8sCc...</td>
              </tr>
              <tr>
 <td className="px-4 py-2 font-mono text-xs">signature</td>
 <td className="px-4 py-2">Base58, <strong>no</strong> prefix</td>
 <td className="px-4 py-2 font-mono text-xs">4dJh2r...</td>
              </tr>
            </tbody>
          </table>
        </div>

 <h3 className="text-lg font-semibold mt-6 mb-2">Register a deterministic wallet</h3>
        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`# Sign "register:<seed>:<timestamp>" with your NEAR ed25519 key (raw, not NEP-413)
curl -s -X POST -H "Content-Type: application/json" \\
  -d '{
    "account_id": "my-bot.near",
    "seed": "user-42",
    "pubkey": "ed25519:<base58_pubkey>",
    "message": "register:user-42:1712000000",
    "signature": "<base58_signature>"
  }' \\
  "https://api.outlayer.ai/register"

# Timestamp window: ±5 minutes for registration
# Response: { "wallet_id": "...", "near_account_id": "..." }
# No api_key — use Bearer near:... for all requests`}
        </SyntaxHighlighter>

 <h3 className="text-lg font-semibold mt-6 mb-2">Bearer near: token format</h3>
 <p className="text-foreground mb-2">
          Base64url-encode a JSON object. The signed message format depends on whether you include a vault scope (±30s window):
        </p>
 <ul className="list-disc pl-6 text-foreground mb-2 text-sm space-y-1">
 <li>No vault: <code className="bg-card-muted px-1 rounded">auth:&lt;seed&gt;:&lt;timestamp&gt;</code></li>
 <li>With vault: <code className="bg-card-muted px-1 rounded">auth:&lt;seed&gt;:&lt;timestamp&gt;:&lt;vault_id&gt;</code> — vault_id MUST be inside the signed message (not only in JSON), otherwise verify fails with 401.</li>
        </ul>
        <SyntaxHighlighter language="json" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`{
  "account_id": "my-bot.near",
  "seed": "user-42",
  "pubkey": "ed25519:<base58>",
  "timestamp": 1712000000,
  "signature": "<base58>",
  "vault_id": "vault.my-bot.near"   // optional; include in signed message too
}`}
        </SyntaxHighlighter>

 <div className="bg-card-muted border-l-4 border-border p-4 mb-4 mt-3">
 <p className="text-sm text-foreground">
 <strong>Key lives in the TEE?</strong> The <code className="bg-card-muted px-1 rounded">signature</code> above assumes you hold the NEAR ed25519 key locally. For a wallet whose key lives in OutLayer custody (the TEE), you don&apos;t have the private key &mdash; instead call <code className="bg-card-muted px-1 rounded">POST /wallet/v1/auth-sign</code> with <code className="bg-card-muted px-1 rounded">{`{ "purpose": "bearer", "seed": "<seed>" }`}</code> and it returns the <code className="bg-card-muted px-1 rounded">auth:&lt;seed&gt;:&lt;timestamp&gt;</code> message and signature (signed inside the TEE with a fresh server timestamp) to drop into the token.
          </p>
        </div>

 <h3 className="text-lg font-semibold mt-6 mb-2">Delegate keys for sub-agents</h3>
 <p className="text-foreground mb-2">
 Register a <code className="bg-card-muted px-1 rounded">wk_</code> key hash so a sub-agent can use simple Bearer auth.
 Works from both custody wallets (<code className="bg-card-muted px-1 rounded">Bearer wk_...</code>) and external NEAR accounts (signature in body).
        </p>
        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`# From a custody wallet — just pass your Bearer token, no NEAR signatures needed
# key_hash = SHA256("wk_" + derived_key_hex)
curl -s -X PUT -H "Authorization: Bearer $API_KEY" -H "Content-Type: application/json" \\
  -d '{"seed": "sub-task", "key_hash": "<sha256_hex_of_wk_key>"}' \\
  "https://api.outlayer.ai/wallet/v1/api-key"
# Response: { "wallet_id": "...", "near_account_id": "..." }

# Sub-agent: simple Bearer token, no crypto
curl -H "Authorization: Bearer wk_derived_key_here" \\
  "https://api.outlayer.ai/wallet/v1/balance?chain=near"

# Revoke: DELETE /wallet/v1/api-key/{key_hash}
# Returns 409 if last active key for the wallet`}
        </SyntaxHighlighter>

 <h3 className="text-lg font-semibold mt-6 mb-2">Key rotation</h3>
 <p className="text-foreground mb-4">
          No endpoint needed. Add a new key to your NEAR account, start signing with it, remove the old key.
 Old key access is revoked within 60 seconds (cache TTL). Wallet identity is tied to <code className="bg-card-muted px-1 rounded">(account_id, seed, vault_or_none)</code>, not to which key signs.
        </p>
      </section>

      {/* Security Model */}
 <section id="security" className="mb-10 scroll-mt-4">
 <AnchorHeading id="security">Security Model</AnchorHeading>

 <div className="space-y-4">
 <div className="border-l-4 border-border-strong pl-4">
 <h3 className="font-semibold text-foreground">MPC master secret</h3>
 <p className="text-sm text-foreground">
 The keystore TEE obtains its master secret from the <strong>NEAR Protocol MPC network</strong> via a DAO-governed approval process.
 Individual wallet keys are then derived inside the TEE using <code className="bg-card-muted px-1 rounded">HMAC-SHA256(master_secret, &quot;wallet:&#123;id&#125;:&#123;chain&#125;&quot;)</code>.
              The same wallet ID always produces the same addresses across chains.
            </p>
          </div>

 <div className="border-l-4 border-border-strong pl-4">
 <h3 className="font-semibold text-foreground">TEE attestation</h3>
 <p className="text-sm text-foreground">
              Key derivation, transaction signing, and policy evaluation all happen inside Intel TDX enclaves.
              TEE attestation proves that the code running inside the enclave has not been tampered with.
              No one &mdash; not even the infrastructure operator &mdash; can extract keys or bypass policy checks.
            </p>
          </div>

 <div className="border-l-4 border-border-strong pl-4">
 <h3 className="font-semibold text-foreground">Policy on-chain</h3>
 <p className="text-sm text-foreground">
              Policies are stored encrypted on the NEAR blockchain. The TEE reads them from the chain and evaluates them before every signature. The controller (wallet owner) can freeze the wallet
              instantly via an on-chain transaction &mdash; no API gateway involvement needed.
            </p>
          </div>

 <div className="border-l-4 border-border-strong pl-4">
 <h3 className="font-semibold text-foreground">Agent compromise recovery</h3>
 <p className="text-sm text-foreground">
              If the agent&apos;s API key is compromised: (1) freeze the wallet from the dashboard (instant), (2) revoke the API key,
              (3) create a new API key, (4) transfer funds to a new wallet if needed. Under a locked policy the owner cannot lift that freeze alone: the approvers&apos; quorum lifts it with a policy change, and the funds move after that. The private key itself is never exposed &mdash; there is nothing to rotate.
            </p>
          </div>
        </div>
      </section>

      {/* AI Agent Skill */}
 <section id="ai-skill" className="mb-10 scroll-mt-4">
 <AnchorHeading id="ai-skill">AI Agent Skill File</AnchorHeading>

 <p className="text-foreground mb-4">
          For AI agents that support skill files (Claude MCP, OpenAI functions, etc.), OutLayer provides a ready-to-use
          skill definition that teaches the agent how to register, fund, and operate the wallet.
        </p>

        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`# Fetch the skill file
curl -s https://skills.outlayer.ai/agent-custody/SKILL.md`}
        </SyntaxHighlighter>

 <p className="text-foreground mt-2 mb-4">
          The skill file contains step-by-step instructions, API reference, error handling, and guidelines for the AI agent.
          Point your agent framework to this URL and the agent will know how to set up and use its wallet automatically.
        </p>

 <div className="bg-card-muted border border-border rounded-lg p-4">
 <h4 className="font-semibold text-foreground mb-2">What the skill file covers:</h4>
 <ul className="list-disc list-inside text-sm text-foreground space-y-1">
 <li>Wallet registration (one POST call, no blockchain needed)</li>
 <li>Getting addresses and balances on any supported chain</li>
 <li>Native NEAR transfers, FT transfers, token swaps</li>
 <li>Cross-chain withdrawals via Intents (gasless)</li>
 <li>Intents deposits for manual balance management</li>
 <li>Contract calls with arbitrary function arguments</li>
 <li>Balance checks before every operation (required)</li>
 <li>Status polling, error handling, and automatic storage registration</li>
 <li>Fund link generation for requesting NEAR from the user</li>
 <li>Guiding the user to configure spending policies</li>
          </ul>
        </div>
      </section>

      {/* CLI Integration */}
 <section id="cli-integration" className="mb-10 scroll-mt-4">
 <AnchorHeading id="cli-integration">OutLayer CLI Integration</AnchorHeading>

 <p className="text-foreground mb-4">
 Agents with custody wallets can use the <strong>OutLayer CLI</strong> directly &mdash; no NEAR private key needed.
          Login with the wallet API key and all commands route signing through the coordinator&apos;s wallet API transparently.
        </p>

        <SyntaxHighlighter language="bash" style={vscDarkPlus} customStyle={{ borderRadius: '0.5rem', fontSize: '0.875rem' }}>
{`# Login with wallet key (instead of NEAR private key)
outlayer login --wallet-key wk_your_wallet_key

# All commands work transparently
outlayer deploy my-agent
outlayer keys create
outlayer run alice.near/my-agent '{"test": true}'
outlayer secrets set '{"API_KEY":"sk-..."}' --project alice.near/my-agent
outlayer earnings`}
        </SyntaxHighlighter>

 <div className="bg-card-muted border-l-4 border-border p-4 mt-4 mb-4">
 <p className="text-sm text-foreground">
 <strong>How it works:</strong> When logged in with <code className="bg-card-muted px-1 rounded">--wallet-key</code>, the CLI stores the auth type as <code className="bg-card-muted px-1 rounded">wallet_key</code>.
 All contract operations are routed through <code className="bg-card-muted px-1 rounded">POST /wallet/v1/call</code> instead of local transaction signing.
 NEP-413 signatures (used by <code className="bg-card-muted px-1 rounded">secrets update</code>) go through <code className="bg-card-muted px-1 rounded">POST /wallet/v1/sign-message</code>.
          </p>
        </div>

 <h4 className="font-semibold text-foreground mb-2">Supported commands</h4>
 <div className="overflow-x-auto mb-4">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
              <tr>
 <th className="px-4 py-2 text-left font-semibold border-b">Command</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Status</th>
              </tr>
            </thead>
            <tbody>
 <tr className="border-b"><td className="px-4 py-2 font-mono">deploy, run, keys, secrets, earnings, versions</td><td className="px-4 py-2 text-foreground">Supported</td></tr>
 <tr><td className="px-4 py-2 font-mono">upload (FastFS)</td><td className="px-4 py-2 text-foreground">Not yet &mdash; requires raw Borsh args</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Comparison */}
 <section id="comparison" className="mb-10 scroll-mt-4">
 <AnchorHeading id="comparison">Comparison with Traditional Custody</AnchorHeading>

 <div className="overflow-x-auto mb-4">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
              <tr>
 <th className="px-4 py-2 text-left font-semibold border-b">Feature</th>
 <th className="px-4 py-2 text-left font-semibold border-b">OutLayer Agent Custody</th>
 <th className="px-4 py-2 text-left font-semibold border-b">Traditional (Fireblocks etc.)</th>
              </tr>
            </thead>
            <tbody>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Setup</td>
 <td className="px-4 py-2">One API call, instant</td>
 <td className="px-4 py-2">Enterprise onboarding, days-weeks</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Key management</td>
 <td className="px-4 py-2">MPC + TEE, no key exposure</td>
 <td className="px-4 py-2">MPC, HSM</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Policy engine</td>
 <td className="px-4 py-2">On-chain encrypted, TEE-enforced</td>
 <td className="px-4 py-2">Server-side, proprietary</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Cross-chain</td>
 <td className="px-4 py-2">NEAR Intents (gasless)</td>
 <td className="px-4 py-2">Per-chain integration</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">Gas tokens</td>
 <td className="px-4 py-2">Not needed for transfers</td>
 <td className="px-4 py-2">Required per chain</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-semibold">AI agent ready</td>
 <td className="px-4 py-2">Skill file, REST API, WASI host functions</td>
 <td className="px-4 py-2">SDK integration</td>
              </tr>
              <tr>
 <td className="px-4 py-2 font-semibold">Pricing</td>
 <td className="px-4 py-2">Pay per transaction</td>
 <td className="px-4 py-2">Monthly subscription + per-tx</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Dashboard */}
 <section id="dashboard" className="mb-10 scroll-mt-4">
 <AnchorHeading id="dashboard">Dashboard</AnchorHeading>

 <p className="text-foreground mb-4">
          The wallet owner manages everything through the OutLayer dashboard. The agent only sees the API.
        </p>

 <div className="overflow-x-auto mb-4">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
              <tr>
 <th className="px-4 py-2 text-left font-semibold border-b">Page</th>
 <th className="px-4 py-2 text-left font-semibold border-b">What it does</th>
              </tr>
            </thead>
            <tbody>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono">/wallet/manage</td>
 <td className="px-4 py-2">Create and edit policies, manage approvers, freeze/unfreeze wallet</td>
              </tr>
 <tr className="border-b">
 <td className="px-4 py-2 font-mono">/wallet/approvals</td>
 <td className="px-4 py-2">View and sign pending multisig approvals</td>
              </tr>
              <tr>
 <td className="px-4 py-2 font-mono">/wallet/audit</td>
 <td className="px-4 py-2">Full history of all transactions, policy changes, approvals, freezes</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

    </div>
  );
}
