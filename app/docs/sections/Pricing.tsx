'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AnchorHeading, useHashNavigation } from './utils';
import { fetchPricing, PricingConfig } from '@/lib/api';

const code = 'bg-card-muted px-2 py-1 rounded';

const formatNear = (yocto: string, scale = 1) => {
  const near = (parseFloat(yocto) * scale) / 1e24;
  if (near === 0) return '0 NEAR';
  return `${parseFloat(near.toPrecision(3))} NEAR`;
};

const formatUsd = (units: string, scale = 1) => {
  const usd = (parseFloat(units) * scale) / 1e6;
  if (usd === 0) return '$0';
  return `$${parseFloat(usd.toPrecision(3))}`;
};

const formatInstructions = (n: number) => {
  if (n >= 1e9) return `${n / 1e9} billion`;
  if (n >= 1e6) return `${n / 1e6} million`;
  return n.toLocaleString('en-US');
};

function LiveRates() {
  const [pricing, setPricing] = useState<PricingConfig | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetchPricing().then(setPricing).catch(() => setFailed(true));
  }, []);

  if (failed) {
    return (
 <p className="text-foreground">
 The rates could not be loaded. They are served at <code className={code}>GET /public/pricing</code> and stored in
        the contract (<code className={code}>get_pricing_full</code>).
      </p>
    );
  }
  if (!pricing) {
    return <p className="text-muted-foreground">Loading the current rates…</p>;
  }

  // One example run, priced at the rates above: 250 million instructions in 5 seconds.
  const exampleNear =
    BigInt(pricing.base_fee) + BigInt(250) * BigInt(pricing.per_instruction_fee) + BigInt(5000) * BigInt(pricing.per_ms_fee);
  const exampleUsd =
    BigInt(pricing.base_fee_usd) + BigInt(250) * BigInt(pricing.per_instruction_fee_usd) + BigInt(5) * BigInt(pricing.per_sec_fee_usd);

  return (
    <>
 <div className="overflow-x-auto">
 <table className="min-w-full text-sm border border-border">
 <thead className="bg-card-muted">
            <tr>
 <th className="px-4 py-2 text-left"> </th>
 <th className="px-4 py-2 text-left">On chain (NEAR)</th>
 <th className="px-4 py-2 text-left">HTTPS API (USD)</th>
            </tr>
          </thead>
 <tbody className="tabular-nums">
            <tr>
 <td className="px-4 py-2">Base fee, per run</td>
 <td className="px-4 py-2">{formatNear(pricing.base_fee)}</td>
 <td className="px-4 py-2">{formatUsd(pricing.base_fee_usd)}</td>
            </tr>
            <tr>
 <td className="px-4 py-2">Per million instructions</td>
 <td className="px-4 py-2">{formatNear(pricing.per_instruction_fee)}</td>
 <td className="px-4 py-2">{formatUsd(pricing.per_instruction_fee_usd)}</td>
            </tr>
            <tr>
 <td className="px-4 py-2">Per second of execution</td>
 <td className="px-4 py-2">{formatNear(pricing.per_ms_fee, 1000)}</td>
 <td className="px-4 py-2">{formatUsd(pricing.per_sec_fee_usd)}</td>
            </tr>
            <tr>
 <td className="px-4 py-2">Per second of build</td>
 <td className="px-4 py-2">{formatNear(pricing.per_compile_ms_fee, 1000)}</td>
 <td className="px-4 py-2">not charged</td>
            </tr>
            <tr>
 <td className="px-4 py-2">Example: 250 million instructions, 5 seconds</td>
 <td className="px-4 py-2">{formatNear(exampleNear.toString())}</td>
 <td className="px-4 py-2">{formatUsd(exampleUsd.toString())}</td>
            </tr>
          </tbody>
        </table>
      </div>
 <p className="text-sm text-muted-foreground mt-3">
 Live values from <code className={code}>GET /public/pricing</code>, which the coordinator reads from the contract
 (<code className={code}>get_pricing_full</code>). USD amounts are in units of 0.000001 of the stablecoin. Hard caps:{' '}
        {formatInstructions(pricing.max_instructions)} instructions and {pricing.max_execution_seconds} seconds per run.
 See also <Link href="/stats" className="text-accent-text underline">Stats</Link>.
      </p>
    </>
  );
}

