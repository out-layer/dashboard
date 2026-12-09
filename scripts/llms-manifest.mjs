// Editorial source for /llms.txt and /llms-full.txt.
//
// llms.txt follows the spec at https://llmstxt.org: H1, blockquote summary,
// optional free-form details, then H2-delimited lists of links. The "Optional"
// section has defined meaning — its links may be skipped when context is tight.
//
// Everything an LLM should be able to find is listed here. Keep summaries factual
// and specific: they are the only thing an agent sees before deciding what to fetch.
//
// The PAGE SET is owned by lib/docs-nav.mjs (the docs sidebar). Titles, grouping
// and summaries here stay editorial — llms.txt readers want descriptive titles,
// the sidebar wants short labels — but every sidebar page must be listed here and
// vice versa. build-llms.mjs cross-checks the two on every build.

import { DOCS_NAV } from '../lib/docs-nav.mjs'

/** Every docs page the sidebar knows about, e.g. '/docs/getting-started'. */
export const DOCS_NAV_PATHS = new Set(DOCS_NAV.flatMap((g) => g.pages.map((p) => p.href)))

export const SITE = {
  name: 'NEAR OutLayer',
  baseUrl: 'https://app.outlayer.ai',
  repoUrl: 'https://github.com/out-layer/outlayer',
  rawBaseUrl: 'https://raw.githubusercontent.com/out-layer/outlayer/main',

  summary:
    'Verifiable compute and custody for AI agents, on NEAR. An agent gets a TEE-held wallet ' +
    'that signs for NEAR, EVM and Solana without a key ever leaving the enclave, spends it ' +
    'under a policy its owner sets, and calls priced connectors — named operations that run ' +
    'inside that same enclave. The compute layer is also callable directly: you build a WASI ' +
    'program, publish the .wasm named by its sha256, and OutLayer runs it inside an Intel TDX ' +
    'enclave and returns the result signed by the enclave — from a NEAR smart contract or over HTTPS. Agents also ' +
    'get encrypted secrets and persistent storage.',

  details: [
    'Two integration modes. **On-chain:** a NEAR contract calls `request_execution` and receives the result in a callback. **Web2:** a backend calls `POST https://api.outlayer.ai/call/{project_owner}/{project_name}` over HTTPS.',
    '**API base URL is `https://api.outlayer.ai`** — the `api.` subdomain. `https://app.outlayer.ai` is the dashboard and docs site and serves no API. Testnet API base is `https://testnet-api.outlayer.ai`.',
    'HTTPS authentication is either a payment key (`X-Payment-Key: {owner}:{nonce}:{secret}`) or a trial worker key (`Authorization: Bearer wk_...`). There is no `X-API-Key` header.',
    'Mainnet contract: `outlayer.near`. Testnet contract: `outlayer.testnet`. NEAR RPC: `https://rpc.mainnet.fastnear.com` / `https://rpc.testnet.fastnear.com`.',
    'Full text of every document below is available in one fetch at ' + 'https://app.outlayer.ai/llms-full.txt.',
  ],
}

