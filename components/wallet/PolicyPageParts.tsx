'use client';

import { AgentChip } from '@/components/ui/agent-chip';
import { HashChip } from '@/components/ui/hash-chip';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/ui/page-header';
import { prettyPolicy, type PolicyForm, type PolicySummary } from '@/lib/wallet-policy';
import { WarningSign, Working } from './OwnerPageParts';

/**
 * The pieces the policy pages share: the single policy of a wallet
 * (`app/wallet/page.tsx`) and the two of an agent with a wallet contract
 * (`ContractAgentPolicies`). Each takes the words of its page.
 */

export function PolicyLoading({ header, text }: { header: { title: string; description: string }; text: string }) {
  return (
    <div className="w-full">
      <PageHeader {...header} />
      <Working>{text}</Working>
    </div>
  );
}

/** What `/wallet/new` left for this page about a sponsor code it redeemed. */
export function SponsorNote({ note }: { note: { ok: boolean; text: string } | null }) {
  if (!note) return null;
  return (
    <div className={`mb-4 rounded-md border p-3 ${note.ok ? 'border-success/30 bg-success/10' : 'border-destructive/30 bg-destructive/10'}`}>
      <p className={`text-sm ${note.ok ? 'text-success-text' : 'text-destructive-text'}`}>{note.text}</p>
    </div>
  );
}

/**
 * Capabilities a stored policy allows that its list of permitted operations
 * leaves out: shown off in the form, and said so. `subject` names the policy;
 * `refused` says what became of them.
 */
export function InertCapabilities({ capabilities, subject, refused }: { capabilities: string[]; subject: string; refused: (one: boolean) => string }) {
  if (capabilities.length === 0) return null;
  const one = capabilities.length === 1;
  return (
    <div className="mb-4 rounded-md border border-info/30 bg-info/10 p-3 text-sm text-foreground">
      {subject} allows <span className="font-mono">{capabilities.join(', ')}</span> but its list of permitted operations
      leaves {one ? 'it' : 'them'} out, so {refused(one)}. {one ? 'It is' : 'They are'} shown off below; switch{' '}
      {one ? 'it' : 'them'} on to make {one ? 'it' : 'them'} work.
    </div>
  );
}

/** What became of the addresses an agent's link asked for. */
export type AddRequest = {
  /** Addresses the link asked for that went onto the list. */
  added: string[];
  /** Asked for, already on the list. */
  present: string[];
  /** Asked for, not addresses. */
  invalid: string[];
  mode: PolicyForm['address_mode'];
};

/**
 * The addresses an agent's link asked for, and where each went. The words
 * name the policy the list is in: `from` where the agent pays from (or
 * nothing), `list` its address list, `policy` the policy and `payer` what it
 * pays with, `store` what the button stores.
 */
export function AddRequestNotice({
  request,
  requested,
  words,
}: {
  request: AddRequest | null;
  requested: string[];
  words: { from: string; list: string; policy: string; payer: string; store: string };
}) {
  if (!request) return null;
  const one = request.added.length === 1;
  return (
    <div className="mb-4 rounded-md border border-info/30 bg-info/10 p-3 text-sm text-foreground">
      {request.added.length > 0 && (
        <p>
          Your agent asks to pay {one ? 'a new address' : 'new addresses'}
          {words.from}: <span className="break-all font-mono">{request.added.join(', ')}</span>. {one ? 'It is' : 'They are'} on{' '}
          {words.list} below, not yet on chain: check {one ? 'it' : 'them'} against what you expect to pay, then store{' '}
          {words.store}.
        </p>
      )}
      {request.present.length > 0 && request.mode === 'whitelist' && (
        <p><span className="break-all font-mono">{request.present.join(', ')}</span>: already on {words.list}.</p>
      )}
      {request.mode === 'none' && (
        <p>
          {words.policy} has no address list: {words.payer} already pays any address,{' '}
          <span className="break-all font-mono">{requested.join(', ')}</span> included.
        </p>
      )}
      {request.mode === 'blacklist' && (
        <p>{words.policy} blocks the addresses on its list and pays every other. Nothing was added; remove an address from the list to unblock it.</p>
      )}
      {request.invalid.length > 0 && (
        <p className="text-destructive-text">Not addresses, left out: <span className="break-all font-mono">{request.invalid.join(', ')}</span></p>
      )}
    </div>
  );
}

export type StartKind = 'protected' | 'custom';