export default function PricingSection() {
  useHashNavigation();

  return (
 <div className="prose max-w-none">
 <h2 className="text-3xl font-bold mb-6 text-accent-text">Pricing & Limits</h2>

 <div className="space-y-6">
        <section id="pricing-model">
 <AnchorHeading id="pricing-model">How a Run Is Paid For</AnchorHeading>
 <p className="text-foreground">
            A run costs a base fee, its instructions and its execution time. Before it starts you put up the most it may
            cost — a NEAR deposit on chain, the <code className={code}>X-Compute-Limit</code> over HTTPS — and you are
            charged what it used; the rest comes back. A run that fails is charged the same way, for what it used before
            it stopped. A call refused before your code ran (its secrets, its binding or its WASM could not be obtained)
            costs nothing over HTTPS and the base fee on chain.
          </p>
        </section>

        <section id="current-rates">
 <AnchorHeading id="current-rates">Current Rates</AnchorHeading>
          <LiveRates />
        </section>

        <section id="cost-on-chain">
 <AnchorHeading id="cost-on-chain">Cost on Chain</AnchorHeading>
 <div className="bg-card-muted rounded-lg p-4 font-mono text-sm">
            cost = base_fee<br />
            &nbsp;&nbsp;+ ⌊instructions / 1M⌋ × per_million_instructions_fee<br />
            &nbsp;&nbsp;+ time_ms × per_ms_fee<br />
            &nbsp;&nbsp;+ compile_time_ms × per_compile_ms_fee
          </div>
 <p className="text-foreground mt-3">
 The deposit must cover the worst case of the limits you ask for:{' '}
 <code className={code}>base_fee + max_instructions / 1M × per_million_instructions_fee + max_execution_seconds × 1000 × per_ms_fee</code>,
 plus the storage of a large input. <code className={code}>estimate_execution_cost</code> returns it. Rates can
            change: a contract that calls OutLayer should attach more than the estimate rather than a constant equal to
            it — the unused part is refunded. A request that ran out of time without an answer keeps the base fee and
            refunds the rest.
          </p>
        </section>

        <section id="cost-https">
 <AnchorHeading id="cost-https">Cost over HTTPS</AnchorHeading>
 <div className="bg-card-muted rounded-lg p-4 font-mono text-sm">
            compute_cost = base_fee_usd<br />
            &nbsp;&nbsp;+ ⌊instructions / 1M⌋ × per_million_instructions_fee_usd<br />
            &nbsp;&nbsp;+ ⌊time_ms / 1000⌋ × per_sec_fee_usd
          </div>
 <p className="text-foreground mt-3">
 <code className={code}>X-Compute-Limit</code> is the most a call may cost. The call reserves it, and its
 instructions are capped to what the limit pays for once the base fee and every second of{' '}
 <code className={code}>max_execution_seconds</code> are paid:{' '}
 <code className={code}>(X-Compute-Limit − base_fee_usd − max_execution_seconds × per_sec_fee_usd) / per_million_instructions_fee_usd</code>{' '}
            million. A limit that leaves fewer than 10 million instructions is refused with the smallest limit that would
            run. Asking for fewer seconds leaves more of the limit for instructions. The connector operation fee and{' '}
 <code className={code}>X-Attached-Deposit</code> come on top of the compute cost.
          </p>
        </section>

        <section id="instructions">
 <AnchorHeading id="instructions">What Counts as an Instruction</AnchorHeading>
 <p className="text-foreground">
            Instructions are the fuel the WebAssembly runtime burns while your code runs: about one unit per executed
            WebAssembly operator. Host calls (HTTP, storage, secrets) cost the instructions of the guest code around
            them; the time spent waiting on them is charged as execution time.
          </p>
        </section>

        <section id="resource-limits">
 <AnchorHeading id="resource-limits">Resource Limits</AnchorHeading>
 <ul className="list-disc list-inside space-y-2 text-foreground">
 <li><strong>Instructions:</strong> 1 billion by default on chain, at most 500 billion per run</li>
 <li><strong>Execution time:</strong> 60 seconds by default, at most 180 seconds per run</li>
 <li><strong>Memory:</strong> <code className={code}>max_memory_mb</code>, up to the worker&apos;s ceiling for one run</li>
          </ul>
        </section>

        <section id="optimization-tips">
 <AnchorHeading id="optimization-tips">Optimization Tips</AnchorHeading>
 <ul className="list-disc list-inside space-y-2 text-foreground">
 <li>Ask for the limits the run needs: the deposit or the reservation is sized by them</li>
 <li>Over HTTPS, set <code className={code}>max_execution_seconds</code> close to what the call takes</li>
 <li>Reduce instructions: avoid copying large buffers and re-parsing the same data</li>
 <li>Cache results in your contract for data that is read often</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
