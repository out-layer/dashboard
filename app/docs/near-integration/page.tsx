'use client';

import Link from 'next/link';
import { SyntaxHighlighter, vscDarkPlus } from '@/components/ui/syntax';

function AnchorHeading({ id, children, level = 2 }: { id: string; children: React.ReactNode; level?: 2 | 3 | 4 }) {
  const sizeClass = level === 2 ? 'text-2xl' : level === 3 ? 'text-xl' : 'text-lg';
 const className = `${sizeClass} font-bold text-foreground mb-4 scroll-mt-4 group`;
  const anchor = (
 <a href={`#${id}`} className="ml-2 text-faint-foreground hover:text-accent-text opacity-0 group-hover:opacity-100 transition-opacity">
      #
    </a>
  );

 if (level === 3) return <h3 id={id} className={className}>{children}{anchor}</h3>;
 if (level === 4) return <h4 id={id} className={className}>{children}{anchor}</h4>;
 return <h2 id={id} className={className}>{children}{anchor}</h2>;
}

export default function NearIntegrationPage() {
  return (
 <div className="prose prose-lg max-w-none">
 <h1 className="text-3xl font-bold text-foreground mb-6">
        NEAR Integration
      </h1>

 <p className="text-foreground mb-6">
 Call OutLayer from your <strong>NEAR smart contract</strong> to execute off-chain WASM code and receive the result via callback.
        You stay in full control — no need to grant special access or delegate permissions to workers.
      </p>

 <div className="bg-card-muted border-l-4 border-border p-4 mb-8">
 <p className="text-sm text-foreground">
 <strong>For Web2 projects</strong> (web apps, mobile apps, APIs) see <Link href="/docs/web2-integration" className="underline font-medium">Web2 Integration</Link> —
          call OutLayer via HTTPS without blockchain transactions.
        </p>
      </div>

 <div className="space-y-8">
        <section id="request-execution">
 <AnchorHeading id="request-execution">Method: request_execution</AnchorHeading>
 <p className="text-foreground mb-4">
 Call <code className="bg-card-muted px-2 py-1 rounded">outlayer.testnet</code> (testnet) or <code className="bg-card-muted px-2 py-1 rounded">outlayer.near</code> (mainnet)
          </p>

 <div className="bg-card-muted border border-border rounded-lg p-4 mb-4">
 <h4 className="font-semibold mb-3 text-foreground">Parameters (all fields):</h4>

 <div className="space-y-4">
 <div className="border-l-4 border-border pl-4">
 <p className="font-mono text-sm text-foreground mb-1"><strong>source</strong>: ExecutionSource <span className="text-destructive-text">(required)</span></p>
 <p className="text-sm text-muted-foreground mb-2">Names a published <code className="bg-card-muted px-1 rounded">.wasm</code> by its sha256; the worker refuses a file whose bytes do not match the hash. Two variants:</p>

 <div className="mt-2 mb-2">
 <p className="text-sm font-semibold text-foreground mb-1">Variant 1: Project (registered project, the normal case)</p>
 <ul className="list-disc list-inside text-sm text-foreground ml-4 space-y-1">
 <li><code className="bg-card-muted px-2 py-1 rounded">project_id</code>: Project ID (e.g., &quot;alice.near/my-app&quot;)</li>
 <li><code className="bg-card-muted px-2 py-1 rounded">version_key</code>: Optional. A version&apos;s wasm hash (null = active version)</li>
                  </ul>
 <p className="text-xs text-muted-foreground mt-1">Use Project for registered apps with persistent storage. Automatically uses project secrets if available.</p>
                </div>

 <div className="mt-2">
 <p className="text-sm font-semibold text-foreground mb-1">Variant 2: WasmUrl (direct run of a published file)</p>
 <ul className="list-disc list-inside text-sm text-foreground ml-4 space-y-1">
 <li><code className="bg-card-muted px-2 py-1 rounded">url</code>: <code className="bg-card-muted px-1 rounded">https://</code> URL of the WASM file on the default port (e.g., a FastFS URL from <code className="bg-card-muted px-1 rounded">outlayer upload</code>)</li>
 <li><code className="bg-card-muted px-2 py-1 rounded">hash</code>: SHA256 of the WASM file</li>
 <li><code className="bg-card-muted px-2 py-1 rounded">build_target</code>: Optional. &quot;wasm32-wasip2&quot;, the target used when it is omitted</li>
                  </ul>
 <p className="text-xs text-muted-foreground mt-1">A project version&apos;s source is always a WasmUrl.</p>
                </div>
              </div>

 <div className="border-l-4 border-border-strong pl-4">
 <p className="font-mono text-sm text-foreground mb-1"><strong>resource_limits</strong>: ResourceLimits <span className="text-muted-foreground">(required)</span></p>
 <p className="text-sm text-muted-foreground mb-2">Maximum resources to allocate. Always pass it, even as <code className="bg-card-muted px-1 rounded">{'{}'}</code>: a request without it runs nothing. A field left out takes its default:</p>
 <ul className="list-disc list-inside text-sm text-foreground ml-4 space-y-1">
 <li><code className="bg-card-muted px-2 py-1 rounded">max_instructions</code>: u64 (default: 1 billion, max: 500 billion)</li>
 <li><code className="bg-card-muted px-2 py-1 rounded">max_memory_mb</code>: u32 (default: 128 MB, max 4096; the worker gives every run 1024 MB whatever it asks)</li>
 <li><code className="bg-card-muted px-2 py-1 rounded">max_execution_seconds</code>: u64 (default: 60s, max: 180s)</li>
                </ul>
              </div>

 <div className="border-l-4 border-border-strong pl-4">
 <p className="font-mono text-sm text-foreground mb-1"><strong>input_data</strong>: String <span className="text-muted-foreground">(optional)</span></p>
 <p className="text-sm text-muted-foreground">JSON string passed to WASM as stdin. Your code reads it via <code className="bg-card-muted px-1 rounded">std::io::stdin()</code></p>
 <p className="text-xs text-muted-foreground mt-1">Example: <code className="bg-card-muted px-1 rounded">{`{"min":1,"max":100}`}</code></p>
              </div>

 <div className="border-l-4 border-border-strong pl-4">
 <p className="font-mono text-sm text-foreground mb-1"><strong>secrets_ref</strong>: SecretsReference <span className="text-muted-foreground">(optional)</span></p>
 <p className="text-sm text-muted-foreground mb-2">Reference to encrypted secrets stored on-chain</p>
 <ul className="list-disc list-inside text-sm text-foreground ml-4 space-y-1">
 <li><code className="bg-card-muted px-2 py-1 rounded">profile</code>: Profile name (e.g., &quot;production&quot;, &quot;staging&quot;)</li>
 <li><code className="bg-card-muted px-2 py-1 rounded">account_id</code>: Account that owns the secrets</li>
                </ul>
 <p className="text-xs text-muted-foreground mt-2">Worker decrypts secrets and injects as environment variables accessible via <code className="bg-card-muted px-1 rounded">std::env::var()</code></p>
 <p className="text-xs text-muted-foreground mt-1">Secrets can be bound to a project OR to a WASM hash. When using WasmUrl, secrets bound to the hash are automatically matched.</p>
              </div>

 <div className="border-l-4 border-border-strong pl-4">
 <p className="font-mono text-sm text-foreground mb-1"><strong>response_format</strong>: ResponseFormat <span className="text-muted-foreground">(optional)</span></p>
 <p className="text-sm text-muted-foreground mb-2">How to parse WASM stdout (default: Text)</p>
 <ul className="list-disc list-inside text-sm text-foreground ml-4 space-y-1">
 <li><code className="bg-card-muted px-2 py-1 rounded">Text</code>: Return raw stdout as string (default)</li>
 <li><code className="bg-card-muted px-2 py-1 rounded">Json</code>: Parse stdout as JSON value</li>
 <li><code className="bg-card-muted px-2 py-1 rounded">Bytes</code>: Return raw bytes</li>
                </ul>
              </div>

 <div className="border-l-4 border-border pl-4">
 <p className="font-mono text-sm text-foreground mb-1"><strong>payer_account_id</strong>: AccountId <span className="text-muted-foreground">(optional)</span></p>
 <p className="text-sm text-muted-foreground">Who receives the refund for unused resources:</p>
 <ul className="list-disc list-inside text-sm text-foreground ml-4 space-y-1 mt-1">
 <li><strong>None</strong> (default): Sender pays and receives refund</li>
 <li><strong>Some(user_account)</strong>: Charge end user, refund to user</li>
                </ul>
 <p className="text-xs text-muted-foreground mt-2">Useful for contracts that want users to pay for their own executions</p>
              </div>

 <div className="border-l-4 border-border pl-4">
 <p className="font-mono text-sm text-foreground mb-1"><strong>params</strong>: ExecutionParams <span className="text-muted-foreground">(optional)</span></p>
 <p className="text-sm text-muted-foreground mb-2">Advanced execution control parameters:</p>
 <ul className="list-disc list-inside text-sm text-foreground ml-4 space-y-1">
 <li><code className="bg-card-muted px-2 py-1 rounded">attached_usd</code>: U128 (optional) - Payment to the project owner in stablecoin minimal units (1_000_000 = $1), deducted from your stablecoin balance in the contract. Project source only.</li>
 <li><code className="bg-card-muted px-2 py-1 rounded">use_bound_identity</code>: bool (default: false) - Run the guest under the caller&apos;s bound account name. See <a href="/docs/binding-api#running-as" className="underline">Running a job under the bound name</a>.</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section id="callback">
 <AnchorHeading id="callback">What You Get Back (Callback)</AnchorHeading>
 <p className="text-foreground mb-3">
 OutLayer reads <strong>stdout</strong> from your WASM code and returns it to your contract&apos;s callback.
            You can write anything to stdout — a number, text, JSON object — and parse it however you want.
          </p>
 <ul className="list-disc list-inside space-y-2 text-foreground ml-4">
 <li><strong>Success case</strong>: Your stdout output (parsed according to response_format: Text/Json/Bytes)</li>
 <li><strong>Failure case</strong>: Error information (WASM hash mismatch, timeout, etc.)</li>
 <li><strong>Resource metrics</strong>: Actual instructions used, execution time</li>
 <li><strong>Automatic refund</strong>: Unused deposit sent to payer_account_id</li>
          </ul>
 <div className="bg-card-muted border-l-4 border-border p-3 mt-3">
 <p className="text-sm text-foreground">
 <strong>Important:</strong> You stay in full control. OutLayer just executes your code and returns stdout — no special permissions needed on your contract. You decide what to do with the results in your callback logic.
            </p>
          </div>
        </section>

        <section id="example">
 <AnchorHeading id="example">Example Contract Call</AnchorHeading>

 <SyntaxHighlighter language="rust" style={vscDarkPlus} className="rounded-lg mb-4">
            {`use near_sdk::{near, env, Promise, Gas};
use serde_json::json;

#[near(contract_state)]
pub struct Contract {}

#[near]
impl Contract {
    pub fn call_outlayer(&mut self, city: String) -> Promise {
        // Call OutLayer with a project
        Promise::new("outlayer.near".parse().unwrap())
            .function_call(
                "request_execution".to_string(),
                json!({
                    "source": {
                        "Project": {
                            "project_id": "alice.near/weather-api"
                        }
                    },
                    "input_data": json!({"city": city}).to_string(),
                    "resource_limits": {
                        "max_instructions": 1_000_000_000,
                        "max_execution_seconds": 30
                    }
                }).to_string().into_bytes(),
                env::attached_deposit(),
                Gas::from_tgas(200) // at least 100 TGas; 200 recommended
            )
            .then(
                Self::ext(env::current_account_id())
                    .with_static_gas(Gas::from_tgas(10))
                    .on_outlayer_result()
            )
    }

    #[private]
    pub fn on_outlayer_result(&mut self) {
        // Handle the result from OutLayer
        match env::promise_result(0) {
            near_sdk::PromiseResult::Successful(data) => {
                let result: String = String::from_utf8(data).unwrap();
                env::log_str(&format!("Weather result: {}", result));
            }
            _ => {
                env::log_str("OutLayer execution failed");
            }
        }
    }
}`}
          </SyntaxHighlighter>
        </section>

        <section id="pricing-payment">
 <AnchorHeading id="pricing-payment">Pricing & Payment</AnchorHeading>
 <p className="text-foreground mb-3">
 Attach NEAR tokens when calling <code className="bg-card-muted px-2 py-1 rounded">request_execution</code>. Cost is calculated dynamically based on resources used:
          </p>
 <ul className="list-disc list-inside space-y-2 text-foreground ml-4">
 <li>Base fee + (instructions used × per-instruction fee) + (execution time × per-millisecond fee)</li>
 <li>Unused funds automatically refunded to <code className="bg-card-muted px-2 py-1 rounded">payer_account_id</code></li>
 <li>A failed execution is charged for the resources it used; the rest of the deposit is refunded</li>
 <li>Attach at least 100 TGas to <code className="bg-card-muted px-2 py-1 rounded">request_execution</code>; 200 TGas is recommended</li>
 <li><code className="bg-card-muted px-2 py-1 rounded">input_data</code> is at most 1.5 MiB, what one transaction carries</li>
 <li>Query <code className="bg-card-muted px-2 py-1 rounded">estimate_execution_cost(resource_limits, input_len, output_len)</code> before calling: the compute estimate plus, for an <code className="bg-card-muted px-2 py-1 rounded">input_data</code> longer than 32 KB, 0.00001 NEAR per byte above that, and the same for every byte of a stored output. Both are held while the request is pending and returned at settlement</li>
 <li>An output of 1 KB or more is stored in the contract until the request settles, and the deposit must hold every byte of it: if it does not, the output is not stored: your callback gets <code className="bg-card-muted px-2 py-1 rounded">null</code>, the event carries an error starting <code className="bg-card-muted px-2 py-1 rounded">output_storage_unpaid:</code> and the amount to attach, and a successful run is still charged, a priced operation&apos;s price included. Pass the largest output you expect as <code className="bg-card-muted px-2 py-1 rounded">output_len</code>, or attach more: the rest is refunded</li>
          </ul>
        </section>

        <section id="performance">
 <AnchorHeading id="performance">Performance Tips</AnchorHeading>
 <div className="bg-card-muted border-l-4 border-border p-4">
 <p className="text-sm text-foreground">
 <strong>Execution time:</strong> Depends on your code — from milliseconds to minutes based on complexity and resource limits
            </p>
          </div>
        </section>

        <section id="fastfs-workflow">
 <AnchorHeading id="fastfs-workflow">FastFS Workflow</AnchorHeading>
 <p className="text-foreground mb-3">
            Build the WASM yourself, publish it on FastFS, and deploy it as a project version:
          </p>
 <SyntaxHighlighter language="bash" style={vscDarkPlus} className="rounded-lg mb-3">
{`cargo build --target wasm32-wasip2 --release
outlayer upload target/wasm32-wasip2/release/my-app.wasm
# prints SHA256 and: FastFS URL: https://main.fastfs.io/<you>/outlayer.near/<sha256>.wasm
outlayer deploy my-app <FastFS URL>   # creates the project or adds a version, activates it`}
          </SyntaxHighlighter>
 <p className="text-foreground mb-3">
 Call it with the <code className="bg-card-muted px-1 rounded">Project</code> source, or run the file directly with <code className="bg-card-muted px-1 rounded">WasmUrl</code> and the same URL and hash.
 Testnet uses <code className="bg-card-muted px-1 rounded">test.fastfs.io</code> and the receiver <code className="bg-card-muted px-1 rounded">outlayer.testnet</code>. Any https URL works for <code className="bg-card-muted px-1 rounded">outlayer deploy</code>; FastFS is the default.
          </p>
 <div className="bg-card-muted border-l-4 border-border p-3 mt-3">
 <p className="text-sm text-foreground">
 <strong>Why a hash:</strong> A version is a file named by its hash, so what a caller runs and pays for cannot change under that version afterwards — a repository can change under the same name and commit history can be rewritten.
            </p>
          </div>
        </section>

        <section id="tee-attestation">
 <AnchorHeading id="tee-attestation">TEE Attestation</AnchorHeading>
 <p className="text-foreground mb-3">
            Every execution produces a cryptographic attestation from Intel TDX proving:
          </p>
 <ul className="list-disc list-inside space-y-2 text-foreground ml-4">
 <li><strong>Code integrity</strong> — Exact WASM binary that ran (SHA256 hash)</li>
 <li><strong>Input integrity</strong> — Exact input data received</li>
 <li><strong>Output integrity</strong> — Result was produced by that code with that input</li>
 <li><strong>Worker identity</strong> — Registered TEE worker with verified measurements</li>
          </ul>
 <p className="text-foreground mt-3">
 View attestations at <Link href="/executions" className="text-accent-text hover:underline">/executions</Link> → &quot;View Attestation&quot;.
 Learn more: <Link href="/docs/tee-attestation" className="text-accent-text hover:underline">TEE Attestation Documentation</Link>
          </p>
        </section>

 <section className="bg-card-muted rounded-lg p-6 mt-8">
 <h3 className="text-lg font-semibold text-foreground mb-4">Related Documentation</h3>
 <ul className="space-y-2">
            <li>
 <Link href="/docs/projects" className="text-accent-text hover:underline">Projects & Storage</Link>
              {' '}- Version management, persistent storage
            </li>
            <li>
 <Link href="/docs/secrets" className="text-accent-text hover:underline">Secrets</Link>
              {' '}- Store API keys for your WASM code
            </li>
            <li>
 <Link href="/docs/pricing" className="text-accent-text hover:underline">Pricing</Link>
              {' '}- Cost calculation and resource limits
            </li>
            <li>
 <Link href="/docs/examples" className="text-accent-text hover:underline">Examples</Link>
              {' '}- Working code examples
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
