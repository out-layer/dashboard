'use client';

import { useState } from 'react';
import {
  NATIVE_TOKEN_KEY,
  recipientRow,
  withHotWalletCap,
  type PolicyForm,
  type RecipientRow,
} from '@/lib/wallet-policy';
import { AmountInput, TokenLimitsSection, type PolicyToken } from './TokenLimitsSection';

/** Native NEAR as a row of the token editor: its limits are in yoctoNEAR. */
const NEAR_TOKEN: PolicyToken = { key: NATIVE_TOKEN_KEY, symbol: 'NEAR', chain: 'near', decimals: 24 };

const FIELD = 'w-full border border-border-strong rounded px-3 py-2 text-sm';

function OverChoice({
  value,
  onChange,
  canAsk,
  label,
}: {
  value: 'refuse' | 'ask';
  onChange: (over: 'refuse' | 'ask') => void;
  canAsk: boolean;
  label: string;
}) {
  return (
    <div>
      <select
        aria-label={label}
        value={canAsk ? value : 'refuse'}
        onChange={(e) => onChange(e.target.value === 'ask' ? 'ask' : 'refuse')}
        className={FIELD}
      >
        <option value="ask" disabled={!canAsk}>
          ask me
        </option>
        <option value="refuse">refuse</option>
      </select>
      {!canAsk && (
        <p className="mt-1 text-xs text-muted-foreground">
          &quot;Ask me&quot; needs approvers: turn on &quot;When must it ask you first?&quot;.
        </p>
      )}
    </div>
  );
}

/**
 * Addresses held to terms of their own: not counted in the limits, limits of
 * their own, and what happens past them. One row per address; the address
 * must also be on the address list.
 */
export function RecipientRulesSection({
  rows,
  onChange,
  tokens,
  canAsk,
}: {
  rows: RecipientRow[];
  onChange: (rows: RecipientRow[]) => void;
  tokens: PolicyToken[] | null;
  canAsk: boolean;
}) {
  const catalog = [NEAR_TOKEN, ...(tokens ?? [])];
  const setRow = (index: number, patch: Partial<RecipientRow>) =>
    onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  return (
    <div className="space-y-3">
      {rows.map((row, index) => (
        <div key={index} className="space-y-3 rounded-lg border border-border p-3">
          <div className="flex items-start gap-3">
            <input
              type="text"
              aria-label="Address with terms of its own"
              value={row.address}
              onChange={(e) => setRow(index, { address: e.target.value })}
              placeholder="bob.near, 0s…, 0x…"
              className={`${FIELD} font-mono`}
            />
            <button
              type="button"
              onClick={() => onChange(rows.filter((_, i) => i !== index))}
              className="shrink-0 pt-2 text-xs text-muted-foreground hover:text-destructive-text"
            >
              Remove
            </button>
          </div>
          <label className="flex items-start gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={row.exempt}
              onChange={(e) => setRow(index, { exempt: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-accent"
            />
            <span>
              Not counted in the limits
              <span className="block text-xs text-muted-foreground">
                A transfer or a withdrawal to it on NEAR is outside the limits, the hourly count and the approvals. A
                withdrawal to another chain or a contract call to it is not.
              </span>
            </span>
          </label>
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">Its own limits, over everything sent to it</p>
            <TokenLimitsSection
              rows={row.limits}
              onChange={(limits) => setRow(index, { limits })}
              tokens={catalog}
            />
          </div>
          {row.limits.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Past its own limits</p>
              <OverChoice
                value={row.over}
                onChange={(over) => setRow(index, { over })}
                canAsk={canAsk}
                label={`Past the limits of ${row.address || 'this address'}`}
              />
            </div>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...rows, { address: '', exempt: false, limits: [], over: canAsk ? 'ask' : 'refuse' }])}
        className="text-xs text-accent-text hover:underline"
      >
        Add an address with terms of its own
      </button>
    </div>
  );
}

/**
 * An agent with a wallet contract: what it may move from the contract to its
 * working account each day without counting in the limits, and what happens
 * past that. What returns to the contract is never limited.
 */
export function HotWalletCap({
  form,
  onChange,
  workingAccount,
  contract,
  tokens,
  canAsk,
}: {
  form: PolicyForm;
  onChange: (form: PolicyForm) => void;
  workingAccount: string;
  contract: string;
  tokens: PolicyToken[] | null;
  canAsk: boolean;
}) {
  const row = recipientRow(form, workingAccount);
  const [over, setOver] = useState<'refuse' | 'ask'>(row?.over ?? (canAsk ? 'ask' : 'refuse'));
  const daily: Record<string, string> = Object.fromEntries((row?.limits ?? []).map((r) => [r.token, r.daily]));
  const keys = [
    NATIVE_TOKEN_KEY,
    ...form.token_limits.map((r) => r.token.trim()).filter((t) => t && t !== '*' && t !== NATIVE_TOKEN_KEY),
    ...Object.keys(daily).filter((t) => t !== NATIVE_TOKEN_KEY && !form.token_limits.some((r) => r.token.trim() === t)),
  ];
  const tokenOf = (key: string) => (key === NATIVE_TOKEN_KEY ? NEAR_TOKEN : (tokens ?? []).find((t) => t.key === key));
  const set = (next: Record<string, string>, nextOver = over) => onChange(withHotWalletCap(form, workingAccount, next, nextOver));
  const capped = Object.values(daily).some(Boolean);
  const contractRow = recipientRow(form, contract);

  return (
    <div className="space-y-3 rounded-lg border border-border p-3">
      <div>
        <p className="text-sm font-medium text-foreground">From the wallet contract to the working account</p>
        <p className="text-xs text-muted-foreground">
          The agent takes out what a piece of work needs and returns it. Up to these amounts a day it is not counted in
          the limits above; empty, the move counts in them like any payment.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {keys.map((key) => {
          const token = tokenOf(key);
          return (
            <div key={key}>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {token ? token.symbol : key} per day
              </label>
              <AmountInput
                label={`${token ? token.symbol : key} per day from the wallet contract to the working account`}
                units={daily[key] ?? ''}
                decimals={token ? token.decimals : 0}
                onChange={(units) => set({ ...daily, [key]: units })}
                placeholder="counts in the limits"
              />
            </div>
          );
        })}
      </div>
      {capped && (
        <div className="max-w-xs">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Past that</p>
          <OverChoice
            value={over}
            onChange={(next) => {
              setOver(next);
              set(daily, next);
            }}
            canAsk={canAsk}
            label="Past the daily amount to the working account"
          />
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        {contractRow?.exempt
          ? 'Back to the wallet contract: no limit — the money returns under two signatures.'
          : 'Back to the wallet contract: counted in the limits above (the wallet contract has no row of its own in Advanced).'}
      </p>
    </div>
  );
}