/** How a policy that is not on chain yet starts: the protected form, or an empty one. */
export function StartPicker({
  heading,
  value,
  onChoose,
  about,
  className,
}: {
  heading: string;
  value: StartKind;
  onChoose: (kind: StartKind) => void;
  about: Record<StartKind, string>;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-faint-foreground">{heading}</p>
      <div className="grid max-w-3xl gap-3 sm:grid-cols-2">
        {([
          ['protected', 'Basic protection'],
          ['custom', 'Custom'],
        ] as const).map(([kind, title]) => (
          <button
            key={kind}
            type="button"
            aria-pressed={value === kind}
            onClick={() => onChoose(kind)}
            className={`rounded-lg border p-3 text-left ${value === kind ? 'border-accent bg-card' : 'border-border bg-card hover:border-border-strong'}`}
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <span className={`h-3 w-3 rounded-full border ${value === kind ? 'border-accent bg-accent' : 'border-border-strong'}`} />
              {title}
              {kind === 'protected' && <span className="text-xs font-normal text-muted-foreground">recommended</span>}
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">{about[kind]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * A policy in words: what it lets the agent do, what not, and what deserves a
 * second look. `headed` gives each list its heading; without, the lines
 * follow one another, the refusals marked "Not:".
 */
/**
 * A long account in a line of a policy in words: a 64-hex implicit account, a
 * `0s…` wallet contract, an EVM address, or a base58 key. Shown as a copyable
 * chip, so a narrow column wraps the sentence instead of scrolling sideways.
 */
const LONG_ACCOUNT = /\b([0-9a-f]{64}|0s[0-9a-f]{40}|0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})\b/g;

/** A line of a policy in words, its long accounts as chips. */
export function PolicyLine({ text }: { text: string }) {
  const parts = text.split(LONG_ACCOUNT);
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 0 ? (
          part
        ) : /^[0-9a-f]{64}$|^0[sx][0-9a-fA-F]{40}$/.test(part) ? (
          <AgentChip key={i} account={part} className="align-baseline" />
        ) : (
          <HashChip key={i} value={part} className="align-baseline" />
        ),
      )}
    </>
  );
}

export function PolicySummaryList({ summary, headed = false }: { summary: PolicySummary; headed?: boolean }) {
  const can = (
    <ul className="mt-1 space-y-1 text-sm text-foreground">
      {summary.can.length > 0 ? summary.can.map((line) => <li key={line}><PolicyLine text={line} /></li>) : <li className="text-muted-foreground">Nothing.</li>}
    </ul>
  );
  if (!headed) {
    return (
      <>
        {can}
        {summary.cannot.length > 0 && (
          <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
            {summary.cannot.map((line) => <li key={line}>Not: <PolicyLine text={line} /></li>)}
          </ul>
        )}
        {summary.cautions.length > 0 && (
          <ul className="mt-2 space-y-1 text-xs text-warning">
            {summary.cautions.map((line) => <li key={line}><PolicyLine text={line} /></li>)}
          </ul>
        )}
      </>
    );
  }
  return (
    <>
      <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-faint-foreground">Can</p>
      {can}
      <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-faint-foreground">Cannot</p>
      <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
        {summary.cannot.map((line) => <li key={line}><PolicyLine text={line} /></li>)}
      </ul>
      {summary.cautions.length > 0 && (
        <>
          <p className="mt-3 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-warning">
            <WarningSign />
            Worth a second look
          </p>
          <ul className="mt-1 space-y-1 text-xs text-foreground">
            {summary.cautions.map((line) => <li key={line}><PolicyLine text={line} /></li>)}
          </ul>
        </>
      )}
    </>
  );
}

const secondaryButton =
  'rounded-lg border border-border-strong px-4 py-2 text-sm text-foreground hover:border-accent hover:text-accent-text disabled:opacity-50';

/** Reads the approvers' votes on a filed change. Opens no wallet. */
export function CheckVotesButton({ checking, disabled, onClick }: { checking: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={secondaryButton}>
      {checking ? 'Checking the votes…' : 'Check the votes'}
    </button>
  );
}

/**
 * A change filed with a locked policy's approvers, shown as the text it
 * stores: it cannot be edited, only stored once released or abandoned.
 * `locked` names the policy on chain, `stated` what the keystore stated the
 * text for; `children` follow the votes needed, `note` follows the text, and
 * `action` stands before "Abandon this change".
 */
export function PendingChange({
  filed,
  locked,
  stated,
  children,
  note,
  action,
  onAbandon,
  abandonDisabled,
}: {
  filed: { approvalId: string; requiredApprovals: number; policyJson: string };
  locked: string;
  stated: string;
  children?: ReactNode;
  note?: ReactNode;
  action?: ReactNode;
  onAbandon: () => void;
  abandonDisabled: boolean;
}) {
  return (
    <div className="max-w-3xl rounded-md border border-accent/50 bg-card p-4">
      <p className="mb-2 text-sm text-foreground">
        {locked} is locked: this change (approval <code className="rounded bg-card-muted px-1">{filed.approvalId}</code>) needs{' '}
        {filed.requiredApprovals} vote(s) of its approvers, given on the{' '}
        <Link href="/wallet/approvals" className="text-accent-text underline">Approvals</Link> page.
        {children}
      </p>
      <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-faint-foreground">The policy this change stores</p>
      <pre className="mt-1 max-h-96 overflow-auto rounded-md border border-border bg-card-muted p-3 font-mono text-xs text-foreground">
        {prettyPolicy(filed.policyJson)}
      </pre>
      <p className="mt-1 text-xs text-muted-foreground">
        The text the keystore encrypted and stated for {stated} when the change was filed. It cannot be edited: to store
        something else, abandon this change and file another.
      </p>
      {note}
      <div className="mt-3 flex flex-wrap gap-3">
        {action}
        <button type="button" onClick={onAbandon} disabled={abandonDisabled} className={secondaryButton}>
          Abandon this change
        </button>
      </div>
    </div>
  );
}

/** The fold under the store button that says what the transaction does: one item per child. */
export function TransactionFold({ children }: { children: ReactNode }) {
  return (
    <details className="mt-1 text-xs text-muted-foreground">
      <summary className="text-accent-text">What this transaction does</summary>
      <ul className="mt-2 list-disc space-y-1 pl-4">{children}</ul>
    </details>
  );
}
