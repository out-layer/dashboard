'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AgentChip } from '@/components/ui/agent-chip';
import { useNearWallet } from '@/contexts/NearWalletContext';
import { GAS_KEEP_YOCTO, GAS_LOW_YOCTO, nearBalance } from '@/lib/wallet-contract';
import { fundLink } from '@/lib/fund-link';

const near = (yocto: bigint) => (Number(yocto / BigInt(1e20)) / 10_000).toString();

/**
 * An agent with on-chain custody, as one agent: its wallet contract is the
 * agent and holds its money, most of it inside NEAR Intents, so no single
 * balance is shown for it. The account that pays the gas of its moves is one
 * line under it, with its NEAR and the level to keep.
 *
 * Beside the link that funds the contract: whether the contract has a policy
 * (`contractPolicy`, `null` when unknown, and then nothing is said), and the
 * page that stores both policies (`policiesHref`, none on that page itself).
 */
export function AgentMoney({
  contract,
  gasAccount,
  contractPolicy = null,
  policiesHref,
}: {
  contract: string;
  gasAccount: string;
  contractPolicy?: boolean | null;
  policiesHref?: string;
}) {
  const { rpcUrl, network } = useNearWallet();
  const [gas, setGas] = useState<bigint | null>(null);

  useEffect(() => {
    let cancelled = false;
    void nearBalance(rpcUrl, gasAccount).then((g) => {
      if (!cancelled) setGas(g);
    });
    return () => {
      cancelled = true;
    };
  }, [rpcUrl, gasAccount]);

  const low = gas !== null && gas < GAS_LOW_YOCTO;
  return (
    <span className="block space-y-1 text-sm">
      <span className="block">
        Agent <AgentChip account={contract} className="font-mono" />{' '}
        <span className="text-xs text-muted-foreground">holds the agent&apos;s money</span>{' '}
        <Link href={fundLink({ to: contract, network })} className="ml-2 text-xs text-accent-text hover:underline">
          Fund
        </Link>
      </span>
      {contractPolicy === false && (
        <span className="block text-xs text-warning">
          The wallet contract has no policy yet: OutLayer co-signs every operation but a call to the intents contract.
          {policiesHref && (
            <>
              {' '}
              <Link href={policiesHref} className="text-accent-text hover:underline">
                Set both policies
              </Link>
            </>
          )}
        </span>
      )}
      <span className={`block text-xs ${low ? 'text-warning' : 'text-muted-foreground'}`}>
        Gas{gas !== null ? ` ${near(gas)} NEAR` : ''} — pays for the agent&apos;s moves on chain; keep {near(GAS_KEEP_YOCTO)} NEAR
        {low ? ', it is running low' : ''}.{' '}
        <Link href={fundLink({ to: gasAccount, network, amount: near(GAS_KEEP_YOCTO), token: 'near' })} className="text-accent-text hover:underline">
          Top up gas
        </Link>
      </span>
    </span>
  );
}
