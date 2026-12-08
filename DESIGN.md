# OutLayer Dashboard — Design Guidelines

Every page is built the same way. If a screen deviates from this file, the screen
is wrong — fix the screen or propose a change here first. A connector's policy
page and the wallet policy pages follow `POLICY_DESIGN.md` on top of this file;
the owner's wallet flows — the owner exit and its link, the setup of an agent's
wallet contract, a fund link, Wallets, Approvals — follow this file through the
shared parts in `components/wallet/OwnerPageParts.tsx` and
`components/wallet/PolicyPageParts.tsx`.

## Principles

1. **Strict.** No emoji, no gradients on controls, no decorative color. If an
   element is colored, the color must MEAN something (see Color roles).
2. **Light is the default theme, dark is the second.** Never hardcode colors —
   only tokens. Both themes must be checked before shipping.
3. **One accent.** Amber `--accent` is the only interactive/brand color.
   Attestation chips share it on purpose: proof IS the brand.
4. **Density over air.** Cloudflare-grade: 13–14px UI text, compact paddings,
   `tabular-nums` on every number that can be compared.
5. **Navigation lives in the shell only.** Pages render no navigation rows and
   no headers of links ("Approvals / Audit"). A link to a sidebar page is
   allowed inside a sentence that says why to go there ("votes are given on
   the Approvals page", "remove them on Wallets"). Other in-page links point
   to what the sidebar does not have: docs anchors, external explorers,
   detail pages.

## Page skeleton

Every page renders inside the shell's `<main>` (already padded) in this exact
order — nothing above the header, nothing wraps the page in a width container:

```tsx
<div className="w-full">
  {/* 1. Header — ALWAYS components/ui/page-header.tsx, never a raw h1 */}
  <PageHeader
    title="Page name"                    // = sidebar label, or the page's task
    description="One factual sentence."
    action={<Button onClick={...}>Create thing</Button>}  // optional, ONE
  />

  {/* 2. Feedback banners (only when present) */}
  {/* 3. Content: tiles / table / cards / form — see width rules */}
  {/* 4. Informational plate (optional, ONE per page, last) */}
</div>
```

- A page in the sidebar is named by its label exactly ("Wallets", not "Manage
  Wallets"). A page that is not in the sidebar names its task: "Agent policy",
  "Agent policies", "Set up your agent's wallet", "Create a wallet for your
  agent".
- The wallet gate is ALWAYS `<RequireWallet subject="…" />` — never bespoke.
- `PageHeader` carries the brand "layer shift" mark: a faint base stroke and
  the same stroke in amber, moved out in front (the » of the wordmark,
  verticalized — OutLayer runs your work on another, better layer). It also
  starts the h1 on the same vertical line as card content (`pl-5` =
  CardHeader padding). On hover the strokes trade places (300 ms transition,
  reverses smoothly mid-flight, disabled under `prefers-reduced-motion`).
  This is the ONLY sanctioned decorative element and the only allowed
  gradient outside charts — do not invent page-level ornaments elsewhere.
- The header `action` button is ALWAYS the solid accent `<Button>` — the one
  attention-drawing control of the page ("New key", "Refresh", "Disconnect").
  Never render the connected account in a page header — the shell's
  AccountChip already shows it. Filter/toolbar clusters (checkboxes, column
  pickers) may also live in `action`; they keep their quiet styling.
- Gated returns (`!isConnected`) still render `<PageHeader title …/>` above
  `<RequireWallet …/>` — the page must not lose its header when logged out.
- A create-form + list pair may sit side-by-side on wide screens:
  `grid items-start gap-6 xl:grid-cols-2` (stacked below `xl`). Width rules
  then apply per column.

## Width rules

| Content | Width |
|---|---|
| Tables, tile grids (`MetricCard` rows), charts | full width |
| Reading columns: lists of detail cards (approvals, wallets) | `max-w-3xl` |
| Informational plates ("About …", "How it works") | `max-w-3xl` |
| Feedback banners, `Section` cards of a flow | `max-w-3xl` |
| Form CARD/section | full width |
| Individual inputs, selects, textareas inside it | `max-w-xl` |
| Modals | `max-w-md` (forms) / `max-w-4xl` (viewers) |

Nothing is horizontally centered. Ever. (`mx-auto`, `text-center` are allowed
only inside table cells and the anonymous product home.)

## Color roles

| Role | Token | Used for | Never for |
|---|---|---|---|
| Accent | `accent` / `accent-text` / `on-accent` | primary buttons, links, active nav, attestation chips | success/error states |
| Success | `success` / `success-text` | completed states, success banners and badges | decoration, links, buttons |
| Destructive | `destructive` / `destructive-text` | errors, dangerous actions (Freeze, Reject) | emphasis |
| Warning | `warning` | genuine cautions — ALWAYS with an icon or explicit label | info plates, hints |
| Info | `info` | informational states ("Frozen by its policy" badge), info banners | buttons, decoration |
| Neutrals | `foreground` / `muted-foreground` / `faint-foreground`, `card` / `card-muted`, `border` / `border-strong` | everything else | — |

Hints and "About" content are NEUTRAL (`bg-card-muted border-border`), not blue
or yellow.

## Elements (the only sanctioned variants)

**Buttons** — only `<Button>` or `buttonVariants()` from
`components/ui/button.tsx`; a link that looks like a button takes
`buttonVariants()` too. No hand-written button classes. One primary per view.
- `default` (primary): `bg-accent text-on-accent hover:bg-accent-hover`.
  `--on-accent` is WHITE (both themes) and `--accent-hover` is a DARKER amber —
  hover deepens the button, never lightens it (white label stays crisp).
- `outline` (secondary): `border border-border-strong text-foreground hover:border-accent hover:text-accent-text`
- `danger`: outline in the destructive tone, `border-destructive/40
  text-destructive-text hover:bg-destructive/10` — an irreversible or negative
  action (Freeze, Reject, Remove, Abandon).
- `destructive`: solid `bg-destructive text-white`, only for the final action
  of a confirmation.
- `ghost`, `link`: quiet actions inside a row or a sentence.
- No other variant: there is no green button.
- Forbidden: blue buttons, gray buttons, gradients, raw `text-white`/hex on
  accent instead of the `text-on-accent` token.
- A button label is the action, short: "Sign and <verb>" for a button that
  opens the owner's wallet ("Sign and store", "Sign and freeze"), a plain verb
  otherwise ("Prepare"). What the action acts on, the deposit and any side
  effect (lifting a freeze) go in a line above the button, never into the
  label. While the wallet is open the label is "Waiting for your wallet…". The
  wallet opens only from that click — never from an effect, a promise chain,
  a redirect or a timer.
- Where a store needs work before the wallet (encrypting, the enclave's
  signature, the deposit), it is two steps: "Prepare", which opens no wallet
  (its line: what the enclave encrypts and signs, "Nothing opens your wallet
  yet"), then "Sign and store". A refused wallet returns to the second step
  with what was prepared.
- Cursor: globals.css gives every enabled button/`[role=button]`/select/summary
  `cursor: pointer` — never sprinkle `cursor-pointer` per element, and disabled
  controls keep the arrow.

**Cards**: `components/ui/card.tsx` (`rounded-lg border border-border bg-card`).
Tables sit in `rounded-md` + `overflow-hidden` variants. No shadows on static
surfaces — shadows belong to floating elements only (modals, dropdowns, ⌘K).

**Tables**: full width; header row
`text-[11px] font-semibold uppercase tracking-wider text-faint-foreground`,
rows `border-b border-border` + `hover:bg-card-muted/60`, numeric cells
`text-right tabular-nums`, ids/hashes via `<HashChip>`, per-row proof via
`<AttestationBadge>`.

**Forms**: label `block text-sm font-medium mb-1`; field
`max-w-xl rounded-md border border-border-strong px-3 py-2 text-sm outline-none
focus:border-accent focus:ring-1 focus:ring-accent` (background comes from the
global CSS — never set `bg-card`/white on fields; `FIELD` in
`OwnerPageParts.tsx` is this class); helper text
`mt-1 text-xs text-faint-foreground`. Inside a policy form the label is
`text-xs font-medium text-muted-foreground`: there the values outrank the
labels (`POLICY_DESIGN.md` §3).

**Checkboxes**: box and label on one line; under the label one `text-xs
text-muted-foreground` line. Off, it says what off means ("Off: money leaves
only to accounts on NEAR."); on, it states the consequence instead.

**Empty states**: `<EmptyState title description action />` — left-aligned,
dashed border. Never a bespoke centered div.

**Feedback banners**: `<Banner tone>` from `components/wallet/OwnerPageParts.tsx`,
`max-w-3xl`, `rounded-md border p-3 text-sm`. Four tones:
- `error`: `border-destructive/30 bg-destructive/10 text-destructive-text`
- `success`: the same with `success` / `success-text`
- `info`: `border-info/30 bg-info/10`, text `text-foreground` (the tint marks
  the banner; the text stays readable)
- `warning`: `border-warning/30 bg-warning/10 text-foreground`, always with
  `<WarningSign>` beside the text

A banner about the page (a failed read, a link's request) sits below the
header, above the content. The result of an action sits beside the button
that ran it (`Outcome`), not under the header: the owner reads it where they
clicked.

**Loading**: `<Working>` from `OwnerPageParts.tsx` — an inline `h-5 w-5
animate-spin rounded-full border-b-2 border-accent` spinner followed by what is
being done ("Reading the agent's policies…"), `text-sm text-muted-foreground`,
left-aligned. Nothing is centred; no spinner stands without its text.

**Section** (`OwnerPageParts.tsx`): a step of a flow is a `max-w-3xl` card
(`rounded-lg border border-border bg-card p-4 sm:p-5`), its title an `h2`
`text-sm font-semibold`, one `text-sm text-muted-foreground` line about it,
then its content. A step of several carries the overline "Step N of M" above
the title.

**Steps**: the overline is the step indicator. A strip of three cards naming
the steps is drawn only where the path continues outside the page (the owner
finishes here and the agent goes on by itself).

**Fold**: what a reader may open — `<details>` with a `text-accent-text`
summary (`Fold` in `OwnerPageParts.tsx`). Nothing the owner must read before
acting goes in a fold.

**What this transaction does**: under every button that opens the wallet,
`<TransactionFold>` (`components/wallet/PolicyPageParts.tsx`), summary "What
this transaction does", one item each for: what is stored, under whose
account, who can read it, how to undo it.

**Badges** (`components/ui/badge.tsx`): status uses semantic variants;
categories use `outline`; the attestation chip is ALWAYS `<AttestationBadge>`.

**Code**: only `<CodeBlock>` (new UI) or the `components/ui/syntax` shim (docs).
Ids/accounts/hashes: `<HashChip>` — never a raw truncated string.

**Help popover**: `<InfoHint text="…" />` — the small (i) button next to a
label/heading, click-toggled popover for explaining a term ("Via proxy
contracts"). Supplementary only: information the user MUST read never goes
behind it.

## Shell footer

Left-aligned, never centered: `© 2026 OutLayer · tagline` on the left, a
link row (Docs, Workers, Privacy, Terms, GitHub, X) on the right, all `text-xs
text-muted-foreground hover:text-foreground`. Pages never render their own
footers.

## Typography

- Page h1: `text-xl font-bold tracking-tight`
- A block that holds numbered sections (one policy's form on a two-policy
  page): `text-base font-semibold`. Nothing else is `text-base`.
- Card/section title: `text-sm font-semibold` (CardTitle, `Section`)
- Body: `text-sm`; secondary: `text-sm text-muted-foreground`
- Micro/labels: `text-xs`; overlines ("Step 1 of 2", "From the wallet
  contract"): `text-[11px] font-semibold uppercase tracking-wider text-faint-foreground`
- Numbers that align: `tabular-nums`. Mono only for ids/code (`font-mono`).

## Copy

- Sentence case everywhere: titles, buttons, badges ("Owner exit", not
  "Owner Exit").
- An ellipsis is "…", never "...".
- A button says what it does; a wallet button names the transaction (see
  Buttons).

## Page PR checklist

- [ ] Skeleton matches this file; h1 equals the sidebar label, or names the
      task of a page outside the sidebar
- [ ] No navigation rows; a sidebar page is linked only from a sentence
- [ ] Widths per table above (fields `max-w-xl`, plates/lists/banners/sections `max-w-3xl`)
- [ ] Only sanctioned buttons/badges/banners/empty states; every button is
      `<Button>` or `buttonVariants()`
- [ ] The wallet opens only from a click on a "Sign and …" button, with
      "What this transaction does" under it
- [ ] No raw hexes, no `gray-*`/palette-family classes, no emoji
- [ ] Checked in BOTH themes and at 390px width
- [ ] `npm run build` exit code checked (not masked by a pipe)
