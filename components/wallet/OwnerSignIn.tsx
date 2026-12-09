'use client';

import { Button } from '@/components/ui/button';
import { useInbox } from '@/contexts/InboxContext';

/**
 * Sign in as the owner, to open the wallets you own: the same sign-in as the
 * inbox. The wallet opens from this click and from nothing else.
 */
export function OwnerSignIn() {
  const { signIn, signingIn, error } = useInbox();
  return (
    <div className="max-w-3xl space-y-3 rounded-lg border border-border bg-card p-5">
      <p className="text-sm font-medium text-foreground">Sign in to open the wallets you own</p>
      <p className="text-sm text-muted-foreground">
        Your wallet signs one message that signs this browser in as your account. You then see your agents&apos; wallets and set
        their policies; storing a policy is still a transaction you sign.
      </p>
      {error && <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive-text">{error}</p>}
      <Button onClick={() => void signIn()} disabled={signingIn}>
        {signingIn ? 'Waiting for your wallet…' : 'Sign in with your wallet'}
      </Button>
    </div>
  );
}
