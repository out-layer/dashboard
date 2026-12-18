'use client';

import Link from 'next/link';
import { AnchorHeading, useHashNavigation } from './utils';

export default function SecretsSection() {
  useHashNavigation();

  return (
 <div className="prose max-w-none">
 <h2 className="text-3xl font-bold mb-6 text-accent-text">Secrets</h2>

 <div className="bg-card-muted p-4 rounded-lg mb-6">
 <p className="text-foreground font-semibold mb-2">Enterprise-Grade Security with CKD & MPC Network</p>
 <p className="text-foreground">
 Secrets are protected using <strong>Confidential Key Derivation (CKD)</strong> - a cutting-edge primitive that leverages
          the NEAR MPC Network to provide deterministic secrets for TEE applications. Each app gets cryptographically isolated keys
          that persist across TEE restarts, derived through distributed computation where no single node knows the final secret.
        </p>
      </div>

 <div className="space-y-6">
        <section id="what-are-secrets">
 <AnchorHeading id="what-are-secrets">What are Secrets?</AnchorHeading>
 <p className="text-foreground">
            Secrets are encrypted API keys, tokens, or sensitive data stored on-chain. They are automatically decrypted
            and injected as environment variables when your WASM code executes. The keystore service running in TEE
            handles all encryption/decryption operations.
          </p>
        </section>

        <section id="creating-secrets">
 <AnchorHeading id="creating-secrets">Creating Secrets</AnchorHeading>
 <p className="text-foreground mb-3">
 Use the <Link href="/secrets" className="text-accent-text hover:underline">Secrets</Link> page
            to create encrypted secrets. Choose what they are bound to (a project or a WASM hash) and a profile name. Secrets are encrypted
            client-side before being stored on-chain.
          </p>

 <div className="bg-card-muted p-4 rounded-lg mt-3">
 <h4 className="font-semibold mb-2 text-foreground">Two Ways to Create Secrets:</h4>

 <div className="space-y-3">
 <div className="border-l-4 border-border pl-3">
 <p className="font-semibold text-foreground mb-1">1. Manual Secrets</p>
 <p className="text-sm text-foreground mb-2">Provide key-value pairs directly (e.g., API keys you already have)</p>
 <ul className="list-disc list-inside text-sm text-foreground ml-4">
 <li>Encrypted in your browser with ECIES (X25519 ECDH + HKDF-SHA256 + ChaCha20-Poly1305) — only the TEE can decrypt</li>
 <li>Example: <code className="bg-card-muted px-2 py-1 rounded">{`{"OPENAI_KEY": "sk-..."}`}</code></li>
 <li className="text-muted-foreground">Cannot use <code className="bg-card-muted px-1 rounded">PROTECTED_*</code> prefix (reserved for auto-generated)</li>
                </ul>
              </div>

 <div className="border-l-4 border-border pl-3">
 <p className="font-semibold text-foreground mb-1">2. Auto-Generated Secrets</p>
 <p className="text-sm text-foreground mb-2">Generate cryptographically secure secrets in TEE without seeing their values</p>
 <ul className="list-disc list-inside text-sm text-foreground ml-4">
 <li>Generated inside TEE (nobody ever sees the value)</li>
 <li>Perfect for derivation keys, signing keys, encryption keys</li>
 <li className="text-foreground">Must start with <code className="bg-card-muted px-1 rounded">PROTECTED_*</code> prefix (proves TEE generation)</li>
 <li>Example: <code className="bg-card-muted px-2 py-1 rounded">PROTECTED_MASTER_KEY</code></li>
 <li>Types: hex32/64, ED25519, password:N (N = 1–1024); at most 16 per request</li>
                </ul>
              </div>
            </div>

 <div className="mt-3 p-3 bg-card-muted border border-border rounded">
 <p className="text-sm text-foreground font-medium mb-1">Naming Convention for Trust</p>
 <p className="text-xs text-foreground">
 The <code className="bg-card-muted px-1 rounded">PROTECTED_*</code> prefix proves a secret was generated in TEE and never seen by anyone (including developers).
                Manual secrets cannot use this prefix - enforced by keystore validation.
              </p>
 <p className="text-xs text-foreground mt-1"> 
 <strong>Security scope:</strong> The PROTECTED_ prefix guarantees the secret was generated inside TEE and the developer never saw its value directly. A PROTECTED_ secret cannot be accidentally leaked — it is never stored on the developer&apos;s
                machine and cannot be exposed through a compromised workstation or accidentally committed to a repository.
                At runtime, the WASM code does have access to the decrypted value (as an environment variable), so a malicious
                developer could potentially exfiltrate it through a backdoor in their code. For sensitive use cases, always audit
                the project&apos;s source code to ensure it handles PROTECTED_ secrets responsibly.
              </p>
            </div>
          </div>
        </section>

        <section id="secrets-binding">
 <AnchorHeading id="secrets-binding">Secrets Binding Types</AnchorHeading>
 <p className="text-foreground mb-3">
            Secrets can be bound to different identifiers depending on your use case:
          </p>

 <div className="space-y-3">
 <div id="project-binding" className="border-l-4 border-border pl-3 scroll-mt-4">
 <p className="font-semibold text-foreground mb-1">Project-based</p>
 <p className="text-sm text-foreground mb-2">Bind secrets to a Project - accessible by all versions</p>
 <ul className="list-disc list-inside text-sm text-foreground ml-4">
 <li>Key: <code className="bg-card-muted px-1 rounded">project_id + profile + owner</code></li>
 <li>Example: <code className="bg-card-muted px-1 rounded">alice.near/my-app:production</code></li>
 <li>Best for: Long-running projects with multiple versions</li>
 <li>Benefit: Secrets persist across version updates - no re-creation needed</li>
              </ul>
            </div>

 <div className="border-l-4 border-border pl-3">
 <p className="font-semibold text-foreground mb-1">WASM Hash-based</p>
 <p className="text-sm text-foreground mb-2">Bind secrets to a specific WASM binary (SHA256 hash)</p>
 <ul className="list-disc list-inside text-sm text-foreground ml-4">
 <li>Key: <code className="bg-card-muted px-1 rounded">wasm_hash + profile + owner</code></li>
 <li>Example: <code className="bg-card-muted px-1 rounded">cbf80ed0...2f8:production</code></li>
 <li>Best for: a WASM run directly by URL (<code className="bg-card-muted px-1 rounded">WasmUrl</code> source), immutable deployments</li>
 <li>Guarantees: only this exact binary can access the secrets</li>
 <li>A project run does not read this binding. To lock a project secret to one build, add the <strong>One build only</strong> access rule below</li>
              </ul>
            </div>

 <p className="text-xs text-muted-foreground">
 Rows bound to a repository (<code className="bg-card-muted px-1 rounded">Repo</code> accessor) are listed and can be deleted; nothing can be stored, updated or re-scoped for a repository.
            </p>
          </div>

 <div className="mt-3 p-3 bg-card-muted border border-border rounded">
 <p className="text-sm text-foreground font-medium mb-1">Project Binding Recommendation</p>
 <p className="text-xs text-foreground">
 For most use cases, <strong>Project binding</strong> is recommended. It allows you to update your WASM code
 without re-creating secrets. Create a project in the <a href="/projects" className="underline">Projects dashboard</a>,
              then bind your secrets to that project.
            </p>
          </div>

 <div className="mt-3 p-3 bg-card-muted border border-border rounded">
 <p className="text-sm text-foreground font-medium mb-1">WASM Hash Binding Security</p>
 <p className="text-xs text-foreground">
              The binding is the encryption seed, not a lookup rule: the keystore seals the secret to
              a seed that names the hash, so a different binary does not fail a check — it decrypts
              nothing. A project secret is protected differently: the
              <strong> One build only</strong> access rule is judged by the keystore against the hash
              the worker measured, which is why the lock can move to a new build without the value
              being re-entered. Neither keeps the secret inside the build: it
              reaches your code as an environment variable, and code that prints or sends it has
              leaked it.
            </p>
          </div>
        </section>

        <section id="build-lock">
 <AnchorHeading id="build-lock">Locking a secret to one build</AnchorHeading>
 <p className="text-foreground">
            Every rule above answers <em>who</em> may read a secret. This one answers <em>what</em> may
            read it, and it exists because those are different questions.
          </p>
 <p className="text-foreground mt-2">
            When you hand a credential to a project, you are trusting its code — and that code can
            change under you. A new version is published and your key goes to it, without you being
            asked. The author need not be hostile for this to matter: a dependency moves, a build
            script changes. <strong>One build only</strong> removes that
            trust from the arrangement. The secret opens for one exact binary, identified by the
            SHA-256 of the bytes that run, and a rebuild is refused. The check is made inside the
            attested enclave that holds the key, against the measurement the attested worker reports
            for the code it is about to execute — so nothing the calling code says about itself
            enters into it.
          </p>
 <p className="text-foreground mt-2">
            Your key does not become unusable at the next release. The lock and the value are stored
            apart: <strong>Access</strong> moves the lock to a new build without re-entering anything,
            so a <code className="bg-card-muted px-1 rounded">PROTECTED_</code> key generated in the
            enclave keeps its value across every release <em>you</em> approve. The decision moves from
            the author&apos;s publish button to yours.
          </p>
 <div className="mt-3 p-3 bg-card-muted border border-border rounded">
 <p className="text-sm text-foreground font-medium mb-1">How to use it</p>
 <ol className="list-decimal list-inside text-xs text-foreground space-y-1">
              <li>Take the hash of the version you approve: the SHA256 <code className="bg-card-muted px-1 rounded">outlayer upload</code> printed, the version&apos;s hash on the project, or <strong>Executed binary</strong> in any past execution&apos;s details.</li>
              <li>Use <em>Lock a secret to this build</em> there, or add the <strong>One build only</strong> rule by hand.</li>
              <li>After each release you approve, press <strong>Access</strong> and point the lock at the new build.</li>
            </ol>
          </div>
 <div className="mt-3 p-3 bg-card-muted border border-border rounded">
 <p className="text-sm text-foreground font-medium mb-1">Locking before the first run</p>
 <p className="text-xs text-foreground">
              You do not have to run a project to learn its hash. A version is named by the sha256 of
              its wasm, so the number is known when it is published — then the very first run is
              already allowed to read the secret, instead of being the thing that tells you what to
              type. The order is{' '}
              <strong>publish, lock, run</strong>: a secret stored against a project can only be
              stored once that project exists, and what must not come first is a <em>run</em>.
            </p>
 <p className="text-xs text-foreground mt-2">
              To know the hash before you publish, or to check that a published hash comes from a
              given source, build reproducibly:{' '}
              <code className="bg-card-muted px-1 rounded">scripts/build_github_wasm.sh --dir ./my-project --target wasm32-wasip2</code>{' '}
              from the <a href="https://github.com/out-layer/outlayer" target="_blank" rel="noopener noreferrer" className="underline">OutLayer repository</a> builds
              in a pinned Docker image and gives the same hash every time. A plain{' '}
              <code className="bg-card-muted px-1 rounded">cargo build</code> on your own machine
              gives a different, equally valid binary — and a different hash.
            </p>
          </div>
 <div className="mt-3 p-3 bg-card-muted border border-border rounded">
 <p className="text-sm text-foreground font-medium mb-1">Who may call</p>
 <p className="text-xs text-foreground">
              A condition is judged against the account that <strong>signed</strong> the transaction.
              That is what lets a DAO or a router call on your behalf — but it also means a contract
              you sign <em>any</em> transaction to can relay a call that names your secret into the
              project it is bound to, under your own name, with input it chose. The row admits it,
              because the signer is you.
            </p>
 <p className="text-xs text-foreground mt-2">
              <strong>Direct calls only</strong> (on a secret&rsquo;s Access panel, or{' '}
              <code className="bg-card-muted px-1 rounded">outlayer secrets set --direct</code>) adds a
              rule judged on the account that <em>called</em> the contract instead: a call is admitted
              only when that account is one the row names — you and your grantees — with no other
              contract in between. Name the contracts you do compose through under &ldquo;Also
              through these contracts&rdquo; (<code className="bg-card-muted px-1 rounded">--via</code>).
              In the full condition it is{' '}
              <code className="bg-card-muted px-1 rounded">Predecessor</code> wrapping any rule — a
              whitelist, a DAO membership, a pattern — judged on the calling account.
            </p>
 <p className="text-xs text-foreground mt-2">
              Two edges. Over HTTPS nothing relays a call: your payment key&rsquo;s owner is judged as
              the calling account, so the rule changes nothing there. And a function-call access key
              on your own account signs directly — the calling account is you — so a dapp holding one
              is not something this rule can see.
            </p>
          </div>
 <p className="text-foreground mt-3">
            The hash does not drift on its own. A version is a file named by its hash, so a lock you
            set stays good until <em>someone publishes a new version</em> — which is exactly the event
            it exists to catch. For a reproducible build to give the same hash, the project has to
            commit its{' '}
            <code className="bg-card-muted px-1 rounded">Cargo.lock</code>: without one its
            dependency versions are chosen afresh at build time, and the bytes can change with no
            change to your code.
          </p>
 <div className="mt-3 p-3 bg-card-muted border border-border rounded">
 <p className="text-sm text-foreground font-medium mb-1">What it does not do</p>
 <p className="text-xs text-foreground">
              It decides which build may <em>read</em> the secret, not what that build does with it
              afterwards. The value reaches the code as an environment variable, so code you have
              locked to is code you have chosen to trust with it — review the build you pin.
            </p>
          </div>
        </section>

        <section id="lending-a-secret">
 <AnchorHeading id="lending-a-secret">Lending a secret to an agent</AnchorHeading>
 <p className="text-foreground">
            A secret you store stays <strong>yours</strong>. Handing it to an agent does not copy it
            anywhere: the row keeps your account as its owner and your profile as its name, and the
            agent merely <em>names</em> it in a call through{' '}
            <code className="bg-card-muted px-1 rounded">secrets_ref</code>. Take the grant away and
            it has nothing — there was never a second copy to take back.
          </p>
 <p className="text-foreground mt-2">
            A grant names any NEAR account: a person, an ordinary named account, or a custody wallet.
            A wallet&apos;s account is the implicit one that pays for its calls, which is why it looks
            like 64 hex characters; the <strong>Access</strong> form offers your own wallets by name
            so you need not hunt for it.
          </p>
 <div className="mt-3 p-3 bg-card-muted border border-border rounded">
 <p className="text-sm text-foreground font-medium mb-1">Worked example: a Gmail key, to one agent, for a day</p>
 <ol className="list-decimal list-inside text-xs text-foreground space-y-1">
              <li>Store the key under your own account — <em>Project</em> binding, profile <code className="bg-card-muted px-1 rounded">gmail</code>. The default condition admits you alone.</li>
              <li>Press <strong>Access</strong> on the card, paste the agent&apos;s account, tick <strong>Until</strong> and pick tomorrow.</li>
              <li>Save. The stored condition becomes <code className="bg-card-muted px-1 rounded">Or[Whitelist[you], And[Whitelist[agent], ValidUntil(tomorrow)]]</code> — you keep access, the agent&apos;s lapses on its own.</li>
            </ol>
 <p className="text-xs text-foreground mt-2">
              Nothing is re-encrypted at any step: <strong>Access</strong> changes the condition and
              leaves the value alone, so a <code className="bg-card-muted px-1 rounded">PROTECTED_</code> key
              generated in the enclave survives every grant and revocation.
            </p>
          </div>
 <p className="text-foreground mt-3">
            <strong>An expiry is not a revocation.</strong> The expiry is for a grant you already know
            the end of — a lease, a trial, a day of work — and it lapses without you doing anything.
            Revoking is for changing your mind sooner: remove the account and the next call is
            refused. The secrets page lists every account your secrets are handed to, with a
            one-click revoke, so a grant that outlived its agent is found rather than remembered.
          </p>
 <p className="text-foreground mt-2">
            The rules compose, and this is the tightest useful shape:{' '}
            <code className="bg-card-muted px-1 rounded">And[Whitelist[agent], ValidUntil(tomorrow), WasmHash(build)]</code>{' '}
            — one agent, one day, one build. The agent is admitted only while all three hold.
          </p>
        </section>

        <section id="access-control">
 <AnchorHeading id="access-control">Access Control</AnchorHeading>
 <p className="text-foreground">
            Control who can decrypt your secrets using flexible access conditions:
          </p>
 <ul className="list-disc list-inside space-y-2 text-foreground mt-2">
 <li><strong>AllowAll:</strong> anyone who names the secret can run the project with it — right for an app&apos;s own credential named in its manifest, not for a personal one</li>
 <li><strong>Whitelist:</strong> specific NEAR accounts only — the default for a new personal secret under a project is your own account</li>
 <li><strong>NEAR Balance:</strong> accounts with a minimum NEAR balance</li>
 <li><strong>FT/NFT Balance:</strong> token holders only</li>
 <li><strong>Account Pattern:</strong> regex over the account id, anchored to the whole id</li>
 <li><strong>Until a date:</strong> admits only before an instant (UTC); with a whitelist under AND it is a grant that lapses on its own</li>
 <li><strong>One build only:</strong> admits only a run of one exact build — the SHA-256 of the WebAssembly bytes, shown as <em>Executed binary</em> in an execution&apos;s details. With a whitelist under AND it is your secret that a rebuild cannot open; <em>Access</em> moves it to the next build without re-storing, so a generated <code className="bg-card-muted px-1 rounded">PROTECTED_</code> key keeps its value across the releases you approve</li>
 <li><strong>Logic:</strong> AND / OR / NOT combinations of the above</li>
          </ul>
 <p className="text-foreground mt-3">
            <strong>Access</strong> on a secret card changes the condition without touching the value:
            grant an agent by its wallet account (the 64-character account that pays for its calls &mdash;
            your own custody wallets are offered by name), with an expiry for a leased agent, and revoke
            by removing it. The secrets page also lists every account your secrets are handed to, with a
            one-click revoke, so a grant that has outlived its agent is found rather than remembered. The
            agent names the secret in its call with{' '}
            <code className="bg-card-muted px-1 rounded">secrets_ref</code>.
          </p>
        </section>

        <section id="author-secrets">
 <AnchorHeading id="author-secrets">The author&apos;s secret &mdash; for any project</AnchorHeading>
 <p className="text-foreground">
            Everything above is a secret a <em>caller</em> names in a call. A project can also carry
            one of its <strong>author&apos;s</strong> own &mdash; an upstream API key, an SMTP password
            &mdash; decrypted into <em>every</em> run without the caller naming anything. Any WASI
            project, not only a connector: the artefact declares it in its{' '}
            <code className="bg-card-muted px-1 rounded">outlayer.manifest</code> section:
          </p>
 <pre className="bg-card-muted p-3 rounded text-sm overflow-x-auto mt-2"><code>{`{ "author_secrets": { "profile": "prod" } }`}</code></pre>
 <p className="text-foreground mt-2">
            Then store that profile on the <Link href="/secrets" className="text-accent-text underline">Secrets page</Link>{' '}
            under the accessor <strong>Project</strong> of this project (the form says so beside the
            profile field). The row&apos;s owner is the publishing account unless the manifest names
            another <code className="bg-card-muted px-1 rounded">owner</code> &mdash; a team account may
            hold the credential while a developer account publishes.
          </p>
 <p className="text-foreground mt-2">
            Its <strong>access condition is who may run the project at all</strong>: the keystore judges
            it against the real caller before anything executes, so{' '}
            <code className="bg-card-muted px-1 rounded">AllowAll</code> makes a public app, a whitelist
            or a DAO role makes an app for a circle, and a caller outside it is refused before the code
            runs. A declared profile nobody has stored refuses every run, with a message that says what
            to store. A caller&apos;s own secret (named with{' '}
            <code className="bg-card-muted px-1 rounded">secrets_ref</code>) sits beside the author&apos;s;
            a name defined on both sides refuses that call, and a name the caller brings that the author
            never stored is added as the caller&apos;s &mdash; store every name your code reads.
          </p>
        </section>

        <section id="agent-secrets">
 <AnchorHeading id="agent-secrets">Secrets left FOR an agent</AnchorHeading>
 <p className="text-foreground">
            Everything above is a secret <em>you</em> own. This is the other direction: a credential
            stored under an <strong>agent&apos;s</strong> account, so a connector it calls can use your
            API token without the agent ever holding it.
          </p>
 <p className="text-foreground mt-2">
            The agent cannot store it itself. Its custody wallet has no NEAR to pay for the write, and
            the key that authorises one never leaves the TEE — so the coordinator prepares the call and
            a <strong>person sends and pays for it</strong>. The value is encrypted in the browser before
            it goes anywhere: neither the page nor the coordinator sees it.
          </p>
 <p className="text-foreground mt-2">
            Store one on the <Link href="/secrets" className="text-accent-text underline">Secrets page</Link>,
            in the &ldquo;for an agent&rdquo; form. A link may propose <em>which</em> secret to create and
            deliberately cannot carry its value or the agent&apos;s key — both would end up in browser
            history, referrers and proxy logs:
          </p>
 <pre className="bg-card-muted p-3 rounded text-sm overflow-x-auto mt-2"><code>{`https://app.outlayer.ai/secrets?project=connectors.outlayer.near/near-email&name=SENDGRID_KEY`}</code></pre>
 <p className="text-foreground mt-2">
            It is filed against a <strong>scope</strong> — a project id or a WASM hash — and read only by
            code running under it. Cost is ~0.1 NEAR, the excess refunded.
          </p>
 <p className="text-foreground mt-2">
            Once stored, the deposit belongs to the <strong>agent&apos;s wallet</strong>, not to whoever
            paid it. A delete is prepared the same way (
            <code className="bg-card-muted px-1 rounded">POST /wallet/v1/agent-secret/delete/prepare</code>{' '}
            with your account as <code className="bg-card-muted px-1 rounded">payer</code>) and sent from
            your NEAR wallet: you pay the gas, and the storage deposit returns to the agent&apos;s wallet.
            A smaller secret stored over a larger one returns the difference to the agent&apos;s wallet
            too; you get back only what you attached above what the write needed.
          </p>

 <h3 className="text-lg font-semibold mt-4 mb-2">Asking for it at call time</h3>
 <p className="text-foreground">
            Nothing is fetched unless the call asks. Most calls need no secret, and a lookup that always
            ran would add a keystore round trip to every one of them:
          </p>
 <pre className="bg-card-muted p-3 rounded text-sm overflow-x-auto mt-2"><code>{`curl -s -X POST -H "Content-Type: application/json" \\
  -H "X-Payment-Key: $PAYMENT_KEY" \\
  -H "x-use-owner-secret: true" \\
  -d '{"input":{"operation":"send"}}' \\
  "https://api.outlayer.ai/call/connectors.outlayer.near/near-email"`}</code></pre>
 <p className="text-foreground mt-2">
            The address it is read from is the agent&apos;s own account — the primary key of its payment
            key&apos;s row, not anything the caller can choose. That is what makes it unforgeable: only the
            agent&apos;s <code className="bg-card-muted px-1 rounded">wk_</code> can make that wallet sign.
          </p>
        </section>

        <section id="using-secrets">
 <AnchorHeading id="using-secrets">Using Secrets in Code</AnchorHeading>
 <p className="text-foreground">
            Access secrets in your WASM code using standard environment variable functions. In Rust:
 <code className="bg-card-muted px-2 py-1 rounded ml-1">std::env::var(&quot;API_KEY&quot;)</code>
          </p>
 <p className="text-foreground mt-3">
 <strong>A secret never goes where the input says.</strong> The keystore hands a secret to the
            build its row names; from there your code decides where it travels. Anyone the row&apos;s access
            condition admits &mdash; everyone, for AllowAll &mdash; can run your build with your key, so a URL,
            host or address taken from the input must never receive a secret: not in a header, the URL or the
            body. A destination that receives a secret is either fixed by the author (a constant, or an exact
            host allowlist the code checks before attaching it), named by the secret&apos;s owner in the same
            row (<code className="bg-card-muted px-1 rounded">OPENAI_ENDPOINT</code> beside{' '}
 <code className="bg-card-muted px-1 rounded">OPENAI_API_KEY</code>), or, for a connector, also bounded by
            its manifest&apos;s <code className="bg-card-muted px-1 rounded">capabilities.network</code>, which the
            worker enforces whatever the code does. The input may choose what is asked, never where the
            credential is sent; an error message or answer that echoes a secret publishes it too.
          </p>
        </section>

        <section id="storage-costs">
 <AnchorHeading id="storage-costs">Storage Costs</AnchorHeading>
 <p className="text-foreground">
            A secret holds a storage deposit of 0.00001 NEAR per byte it occupies on chain: the ciphertext, the
            access condition, and the row&apos;s key (scope, profile, owner) stored once in the row and twice
            in the owner&apos;s index, with 40 bytes of overhead per record, plus the owner&apos;s index
            record and, for a vault-bound secret, its binding. For a short credential that is a few hundred
            bytes besides the ciphertext; a large <code className="bg-card-muted px-1 rounded">Whitelist</code>{' '}
            costs more. <code className="bg-card-muted px-1 rounded">estimate_storage_cost</code> gives the exact
            figure, and the Secrets page attaches it. A delete returns the deposit the row holds to the
            row&apos;s owner; storing or editing a row prices it again, a row holding more than its new price
            returns the difference, and one holding less is paid up to it.
          </p>
        </section>

        <section id="security-model">
 <AnchorHeading id="security-model">Security Model</AnchorHeading>
 <p className="text-foreground">
            Secrets are encrypted in your browser using ECIES: an ephemeral X25519 ECDH exchange
            against the keystore&apos;s public key, HKDF-SHA256 to derive the symmetric key, and
            ChaCha20-Poly1305 AEAD for the payload. The matching private key exists only inside
            the TEE, so <strong>not even the browser that encrypted a secret can decrypt it
            again</strong> — the public key published by the keystore can encrypt and nothing else.
          </p>
 <p className="text-foreground mt-3">
            Decryption happens in TEE workers with attestation verification, so plaintext exists
            only inside the enclave. Ciphertext is stored on-chain and is useless without the
            enclave-held key. Each encryption uses a fresh ephemeral keypair and nonce, so
            encrypting the same value twice produces different ciphertext, and the AEAD tag makes
            tampering detectable rather than silently decrypting to garbage.
          </p>
        </section>

        <section id="confidential-key-derivation">
 <AnchorHeading id="confidential-key-derivation">Confidential Key Derivation (CKD)</AnchorHeading>

 <div className="bg-card-muted p-4 rounded-lg mb-4">
 <h4 className="font-semibold text-foreground mb-2">How Keystore Gets Its Derivation Key via MPC</h4>
 <p className="text-foreground mb-3">
              The keystore worker itself is a TEE application that obtains its derivation key through NEAR MPC Network via DAO governance.
 <strong>Critically, the keystore uses a functional key (not a full access key)</strong> that can ONLY call the MPC signer
 through the DAO contract's <code className="bg-card-muted px-1 rounded">request_key</code> method. This architectural decision ensures
              the keystore cannot directly access the MPC network - it must go through DAO governance, making all operations auditable on-chain.
              Once authorized by the DAO, the keystore requests a deterministic derivation key from MPC nodes using Confidential Key Derivation.
              This derivation key is then used to decrypt secrets for other applications, ensuring all cryptographic operations stay within the TEE.
            </p>

            {/* Desktop Diagram 1: Registration */}
 <div className="hidden md:block bg-card border-2 border-border-strong rounded-lg p-6 mb-6 overflow-x-auto">
 <svg viewBox="0 0 900 305" className="w-full" style={{ maxWidth: '900px', margin: '0 auto' }}>
                {/* Define gradients and arrow markers */}
                <defs>
                  <linearGradient id="teeGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="var(--warning)" stopOpacity="0.8" />
                  </linearGradient>
                  <linearGradient id="daoGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="var(--info)" stopOpacity="0.8" />
                  </linearGradient>
                  <marker id="arrowPurple" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
                    <polygon points="0 0, 10 5, 0 10" fill="var(--info)" />
                  </marker>
                  <marker id="arrowGreen" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
                    <polygon points="0 0, 10 5, 0 10" fill="var(--success)" />
                  </marker>
                  <marker id="arrowOrange" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
                    <polygon points="0 0, 10 5, 0 10" fill="var(--accent)" />
                  </marker>
                </defs>

                {/* Title */}
                <text x="450" y="20" textAnchor="middle" fontSize="20" fontWeight="bold" fill="#1f2937">
                  Phase 1: Keystore Registration
                </text>

                {/* Keystore TEE */}
                <g transform="translate(50, 60)">
                  <rect x="0" y="0" width="180" height="120" fill="url(#teeGradient)" rx="8" stroke="var(--warning)" strokeWidth="2" />
 <text x="90" y="25" textAnchor="middle" fill="var(--accent-text)" fontSize="14" fontWeight="bold">Keystore TEE</text>
                  <line x1="10" y1="35" x2="170" y2="35" stroke="var(--accent-text)" strokeOpacity="0.5" />
 <text x="90" y="55" textAnchor="middle" fill="var(--accent-text)" fontSize="11">1. Generate keypair</text>
 <text x="90" y="75" textAnchor="middle" fill="var(--accent-text)" fontSize="11">2. Generate attestation</text>
 <text x="90" y="95" textAnchor="middle" fill="var(--accent-text)" fontSize="11">3. TDX measurements (MRTD+RTMR0-3)</text>
                </g>

                {/* DAO Contract */}
                <g transform="translate(360, 60)">
                  <rect x="0" y="0" width="180" height="120" fill="url(#daoGradient)" rx="8" stroke="var(--info)" strokeWidth="2" />
 <text x="90" y="25" textAnchor="middle" fill="white" fontSize="14" fontWeight="bold">DAO Contract</text>
                  <line x1="10" y1="35" x2="170" y2="35" stroke="white" strokeOpacity="0.5" />
 <text x="90" y="55" textAnchor="middle" fill="white" fontSize="11">Verifies TEE attestation</text>
 <text x="90" y="75" textAnchor="middle" fill="white" fontSize="11">Verifies TEE environment</text>
 <text x="90" y="95" textAnchor="middle" fill="white" fontSize="11">Creates proposal</text>
                </g>

                {/* DAO Members */}
                <g transform="translate(670, 60)">
                  <rect x="0" y="0" width="180" height="120" fill="#e9d5ff" stroke="var(--info)" strokeWidth="2" rx="8" />
 <text x="90" y="25" textAnchor="middle" fontSize="14" fontWeight="bold" fill="var(--info)">DAO Members</text>
                  <line x1="10" y1="35" x2="170" y2="35" stroke="var(--info)" strokeOpacity="0.5" />
 <text x="90" y="55" textAnchor="middle" fontSize="11" fill="var(--info)">Review input data</text>
 <text x="90" y="75" textAnchor="middle" fontSize="11" fill="var(--info)">Vote on proposal</text>
 <text x="90" y="95" textAnchor="middle" fontSize="11" fill="var(--info)">Need &gt;50% approval</text>
                </g>

                {/* Arrows */}
                {/* 1: Submit attestation */}
                <path d="M 230 120 L 355 120" stroke="var(--info)" strokeWidth="2" markerEnd="url(#arrowPurple)" />
 <text x="295" y="135" textAnchor="middle" fontSize="11" fill="var(--info)">1. Submit</text>
 <text x="295" y="150" textAnchor="middle" fontSize="11" fill="var(--info)">attestation</text>

                {/* 2: Create proposal */}
                <path d="M 540 120 L 665 120" stroke="var(--info)" strokeWidth="2" markerEnd="url(#arrowPurple)" />
 <text x="605" y="135" textAnchor="middle" fontSize="11" fill="var(--info)">2. Create</text>
 <text x="605" y="150" textAnchor="middle" fontSize="11" fill="var(--info)">proposal</text>

                {/* 3: Vote approval */}
                <path d="M 760 180 L 760 225" stroke="var(--success)" strokeWidth="2" markerEnd="url(#arrowGreen)" />
 <text x="770" y="200" fontSize="11" fill="var(--success)">3. Approve</text>

                {/* Result: Functional Key */}
                <g transform="translate(400, 230)">
                  <rect x="0" y="0" width="400" height="70" fill="var(--card-muted)" stroke="var(--success)" strokeWidth="2" rx="8" />
 <text x="200" y="25" textAnchor="middle" fontSize="14" fontWeight="bold" fill="var(--success)">Registration Complete</text>
                  <line x1="20" y1="35" x2="380" y2="35" stroke="var(--success)" strokeOpacity="0.5" />
 <text x="200" y="55" textAnchor="middle" fontSize="12" fill="var(--success)">Functional key added to DAO contract. Keystore can now call CKD</text>
                </g>

                {/* 4: Adds key */}
                <path d="M 460 230 L 460 185" stroke="var(--success)" strokeWidth="2" markerEnd="url(#arrowGreen)" />
 <text x="470" y="215" fontSize="11" fill="var(--success)">4. Adds key</text>
              </svg>
            </div>

            {/* Desktop Diagram 2: CKD Flow */}
 <div className="hidden md:block bg-card border-2 border-border-strong rounded-lg p-6 mb-3 overflow-x-auto">
 <svg viewBox="0 0 1000 375" className="w-full" style={{ maxWidth: '1000px', margin: '0 auto' }}>
                {/* Define gradients and arrow markers */}
                <defs>
                  <linearGradient id="teeGradient2" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="var(--warning)" stopOpacity="0.8" />
                  </linearGradient>
                  <linearGradient id="daoGradient2" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="var(--info)" stopOpacity="0.8" />
                  </linearGradient>
                  <linearGradient id="mpcGradient2" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="var(--info)" stopOpacity="0.8" />
                  </linearGradient>
                  <marker id="arrowBlue2" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
                    <polygon points="0 0, 10 5, 0 10" fill="var(--info)" />
                  </marker>
                  <marker id="arrowPurple2" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
                    <polygon points="0 0, 10 5, 0 10" fill="var(--info)" />
                  </marker>
                  <marker id="arrowGreen2" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
                    <polygon points="0 0, 10 5, 0 10" fill="var(--success)" />
                  </marker>
                </defs>

                {/* Title */}
                <text x="500" y="20" textAnchor="middle" fontSize="20" fontWeight="bold" fill="#1f2937">
                  Phase 2: CKD Flow
                </text>

                {/* Keystore TEE with functional key */}
                <g transform="translate(50, 60)">
                  <rect x="0" y="0" width="160" height="120" fill="url(#teeGradient2)" rx="8" stroke="var(--warning)" strokeWidth="2" />
 <text x="80" y="25" textAnchor="middle" fill="var(--accent-text)" fontSize="14" fontWeight="bold">Keystore TEE</text>
                  <rect x="20" y="35" width="120" height="25" fill="#fff7ed" rx="5" />
 <text x="80" y="52" textAnchor="middle" fontSize="10" fill="var(--accent-text)" fontWeight="bold">Has limited key</text>
                  <line x1="10" y1="70" x2="150" y2="70" stroke="var(--accent-text)" strokeOpacity="0.5" />
 <text x="80" y="90" textAnchor="middle" fill="var(--accent-text)" fontSize="11">Needs CKD for</text>
 <text x="80" y="108" textAnchor="middle" fill="var(--accent-text)" fontSize="11">app secrets</text>
                </g>

                {/* DAO Contract Gateway */}
                <g transform="translate(300, 60)">
                  <rect x="0" y="0" width="160" height="120" fill="url(#daoGradient2)" rx="8" stroke="var(--info)" strokeWidth="2" />
 <text x="80" y="25" textAnchor="middle" fill="white" fontSize="14" fontWeight="bold">DAO Contract</text>
 <text x="80" y="45" textAnchor="middle" fill="white" fontSize="10">(Gateway)</text>
                  <line x1="10" y1="55" x2="150" y2="55" stroke="white" strokeOpacity="0.5" />
 <text x="80" y="75" textAnchor="middle" fill="white" fontSize="11">Only functional</text>
 <text x="80" y="93" textAnchor="middle" fill="white" fontSize="11">key can call</text>
 <text x="80" y="110" textAnchor="middle" fill="white" fontSize="10">request_key()</text>
                </g>

                {/* MPC Contract */}
                <g transform="translate(540, 60)">
                  <rect x="0" y="0" width="160" height="120" fill="url(#mpcGradient2)" rx="8" stroke="var(--info)" strokeWidth="2" />
 <text x="80" y="25" textAnchor="middle" fill="white" fontSize="14" fontWeight="bold">MPC Contract</text>
 <text x="80" y="45" textAnchor="middle" fill="white" fontSize="10">v1.signer-prod</text>
                  <line x1="10" y1="55" x2="150" y2="55" stroke="white" strokeOpacity="0.5" />
 <text x="80" y="75" textAnchor="middle" fill="white" fontSize="11">Coordinates</text>
 <text x="80" y="93" textAnchor="middle" fill="white" fontSize="11">key derivation</text>
                </g>

                {/* MPC Network */}
                <g transform="translate(710, 60)">
 <text x="110" y="15" textAnchor="middle" fontSize="13" fontWeight="bold" fill="var(--info)">MPC Network</text>

                  {/* Nodes in circle */}
                  <g transform="translate(110, 70)">
                    <circle cx="0" cy="-30" r="15" fill="var(--card-muted)" stroke="var(--info)" strokeWidth="2" />
 <text x="0" y="-26" textAnchor="middle" fontSize="8" fill="var(--info)">N1</text>

                    <circle cx="26" cy="-15" r="15" fill="var(--card-muted)" stroke="var(--info)" strokeWidth="2" />
 <text x="26" y="-11" textAnchor="middle" fontSize="8" fill="var(--info)">N2</text>

                    <circle cx="26" cy="15" r="15" fill="var(--card-muted)" stroke="var(--info)" strokeWidth="2" />
 <text x="26" y="19" textAnchor="middle" fontSize="8" fill="var(--info)">N3</text>

                    <circle cx="0" cy="30" r="15" fill="var(--card-muted)" stroke="var(--info)" strokeWidth="2" />
 <text x="0" y="34" textAnchor="middle" fontSize="8" fill="var(--info)">N4</text>

                    <circle cx="-26" cy="15" r="15" fill="var(--card-muted)" stroke="var(--info)" strokeWidth="2" />
 <text x="-26" y="19" textAnchor="middle" fontSize="8" fill="var(--info)">N5</text>

                    <circle cx="-26" cy="-15" r="15" fill="var(--card-muted)" stroke="var(--info)" strokeWidth="2" />
 <text x="-26" y="-11" textAnchor="middle" fontSize="8" fill="var(--info)">N6</text>

                    <circle cx="0" cy="0" r="15" fill="#60a5fa" stroke="var(--info)" strokeWidth="2" />
 <text x="0" y="4" textAnchor="middle" fontSize="8" fill="white">N7</text>
                  </g>

 <text x="110" y="155" textAnchor="middle" fontSize="12" fill="#64748b">Distributed</text>
 <text x="110" y="170" textAnchor="middle" fontSize="12" fill="#64748b">computation</text>
                </g>

                {/* Flow arrows */}
                {/* 1: Request CKD */}
                <path d="M 210 120 L 300 120" stroke="var(--info)" strokeWidth="2" markerEnd="url(#arrowPurple2)" />
 <text x="255" y="140" textAnchor="middle" fontSize="11" fill="var(--info)">1. Request CKD</text>
 <text x="255" y="155" textAnchor="middle" fontSize="11" fill="var(--info)">(limited key)</text>

                {/* 2: Forward to MPC */}
                <path d="M 460 120 L 540 120" stroke="var(--info)" strokeWidth="2" markerEnd="url(#arrowBlue2)" />
 <text x="495" y="140" textAnchor="middle" fontSize="11" fill="var(--info)">2. Forward</text>
 <text x="495" y="155" textAnchor="middle" fontSize="11" fill="var(--info)">to MPC</text>

                {/* 3: Distribute */}
                <path d="M 710 120 L 770 120" stroke="var(--info)" strokeWidth="2" markerEnd="url(#arrowBlue2)" />
 <text x="740" y="140" textAnchor="middle" fontSize="11" fill="var(--info)">3. Compute</text>

                {/* 4: Return encrypted key */}
                <path d="M 820 190 Q 480 320 130 190"
                      fill="none"
                      stroke="var(--success)"
                      strokeWidth="3"
                      strokeDasharray="8,4"
                      markerEnd="url(#arrowGreen2)" />

                <rect x="350" y="270" width="300" height="50" fill="white" stroke="var(--success)" strokeWidth="2" rx="8" />
 <text x="500" y="290" textAnchor="middle" fontSize="14" fontWeight="bold" fill="var(--success)">4. Encrypted Derivation Key</text>
 <text x="500" y="308" textAnchor="middle" fontSize="14" fill="var(--success)">(Only TEE can decrypt)</text>

                {/* Properties */}
                <rect x="100" y="340" width="800" height="30" fill="var(--card-muted)" stroke="var(--success)" strokeWidth="2" rx="8" />
                <text x="500" y="360" textAnchor="middle" fontSize="12" fill="var(--success)" fontWeight="bold">
                  Deterministic  |  Persistent  |  Survives restarts  |  No single point of failure
                </text>
              </svg>
            </div>

            {/* Mobile Simplified View with ASCII Diagrams */}
 <div className="md:hidden bg-card border-2 border-border-strong rounded-lg p-4 mb-3">
 <div className="space-y-6">
                {/* Phase 1: Registration */}
 <div className="bg-card-muted p-4 rounded-lg border-2 border-border">
 <h4 className="font-bold text-foreground mb-3">Phase 1: Registration (One-time)</h4>

 <div className="bg-card p-3 rounded font-mono text-xs">
 <pre className="whitespace-pre">{`┌──────────┐
│ Keystore │
│   TEE    │
│          │
│• Generate│
│  keypair │
│• TDX     │
│ measures │
└────┬─────┘
     │
     │ 1. Submit
     │ attestation
     ▼
┌──────────┐
│   DAO    │
│ Contract │
│          │
│• Verify  │
│  attest. │
│• Create  │
│ proposal │
└────┬─────┘
     │
     │ 2. Send
     │ proposal
     ▼
┌──────────┐
│   DAO    │
│ Members  │
│          │
│• Review  │
│ measures │
│• Vote    │
│  (>50%)  │
└────┬─────┘
     │
     │ 3. Approve
     ▼
┌──────────┐
│         │
│APPROVED  │
│          │
│Functional│
│key added │
│ to DAO   │
└──────────┘`}</pre>
                  </div>
                </div>

                {/* Phase 2: CKD Flow */}
 <div className="bg-card-muted p-4 rounded-lg border-2 border-border">
 <h4 className="font-bold text-foreground mb-3">Phase 2: CKD Flow (Repeatable)</h4>

 <div className="bg-card p-3 rounded font-mono text-xs">
 <pre className="whitespace-pre">{`┌──────────┐
│ Keystore │
│   TEE    │
│          │
│ Has     │
│  func key│
│• Needs   │
│  CKD     │
└────┬─────┘
     │
     │ 1. Request
     │ CKD with
     │ func key
     ▼
┌──────────┐
│   DAO    │
│ Contract │
│(Gateway) │
│          │
│Only func │
│key can   │
│call      │
└────┬─────┘
     │
     │ 2. Forward
     │ request_key()
     ▼
┌──────────┐
│   MPC    │
│ Contract │
│          │
│v1.signer-│
│   prod   │
│          │
│Coordinate│
│derivation│
└────┬─────┘
     │
     │ 3. Distribute
     │ to nodes
     ▼
┌──────────┐
│   MPC    │
│  Nodes   │
│          │
│  ● ● ●   │
│   ● ●    │
│  ● ● ●   │
│          │
│ Compute  │
│BLS12-381 │
└────┬─────┘
     │
     │ 4. Return
     │ encrypted
     │ derivation key
     ▼
┌──────────┐
│ Keystore │
│ receives │
│encrypted │
│   key    │
│          │
│ Only TEE │
│   can    │
│ decrypt  │
└──────────┘`}</pre>
                  </div>
                </div>

                {/* Key Properties */}
 <div className="bg-card-muted p-3 rounded-lg border border-border">
 <h4 className="font-semibold text-foreground mb-2 text-sm">Key Properties</h4>
 <div className="grid grid-cols-2 gap-2 text-xs">
 <div className="flex items-center gap-1">
 <span className="text-foreground">&#10003;</span>
 <span>Deterministic</span>
                    </div>
 <div className="flex items-center gap-1">
 <span className="text-foreground">&#10003;</span>
 <span>Persistent</span>
                    </div>
 <div className="flex items-center gap-1">
 <span className="text-foreground">&#10003;</span>
 <span>Survives restarts</span>
                    </div>
 <div className="flex items-center gap-1">
 <span className="text-foreground">&#10003;</span>
 <span>No single point of failure</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

 <p className="text-sm text-foreground mb-2">
 <strong>Two-Level Architecture:</strong>
            </p>
 <ul className="list-disc list-inside text-sm text-foreground space-y-1 mb-3">
 <li><strong>Level 1:</strong> Keystore obtains derivation key from NEAR MPC via CKD protocol through DAO contract. This happens <strong>once at keystore startup</strong>, not on every secret decryption request</li>
 <li><strong>Level 2:</strong> Keystore uses the cached derivation key to decrypt app secrets on demand</li>
 <li>All operations happen inside TEE - keys never leave the enclave</li>
 <li>DAO governance ensures only legitimate keystores get derivation keys</li>
 <li>Functional keys restrict keystore operations through DAO contract</li>
 <li>All key derivation requests are logged on-chain for auditability</li>
 <li>MPC Network ensures no single entity controls the derivation key generation</li>
            </ul>
          </div>

 <div className="grid md:grid-cols-2 gap-4 mb-4">
 <div className="border rounded-lg p-4 bg-card-muted">
 <h4 className="font-semibold text-foreground mb-2">Key Properties</h4>
 <ul className="text-sm text-foreground space-y-1">
 <li>&#8226; <strong>Deterministic:</strong> Same app_id always gets same secret</li>
 <li>&#8226; <strong>Private:</strong> Secret known only to TEE app</li>
 <li>&#8226; <strong>Distributed:</strong> No single MPC node has the secret</li>
 <li>&#8226; <strong>Persistent:</strong> Works across TEE restarts</li>
              </ul>
            </div>

 <div className="border rounded-lg p-4 bg-card-muted">
 <h4 className="font-semibold text-foreground mb-2">Security Guarantees</h4>
 <ul className="text-sm text-foreground space-y-1">
 <li>&#8226; BLS signatures on BLS12-381 curves</li>
 <li>&#8226; ElGamal encryption for transport</li>
 <li>&#8226; TEE attestation verification</li>
 <li>&#8226; Threshold cryptography (t-of-n)</li>
              </ul>
            </div>
          </div>

 <div className="bg-card-muted border-l-4 border-border p-4">
 <h4 className="font-semibold text-foreground mb-2">Why MPC-based CKD is Revolutionary</h4>
 <p className="text-sm text-foreground">
              Traditional approaches either store keys (security risk) or lose them on restart (no persistence).
              NEAR&apos;s MPC-based CKD is unique: it provides deterministic secrets through distributed computation where
              no single entity ever has the complete key. This combines the benefits of persistence, security, and
              decentralization - a combination not available in other systems.
            </p>
          </div>
        </section>

        <section id="dao-governance">
 <AnchorHeading id="dao-governance">DAO Governance & Keystore Authorization</AnchorHeading>

 <div className="bg-card-muted p-4 rounded-lg mb-4">
 <h4 className="font-semibold text-foreground mb-2">DAO Controls Keystore Access to MPC</h4>
 <p className="text-foreground">
              The DAO governs which keystore workers can receive derivation keys from the NEAR MPC Network. Only TEE-verified keystores
              that pass DAO voting can request CKD from MPC nodes. This ensures that derivation keys are only given to legitimate,
              attestation-verified keystores running in secure enclaves, preventing any unauthorized access to user secrets.
            </p>
          </div>

 <h4 className="font-semibold text-foreground mb-3">Keystore Authorization Flow</h4>

 <ol className="list-decimal list-inside space-y-3 text-foreground mb-4">
            <li>
 <strong>On-Chain TEE Verification:</strong> Keystore submits Intel TDX attestation directly to DAO contract.
              The contract cryptographically verifies the Intel certificate and TEE measurements (MRTD + RTMR0-3) on-chain.
              This ensures submissions can only come from genuine TEE with verified binary.
            </li>
            <li>
 <strong>Automated Validation:</strong> DAO contract automatically rejects any submission that:
 <ul className="list-disc list-inside ml-6 mt-1 text-sm">
 <li>Doesn&apos;t have valid Intel signature</li>
 <li>Comes from unverified measurements (MRTD + RTMR0-3)</li>
 <li>Attempts to bypass TEE requirements</li>
              </ul>
            </li>
            <li>
 <strong>DAO Voting:</strong> Only after passing on-chain TEE verification, DAO members vote to authorize keystore
              based on operator reputation, stake, and network capacity needs
            </li>
            <li>
 <strong>MPC Key Request:</strong> Once approved, keystore requests derivation key from MPC Network
              using CKD protocol with its unique keystore_id
            </li>
            <li>
 <strong>Derivation Key Receipt:</strong> Keystore receives encrypted derivation key, decrypts it in TEE,
              and can now decrypt user secrets while keeping all keys inside the enclave
            </li>
          </ol>

 <div className="bg-card-muted border border-border rounded-lg p-4 mb-4">
 <h4 className="font-semibold text-foreground mb-2">Cryptographic Properties</h4>
 <p className="text-sm text-foreground mb-2">
              The CKD protocol ensures strong security through:
            </p>
 <ul className="list-disc list-inside text-sm text-foreground space-y-1">
 <li>BLS signatures on pairing-friendly BLS12-381 curves</li>
 <li>Threshold cryptography - requires t-of-n nodes to cooperate</li>
 <li>ElGamal encryption for secure transport</li>
 <li>HKDF for key derivation from BLS signatures</li>
            </ul>
 <p className="text-sm text-foreground mt-2">
              This combination ensures that secrets are deterministic yet unpredictable, persistent yet secure,
              distributed yet accessible only to authorized TEE apps.
            </p>
          </div>

 <div className="grid md:grid-cols-2 gap-4 mb-4">
 <div className="border rounded-lg p-4">
 <h4 className="font-semibold text-foreground mb-2">Security Properties</h4>
 <ul className="text-sm text-foreground space-y-1">
 <li>&#8226; <strong>No single point of failure:</strong> Distributed MPC nodes</li>
 <li>&#8226; <strong>Forward secrecy:</strong> Fresh key pair for each request</li>
 <li>&#8226; <strong>TEE isolation:</strong> Secrets computed inside enclave</li>
 <li>&#8226; <strong>Threshold security:</strong> Requires multiple nodes</li>
              </ul>
            </div>

 <div className="border rounded-lg p-4">
 <h4 className="font-semibold text-foreground mb-2">Trust Model</h4>
 <ul className="text-sm text-foreground space-y-1">
 <li>&#8226; Intel TDX attestation verification</li>
 <li>&#8226; MPC network consensus</li>
 <li>&#8226; Smart contract enforcement</li>
 <li>&#8226; Cryptographic correctness proofs</li>
              </ul>
            </div>
          </div>

 <div className="bg-card-muted border-l-4 border-border p-4">
 <h4 className="font-semibold text-foreground mb-2">Example: CKD Request</h4>
 <p className="text-sm text-foreground mb-2">
              How a TEE app requests a deterministic secret:
            </p>
 <pre className="bg-card-muted p-2 rounded text-xs overflow-x-auto">
{`// TEE app generates key pair
let (a, A) = generate_elgamal_keypair();

// Include A in attestation report_data
let attestation = get_tdx_attestation(A);

// Call developer contract
developer_contract.get_key(attestation, A);

// Developer contract validates and calls MPC
mpc_contract.gen_app_private_key(A);

// Receive encrypted secret (Y, C)
// Decrypt: sig = C - a·Y
// Derive: secret = HKDF(sig)`}
            </pre>
 <p className="text-xs text-foreground mt-2">
              The final secret is deterministic for app_id but known only to the TEE app.
            </p>
          </div>
        </section>

        <section id="ckd-faq">
 <AnchorHeading id="ckd-faq">CKD & MPC FAQ</AnchorHeading>

 <div className="space-y-4">
 <details className="border rounded-lg p-4">
 <summary className="font-semibold cursor-pointer text-foreground">
                What happens if the keystore restarts?
              </summary>
 <p className="mt-2 text-foreground">
                The keystore can request the same derivation key again from NEAR MPC using its keystore_id. Since CKD
                is deterministic, it will receive the same derivation key. This allows the keystore to continue decrypting
                user secrets after restarts without storing keys on disk.
              </p>
            </details>

 <details className="border rounded-lg p-4">
 <summary className="font-semibold cursor-pointer text-foreground">
                Can MPC nodes or DAO see my secrets?
              </summary>
 <p className="mt-2 text-foreground">
                No. MPC nodes only generate the derivation key for the keystore when requested by the DAO contract - they never
                see user secrets. Importantly, MPC Network only responds to requests that come through the DAO contract transaction,
                not direct requests. The DAO governs which keystores can receive derivation keys but has no access to the keys themselves.
                User secrets are encrypted and only the keystore (running in TEE) can decrypt them. No entity outside the TEE ever has access to plaintext secrets.
              </p>
            </details>

 <details className="border rounded-lg p-4">
 <summary className="font-semibold cursor-pointer text-foreground">
                How is this different from regular key storage?
              </summary>
 <p className="mt-2 text-foreground">
                Traditional systems either store keys (security risk) or generate random keys that are lost on restart.
                CKD provides deterministic secrets through distributed computation - persistent yet secure, distributed
                yet accessible, a unique combination enabled by MPC and TEE technologies.
              </p>
            </details>

 <details className="border rounded-lg p-4">
 <summary className="font-semibold cursor-pointer text-foreground">
                What prevents unauthorized access to secrets?
              </summary>
 <p className="mt-2 text-foreground">
                Multiple layers: (1) DAO governance controls which keystores can receive derivation keys,
                (2) TEE attestation verification ensures only genuine TEE apps run the keystore,
                (3) MPC Network only responds to requests from DAO contract (not direct requests),
                (4) Threshold cryptography requires multiple MPC nodes to cooperate,
                (5) All cryptographic operations happen inside TEE enclave.
              </p>
            </details>

 <details className="border rounded-lg p-4">
 <summary className="font-semibold cursor-pointer text-foreground">
                Why use BLS signatures on BLS12-381 curves?
              </summary>
 <p className="mt-2 text-foreground">
                BLS signatures provide unique properties: deterministic, aggregatable, and efficient verification.
                BLS12-381 is a pairing-friendly curve specifically designed for cryptographic protocols, offering
                128-bit security with optimal performance for threshold cryptography and MPC operations.
              </p>
            </details>
          </div>
        </section>
      </div>
    </div>
  );
}