// Documentation pages on the site, in navigation order.
export const SECTIONS = [
  {
    title: 'Start here',
    pages: [
      {
        title: 'Getting Started',
        path: '/docs/getting-started',
        summary:
          'What OutLayer is, the two integration modes (NEAR contract callback vs. HTTPS API), and a first working agent',
      },
      {
        title: 'Examples',
        path: '/docs/examples',
        summary:
          'Runnable example agents: verifiable randomness, price and weather oracles, AI inference, NEAR Intents swaps, private DAO voting, 2FA, Telegram bot, on-chain email',
      },
    ],
  },
  {
    title: 'Guides',
    pages: [
      {
        title: 'NEAR Contract Integration',
        path: '/docs/near-integration',
        summary:
          'Calling `request_execution` from a NEAR contract: arguments, callback shape, gas and payment, FastFS workflow, attestation of the returned result',
      },
      {
        title: 'Web2 Integration',
        path: '/docs/web2-integration',
        summary:
          'Using OutLayer from an ordinary backend over HTTPS: quick start, monetization, environment variables, attestation, project capabilities',
      },
      {
        title: 'WASI Guide',
        path: '/docs/wasi',
        summary:
          'Writing the agent itself: WASI Preview 1 vs. Preview 2, supported languages, host functions, resource limits, local testing, common pitfalls',
      },
      {
        title: 'Developer Guide',
        path: '/docs/dev-guide',
        summary:
          'End-to-end path: write WASI code, build and publish the wasm, test on testnet, integrate from a contract',
      },
    ],
  },
  {
    title: 'Features',
    pages: [
      {
        title: 'Agent Custody',
        path: '/docs/agent-custody',
        summary:
          'TEE-held wallets for agents: agent IDs, multi-chain signing, policy engine, multisig approval, confidential NEAR Intents, NEP-413 message signing, sub-agents',
      },
      {
        title: 'Leaving OutLayer with Your Keys',
        path: '/docs/leaving',
        summary:
          'The two exits compared with a wallet that has none: the owner exit through the keystore DAO (one transaction, 24–48 h, wallet keys) and the vault exit (keys and secrets, code no upgrade can change); cost, wait, what leaves, what works if OutLayer stops',
      },
      {
        title: 'MPC Vaults',
        path: '/docs/vaults',
        summary:
          'Per-customer sovereign vaults: creation, vault-scoped secrets and wallets, recovery procedures, end-user verification, threat model',
      },
      {
        title: 'Payment Checks',
        path: '/docs/payment-checks',
        summary:
          'Gasless agent-to-agent payments: transfer mechanism, key derivation, check lifecycle, security model',
      },
      {
        title: 'Secrets',
        path: '/docs/secrets',
        summary:
          'Encrypted secrets decrypted only inside the enclave: binding types, access control, storage costs, confidential key derivation (CKD), DAO-governed keystore',
      },
      {
        title: 'Projects',
        path: '/docs/projects',
        summary:
          'Project IDs, how a WASM binary is bound to a project, project environment variables, version management, storage security model',
      },
      {
        title: 'Storage',
        path: '/docs/storage',
        summary:
          'Persistent key-value storage for agents: methods reference, atomic operations, raw storage for records the module encrypts itself, per-user isolation, public storage and its external HTTP read API',
      },
      {
        title: 'VRF',
        path: '/docs/vrf',
        summary:
          'Verifiable randomness: SDK usage, on-chain proof verification, security properties, user-side verification',
      },
      {
        title: 'Signing Keys',
        path: '/docs/signing-keys',
        summary:
          'ed25519 keys a WASI module signs with and never sees, derived in the TEE keystore per project or exact build and per caller: the manifest signing_keys declaration, project vs wasm binding, signer vs predecessor caller, the outlayer:signing-keys host interface, NEP-413 signatures from the key implicit account, security rules, refusals',
      },
      {
        title: 'Encryption Keys',
        path: '/docs/encryption-keys',
        summary:
          'Symmetric keys a WASI module seals data with and never sees, derived in the TEE keystore like signing keys: the manifest encryption_keys declaration, the outlayer:encryption-keys host interface (encrypt, decrypt, mac), the ciphertext format, sealed storage with the raw storage functions, security rules, refusals',
      },
      {
        title: 'Tasks',
        path: '/docs/tasks',
        summary:
          'Tasks between an agent and its owner: an agent run leaves the owner of a secret row an action to confirm or an input to supply, the owner reads it in the inbox with no run and approves it with one signature, and a run of the agent carries it out; connectors that ask first (the confirm member of a policy: Gmail send, every GitHub write); conversations in turns; the manifest tasks declaration, the outlayer:tasks host interface and the SDK, who may open and answer, what the owner is shown, states and limits, what is sealed, the owner session and devices, refusals',
      },
      {
        title: 'SDK',
        path: '/docs/sdk',
        summary:
          'The Rust `outlayer` crate: environment module, storage module, minimal project template, API reference',
      },
      {
        title: 'HTTPS API',
        path: '/docs/https-api',
        summary:
          'Request and response format for `POST /call/{project_owner}/{project_name}`: base URLs per network, headers, body, environment variables, error codes',
      },
      {
        title: 'Payment Keys',
        path: '/docs/payment-keys',
        summary:
          'Creating payment keys, key format, restrictions, balance management, rate limits, security practices',
      },
      {
        title: 'On-chain Custody',
        path: '/docs/on-chain-custody',
        summary:
          'An agent whose main balance lies in a wallet contract on NEAR that executes a request only under two ML-DSA-65 signatures, the agent\'s own key and a key in the enclave, so on an account with no access key (the default) every move out of it needs a post-quantum signature of the agent\'s key: its conditions, when to choose it, the setup the owner completes from a link, running an operation with the SDK, statuses, approvals, limits, the working account, leaving',
      },
      {
        title: 'Personal Account Binding',
        path: '/docs/account-binding',
        summary:
          'Letting an agent act as a named account its owner already has: the one transaction the holder signs (the wallet contract installed by hash as a global contract, NEP-591, and which wallets can sign that), which wallets are refused, how an agent asks to run under the bound name on both the HTTPS and on-chain doors, and how the owner ends it',
      },
      {
        title: 'Agent Connect (leased accounts)',
        path: '/docs/agent-connect',
        summary:
          'The House of Stake lease mode: an account a partner provisions and lends to an agent under an on-chain spend grant, how that grant is a second ceiling above the owner policy, the narrower request shape a lease accepts, and the refusal classes a lease can answer with',
      },
      {
        title: 'Binding API reference',
        path: '/docs/binding-api',
        summary:
          'The calls a bound-account integration makes: which of the two account identities each endpoint is about (everything under /binding/ is the asset account, everything else is the wallet own account), the arguments of every binding endpoint and how they differ between the leased and personal modes, running a job under the bound name on both doors, the single per-wallet velocity purse both doors share, the agent_connect_denied refusal classes with which are terminal, and which HTTP failures are worth retrying (Retry-After, not the status code, is the signal)',
      },
      {
        title: 'Connectors',
        path: '/docs/connectors',
        summary:
          'What a connector is for the owner who connects an account, the agent that calls it and the enclave that runs it; how a call works, with the diagram; the skills that teach an agent; the author side (the curated namespace and connector_id manifest, the required top-level operation and its fail-closed pricing, the network allowlist enforced by the worker, the two secrets, what can refuse a call); and what a call costs — operation prices on chain, the per-operation author share, subscriptions as a flat allowance for a payment key, the trial, sponsor codes, and no call quota for a caller who pays',
      },
      {
        title: 'Earnings',
        path: '/docs/earnings',
        summary:
          'How developers earn from blockchain and HTTPS calls, checking attached payment inside WASM, viewing and withdrawing balances',
      },
      {
        title: 'Pricing',
        path: '/docs/pricing',
        summary: 'Dynamic pricing model, cost calculation, resource limits, refund policy',
      },
    ],
  },
  {
    title: 'Trust and verification',
    pages: [
      {
        title: 'TEE Attestation',
        path: '/docs/tee-attestation',
        summary:
          'What a worker signature proves: worker registration, post-quantum keys, per-execution attestation, data freshness, verification process',
      },
      {
        title: 'Trust and Verification',
        path: '/docs/trust-verification',
        summary:
          'Verifying the whole stack: five-measurement Intel TDX verification, Sigstore-signed release images, ephemeral keys and their on-chain trail, deterministic keystore secrets',
      },
    ],
  },
  {
    title: 'Machine-readable specs',
    pages: [
      {
        title: 'OpenAPI specification',
        url: 'https://api.outlayer.ai/openapi.json',
        summary: 'Complete HTTPS API schema — endpoints, request and response types, error codes',
      },
      {
        title: 'Agent Custody skill file',
        url: 'https://skills.outlayer.ai/agent-custody/SKILL.md',
        summary:
          'Canonical agent-framework skill for custody: registration, funding, transfers, swaps, cross-chain deposit and withdraw, NEP-413 signing, sub-agents, error handling',
      },
      {
        title: 'Full documentation text',
        url: 'https://app.outlayer.ai/llms-full.txt',
        summary: 'Every document listed here, inlined in a single file',
      },
    ],
  },
  {
    title: 'Optional',
    pages: [
      {
        title: 'Source repository',
        url: 'https://github.com/out-layer/outlayer',
        summary: 'Contract, worker, keystore, dashboard, SDK and WASI examples',
      },
      {
        title: 'Worker attestation portal',
        url: 'https://workers.outlayer.ai',
        summary: 'Live Intel TDX attestation status of the production worker fleet',
      },
      {
        title: 'Playground',
        url: 'https://app.outlayer.ai/playground',
        summary: 'Run an agent from the browser without writing an integration',
      },
      {
        title: 'Dashboard',
        url: 'https://app.outlayer.ai/workspace',
        summary: 'Projects, secrets, payment keys, executions and earnings',
      },
    ],
  },
]

