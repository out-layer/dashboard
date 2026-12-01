'use client';

import { CodeBlock } from '@/components/ui/code-block';
import { HashChip } from '@/components/ui/hash-chip';
import type { PolicyInForce, PolicyUpdateText } from '@/lib/wallet-policy';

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
        {text.stale && (
          <div className="mb-2 rounded-md border border-warning/30 bg-warning/10 p-3">
            <p className="text-sm font-medium text-foreground">This change is not for the next version of the policy</p>
            <p className="mt-1 text-sm text-muted-foreground">
              It names a version other than the one the chain stores next. Approve is off: a vote for another version is a
              vote on another state of the wallet. The owner files the change again.
            </p>
          </div>
        )}
        {text.unlocks && (
          <div className="mb-2 rounded-md border border-warning/30 bg-warning/10 p-3">
            <p className="text-sm font-medium text-foreground">This change UNLOCKS the policy</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Once it is stored, the owner&apos;s account alone changes the policy and lifts any freeze, with no vote of
              yours. If the owner&apos;s key may be in someone else&apos;s hands, approve only after the owner has replaced
              the account&apos;s keys.
            </p>
          </div>
        )}
        {text.unfreezes &&
          !text.stale &&
          (text.inForce.status === 'verified' && !text.inForce.contractFrozen ? (
            <p className="mb-2 text-xs text-muted-foreground">
              This change asks to lift the owner&apos;s freeze, but the wallet is not frozen now: it lifts nothing. A freeze
              set later moves the policy&apos;s version on, so this approval cannot lift it.
            </p>
          ) : (
            <div className="mb-2 rounded-md border border-warning/30 bg-warning/10 p-3">
              <p className="text-sm font-medium text-foreground">This change LIFTS the owner&apos;s freeze</p>
              <p className="mt-1 text-sm text-muted-foreground">
                The owner froze this wallet, and under the lock only your votes lift that. Once this change is stored the
                wallet starts operations again under the policy below{freezes ? ', which freezes it by itself' : ''}.
                Approve only if the owner&apos;s key is the owner&apos;s alone again, or the policy below sends nothing
                where a thief could take it.
              </p>
            </div>
          ))}
        {text.inForce.status !== 'verified' && (
          <p className="mb-2 text-xs text-muted-foreground">
            Approve is off until the policy in force can be checked against the chain: {text.inForce.reason}.
          </p>
        )}
        <FreezeChange freezes={freezes} inForce={text.inForce} />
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
        It is not shown: {text.reason}. Approve is off until the text can be checked against the hash your vote signs;
        reload the page.
      </p>
      {text.policyHash && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-faint-foreground">
          Policy hash you vote on: <HashChip value={text.policyHash} trim={10} />
        </div>
      )}
    </div>
  );
}

/**
 * What the change does to the wallet's freeze, judged against the policy in
 * force when the page could check it: sets it, lifts it, keeps it, or leaves
 * the wallet unfrozen. When the policy in force could not be checked, a change
 * that does not freeze is said to lift any freeze in force.
 */
function FreezeChange({ freezes, inForce }: { freezes: boolean; inForce: PolicyInForce }) {
  const strong = 'mb-2 text-sm font-medium text-foreground';
  const quiet = 'mb-2 text-xs text-muted-foreground';
  if (inForce.status === 'verified') {
    if (freezes && !inForce.frozen) {
      return (
        <p className={strong}>
          This change FREEZES the wallet: while it holds, the wallet starts no operation, and lifting the freeze is
          another change your votes decide.
        </p>
      );
    }
    if (!freezes && inForce.frozen) {
      return (
        <div className="mb-2 rounded-md border border-warning/30 bg-warning/10 p-3">
          <p className="text-sm font-medium text-foreground">This change LIFTS the freeze of the policy in force</p>
          <p className="mt-1 text-sm text-muted-foreground">
            The wallet is frozen by its policy now; once this change is stored it starts operations again
            {inForce.contractFrozen ? ' when its owner’s own freeze is lifted too' : ''}. Approve only if you mean the
            wallet to act again.
          </p>
        </div>
      );
    }
    return (
      <p className={quiet}>
        {freezes
          ? 'The policy in force freezes the wallet, and this change keeps the freeze.'
          : 'Neither the policy in force nor this change freezes the wallet.'}
      </p>
    );
  }
  return (
    <div className="mb-2">
      <p className={freezes ? strong : quiet}>
        {freezes
          ? 'This policy freezes the wallet: while it holds, the wallet starts no operation, and lifting the freeze is another change your votes decide.'
          : 'This policy does not freeze the wallet: if the policy in force freezes it, this change lifts that freeze.'}
      </p>
      <p className="mb-2 text-xs text-faint-foreground">The policy in force could not be checked: {inForce.reason}.</p>
    </div>
  );
}
