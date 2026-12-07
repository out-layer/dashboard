'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AgentChip } from '@/components/ui/agent-chip';
import { useInbox } from '@/contexts/InboxContext';
import { OwnerSignIn } from '@/components/wallet/OwnerSignIn';
import { ownerWallets, type OwnerWallets } from '@/lib/owner-wallets';

/**
 * The wallets the connected account owns (from an agent's link), found by the
 * owner's own sign-in: each opens its policy page with that session, with no
 * key of the agent in this browser.
 */
export function OwnerWalletsSection({ coordinatorUrl, account }: { coordinatorUrl: string; account: string }) {
  const { token } = useInbox();
  const [list, setList] = useState<OwnerWallets | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    ownerWallets(coordinatorUrl, token)
      .then((answer) => {
        if (!cancelled) {
          setList(answer);
          setError(null);
        }
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [coordinatorUrl, token]);

  if (!token) {
    return (
      <section className="mb-6">
        <h2 className="mb-2 text-sm font-semibold text-foreground">Your agents&apos; wallets</h2>
        <OwnerSignIn />
      </section>
    );
  }
  const signedInAs = list?.account;
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-sm font-semibold text-foreground">Your agents&apos; wallets</h2>
      {error && <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive-text">{error}</p>}
      {signedInAs && signedInAs !== account && (
        <p className="mb-2 text-sm text-muted-foreground">
          Signed in as <span className="font-mono">{signedInAs}</span>; the wallet connected is <span className="font-mono">{account}</span>.
          Its policies are stored by {signedInAs}.
        </p>
      )}
      {list && list.wallets.length === 0 && (
        <p className="text-sm text-muted-foreground">No wallet is owned by this account yet: an agent asks for one with a link.</p>
      )}
      {list && list.wallets.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {list.wallets.map((w) => (
            <li key={w.wallet_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <span className="min-w-0 space-y-1">
                {w.wallet_contract ? (
                  <span className="block">
                    Wallet contract <AgentChip account={w.wallet_contract} className="font-mono" />{' '}
                    <span className="text-xs text-muted-foreground">the agent&apos;s money</span>
                  </span>
                ) : null}
                {w.account && (
                  <span className="block text-muted-foreground">
                    {w.wallet_contract ? 'Working account' : 'Agent wallet'} <AgentChip account={w.account} className="font-mono" />
                  </span>
                )}
                <span className="block text-xs text-muted-foreground">
                  {w.current ? (w.policy ? 'Policy stored' : 'No policy yet: the agent can move everything it holds') : `Generation ${w.generation}: left with its keys`}
                </span>
              </span>
              {w.current && (
                <Link href={`/wallet?owner_wallet=${encodeURIComponent(w.wallet_id)}`} className="text-accent-text hover:underline">
                  {w.policy ? 'Open the policy' : 'Set the policy'}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
