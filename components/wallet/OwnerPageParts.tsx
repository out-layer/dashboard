import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * The pieces the owner's wallet pages share, drawn as the policy pages draw
 * them (DESIGN.md): the setup of an agent's wallet contract (`/wallet/custody`),
 * a fund link (`/wallet/fund`), the owner exit (`/exit`) and Wallets.
 */

/** A text field: the form field of DESIGN.md. Its width is the caller's. */
export const FIELD =
  'max-w-xl rounded-md border border-border-strong px-3 py-2 text-sm outline-none focus:border-accent focus:ring-1 focus:ring-accent';

/** The warning sign of the policy pages: a warning is never colour alone. */
export function WarningSign({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden className={className}>
      <path d="M8 1.5 15 14H1zM7.25 6v4h1.5V6zm0 5v1.5h1.5V11z" />
    </svg>
  );
}

const TONES = {
  error: 'border-destructive/30 bg-destructive/10 text-destructive-text',
  success: 'border-success/30 bg-success/10 text-success-text',
  info: 'border-info/30 bg-info/10 text-foreground',
  warning: 'border-warning/30 bg-warning/10 text-foreground',
} as const;

/** A feedback banner, in the reading column. A warning carries the sign beside its text. */
export function Banner({ tone, children, className }: { tone: keyof typeof TONES; children: ReactNode; className?: string }) {
  if (tone === 'warning') {
    return (
      <div className={cn('flex max-w-3xl gap-2 rounded-md border p-3 text-sm', TONES.warning, className)}>
        <span className="mt-0.5 shrink-0 text-warning">
          <WarningSign className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 space-y-1">{children}</div>
      </div>
    );
  }
  return <div className={cn('max-w-3xl rounded-md border p-3 text-sm', TONES[tone], className)}>{children}</div>;
}

/**
 * A section of a page: a card in the reading column, its title, a line about
 * it, then its content. `step` is the overline above the title ("Step 1 of 2");
 * a card under the page's own header may have no title.
 */
export function Section({
  title,
  step,
  about,
  children,
  className,
}: {
  title?: string;
  step?: string;
  about?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('max-w-3xl rounded-lg border border-border bg-card p-4 sm:p-5', className)}>
      {step && <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-faint-foreground">{step}</p>}
      {title && <h2 className="text-sm font-semibold text-foreground">{title}</h2>}
      {about && <p className="mt-1 text-sm text-muted-foreground">{about}</p>}
      {children && <div className={cn('space-y-3', (title || about) && 'mt-3')}>{children}</div>}
    </section>
  );
}

/** What a reader may open: the details behind a screen. */
export function Fold({ summary, children, className }: { summary: ReactNode; children: ReactNode; className?: string }) {
  return (
    <details className={cn('text-sm text-muted-foreground', className)}>
      <summary className="text-accent-text">{summary}</summary>
      {children}
    </details>
  );
}

/** One row of a two-column table of names and values. */
export function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <tr className="border-b border-border last:border-0">
      <td className="py-1.5 pr-4 align-top text-muted-foreground">{name}</td>
      <td className="break-all py-1.5 text-foreground">{children}</td>
    </tr>
  );
}

/** Work in progress: the spinner of the policy pages and what is being done. */
export function Working({ children }: { children?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-sm text-muted-foreground">
      <span className="h-5 w-5 animate-spin rounded-full border-b-2 border-accent" />
      {children}
    </div>
  );
}
