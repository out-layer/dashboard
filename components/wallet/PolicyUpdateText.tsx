'use client';

import { CodeBlock } from '@/components/ui/code-block';
import { HashChip } from '@/components/ui/hash-chip';
import type { PolicyUpdateText } from '@/lib/wallet-policy';

/**
 * The new policy of a change to a locked policy, as an approver sees it: its
 * text only when the keystore's statement ties that text to the hash the vote
 * signs ({@link PolicyUpdateText} `verified`); otherwise no text at all, and
 * the hash the vote is for.
 */
export function PolicyUpdateTextView({ text }: { text: PolicyUpdateText }) {
  if (text.status === 'verified') {
    const freezes = (JSON.parse(text.policyJson) as { frozen?: unknown }).frozen === true;
    return (
      <div className="mt-3">
        {freezes ? (
          <p className="mb-2 text-sm font-medium text-foreground">
            This policy freezes the wallet: while it holds, the wallet starts no operation, and lifting the freeze is another
            change your votes decide.
          </p>
        ) : (
          <p className="mb-2 text-xs text-muted-foreground">
            This policy does not freeze the wallet: if the policy in force freezes it, this change lifts that freeze.
          </p>
        )}
        <CodeBlock
          code={JSON.stringify(JSON.parse(text.policyJson), null, 2)}
          language="json"
          filename="policy_update — the new policy"
        />
        <p className="mt-2 text-xs text-faint-foreground">
          Checked in this browser: a keystore the OutLayer DAO approves states that this is the policy whose hash
          your vote signs, encrypted in the ciphertext the change stores, for this wallet.
        </p>
      </div>
    );
  }
  return (
    <div className="mt-3 rounded-md border border-warning/30 bg-warning/10 p-3">
      <p className="text-sm font-medium text-foreground">The new policy&apos;s text cannot be checked</p>
      <p className="mt-1 text-sm text-muted-foreground">
        It is not shown: {text.reason}. Your vote is on the policy by its hash alone; approve only a hash you know to be
        the policy you mean to allow.
      </p>
      {text.policyHash && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-faint-foreground">
          Policy hash you vote on: <HashChip value={text.policyHash} trim={10} />
        </div>
      )}
    </div>
  );
}
