'use client';

import type { ReactNode } from 'react';
import { InfoHint } from '@/components/ui/info-hint';
import { AmountInput } from '@/components/wallet/TokenLimitsSection';
import {
  APPROVAL_TYPES,
  AUTO_WINDOWS,
  NATIVE_TOKEN_KEY,
  type ApprovalSettings,
  type AutoWindow,
  type TokenLabel,
} from '@/lib/wallet-policy';

const AUTO_WINDOW_LABELS: Record<AutoWindow, string> = { hourly: 'per hour', daily: 'per day', monthly: 'per month' };

const FIELD =
  'w-full max-w-xl rounded-md border border-border-strong px-3 py-2 text-sm outline-none focus:border-accent focus:ring-1 focus:ring-accent';

/**
 * The "When must it ask you first?" section: the second factor, the types
 * that wait, what runs without asking, the approvers, the threshold and the
 * lock. Its state is the page's, as one {@link ApprovalSettings}; `both` says
 * the section is written into both policies of an agent with a wallet contract.
 */
export function ApprovalSection({
  settings,
  onChange,
  onRequireOff,
  tokenKeys,
  tokenLabel,
  live,
  askUnlisted,
  both = false,
}: {
  settings: ApprovalSettings;
  onChange: (next: ApprovalSettings) => void;
  /** The second factor was switched off: what asks the approvers goes off with them. */
  onRequireOff: () => void;
  /** The tokens with a limit row in the policy (or policies): each gets an amount that runs without asking. */
  tokenKeys: string[];
  tokenLabel: TokenLabel;
  /** The engine that reads `approval.auto_up_to` and `addresses.unlisted` runs on this network. */
  live: boolean;
  /** The "ask me about a new address" switch, for the policies whose address list asks. */
  askUnlisted: ReactNode;
  both?: boolean;
}) {
  const { require: requireApproval, types, auto, autoSeveral, required, additional, locked } = settings;
  const set = (patch: Partial<ApprovalSettings>) => onChange({ ...settings, ...patch });
  const policyWords = both ? 'these policies' : 'this policy';
  return (
    <div>
      <label className="flex items-start gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          checked={requireApproval}
          onChange={(e) => {
            set({ require: e.target.checked });
            // Nobody to ask: the switch that asks goes off with the approvers.
            if (!e.target.checked) onRequireOff();
          }}
          className="mt-0.5 h-4 w-4 accent-accent"
        />
        <span>
          Ask for my approval: a second factor
          <span className="block text-xs text-muted-foreground">
            {requireApproval
              ? 'Each ticked operation waits until you approve it with your NEAR account on the Approvals page.'
              : 'Off: the agent acts at once, inside this policy. On: the operations you tick wait for your signature.'}
          </span>
        </span>
      </label>
      {requireApproval && (
        <div className="mt-3 space-y-3 pl-6">
          <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {APPROVAL_TYPES.map(([type, label]) => (
              <label key={type} className="flex items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={types.has(type)}
                  onChange={() => {
                    const next = new Set(types);
                    if (next.has(type)) next.delete(type);
                    else next.add(type);
                    set({ types: next });
                  }}
                  className="h-4 w-4 accent-accent"
                />
                {label}
              </label>
            ))}
          </div>
          <p className="text-xs text-faint-foreground">
            An unticked operation runs without asking. Confidential flows wait whenever approvals are on.
          </p>

          {live && (
          <div>
            <p className="flex flex-wrap items-center gap-1.5 text-sm text-foreground">
              Without asking me, up to
              <InfoHint text="The total the agent may pay in the period before it starts asking. Everything the wallet spent in the period counts, payments you approved included, so after a large approved payment the rest of the period asks. A day is the UTC day, a month the calendar month. It covers three operations: a NEAR transfer from the wallet's account, a withdrawal out of NEAR Intents and a transfer inside NEAR Intents. So a token other than NEAR runs without asking only from the wallet's Intents balance; sent from the wallet's NEAR account it is a contract call, which always asks. NEAR inside Intents is wNEAR, a token of its own: the NEAR row does not cover it. A token left empty always asks, and so do swaps, limit orders, payment links, sends to another chain, contract calls and deleting the account, unless you untick them above. The limits in “How much?” still hold: above a limit is a refusal, approved or not." />
            </p>
            {autoSeveral ? (
              <p className="mt-1 text-xs text-muted-foreground">
                This policy sets the amount for several periods at once, which this form does not edit. It is kept as
                stored; change it in the policy JSON below.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {[
                  { key: NATIVE_TOKEN_KEY, symbol: 'NEAR', decimals: 24 as number | null },
                  ...[...new Set([...tokenKeys, ...Object.keys(auto.amounts)])]
                    .filter((token) => token && token !== '*' && token !== NATIVE_TOKEN_KEY)
                    .map((token) => {
                      const label = tokenLabel(token);
                      return { key: token, symbol: label ? label.symbol : token, decimals: label ? label.decimals : null };
                    }),
                ].map((token) => (
                  <div key={token.key} className="flex max-w-xl items-start gap-2">
                    <div className="w-40 shrink-0">
                      <AmountInput
                        units={auto.amounts[token.key] ?? ''}
                        decimals={token.decimals ?? 0}
                        label={`${token.symbol}: without asking, up to`}
                        placeholder="always ask"
                        onChange={(units) => set({ auto: { ...auto, amounts: { ...auto.amounts, [token.key]: units } } })}
                      />
                    </div>
                    <span className="min-w-0 break-all pt-2 text-sm text-muted-foreground">
                      {token.symbol}
                      {token.decimals === null ? ' (minimal units)' : ''}
                    </span>
                  </div>
                ))}
                <select
                  value={auto.window}
                  aria-label="Period the amount is counted over"
                  onChange={(e) => set({ auto: { ...auto, window: e.target.value as AutoWindow } })}
                  className="rounded-md border border-border-strong bg-card px-3 py-2 text-sm text-foreground"
                >
                  {AUTO_WINDOWS.map((w) => (
                    <option key={w} value={w}>{AUTO_WINDOW_LABELS[w]}</option>
                  ))}
                </select>
                <p className="text-xs text-faint-foreground">
                  NEAR is NEAR on the wallet&apos;s account. Other tokens, and NEAR inside NEAR Intents (wNEAR), count
                  only when they leave the Intents balance. A token gets a row here once it has a limit row in “How much?” —
                  for NEAR inside Intents, add wNEAR there.
                  {both && ' Each policy counts what leaves under it: the amounts hold for each one apart.'}
                </p>
              </div>
            )}
          </div>
          )}

          {askUnlisted}
          <details>
            <summary className="text-xs text-accent-text">More approvers, threshold, lock</summary>
            <div className="mt-2 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Approvals required</label>
                <input
                  type="number"
                  min="1"
                  value={required}
                  onChange={(e) => set({ required: e.target.value })}
                  className={`${FIELD} max-w-[8rem]`}
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  Other approvers, one per line: account[, pinned key]
                  <InfoHint text={`You are the first approver, unless the policy is locked: a lock guards against a stolen key of your account, so under one only these approvers vote. Every approver's vote counts the same, and under a lock each of them votes on changes to ${policyWords} too. A value starting with ed25519: pins the approver to one key; without it any full-access key of the account votes. A word after the account (admin, signer) is a label kept with the policy; it changes nothing.`} />
                </label>
                <textarea
                  value={additional}
                  onChange={(e) => set({ additional: e.target.value })}
                  placeholder={'alice.near\nbob.near, ed25519:…'}
                  rows={3}
                  spellCheck={false}
                  className={`${FIELD} font-mono`}
                />
              </div>
              <label className="flex items-start gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={locked}
                  onChange={(e) => set({ locked: e.target.checked })}
                  className="mt-0.5 h-4 w-4 accent-accent"
                />
                <span>
                  Lock: changes need the approvers&apos; quorum
                  <span className="block text-xs text-muted-foreground">
                    Every later change to {policyWords}, unlocking and removing {both ? 'them' : 'it'} included, waits for{' '}
                    {required || '1'} of the other approvers: under a lock you are not one of them, so your
                    account has no vote on changes to {policyWords} (an approver account that holds your key would). You can set this alone; you
                    cannot undo it alone.
                    You freeze the wallet alone; under the lock a freeze is lifted by a change the approvers approve,
                    and the lock stays.
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Without the lock, the key of your account alone replaces {policyWords}: whoever holds it decides
                    everything about this wallet. An approver can be a second key of your own on another device (a
                    Ledger, a passkey on a phone), as long as the key of this account does not reach it.
                  </span>
                </span>
              </label>
            </div>
          </details>
        </div>
      )}
    </div>
  );
}

/** Under an address list: a payment to an address off the list asks the approvers instead of being refused. */
export function AskUnlisted({ checked, onChange, title = 'Ask me about a new address' }: { checked: boolean; onChange: (on: boolean) => void; title?: string }) {
  return (
    <label className="flex items-start gap-2 text-sm text-foreground">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-accent" />
      <span>
        <span className="flex flex-wrap items-center gap-1.5">
          {title}
          <InfoHint text="Asked about, when the address is not on the list: a NEAR transfer, a withdrawal, a transfer inside NEAR Intents, a withdrawal to another chain. Always refused for such an address, asking or not: a contract call, deleting the account, a limit order, a storage deposit, a confidential operation. An approval pays the address once and does not put it on the list." />
        </span>
        <span className="block text-xs text-muted-foreground">
          {checked
            ? 'A transfer or a withdrawal to an address that is not on the list waits for your approval, however small. The limits still refuse above them, and everything else aimed at such an address is still refused.'
            : 'Off: every operation aimed at an address that is not on the list is refused.'}
        </span>
      </span>
    </label>
  );
}