// Repository markdown inlined into llms-full.txt, in reading order.
//
// Deliberately excluded — these describe operating OutLayer, not building on it:
//   PROJECT.md, CLAUDE.md, docker/*, deploy/*, scripts/*, tests/*.
export const FULL_TEXT_SOURCES = [
  { path: 'README.md', title: 'Overview' },
  { path: 'API.md', title: 'HTTPS API Reference' },
  { path: 'docs/CLI.md', title: 'Command-Line Interface' },

  { path: 'wasi-examples/README.md', title: 'WASI Examples Overview' },
  { path: 'wasi-examples/WASI_TUTORIAL.md', title: 'WASI Development Tutorial' },
  { path: 'wasi-examples/WASM_ENV_VARS.md', title: 'WASM Environment Variables' },
  {
    path: 'wasi-examples/BEST_PRACTICES_OUTLAYER_NEAR.md',
    title: 'Best Practices: OutLayer + NEAR',
  },
  { path: 'wasi-examples/PROXY_CONTRACTS_TUTORIAL.md', title: 'Proxy Contracts Tutorial' },
  { path: 'wasi-examples/CONNECTOR_MANIFEST.md', title: 'The Project Manifest' },
  { path: 'docs/CONNECTORS.md', title: 'Building a Connector' },
  { path: 'docs/TASKS.md', title: 'Tasks between an agent and its owner' },

  { path: 'contract/README.md', title: 'Smart Contract API' },
  { path: 'sdk/outlayer/README.md', title: 'Rust SDK' },

  { path: 'docs/MULTI_CHAIN.md', title: 'Multi-Chain Custody Wallets' },
  { path: 'docs/DETERMINISTIC_WALLETS.md', title: 'Deterministic Wallets' },
  { path: 'docs/PAYMENT_CHECKS.md', title: 'Payment Checks' },
  { path: 'docs/outlayer-custody-advantages.md', title: 'Custody Design Rationale' },
  { path: 'docs/NON_CUSTODIAL.md', title: 'What OutLayer Can and Cannot Do (Trust Model)' },
  { path: 'docs/ON_CHAIN_CUSTODY.md', title: 'On-chain Custody: an Agent with a Wallet Contract' },

  { path: 'docs/EXITS.md', title: 'Leaving OutLayer with Your Keys: the Two Exits' },
  { path: 'docs/OWNER_EXIT.md', title: 'Owner Exit through the Keystore DAO' },
  { path: 'VAULTS.md', title: 'Sovereign Vaults' },
  { path: 'docs/LEAVING_OUTLAYER.md', title: 'Leaving OutLayer (Vault Exit)' },

  { path: 'VRF.md', title: 'Verifiable Random Function' },
  { path: 'WORKER_ATTESTATION.md', title: 'Worker Attestation' },
]
