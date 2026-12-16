import { PublicKey } from '@near-js/crypto';
import { actionCreators } from '@near-js/transactions';
import { sha256 } from '@noble/hashes/sha2.js';
import type { Landing } from './payment-key-landing';

// ============================================================================
// Types
// ============================================================================

export interface PolicyForm {
  /** Native NEAR limits, in NEAR. They cap `native` and no other token. */
  daily_limit: string;
  hourly_limit: string;
  monthly_limit: string;
  per_transaction_limit: string;
  /** Limits of every other token, one row per policy token key. The engine
   *  looks a limit up by the operation's own token, then `*`, and holds a
   *  token with neither to no limit — so a token the agent may move needs a
   *  row of its own. */
  token_limits: TokenLimitRow[];
  /** Only native NEAR and the tokens that have a limit row may move: written
   *  as `allowed_tokens`, derived from the rows, so a token nobody thought
   *  about is refused instead of moving with no limit. */
  only_limited_tokens: boolean;
  /** A hand-written `allowed_tokens` list (`*` = any); read only while
   *  `only_limited_tokens` is off. */
  allowed_tokens: string;
  address_mode: 'whitelist' | 'blacklist' | 'none';
  addresses: string;
  /** Under a whitelist: a payment to an address off the list waits for the
   *  approvers instead of being refused (`addresses.unlisted: "ask"`). Needs
   *  the approval block; the keystore refuses to store it without one. */
  ask_unlisted: boolean;
  transaction_types: string;
  allowed_hours_start: string;
  allowed_hours_end: string;
  allowed_days: string;
  max_per_hour: string;
  webhook_url: string;
  /** Additional authorized API key hashes (one per line, hex SHA256) */
  additional_key_hashes: string;
  // ── Capabilities (all default-DENY unless enabled; see PolicyFormFields warnings) ──
  /** raw_sign: sign arbitrary bytes on any enabled chain — bypasses the structured policy. */
  raw_sign_enabled: boolean;
  /** Comma-separated chain allowlist for raw_sign; empty = ALL chains (incl. near). */
  raw_sign_chains: string;
  raw_sign_requires_approval: boolean;
  /** confidential: confidential-intents flows. */
  confidential_enabled: boolean;
  /** payment_check: claimable-link escrow — funds reach an arbitrary holder (whitelist-bypass). */
  payment_check_enabled: boolean;
  /** swap: 1Click swap — Trusted (coordinator-supplied quote/route, unbound to policy). */
  swap_enabled: boolean;
  /** cross_chain_withdraw: 1Click swap+bridge — Trusted; the riskiest, irreversible exit. */
  cross_chain_withdraw_enabled: boolean;
  /** limit_order: a swap rested on 1Click at the owner's price. Authorised once,
   *  paid out later with no further signature — so it is gated like an exit.
   *  ONE switch in the form drives both halves of the gate: the default-DENY
   *  capability and the `limit_order` transaction type. */
  limit_order_enabled: boolean;
  /** sign_message: comma-separated NEP-413 recipient allowlist (default-DENY; never fund-moving). */
  sign_message_allowed_recipients: string;
  /** evm_sign: allow EVM signing (EIP-712 / EIP-191 / raw tx). At the engine level this is
   *  DEFAULT-DENY under a policy (like the other fund-moving caps) — an EIP-712 signature is
   *  itself fund-moving (EIP-3009/EIP-2612), so it must be opted in. This form writes it
   *  EXPLICITLY: enabled → `evm_sign.allowed=true`, disabled → `evm_sign.allowed=false`. */
  evm_sign_enabled: boolean;
  /** evm_sign.raw_tx: additionally permit signing arbitrary raw EVM transactions. Default-OFF —
   *  a separate kill-switch (does NOT contain typed-data drains). */
  evm_sign_raw_tx: boolean;
  /** solana_sign: allow Solana signing (raw message bytes). Same model as `evm_sign` —
   *  DEFAULT-DENY at the engine level, so this form writes it explicitly. Without it there
   *  was no way at all to turn Solana signing on for a wallet that has a policy. */
  solana_sign_enabled: boolean;
  /** solana_sign.raw_tx: additionally permit signing serialized transaction messages.
   *  Default-OFF. The base flag covers MESSAGES only, and the keystore refuses a "message"
   *  whose bytes parse as a transaction — so this sub-flag cannot be walked around through
   *  the message endpoint. */
  solana_sign_raw_tx: boolean;
  /** intents_call: a `call` to the NEAR Intents contract (`intents.near`) itself.
   *  SECURITY: DEFAULT-DENY with or without a policy, and off in every new policy.
   *  The contract takes the wallet's own account as the owner of its intents
   *  account, so such a call can add a key that signs for that account outside
   *  the TEE for good — no later policy, freeze or lock removes it — or move any
   *  intents balance past every limit. Written only when the owner opts in;
   *  absent = denied. Needs `call` among the transaction types as well. */
  intents_call_enabled: boolean;
  /** refund_addresses: where a failed cross-chain deposit on each chain is
   *  refunded. One row per chain; `chain` is a canonical deposit chain name. */
  refund_addresses: RefundAddressRow[];
  /** Comma-separated addresses a payment on NEAR to which (a transfer, an
   *  intents withdrawal or transfer to that account) is not counted in the
   *  limits, the hourly count or the approvals: `rules.recipients`, each
   *  `exempt`. A withdrawal to another chain and a contract call are counted. */
  exempt_addresses: string;
  /** What the agent may put on its own payment keys to pay for calls
   *  (`rules.execution_deposits`): one row per token, `native` included, in
   *  minimal units. Apart from the limits above, which never count it. No row:
   *  no cap. */
  execution_deposit_limits: TokenLimitRow[];
}

/**
 * The limits of one token. `token` is the key the policy engine judges the
 * operation by: an asset's id on intents.near (`nep141:<contract>`,
 * `nep245:<contract>:<id>`), or `*` for every token without a row. The
 * amounts are in the token's minimal units, as the policy stores them; the
 * form converts for display when it knows the token's decimals.
 */
export interface TokenLimitRow {
  token: string;
  per_transaction: string;
  hourly: string;
  daily: string;
  monthly: string;
}

export const LIMIT_WINDOWS = ['per_transaction', 'hourly', 'daily', 'monthly'] as const;
export type LimitWindow = (typeof LIMIT_WINDOWS)[number];

/** Token rows as the policy stores them: window → token → amount, empty windows left out. */
export function tokenRowsToWindows(rows: TokenLimitRow[]): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const w of LIMIT_WINDOWS) {
    const byToken: Record<string, string> = {};
    for (const row of rows) {
      const token = row.token.trim();
      if (token && row[w]) byToken[token] = row[w];
    }
    if (Object.keys(byToken).length > 0) out[w] = byToken;
  }
  return out;
}

/** The stored windows as one row per token any window names. */
export function windowsToTokenRows(windows: Partial<Record<string, Record<string, unknown>>>): TokenLimitRow[] {
  const tokens: string[] = [];
  for (const w of LIMIT_WINDOWS) {
    for (const token of Object.keys(windows[w] || {})) if (!tokens.includes(token)) tokens.push(token);
  }
  return tokens.map((token) => ({
    token,
    per_transaction: String(windows.per_transaction?.[token] ?? ''),
    hourly: String(windows.hourly?.[token] ?? ''),
    daily: String(windows.daily?.[token] ?? ''),
    monthly: String(windows.monthly?.[token] ?? ''),
  }));
}

/** The policy key native NEAR is limited under. */
export const NATIVE_TOKEN_KEY = 'native';

export interface RefundAddressRow {
  chain: string;
  address: string;
}

export const DEFAULT_POLICY: PolicyForm = {
  daily_limit: '',
  hourly_limit: '',
  monthly_limit: '',
  per_transaction_limit: '',
  token_limits: [],
  only_limited_tokens: false,
  allowed_tokens: '*',
  address_mode: 'none',
  addresses: '',
  ask_unlisted: false,
  // cross_chain_withdraw is intentionally NOT a default — it is the riskiest exit and
  // must be opted in explicitly. intents_deposit folds into `call` (no separate type).
  transaction_types: 'transfer,call,delete,intents_withdraw,intents_swap',
  allowed_hours_start: '',
  allowed_hours_end: '',
  allowed_days: '',
  max_per_hour: '',
  webhook_url: '',
  additional_key_hashes: '',
  raw_sign_enabled: false,
  raw_sign_chains: '',
  raw_sign_requires_approval: false,
  confidential_enabled: false,
  payment_check_enabled: false,
  swap_enabled: false,
  cross_chain_withdraw_enabled: false,
  limit_order_enabled: false,
  sign_message_allowed_recipients: '',
  // EVM-signing checkbox starts UNCHECKED — fund-moving, so opt-in like every
  // other capability (matches the engine's default-DENY). A dashboard policy
  // then writes `evm_sign.allowed=false` until the owner deliberately enables it.
  evm_sign_enabled: false,
  evm_sign_raw_tx: false,
  solana_sign_enabled: false,
  solana_sign_raw_tx: false,
  // SECURITY: never default this on — see `intents_call_enabled`.
  intents_call_enabled: false,
  refund_addresses: [],
  exempt_addresses: '',
  execution_deposit_limits: [],
};

// ============================================================================
// Refund addresses — mirrors the coordinator's encrypt-policy checks
// (`canonicalize_user_chain` and `validate_refund_address` in
// outlayer-coordinator `src/wallet/cross_chain.rs`)
// ============================================================================

/** Which address rule a chain's refund address is held to. */
export type RefundAddressFamily = 'evm' | 'solana' | 'near' | 'bitcoin' | 'other';

export interface RefundChain {
  /** Canonical name, as the coordinator stores it. */
  id: string;
  label: string;
  family: RefundAddressFamily;
}

/**
 * The chains the deposit endpoints accept, by canonical name. The family is
 * the key the wallet's own address on the chain comes from; a chain the
 * wallet holds no key on is `other` and gets the shape check only — the
 * bridge is the authority on those formats.
 */
export const REFUND_CHAINS: readonly RefundChain[] = [
  { id: 'near', label: 'NEAR', family: 'near' },
  { id: 'ethereum', label: 'Ethereum', family: 'evm' },
  { id: 'base', label: 'Base', family: 'evm' },
  { id: 'arbitrum', label: 'Arbitrum', family: 'evm' },
  { id: 'bsc', label: 'BNB Smart Chain', family: 'evm' },
  { id: 'polygon', label: 'Polygon', family: 'evm' },
  { id: 'optimism', label: 'Optimism', family: 'evm' },
  { id: 'avalanche', label: 'Avalanche', family: 'evm' },
  { id: 'hood', label: 'Robinhood Chain', family: 'evm' },
  { id: 'hypercore', label: 'HyperCore', family: 'evm' },
  { id: 'solana', label: 'Solana', family: 'solana' },
  { id: 'bitcoin', label: 'Bitcoin', family: 'bitcoin' },
  { id: 'zcash', label: 'Zcash', family: 'other' },
  { id: 'dogecoin', label: 'Dogecoin', family: 'other' },
  { id: 'litecoin', label: 'Litecoin', family: 'other' },
  { id: 'bitcoincash', label: 'Bitcoin Cash', family: 'other' },
  { id: 'xrp', label: 'XRP', family: 'other' },
  { id: 'dash', label: 'Dash', family: 'other' },
  { id: 'cardano', label: 'Cardano', family: 'other' },
  { id: 'tron', label: 'Tron', family: 'other' },
  { id: 'sui', label: 'Sui', family: 'other' },
  { id: 'aptos', label: 'Aptos', family: 'other' },
  { id: 'aleo', label: 'Aleo', family: 'other' },
  { id: 'gnosis', label: 'Gnosis', family: 'other' },
  { id: 'berachain', label: 'Berachain', family: 'other' },
  { id: 'movement', label: 'Movement', family: 'other' },
  { id: 'plasma', label: 'Plasma', family: 'other' },
  { id: 'starknet', label: 'Starknet', family: 'other' },
];

const REFUND_CHAIN_ALIASES: Record<string, string> = {
  sol: 'solana',
  eth: 'ethereum',
  arb: 'arbitrum',
  btc: 'bitcoin',
  pol: 'polygon',
  op: 'optimism',
  avax: 'avalanche',
  zec: 'zcash',
  doge: 'dogecoin',
  ltc: 'litecoin',
  bch: 'bitcoincash',
  bera: 'berachain',
};

/** The canonical name of a chain the deposit endpoints accept (aliases and
 *  any letter case included), or `null` for a chain they refuse. */
export function canonicalRefundChain(name: string): string | null {
  const lower = name.trim().toLowerCase();
  const id = REFUND_CHAIN_ALIASES[lower] ?? lower;
  return REFUND_CHAINS.some((c) => c.id === id) ? id : null;
}

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/** Byte length of a base58 string, or `null` when it is not base58. */
function base58ByteLength(s: string): number | null {
  let zeros = 0;
  while (zeros < s.length && s[zeros] === '1') zeros++;
  const bytes: number[] = [];
  for (let i = zeros; i < s.length; i++) {
    let carry = BASE58_ALPHABET.indexOf(s[i]);
    if (carry < 0) return null;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  return zeros + bytes.length;
}

/** A NEAR account id: 2-64 of `a-z 0-9 _ - .`, separators never leading,
 *  trailing or adjacent (`account_id_is_well_formed` in shared-tee-helpers). */
function isNearAccountId(id: string): boolean {
  return id.length >= 2 && id.length <= 64 && /^[a-z0-9]+([_.-][a-z0-9]+)*$/.test(id);
}

/**
 * Why `address` cannot be a refund address on `chain`, or `null` when it
 * can. The address is trimmed first, as the coordinator does.
 */
export function refundAddressProblem(chain: string, address: string): string | null {
  const id = canonicalRefundChain(chain);
  if (!id) return `'${chain}' is not a chain the deposit endpoints accept.`;
  const addr = address.trim();
  if (!addr || addr.length > 128 || !/^[\x21-\x7e]+$/.test(addr)) {
    return 'An address is 1-128 printable ASCII characters without whitespace.';
  }
  switch (REFUND_CHAINS.find((c) => c.id === id)!.family) {
    case 'evm':
      return /^0x[0-9a-fA-F]{40}$/.test(addr) ? null : 'An EVM address is `0x` followed by 40 hex characters.';
    case 'solana':
      return base58ByteLength(addr) === 32 ? null : 'A Solana address is a base58-encoded 32-byte public key.';
    case 'near':
      return isNearAccountId(addr) ? null : 'A NEAR address is an account id (lowercase, 2-64 characters).';
    case 'bitcoin': {
      const prefixed = addr.startsWith('bc1') || addr.startsWith('1') || addr.startsWith('3');
      return prefixed && addr.length >= 26 && addr.length <= 90 ? null : 'A Bitcoin address starts with `bc1`, `1` or `3`.';
    }
    case 'other':
      return null;
  }
}

/**
 * Every reason the coordinator would refuse a policy's `refund_addresses`
 * value, one message per entry; empty when it would accept it.
 */
export function refundAddressesProblems(value: unknown): string[] {
  if (value === undefined) return [];
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return ['refund_addresses is an object of chain name → address.'];
  }
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const [chain, address] of Object.entries(value as Record<string, unknown>)) {
    if (typeof address !== 'string') {
      problems.push(`refund_addresses.${chain}: the address must be a string.`);
      continue;
    }
    const problem = refundAddressProblem(chain, address);
    if (problem) {
      problems.push(`refund_addresses.${chain}: ${problem}`);
      continue;
    }
    const id = canonicalRefundChain(chain)!;
    if (seen.has(id)) problems.push(`refund_addresses names '${id}' twice (under two spellings).`);
    seen.add(id);
  }
  return problems;
}

// ============================================================================
// NEAR ↔ yoctoNEAR conversion helpers
// ============================================================================

/** Convert human-readable NEAR (e.g. "10.5") to yoctoNEAR string */
export function nearToYocto(near: string): string {
  if (!near || near === '0') return '0';
  const parts = near.split('.');
  const whole = parts[0] || '0';
  const frac = (parts[1] || '').padEnd(24, '0').slice(0, 24);
  const raw = whole + frac;
  return raw.replace(/^0+/, '') || '0';
}

/** Convert yoctoNEAR string to human-readable NEAR (e.g. "10.5") */
export function yoctoToNear(yocto: string): string {
  if (!yocto || yocto === '0') return '';
  const padded = yocto.padStart(25, '0');
  const whole = padded.slice(0, -24).replace(/^0+/, '') || '0';
  const frac = padded.slice(-24).replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : whole;
}

/**
 * A decimal amount (`"12.5"`) in a token's minimal units, or `null` when it
 * is not a non-negative decimal or carries more fraction digits than the
 * token has. Empty stays empty: no limit.
 */
export function unitsFromDecimal(value: string, decimals: number): string | null {
  const v = value.trim();
  if (!v) return '';
  const m = /^(\d*)(?:\.(\d*))?$/.exec(v);
  if (!m || (!m[1] && !m[2])) return null;
  const frac = m[2] ?? '';
  if (frac.length > decimals) return null;
  return ((m[1] || '0') + frac.padEnd(decimals, '0')).replace(/^0+(?=\d)/, '');
}

/** Minimal units as a decimal amount; empty for empty or non-integer input. */
export function decimalFromUnits(units: string, decimals: number): string {
  if (!/^\d+$/.test(units)) return '';
  if (decimals === 0) return units.replace(/^0+(?=\d)/, '');
  const padded = units.padStart(decimals + 1, '0');
  const whole = padded.slice(0, -decimals).replace(/^0+(?=\d)/, '');
  const frac = padded.slice(-decimals).replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : whole;
}

/** A decimal amount with the minimal units it is stored as: `12.5 (12500000 minimal units)`. */
export function withUnits(units: string, decimals: number): string {
  return `${decimalFromUnits(units, decimals)} (${units} minimal units)`;
}

/**
 * Why the hours and days cannot be saved, one message per fault; empty when
 * they can. The keystore reads `allowed_hours` as `[start, end]` in UTC, each
 * an hour from 0 to 23, the end not included, and refuses every operation of
 * a wallet whose window it cannot read; a window whose two hours are equal
 * holds no hour at all. No hours means the whole day.
 */
export function timeRestrictionProblems(form: Pick<PolicyForm, 'allowed_hours_start' | 'allowed_hours_end' | 'allowed_days'>): string[] {
  const problems: string[] = [];
  const start = form.allowed_hours_start.trim();
  const end = form.allowed_hours_end.trim();
  const hour = (text: string) => (/^\d{1,2}$/.test(text) && Number(text) <= 23 ? Number(text) : null);
  if (start || end) {
    if (!start || !end) {
      problems.push('Hours need both a from and a to; leave both empty for the whole day.');
    } else if (hour(start) === null || hour(end) === null) {
      problems.push('Each hour is a whole number from 0 to 23. For the whole day leave both empty; up to midnight is 0 as the to hour.');
    } else if (hour(start) === hour(end)) {
      problems.push('From and to are the same hour, which allows no hour at all. For the whole day leave both empty.');
    }
  }
  const days = form.allowed_days.trim();
  if (days && !days.split(',').every((d) => /^[1-7]$/.test(d.trim()))) {
    problems.push('Days are numbers from 1 (Monday) to 7 (Sunday), separated by commas.');
  }
  return problems;
}

/**
 * Why the token limit rows cannot be saved, one message per fault; empty when
 * they can. A cap the keystore cannot read refuses every operation of the
 * wallet, so it is caught where it is typed.
 */
export function tokenLimitsProblems(rows: TokenLimitRow[], nativeRow = false): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const token = row.token.trim();
    if (!token) {
      if (LIMIT_WINDOWS.some((w) => row[w].trim())) problems.push('A limit row names no token.');
      continue;
    }
    if (token === NATIVE_TOKEN_KEY && !nativeRow) problems.push('Native NEAR is limited in its own fields, not in a token row.');
    if (seen.has(token)) problems.push(`Token '${token}' has two limit rows.`);
    seen.add(token);
    for (const w of LIMIT_WINDOWS) {
      if (row[w] && !/^\d+$/.test(row[w])) {
        problems.push(`The ${w.replace('_', ' ')} limit of '${token}' is not a whole number of minimal units.`);
      }
    }
  }
  return problems;
}

// ============================================================================
// Build policy rules from form state (everything except approval)
// ============================================================================

/**
 * Transaction types a capability switch owns: the engine holds such an
 * operation to BOTH its default-deny capability and — when the policy has a
 * type rule — its type, so the form drives the two halves with one switch. A
 * capability without its type (or the type without the capability) would read
 * as "enabled" and be refused by the keystore.
 */
const CAPABILITY_TYPES: ReadonlyArray<{
  flag: 'limit_order_enabled' | 'cross_chain_withdraw_enabled' | 'swap_enabled' | 'payment_check_enabled' | 'confidential_enabled' | 'raw_sign_enabled';
  /** Every spelling the engine accepts for the type. */
  aliases: readonly string[];
  /** The spelling this form writes. */
  write: string;
}> = [
  { flag: 'limit_order_enabled', aliases: ['limit_order'], write: 'limit_order' },
  { flag: 'cross_chain_withdraw_enabled', aliases: ['cross_chain_withdraw'], write: 'cross_chain_withdraw' },
  { flag: 'swap_enabled', aliases: ['swap', 'intents_swap'], write: 'intents_swap' },
  { flag: 'payment_check_enabled', aliases: ['payment_check'], write: 'payment_check' },
  { flag: 'confidential_enabled', aliases: ['confidential'], write: 'confidential' },
  { flag: 'raw_sign_enabled', aliases: ['raw'], write: 'raw' },
];

const CAPABILITY_OWNED_TYPES = new Set(CAPABILITY_TYPES.flatMap((c) => c.aliases));

/** The types a checkbox of the form switches; every other type follows a capability. */
export const BASE_TRANSACTION_TYPES = ['transfer', 'intents_withdraw', 'intents_transfer', 'call', 'delete'] as const;

/**
 * The transaction types a form will SAVE, or `null` when it saves no type rule
 * at all (an empty box: no restriction). A type a capability owns is never
 * taken from the box — its switch decides. One function for the builder and
 * for the form's "permits NO transaction type" warning, so the warning cannot
 * describe a different list than the one that is saved.
 */
export function effectiveTransactionTypes(form: PolicyForm): string[] | null {
  if (!form.transaction_types.trim()) return null;
  const types = form.transaction_types.split(',').map((t) => t.trim()).filter((t) => t && !CAPABILITY_OWNED_TYPES.has(t));
  for (const cap of CAPABILITY_TYPES) {
    if (form[cap.flag]) types.push(cap.write);
  }
  return types;
}

/** The tokens `only_limited_tokens` permits: native NEAR and every token with a limit row. */
export function limitedTokens(form: Pick<PolicyForm, 'token_limits'>): string[] {
  const tokens = [NATIVE_TOKEN_KEY];
  for (const row of form.token_limits) {
    const token = row.token.trim();
    if (token && token !== '*' && !tokens.includes(token)) tokens.push(token);
  }
  return tokens;
}

/** The form-string spelling of `transaction_types: []` (see `parsePolicyResponse`). */
export const NO_TRANSACTION_TYPES = ',';

/**
 * The form's type box with one type switched. Unticking the last type leaves
 * the bare separator, never an empty box: the rule stays ("nothing else is
 * permitted") instead of turning into "no restriction".
 */
export function toggledTransactionTypes(box: string, type: string): string {
  const types = box.split(',').map((t) => t.trim()).filter(Boolean);
  const next = types.includes(type) ? types.filter((t) => t !== type) : [...types, type];
  return next.join(',') || NO_TRANSACTION_TYPES;
}

/** A JSON object, or `null` for anything else. */
function asObject(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** `built` with the keys of `stored` it does not have. What the form wrote always stands. */
function withUnknownKeys(built: Record<string, unknown>, stored: unknown, known: readonly string[]): Record<string, unknown> {
  const from = asObject(stored);
  if (!from) return built;
  const out = { ...built };
  for (const [key, value] of Object.entries(from)) {
    if (!known.includes(key) && !(key in out)) out[key] = value;
  }
  return out;
}

const FORM_RULE_KEYS = ['limits', 'addresses', 'transaction_types', 'allowed_tokens', 'time_restrictions', 'rate_limit', 'recipients', 'execution_deposits'] as const;
const FORM_CAPABILITIES = [
  'raw_sign', 'confidential', 'payment_check', 'swap', 'cross_chain_withdraw', 'limit_order',
  'sign_message', 'evm_sign', 'solana_sign', 'intents_call',
] as const;

/**
 * What the stored policy holds that the form has no field for, carried into
 * what the form built — so a policy written through the API or the JSON editor
 * keeps those parts when the form saves it.
 *
 * Only around what the form still writes: an unknown rule, an unknown member of
 * a section the form emits (`limits.hourly_tx_count`, a capability's
 * `requires_approval`), a capability the form has no switch for. A
 * section or a capability the form does NOT emit is gone with everything in it:
 * nothing switched off comes back through here.
 */
function carryStored(built: Record<string, unknown>, stored: unknown): Record<string, unknown> {
  const from = asObject(stored);
  if (!from) return built;
  const out = { ...built };

  const storedRules = asObject(from.rules);
  if (storedRules) {
    let rules = withUnknownKeys(asObject(out.rules) ?? {}, storedRules, FORM_RULE_KEYS);
    // `limits` holds one member the form has no field for; it is kept even
    // when the form writes no limit of its own.
    const storedLimits = asObject(storedRules.limits);
    if (storedLimits) {
      const limits = withUnknownKeys(asObject(rules.limits) ?? {}, storedLimits, LIMIT_WINDOWS);
      if (Object.keys(limits).length > 0) rules = { ...rules, limits };
    }
    for (const section of ['time_restrictions', 'rate_limit', 'addresses'] as const) {
      const builtSection = asObject(rules[section]);
      if (!builtSection) continue;
      const merged: Record<string, unknown> = { ...asObject(storedRules[section]), ...builtSection };
      // `unlisted` is the form's own switch: off is its absence.
      if (section === 'addresses' && !('unlisted' in builtSection)) delete merged.unlisted;
      rules = { ...rules, [section]: merged };
    }
    if (Object.keys(rules).length > 0) out.rules = rules;
  }

  const storedCaps = asObject(from.capabilities);
  if (storedCaps) {
    const caps: Record<string, unknown> = { ...asObject(out.capabilities) };
    for (const [name, value] of Object.entries(storedCaps)) {
      if (!(FORM_CAPABILITIES as readonly string[]).includes(name)) {
        if (!(name in caps)) caps[name] = value;
        continue;
      }
      const builtCap = asObject(caps[name]);
      // A capability the form wrote as allowed keeps its other members; one it
      // wrote as refused, or did not write, takes nothing from the stored one.
      if (builtCap && builtCap.allowed === true) caps[name] = { ...asObject(value), ...builtCap };
    }
    if (Object.keys(caps).length > 0) out.capabilities = caps;
  }
  return out;
}

/**
 * Every reason the keystore would refuse the form's exempt addresses, in the
 * words of the form: one named twice, one the address list does not let through.
 */
export function exemptProblems(form: Pick<PolicyForm, 'exempt_addresses' | 'address_mode' | 'addresses'>): string[] {
  const problems: string[] = [];
  const seen: string[] = [];
  const list = addressList(form);
  for (const who of exemptList(form)) {
    if (seen.some((a) => sameAddress(a, who))) problems.push(`${who} is named twice among the addresses outside the limits.`);
    seen.push(who);
    if (form.address_mode === 'whitelist' && !list.some((a) => sameAddress(a, who))) {
      problems.push(`${who} is outside the limits but not on the address list: add it to the list.`);
    }
    if (form.address_mode === 'blacklist' && list.some((a) => sameAddress(a, who))) {
      problems.push(`${who} is outside the limits but on the block list.`);
    }
  }
  return problems;
}

/**
 * The policy a form describes. `stored` is the policy the form was loaded
 * from, when there is one: what it holds beyond the form's fields is carried
 * over (`carryStored`).
 */
export function buildPolicyRules(
  form: PolicyForm,
  apiKeyHash?: string,
  stored?: unknown,
): Record<string, unknown> {
  const rules: Record<string, unknown> = {};

  const nativeLimits: Record<LimitWindow, string> = {
    per_transaction: form.per_transaction_limit,
    hourly: form.hourly_limit,
    daily: form.daily_limit,
    monthly: form.monthly_limit,
  };
  const limits: Record<string, Record<string, string>> = {};
  for (const w of LIMIT_WINDOWS) {
    const byToken: Record<string, string> = {};
    if (nativeLimits[w]) byToken[NATIVE_TOKEN_KEY] = nearToYocto(nativeLimits[w]);
    for (const row of form.token_limits) {
      const token = row.token.trim();
      if (token && token !== NATIVE_TOKEN_KEY && row[w]) byToken[token] = row[w];
    }
    if (Object.keys(byToken).length > 0) limits[w] = byToken;
  }
  if (Object.keys(limits).length > 0) rules.limits = limits;

  const deposits = tokenRowsToWindows(form.execution_deposit_limits);
  if (Object.keys(deposits).length > 0) rules.execution_deposits = deposits;

  // The MODE is the switch; the list is data. These used to be one condition
  // (`mode !== 'none' && addresses.trim()`), which made an empty box mean "off"
  // — so a whitelist with an empty list, the strictest possible address rule,
  // was dropped on save and the wallet came back with no address filter at all.
  // Fail-open on a round trip through a form nobody thought they were editing.
  if (form.address_mode !== 'none') {
    rules.addresses = {
      mode: form.address_mode,
      list: form.addresses.split(',').map((a) => a.trim()).filter(Boolean),
      ...(form.address_mode === 'whitelist' && form.ask_unlisted ? { unlisted: 'ask' } : {}),
    };
  }

  if (form.transaction_types.trim()) {
    // The rule is emitted whenever the box held ANYTHING, a capability's type
    // included — even if what is left is an empty list. An owner who restricted
    // the wallet to limit orders and then switches them off has a wallet that
    // may do nothing, not one that may do everything.
    rules.transaction_types = effectiveTransactionTypes(form);
  }

  if (form.only_limited_tokens) {
    rules.allowed_tokens = limitedTokens(form);
  } else if (form.allowed_tokens && form.allowed_tokens !== '*') {
    rules.allowed_tokens = form.allowed_tokens.split(',').map((t) => t.trim()).filter(Boolean);
  }

  if (form.allowed_hours_start || form.allowed_days) {
    const tr: Record<string, unknown> = { timezone: 'UTC' };
    if (form.allowed_hours_start && form.allowed_hours_end) {
      tr.allowed_hours = [parseInt(form.allowed_hours_start, 10), parseInt(form.allowed_hours_end, 10)];
    }
    if (form.allowed_days) {
      tr.allowed_days = form.allowed_days.split(',').map((d) => parseInt(d.trim(), 10)).filter((d) => !isNaN(d));
    }
    rules.time_restrictions = tr;
  }

  if (form.max_per_hour) {
    rules.rate_limit = { max_per_hour: parseInt(form.max_per_hour, 10) };
  }

  const exempt = exemptList(form);
  if (exempt.length > 0) rules.recipients = exempt.map((address) => ({ address, exempt: true }));

  // Capabilities — each non-Built primitive is default-DENY; emit a capability only when
  // the owner opts in (absence = denied by the keystore). sign_message defaults on but its
  // recipient allowlist is default-DENY, so emit it only when recipients are listed.
  const capabilities: Record<string, unknown> = {};
  if (form.raw_sign_enabled) {
    const rs: Record<string, unknown> = { allowed: true, requires_approval: form.raw_sign_requires_approval };
    const chains = form.raw_sign_chains.split(',').map((c) => c.trim()).filter(Boolean);
    if (chains.length > 0) rs.chains = chains;
    capabilities.raw_sign = rs;
  }
  // Trusted capabilities (confidential/payment_check/swap) are emitted as a bare `allowed`
  // flag; this form does not surface a per-capability requires_approval for them. Multisig for
  // these ops comes from the wallet-level `approval` threshold (since the 2026-06-07 reversal
  // Trusted ops DO participate in multisig: they create a pending approval and execute after the
  // threshold). Per-capability requires_approval would need its own UI field — not added here.
  if (form.confidential_enabled) {
    capabilities.confidential = { allowed: true };
  }
  if (form.payment_check_enabled) {
    capabilities.payment_check = { allowed: true };
  }
  if (form.swap_enabled) {
    capabilities.swap = { allowed: true };
  }
  if (form.cross_chain_withdraw_enabled) {
    capabilities.cross_chain_withdraw = { allowed: true };
  }
  if (form.limit_order_enabled) {
    capabilities.limit_order = { allowed: true };
  }
  const smRecipients = form.sign_message_allowed_recipients.split(',').map((r) => r.trim()).filter(Boolean);
  if (smRecipients.length > 0) {
    capabilities.sign_message = { allowed: true, allowed_recipients: smRecipients };
  }
  // evm_sign is DEFAULT-DENY under a policy, so emit it EXPLICITLY to reflect the
  // form: enabled → {allowed:true}(+raw_tx if opted in); disabled → {allowed:false}.
  {
    const evm: Record<string, unknown> = { allowed: form.evm_sign_enabled };
    if (form.evm_sign_enabled && form.evm_sign_raw_tx) evm.raw_tx = true;
    capabilities.evm_sign = evm;
  }
  // solana_sign: same shape and the same reason — DEFAULT-DENY, so written out
  // either way rather than omitted when off.
  {
    const sol: Record<string, unknown> = { allowed: form.solana_sign_enabled };
    if (form.solana_sign_enabled && form.solana_sign_raw_tx) sol.raw_tx = true;
    capabilities.solana_sign = sol;
  }
  // SECURITY: a call to intents.near hands the agent the wallet's intents
  // account. Emitted only on an explicit opt-in; absent = denied by the keystore.
  if (form.intents_call_enabled) {
    capabilities.intents_call = { allowed: true };
  }

  const policy: Record<string, unknown> = {};
  if (Object.keys(rules).length > 0) policy.rules = rules;
  if (Object.keys(capabilities).length > 0) policy.capabilities = capabilities;
  if (form.webhook_url) policy.webhook_url = form.webhook_url;

  // Merge current API key hash + any additional hashes from form
  const keyHashes: string[] = [];
  if (apiKeyHash) keyHashes.push(apiKeyHash);
  if (form.additional_key_hashes.trim()) {
    form.additional_key_hashes.split('\n').map((h) => h.trim()).filter(Boolean).forEach((h) => {
      if (!keyHashes.includes(h)) keyHashes.push(h);
    });
  }
  if (keyHashes.length > 0) policy.authorized_key_hashes = keyHashes;

  // Written only when the owner lists a chain: without it, a chain refunds to
  // the wallet's own address on it. A half-filled row is kept, so the submit
  // check reports it instead of dropping it.
  const refundRows = form.refund_addresses.filter((r) => r.chain || r.address.trim());
  if (refundRows.length > 0) {
    policy.refund_addresses = Object.fromEntries(refundRows.map((r) => [r.chain, r.address.trim()]));
  }

  return carryStored(policy, stored);
}

/**
 * An approval block the form built, with the members of the stored one the
 * form has no field for.
 */
export function approvalWithStored(built: Record<string, unknown>, stored: unknown): Record<string, unknown> {
  return withUnknownKeys(built, stored, ['threshold', 'approvers', 'excluded_types', 'locked', 'auto_up_to']);
}

// ============================================================================
// `approval.auto_up_to`: what leaves in a window without the approvers
// ============================================================================

/** The windows a threshold is counted over: the clock hour, the UTC day, the calendar month. */
export const AUTO_WINDOWS = ['hourly', 'daily', 'monthly'] as const;
export type AutoWindow = (typeof AUTO_WINDOWS)[number];

/**
 * The threshold as the form edits it: one window, and per policy token key
 * (`native` included) the total in minimal units that may leave in it without
 * the approvers. A token with no amount always waits.
 */
export interface AutoApproval {
  window: AutoWindow;
  amounts: Record<string, string>;
}

export const NO_AUTO_APPROVAL: AutoApproval = { window: 'daily', amounts: {} };

/** `approval.auto_up_to` as the form writes it, or `null` when no token has an amount. */
export function buildAutoUpTo(auto: AutoApproval): Record<string, Record<string, string>> | null {
  const entries = Object.entries(auto.amounts)
    .map(([token, amount]) => [token.trim(), amount.trim()] as const)
    .filter(([token, amount]) => token && amount);
  return entries.length > 0 ? { [auto.window]: Object.fromEntries(entries) } : null;
}

/**
 * A stored `approval.auto_up_to` for the form. The form edits one window; a
 * policy that sets several keeps them as stored (`several`) and the form shows
 * them without editing.
 */
export function parseAutoUpTo(stored: unknown): { auto: AutoApproval; several: Record<string, unknown> | null } {
  const from = asObject(stored);
  if (!from) return { auto: NO_AUTO_APPROVAL, several: null };
  const set = AUTO_WINDOWS.filter((w) => Object.keys(asObject(from[w]) ?? {}).length > 0);
  const unknown = Object.keys(from).some((k) => !(AUTO_WINDOWS as readonly string[]).includes(k));
  if (set.length === 0 && !unknown) return { auto: NO_AUTO_APPROVAL, several: null };
  if (set.length !== 1 || unknown) return { auto: NO_AUTO_APPROVAL, several: from };
  const amounts = Object.fromEntries(Object.entries(asObject(from[set[0]])!).map(([token, amount]) => [token, String(amount)]));
  return { auto: { window: set[0], amounts }, several: null };
}

/** Why the threshold cannot be saved, one message per fault; empty when it can. */
export function autoUpToProblems(auto: AutoApproval): string[] {
  const problems: string[] = [];
  for (const [token, amount] of Object.entries(auto.amounts)) {
    if (!amount.trim()) continue;
    if (token.trim() === '*') problems.push('The amount that runs without approval is set per token: there is no "every other token" row for it.');
    else if (!/^\d+$/.test(amount.trim())) problems.push(`The amount of '${token}' that runs without approval is not a whole number of minimal units.`);
  }
  return problems;
}

const AUTO_WINDOW_WORDS: Record<AutoWindow, string> = { hourly: 'an hour', daily: 'a day', monthly: 'a month' };

// ============================================================================
// The approval block as the page edits it
// ============================================================================

/**
 * Largest approver set a policy may declare.
 *
 * Mirrors `MAX_APPROVAL_VOTES` in the keystore (`keystore-worker/src/api.rs`), which caps how
 * many votes one signing request may carry: verifying a vote costs a NEP-413 signature check, so
 * an uncapped ballot is CPU a caller can spend on our behalf. A policy with more approvers than
 * this is not merely discouraged — its threshold could never be met, because the votes would not
 * fit in the request. The on-chain contract does not enforce this, so it is checked here, where
 * the policy is written, rather than at the first signature that needs approval.
 */
export const MAX_APPROVERS = 16;

/**
 * Every type the engine holds to the approval threshold. A type missing here
 * could not be excluded in the form, and an exclusion set through the API
 * would be dropped on the next save.
 */
export const APPROVAL_TYPES = [
  ['transfer', 'Send NEAR'],
  ['intents_withdraw', 'Withdraw on NEAR'],
  ['intents_transfer', 'Pay inside NEAR Intents'],
  ['cross_chain_withdraw', 'Send to other chains'],
  ['call', 'Contract calls'],
  ['delete', 'Delete the wallet account'],
  ['intents_swap', 'Swaps'],
  ['limit_order', 'Limit orders'],
  ['payment_check', 'Payment links'],
] as const;
export const ALL_APPROVAL_TYPES: readonly string[] = APPROVAL_TYPES.map(([type]) => type);
export const DEFAULT_APPROVAL_TYPES: readonly string[] = ALL_APPROVAL_TYPES.filter((t) => t !== 'intents_swap');

/** Count the approvers a policy would declare: the primary one plus each non-empty extra line. */
export function countApprovers(primaryOwner: string, additional: string): number {
  const extra = additional
    .split('\n')
    .filter((line) => line.split(',')[0]?.trim())
    .length;
  return (primaryOwner ? 1 : 0) + extra;
}

/** The approval block as the page edits it: one value for the whole section. */
export interface ApprovalSettings {
  /** The second factor is on: the policy carries an `approval` block. */
  require: boolean;
  /** `threshold.required`, as typed. */
  required: string;
  /** The approvers other than the owner, one `account[, role][, pubkey]` per line. */
  additional: string;
  /** `approval.locked`: the policy is changed only with the approvers' quorum. */
  locked: boolean;
  /** The key the stored policy pins the owner's own vote to, kept across a save. */
  ownerPubkey?: string;
  /** The types that wait for the approvers, of {@link ALL_APPROVAL_TYPES}. */
  types: ReadonlySet<string>;
  /** Exclusions the stored policy carries for types the form has no checkbox for: kept as stored. */
  otherExcluded: string[];
  /** `approval.auto_up_to`: what leaves in a window without asking. */
  auto: AutoApproval;
  /** A stored threshold over several windows: the form has one, so it is kept as stored and not edited. */
  autoSeveral: Record<string, unknown> | null;
}

export const DEFAULT_APPROVAL_SETTINGS: ApprovalSettings = {
  require: false,
  required: '1',
  additional: '',
  locked: false,
  types: new Set(DEFAULT_APPROVAL_TYPES),
  otherExcluded: [],
  auto: NO_AUTO_APPROVAL,
  autoSeveral: null,
};

/**
 * The approval section of a stored policy. The owner is the primary approver,
 * written by the form itself: its line leaves the other approvers, and its
 * pinned key (if any) is kept. A policy with no approval block is the default
 * section, switched off.
 */
export function approvalSettingsOf(policy: Record<string, unknown>, owner: string): ApprovalSettings {
  const parsed = parsePolicyResponse(policy).approval;
  if (!parsed) return DEFAULT_APPROVAL_SETTINGS;
  const stored = (asObject(policy.approval) ?? {}) as { excluded_types?: unknown; locked?: unknown; auto_up_to?: unknown };
  const excluded = Array.isArray(stored.excluded_types) ? stored.excluded_types.filter((t): t is string => typeof t === 'string') : [];
  const lines = parsed.approvers.split('\n');
  const storedAuto = parseAutoUpTo(stored.auto_up_to);
  return {
    require: true,
    required: parsed.required,
    additional: lines.filter((line) => parseApproverLine(line)?.id !== owner).join('\n'),
    locked: Boolean(stored.locked),
    ownerPubkey: lines.map(parseApproverLine).find((a) => a?.id === owner)?.pubkey,
    types: new Set(ALL_APPROVAL_TYPES.filter((t) => !excluded.includes(t))),
    otherExcluded: excluded.filter((t) => !ALL_APPROVAL_TYPES.includes(t)),
    auto: storedAuto.auto,
    autoSeveral: storedAuto.several,
  };
}

/**
 * The `approval` block the section describes, over the stored one's members
 * the form has no field for. A lock guards against the owner's own key, so
 * under one the owner is no approver.
 */
export function buildApproval(settings: ApprovalSettings, owner: string, storedApproval: unknown): Record<string, unknown> {
  const approvers: Approver[] = settings.locked
    ? []
    : [settings.ownerPubkey ? { id: owner, role: 'admin', pubkey: settings.ownerPubkey } : { id: owner, role: 'admin' }];
  for (const line of settings.additional.split('\n')) {
    const approver = parseApproverLine(line);
    if (approver) approvers.push(approver);
  }
  const excluded_types = [...ALL_APPROVAL_TYPES.filter((t) => !settings.types.has(t)), ...settings.otherExcluded];
  const auto_up_to = settings.autoSeveral ?? buildAutoUpTo(settings.auto);
  return approvalWithStored(
    {
      threshold: { required: parseInt(settings.required, 10) || 1 },
      ...(excluded_types.length > 0 ? { excluded_types } : {}),
      approvers,
      ...(settings.locked ? { locked: true } : {}),
      ...(auto_up_to ? { auto_up_to } : {}),
    },
    storedApproval,
  );
}

/**
 * Why the approval section cannot be stored as it stands, or `null`. Without
 * `amounts` the amounts that run without asking are not looked at: a policy
 * edited by hand carries its own.
 */
export function approvalSettingsProblem(settings: ApprovalSettings, owner: string, amounts = true): string | null {
  if (!settings.require) return null;
  // The keystore refuses a signing request carrying more than MAX_APPROVERS
  // votes, so a larger set could never reach its threshold.
  const count = countApprovers(owner, settings.additional);
  if (count > MAX_APPROVERS) {
    return (
      `Too many approvers: ${count} (limit ${MAX_APPROVERS}, including you). ` +
      `A signing request cannot carry more votes than that, so a larger set could never reach its threshold.`
    );
  }
  if (amounts && !settings.autoSeveral) {
    const problems = autoUpToProblems(settings.auto);
    if (problems.length > 0) return problems.join(' ');
  }
  return null;
}

/**
 * Whether two stored policies have the same approvers, threshold and lock:
 * the part of the approval block the site writes into both of an agent's
 * policies. Two policies without an approval block agree.
 */
export function sameApprovers(a: Record<string, unknown> | null, b: Record<string, unknown> | null): boolean {
  const of = (policy: Record<string, unknown> | null) => {
    const approval = asObject(policy?.approval);
    if (!approval) return null;
    const parsed = parsePolicyResponse({ approval }).approval;
    return {
      required: parsed?.required ?? '1',
      approvers: (parsed?.approvers ?? '').split('\n').filter(Boolean).sort(),
      locked: approval.locked === true,
    };
  };
  return sameJson(of(a), of(b));
}

/**
 * Why a form cannot be stored as it stands, in the form's words, or `null`.
 * `approval` says whether the policy carries an approval block.
 */
export function policyFormProblem(form: PolicyForm, approval: boolean): string | null {
  if (form.ask_unlisted && form.address_mode === 'whitelist' && !approval) {
    return 'Asking about a new address needs the second factor on: there is nobody to ask.';
  }
  const limitProblems = tokenLimitsProblems(form.token_limits);
  if (limitProblems.length > 0) return limitProblems.join(' ');
  const depositProblems = tokenLimitsProblems(form.execution_deposit_limits, true);
  if (depositProblems.length > 0) return depositProblems.join(' ');
  const exemptProblemList = exemptProblems(form);
  if (exemptProblemList.length > 0) return exemptProblemList.join(' ');
  const timeProblems = timeRestrictionProblems(form);
  if (timeProblems.length > 0) return timeProblems.join(' ');
  if (form.address_mode === 'whitelist' && addressList(form).length === 0) {
    return 'The address list is empty: the wallet could pay no one, you included.';
  }
  return null;
}

// ============================================================================
// Parse policy API response back to form fields
// ============================================================================

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface ParsedPolicy {
  form: PolicyForm;
  /** Approval section (page-specific, returned as-is for the caller to handle) */
  approval: {
    required: string;
    approvers: string; // "account_id[, role][, pubkey]" lines
  } | null;
  /**
   * Capabilities the stored policy allows while its own type rule refuses
   * their operations: stored as on, never working. The form shows them off —
   * switching one on is the owner's decision, not a side effect of a save.
   */
  inertCapabilities: string[];
  /** The full policy JSON for the editor */
  fullJson: Record<string, unknown>;
}

/**
 * Parse a policy document (the one on chain, read and verified: `readVerifiedPolicy`) into form fields.
 * `currentApiKeyHash` is excluded from additional_key_hashes (it's auto-included).
 */
/**
 * One approver of the policy's multisig, as the form edits it: one line
 * `account_id[, role][, pubkey]`. `role` is a label the policy carries and
 * nothing reads — every approver's vote counts the same — so a stored one is
 * shown and written back as it is, and a line without one is given `signer`.
 * A value starting `ed25519:` is the key, wherever it stands. `pubkey` pins the approver to that one key —
 * without it the account votes with any of its full-access keys, or through
 * its wallet contract — so a line read from a stored policy keeps it, and a
 * save writes it back. Losing it on a round trip would quietly widen who may
 * vote in the approver's name.
 */
export type Approver = { id: string; role: string; pubkey?: string };

export function approverLine(a: { id?: unknown; role?: unknown; pubkey?: unknown }): string {
  const parts = [String(a.id ?? ''), typeof a.role === 'string' && a.role ? a.role : 'signer'];
  if (typeof a.pubkey === 'string' && a.pubkey.trim()) parts.push(a.pubkey.trim());
  return parts.join(', ');
}

export function parseApproverLine(line: string): Approver | null {
  const [id, ...rest] = line.split(',').map((s) => s.trim());
  if (!id) return null;
  const pubkey = rest.find((part) => part.startsWith('ed25519:'));
  const role = rest.find((part) => part && !part.startsWith('ed25519:')) || 'signer';
  return pubkey ? { id, role, pubkey } : { id, role };
}

export function parsePolicyResponse(
  data: {
    rules?: any;
    approval?: any;
    capabilities?: any;
    authorized_key_hashes?: string[];
    webhook_url?: string;
    refund_addresses?: Record<string, string>;
  },
  currentApiKeyHash?: string,
): ParsedPolicy {
  const rules = data.rules || {};
  const limits = rules.limits || {};
  const addr = rules.addresses || {};
  const tr = rules.time_restrictions || {};
  const caps = data.capabilities || {};

  // Every token key any window names gets a row, `*` included: a key the
  // form did not carry would be dropped on the next save, and the token it
  // capped would come back with no limit.
  const limitTokens: string[] = [];
  for (const w of LIMIT_WINDOWS) {
    for (const token of Object.keys(limits[w] || {})) {
      if (token !== NATIVE_TOKEN_KEY && !limitTokens.includes(token)) limitTokens.push(token);
    }
  }
  const tokenLimits: TokenLimitRow[] = limitTokens.map((token) => ({
    token,
    per_transaction: String(limits.per_transaction?.[token] ?? ''),
    hourly: String(limits.hourly?.[token] ?? ''),
    daily: String(limits.daily?.[token] ?? ''),
    monthly: String(limits.monthly?.[token] ?? ''),
  }));
  const executionDepositLimits = windowsToTokenRows(rules.execution_deposits || {});

  // A capability switch reads as on only when the operation would in fact be
  // permitted: the capability allowed AND, under a type rule, its type listed.
  const storedTypes: string[] | null = Array.isArray(rules.transaction_types) ? rules.transaction_types : null;
  const inertCapabilities: string[] = [];
  const capabilityOn = (name: string, flag: (typeof CAPABILITY_TYPES)[number]['flag']): boolean => {
    if (caps[name]?.allowed !== true) return false;
    if (!storedTypes) return true;
    const aliases = CAPABILITY_TYPES.find((c) => c.flag === flag)!.aliases;
    if (storedTypes.some((t) => aliases.includes(t))) return true;
    inertCapabilities.push(name);
    return false;
  };

  // `allowed_tokens` that names native and every limited token is the form's
  // own switch: each further token it names is a row with no amounts yet (the
  // token may move, uncapped), which is what the list alone says. A list that
  // leaves out native or a limited token was written by hand and stays as
  // written.
  const storedTokens: string[] | null = Array.isArray(rules.allowed_tokens) ? rules.allowed_tokens : null;
  const onlyLimited =
    storedTokens !== null &&
    storedTokens.includes(NATIVE_TOKEN_KEY) &&
    !storedTokens.includes('*') &&
    limitTokens.every((t) => t === '*' || storedTokens.includes(t));
  if (onlyLimited) {
    for (const token of storedTokens!) {
      if (token !== NATIVE_TOKEN_KEY && !limitTokens.includes(token)) {
        tokenLimits.push({ token, per_transaction: '', hourly: '', daily: '', monthly: '' });
      }
    }
  }

  const form: PolicyForm = {
    per_transaction_limit: yoctoToNear(limits.per_transaction?.native || ''),
    daily_limit: yoctoToNear(limits.daily?.native || ''),
    hourly_limit: yoctoToNear(limits.hourly?.native || ''),
    monthly_limit: yoctoToNear(limits.monthly?.native || ''),
    token_limits: tokenLimits,
    execution_deposit_limits: executionDepositLimits,
    // THREE states, and collapsing any two of them changes a wallet on save:
    //
    //   no `addresses` section     → no filtering. The engine's
    //     `if let Some(addresses)` never runs. This is the commonest policy
    //     shape there is — limits only, which is what this form writes by
    //     default.
    //   section, no `mode`         → whitelist. `Addresses::mode` in
    //     shared-tee-helpers documents it and both evaluation paths do
    //     `unwrap_or("whitelist")`.
    //   section with a `mode`      → that mode.
    //
    // Reading the second as `none` showed "No restriction", HID the address
    // input, and dropped an enforced whitelist on save. Reading the FIRST as
    // `whitelist` is the same fault mirrored: a limits-only policy comes back
    // as an empty whitelist and saves as deny-all against every destination,
    // which nobody chose. Both are "opened the page, saved something
    // unrelated, changed what the wallet may do".
    address_mode: rules.addresses ? (addr.mode || 'whitelist') : 'none',
    addresses: (addr.list || []).join(', '),
    ask_unlisted: Boolean(rules.addresses) && (addr.mode || 'whitelist') === 'whitelist' && addr.unlisted === 'ask',
    // A capability's type is its switch's to write, so it is not kept in this
    // string. A stored list that holds nothing else — or nothing at all — is
    // still a RULE ("no other type is permitted"), and an empty box is "no
    // restriction", the opposite: it loads as a bare separator, non-empty, so
    // `buildPolicyRules` still emits the rule.
    transaction_types: storedTypes
      ? (storedTypes.filter((t) => !CAPABILITY_OWNED_TYPES.has(t)).join(',') || NO_TRANSACTION_TYPES)
      : '',
    only_limited_tokens: onlyLimited,
    // A stored EMPTY list permits no token; an absent one permits every token.
    // The empty one loads as a bare separator, so it is saved as empty again.
    allowed_tokens: onlyLimited ? '*' : (storedTokens || []).join(',') || (storedTokens ? ',' : '*'),
    allowed_hours_start: tr.allowed_hours?.[0]?.toString() || '',
    allowed_hours_end: tr.allowed_hours?.[1]?.toString() || '',
    allowed_days: (tr.allowed_days || []).join(','),
    max_per_hour: rules.rate_limit?.max_per_hour?.toString() || '',
    webhook_url: data.webhook_url || '',
    additional_key_hashes: (data.authorized_key_hashes || [])
      .filter((h) => h !== currentApiKeyHash)
      .join('\n'),
    raw_sign_enabled: capabilityOn('raw_sign', 'raw_sign_enabled'),
    raw_sign_chains: (caps.raw_sign?.chains || []).join(', '),
    raw_sign_requires_approval: caps.raw_sign?.requires_approval === true,
    confidential_enabled: capabilityOn('confidential', 'confidential_enabled'),
    payment_check_enabled: capabilityOn('payment_check', 'payment_check_enabled'),
    swap_enabled: capabilityOn('swap', 'swap_enabled'),
    cross_chain_withdraw_enabled: capabilityOn('cross_chain_withdraw', 'cross_chain_withdraw_enabled'),
    limit_order_enabled: capabilityOn('limit_order', 'limit_order_enabled'),
    sign_message_allowed_recipients: (caps.sign_message?.allowed_recipients || []).join(', '),
    // evm_sign is DEFAULT-DENY: the form shows it enabled only when the policy
    // explicitly set allowed:true.
    evm_sign_enabled: caps.evm_sign?.allowed === true,
    evm_sign_raw_tx: caps.evm_sign?.raw_tx === true,
    solana_sign_enabled: caps.solana_sign?.allowed === true,
    solana_sign_raw_tx: caps.solana_sign?.raw_tx === true,
    intents_call_enabled: caps.intents_call?.allowed === true,
    refund_addresses: Object.entries(data.refund_addresses || {}).map(([chain, address]) => ({ chain, address })),
    exempt_addresses: (Array.isArray(rules.recipients) ? rules.recipients : [])
      .filter((r: any) => r?.exempt === true && typeof r?.address === 'string')
      .map((r: any) => r.address)
      .join(', '),
  };

  let approval: ParsedPolicy['approval'] = null;
  if (data.approval) {
    const ap = data.approval;
    const approverLines = (ap.approvers || []).map(approverLine).join('\n');
    // The threshold is stored as a bare number or as `{required}`; an object
    // that names no number means 2 to the engine.
    const threshold = ap.threshold;
    const required =
      typeof threshold === 'number' ? threshold
        : threshold && typeof threshold === 'object' ? (typeof threshold.required === 'number' ? threshold.required : 2)
          : 1;
    approval = {
      required: String(required),
      approvers: approverLines,
    };
  }

  // Reconstruct the full JSON (rules + approval + key hashes + webhook)
  const fullJson: Record<string, unknown> = {};
  if (data.rules) fullJson.rules = data.rules;
  if (data.approval) fullJson.approval = data.approval;
  if (data.capabilities) fullJson.capabilities = data.capabilities;
  if (data.webhook_url) fullJson.webhook_url = data.webhook_url;
  if (data.authorized_key_hashes?.length) fullJson.authorized_key_hashes = data.authorized_key_hashes;
  if (data.refund_addresses && Object.keys(data.refund_addresses).length > 0) {
    fullJson.refund_addresses = data.refund_addresses;
  }

  return { form, approval, inertCapabilities, fullJson };
}

/* eslint-enable @typescript-eslint/no-explicit-any */

// ============================================================================
// The protected start, the address list, and the policy in words
// ============================================================================

/** The addresses of a form's list, as written. */
export function addressList(form: Pick<PolicyForm, 'addresses'>): string[] {
  return form.addresses.split(',').map((a) => a.trim()).filter(Boolean);
}

/** The form's exempt addresses as a list. */
export function exemptList(form: Pick<PolicyForm, 'exempt_addresses'>): string[] {
  return form.exempt_addresses.split(',').map((a) => a.trim()).filter(Boolean);
}

/** Whether two spellings name one address: account ids and hex addresses compare without case. */
export function sameAddress(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** The daily NEAR limit of a protected start, in NEAR, as the form holds it. */
export const PROTECTED_DAILY_NEAR = '1';
/** The daily USDC limit of a protected start, in USDC; the row holds it in minimal units. */
export const PROTECTED_DAILY_USDC = '10';

/** The daily limits of a protected start in words: "1 NEAR and 10 USDC a day". */
export function protectedDailyWords(withUsdc: boolean): string {
  return `${PROTECTED_DAILY_NEAR} NEAR${withUsdc ? ` and ${PROTECTED_DAILY_USDC} USDC` : ''} a day`;
}

/** USDC on NEAR, when the network's catalog has it: the protected start opens a row for it. */
export interface ProtectedUsdc {
  /** The policy key, `nep141:<contract>`. */
  key: string;
  decimals: number;
}

/**
 * The policy a new agent wallet starts from: money leaves only to the listed
 * addresses — the owner's account, the wallet's own, where a withdrawal with
 * no recipient lands, and an agent's wallet contract, where money returns
 * outside the limits — as a transfer or a withdrawal, on NEAR or to
 * another chain. No contract call, so a contract listed by mistake opens
 * nothing; every other capability off; only NEAR and USDC move, 1 NEAR and
 * 10 USDC a day, amounts the owner may change before storing.
 */
export function protectedAgentPolicy(params: {
  ownerAccount: string;
  walletAccount: string;
  /** USDC on NEAR: a limit row of PROTECTED_DAILY_USDC a day. */
  usdc?: ProtectedUsdc | null;
  /** The wallet contract of an agent with on-chain custody: listed, and what
   *  returns to it is outside the limits. */
  walletContract?: string | null;
}): PolicyForm {
  const { ownerAccount, walletAccount, usdc = null, walletContract } = params;
  return protectedStart({ addresses: [ownerAccount, walletContract, walletAccount], usdc, crossChain: true, exempt: walletContract ?? '' });
}

/**
 * The policy a wallet contract starts from: what OutLayer co-signs from the
 * contract goes only to the owner's account and the agent's working account,
 * as a transfer, an intents withdrawal or an intents transfer on NEAR. No
 * other chain, no contract call, no capability; only NEAR and USDC move, 1
 * NEAR and 10 USDC a day, and nothing is outside the limits — the limits are
 * what may leave the contract.
 */
export function protectedContractPolicy(params: {
  ownerAccount: string;
  /** The agent's working account: the wallet's own NEAR account, which OutLayer signs for alone. */
  workingAccount: string;
  /** USDC on NEAR: a limit row of PROTECTED_DAILY_USDC a day. */
  usdc?: ProtectedUsdc | null;
}): PolicyForm {
  const { ownerAccount, workingAccount, usdc = null } = params;
  return protectedStart({ addresses: [ownerAccount, workingAccount], usdc, crossChain: false, exempt: '' });
}

/**
 * A protected start: money leaves only to `addresses`, as a transfer, an
 * intents withdrawal or an intents transfer — to another chain when
 * `crossChain` — in NEAR and, when given, USDC, each with a daily limit;
 * `exempt` is outside the limits.
 */
function protectedStart(params: { addresses: Array<string | null | undefined>; usdc: ProtectedUsdc | null; crossChain: boolean; exempt: string }): PolicyForm {
  const { usdc } = params;
  const usdcDaily = usdc ? unitsFromDecimal(PROTECTED_DAILY_USDC, usdc.decimals) : null;
  return {
    ...DEFAULT_POLICY,
    daily_limit: PROTECTED_DAILY_NEAR,
    address_mode: 'whitelist',
    addresses: params.addresses.filter(Boolean).join(', '),
    transaction_types: 'transfer,intents_withdraw,intents_transfer',
    cross_chain_withdraw_enabled: params.crossChain,
    only_limited_tokens: true,
    token_limits: usdc && usdcDaily ? [{ token: usdc.key, per_transaction: '', hourly: '', daily: usdcDaily, monthly: '' }] : [],
    exempt_addresses: params.exempt,
    execution_deposit_limits: [],
  };
}

/**
 * A form with `addresses` put on its list. `added` are the ones that were not
 * there; on a form that filters nothing, or blocks its list, nothing is added
 * — `mode` says which, for the page to explain.
 */
export function withAddresses(form: PolicyForm, addresses: string[]): { form: PolicyForm; added: string[]; mode: PolicyForm['address_mode'] } {
  if (form.address_mode !== 'whitelist') return { form, added: [], mode: form.address_mode };
  const list = addressList(form);
  const added: string[] = [];
  for (const raw of addresses) {
    const address = raw.trim();
    if (!address || list.some((a) => sameAddress(a, address))) continue;
    list.push(address);
    added.push(address);
  }
  return { form: added.length > 0 ? { ...form, addresses: list.join(', ') } : form, added, mode: 'whitelist' };
}

/** Why an address cannot go on the list, or `null`: one printable token, no separators the list uses. */
export function addressProblem(address: string): string | null {
  const a = address.trim();
  if (!a) return 'An address is empty.';
  if (a.length > 128 || !/^[\x21-\x7e]+$/.test(a) || a.includes(',')) {
    return `'${a.slice(0, 40)}' is not an address: 1-128 printable characters, no spaces or commas.`;
  }
  return null;
}

/** A storage deposit in NEAR, rounded up to four decimals. */
export function depositNear(yocto: bigint | string): string {
  const unit = BigInt('100000000000000000000'); // 1e20 yocto = 0.0001 NEAR
  const tenThousandths = (BigInt(yocto) + unit - BigInt(1)) / unit;
  return (Number(tenThousandths) / 10000).toString();
}

/** A policy's plaintext, laid out to be read; shown as it is when it is not JSON. */
export function prettyPolicy(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

/** How a token is named and scaled in the summary; `null` when the catalog does not know it. */
export type TokenLabel = (tokenKey: string) => { symbol: string; decimals: number } | null;

export interface PolicySummary {
  /** What the wallet's key may do. */
  can: string[];
  /** What it may not, of the things an owner would ask about. */
  cannot: string[];
  /** What deserves a second look: a missing limit, a capability that reaches past the address list. */
  cautions: string[];
}

const WINDOW_WORDS: Record<LimitWindow, string> = {
  per_transaction: 'per transaction',
  hourly: 'per hour',
  daily: 'per day',
  monthly: 'per month',
};

/**
 * The form in words, for the owner who opens nothing else. Built from the
 * form, so it describes the policy only while the JSON is the form's own.
 */
export function summarizePolicy(
  form: PolicyForm,
  options: {
    approval: boolean;
    tokenLabel?: TokenLabel;
    auto?: AutoApproval | null;
    /** The stored policy sets amounts for several periods, kept as stored: the form cannot put them in words. */
    autoKept?: boolean;
    /** The agent's wallet contract: outside the limits, it is no caution — what goes there moves only with two signatures. */
    walletContract?: string | null;
  },
): PolicySummary {
  const can: string[] = [];
  const cannot: string[] = [];
  const cautions: string[] = [];
  const types = effectiveTransactionTypes(form);
  const typeOn = (t: string) => types === null || types.includes(t);
  const list = addressList(form);

  const sends = typeOn('transfer') || typeOn('intents_withdraw') || typeOn('intents_transfer') || form.cross_chain_withdraw_enabled;
  if (!sends) {
    cannot.push('Send money anywhere: no transfer or withdrawal is permitted.');
  } else if (form.address_mode === 'whitelist') {
    if (list.length === 0) cannot.push('Send money anywhere: the address list is empty.');
    else can.push(`Send money only to the ${list.length} listed address${list.length === 1 ? '' : 'es'}${form.cross_chain_withdraw_enabled ? ', on NEAR or another chain' : ', on NEAR'}.`);
  } else if (form.address_mode === 'blacklist') {
    can.push(`Send money to any address except the ${list.length} listed.`);
    cautions.push('Any address not on the block list can be paid.');
  } else {
    can.push('Send money to any address.');
    cautions.push('No address list: a leaked key can pay anyone, within the limits.');
  }
  if (sends && !form.cross_chain_withdraw_enabled) cannot.push('Send to another chain.');

  // Limits, token by token. A token's decimals come from the API's catalog,
  // and the policy stores minimal units: the figure is shown with the units
  // it stands for, so a wrong scale is there to be seen.
  const amount = withUnits;
  const limitWords = (values: Record<LimitWindow, string>) =>
    LIMIT_WINDOWS.filter((w) => values[w]).map((w) => `${values[w]} ${WINDOW_WORDS[w]}`).join(', ');
  const nativeWords = limitWords({
    per_transaction: form.per_transaction_limit,
    hourly: form.hourly_limit,
    daily: form.daily_limit,
    monthly: form.monthly_limit,
  });
  const wildcard = form.token_limits.find((r) => r.token.trim() === '*');
  const wildcardHasLimit = wildcard ? LIMIT_WINDOWS.some((w) => wildcard[w]) : false;
  if (sends) {
    if (nativeWords) can.push(`NEAR: up to ${nativeWords}.`);
    else if (!wildcardHasLimit) cautions.push('NEAR has no limit.');
    for (const row of form.token_limits) {
      const token = row.token.trim();
      if (!token || token === '*') continue;
      const label = options.tokenLabel?.(token) ?? null;
      const name = label ? label.symbol : token;
      const words = limitWords({
        per_transaction: row.per_transaction && label ? amount(row.per_transaction, label.decimals) : row.per_transaction,
        hourly: row.hourly && label ? amount(row.hourly, label.decimals) : row.hourly,
        daily: row.daily && label ? amount(row.daily, label.decimals) : row.daily,
        monthly: row.monthly && label ? amount(row.monthly, label.decimals) : row.monthly,
      });
      if (words) can.push(`${name}: up to ${words}${label ? '' : ' (minimal units)'}.`);
      else if (!wildcardHasLimit) cautions.push(`${name} has no limit.`);
    }
    if (form.only_limited_tokens) {
      cannot.push('Move a token that has no limit row.');
    } else if (form.allowed_tokens.trim() && form.allowed_tokens.trim() !== '*') {
      can.push(`Move only these tokens: ${form.allowed_tokens}.`);
    } else if (!wildcardHasLimit) {
      cautions.push('Any other token moves with no limit.');
    }
  }

  const switchable: Array<[boolean, string, string]> = [
    [form.swap_enabled, 'Swap tokens.', 'Swap tokens.'],
    [form.limit_order_enabled, 'Place limit orders, paid out to a listed address.', 'Place limit orders.'],
    [form.payment_check_enabled, 'Create payment links anyone holding the link can claim.', 'Create payment links.'],
    [form.confidential_enabled, 'Use confidential balances and transfers.', 'Use confidential balances.'],
    [form.evm_sign_enabled, 'Sign on EVM chains.', 'Sign on EVM chains.'],
    [form.solana_sign_enabled, 'Sign on Solana.', 'Sign on Solana.'],
    [typeOn('call'), 'Call contracts on NEAR.', 'Call contracts.'],
    [typeOn('delete'), 'Delete the wallet account.', 'Delete the wallet account.'],
    [form.raw_sign_enabled, 'Sign raw payloads.', 'Sign raw payloads.'],
    [form.intents_call_enabled && typeOn('call'), 'Call the NEAR Intents contract directly.', ''],
  ];
  for (const [on, yes, no] of switchable) {
    if (on) can.push(yes);
    else if (no) cannot.push(no);
  }
  if (typeOn('call') || typeOn('execution_deposit')) {
    const capped = form.execution_deposit_limits.some((r) => LIMIT_WINDOWS.some((w) => r[w]));
    can.push(capped ? 'Top up its own payment keys, within the caps under Money for calls.' : 'Top up its own payment keys, with no cap.');
    if (capped) {
      cautions.push(
        'With Money for calls capped, a contract call that pays the OutLayer contract is refused, a deposit for attached_usd (deposit_balance) included. The cap holds only while the agent cannot move the token another way: with contract calls allowed and the token contract not kept off the address list, it can send the token to an account of its own and deposit from there.',
      );
    }
    if (form.address_mode === 'whitelist') {
      cautions.push('A top-up goes to the OutLayer contract: under the address whitelist it is refused unless that contract is on the list.');
    }
    if (form.address_mode === 'blacklist' && list.some((a) => /^outlayer\.(near|testnet)$/.test(a))) {
      cautions.push('The blacklist names the OutLayer contract: every top-up of a payment key is refused.');
    }
  }

  if (form.payment_check_enabled && form.address_mode === 'whitelist') {
    cautions.push('A payment link pays whoever holds it: the address list does not apply to it.');
  }
  if (form.evm_sign_enabled) cautions.push('An EVM signature can move whatever the wallet holds on its EVM address, to anyone.');
  if (form.solana_sign_enabled && form.solana_sign_raw_tx) cautions.push('A Solana transaction signature can move whatever the wallet holds on its Solana address, to anyone.');
  if (form.raw_sign_enabled) cautions.push('A raw signature is outside the address list and the limits.');
  if (form.intents_call_enabled && typeOn('call')) cautions.push('A direct call to NEAR Intents can hand the wallet’s intents balance to another key for good.');
  if (typeOn('call') && form.address_mode === 'whitelist') {
    cautions.push('A contract on the address list can be called with any arguments: list a token contract and its transfers go anywhere.');
  }
  if (options.approval) {
    const alone = Object.entries(options.auto?.amounts ?? {})
      .filter(([, units]) => units.trim())
      .map(([token, units]) => {
        if (token === NATIVE_TOKEN_KEY) return `${yoctoToNear(units)} NEAR`;
        const label = options.tokenLabel?.(token) ?? null;
        return label ? `${withUnits(units, label.decimals)} ${label.symbol}` : `${units} ${token} (minimal units)`;
      });
    if (alone.length > 0 && options.auto) {
      can.push(`Send NEAR, and withdraw or transfer from the Intents balance, without asking you while the total stays within ${alone.join(', ')} ${AUTO_WINDOW_WORDS[options.auto.window]}; past that, and for every other operation you chose, it waits for your approval.`);
    } else if (options.autoKept) {
      can.push('Send NEAR, and withdraw or transfer from the Intents balance, without asking you up to the amounts the stored policy sets for several periods; past them, and for every other operation you chose, it waits for your approval.');
    } else {
      can.push('Operations you chose wait for your approval before they run.');
    }
    if (form.ask_unlisted && form.address_mode === 'whitelist') {
      can.push('Ask you to approve a transfer or a withdrawal to an address that is not on the list.');
      cannot.push('Call a contract, delete the account or place an order toward an address that is not on the list: refused, not asked.');
      cautions.push('A new address asks instead of being refused: read the address before you approve.');
    }
  }

  for (const who of exemptList(form)) {
    can.push(`Pay ${who} on NEAR without counting it in the limits, the hourly count or the approvals.`);
    if (!options.walletContract || !sameAddress(who, options.walletContract)) {
      cautions.push(`${who} is outside every limit: whatever is sent there is that address's to move.`);
    }
  }

  return { can, cannot, cautions };
}

// ============================================================================
// A policy's ciphertext, held to the keystore's statement
// ============================================================================
//
// The owner signs a policy's ciphertext into `store_wallet_policy` and reads a
// stored policy back, both through the API, and can decrypt neither. An API
// that swapped the ciphertext, or showed another plaintext for it, would have
// the owner store or trust a policy they never saw. So the keystore states,
// in a text signed with its registration key — the key the OutLayer keystore
// DAO approved — which plaintext a ciphertext encrypts, for which wallet; the
// page hashes the bytes it holds, builds the text itself, checks the signature
// and asks the DAO, through its own RPC, whether that key is a keystore's.
//
// The plaintext is hashed as the text the API handed over, and the policy is
// read from that same text: no second form of it exists here.

type ViewMethod = (params: { contractId: string; method: string; args?: Record<string, unknown> }) => Promise<unknown>;

const HEX = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** The first line of {@link policyStatement}. */
export const POLICY_STATEMENT_TAG = 'OUTLAYER_WALLET_POLICY/V1';

/**
 * What the keystore signs about a policy: that the ciphertext whose SHA-256
 * is `blobSha256` encrypts exactly the bytes whose SHA-256 is `policySha256`
 * (both in hex), as the policy of the wallet the contract stores as
 * `walletPubkey` (`ed25519:<hex>`), said by a keystore of the DAO `dao`; and
 * that `policyHash` is the hash a locked policy's approvers vote on for those
 * bytes (`policy_hash` of the `policy_update` operation: SHA-256 of the
 * policy's canonical JSON, computed by the keystore). One field per line,
 * joined by `\n`, with no newline at the end.
 */
export function policyStatement(dao: string, walletPubkey: string, blobSha256: string, policySha256: string, policyHash: string): string {
  return [
    POLICY_STATEMENT_TAG,
    `dao:${dao}`,
    `wallet:${walletPubkey}`,
    `blob:${blobSha256}`,
    `policy:${policySha256}`,
    `vote:${policyHash}`,
  ].join('\n');
}

/** What the API carries with a policy's ciphertext. */
export interface PolicyStatementAnswer {
  /** The plaintext the ciphertext encrypts, byte for byte. */
  policy_json: string;
  /** The keystore's registration key, `ed25519:<base58>`. */
  keystore_public_key: string;
  /** Its Ed25519 signature over {@link policyStatement}, in hex. */
  policy_statement_signature: string;
  /** The statement's `vote` line: the hash a locked policy's approvers vote on for this plaintext. */
  policy_hash: string;
}

/** What {@link verifyPolicyStatement} holds an answer to: the page's own values. */
export interface PolicyStatementExpectation {
  /** The keystore DAO's account. */
  daoId: string;
  /** The wallet's key as the contract stores it: `ed25519:<hex>`. */
  walletPubkey: string;
  /** The ciphertext, base64: the bytes that go into, or came from, the contract. */
  encryptedData: string;
  /** A view call through the page's own RPC. */
  viewMethod: ViewMethod;
  /**
   * The vote hash the statement must name: an approver's, the `policy_hash`
   * of the operation they sign. Without it, the answer's own `policy_hash`
   * is put in the text, and holds only if the keystore signed it.
   */
  policyHash?: string;
}

/** A statement that does not hold, and `why`. */
export class PolicyStatementRefused extends Error {
  readonly why: string;
  constructor(why: string) {
    super(`Do not go on: this policy is not one OutLayer's keystore stated (${why}). Nothing was sent.`);
    this.why = why;
  }
}

/**
 * The plaintext of `expected.encryptedData`, once an approved keystore of
 * `expected.daoId` stated that this ciphertext encrypts it for this wallet,
 * with the vote hash `expected.policyHash` (or the answer's `policy_hash`);
 * throws with the reason otherwise.
 */
export async function verifyPolicyStatement(answer: unknown, expected: PolicyStatementExpectation): Promise<string> {
  const {
    policy_json: plaintext,
    keystore_public_key: keystore,
    policy_statement_signature: signature,
    policy_hash: stated,
  } = (answer ?? {}) as Partial<Record<keyof PolicyStatementAnswer, unknown>>;
  const refused = (why: string) => new PolicyStatementRefused(why);
  if (!/^ed25519:[0-9a-f]{64}$/.test(expected.walletPubkey)) throw refused("the wallet's key is not `ed25519:<hex>`");
  let blob: Uint8Array;
  try {
    blob = Uint8Array.from(atob(expected.encryptedData), (c) => c.charCodeAt(0));
  } catch {
    throw refused('the encrypted policy is not base64');
  }
  // One spelling of the bytes: what is hashed here is what the contract is given.
  let respelled = '';
  for (const byte of blob) respelled += String.fromCharCode(byte);
  if (blob.length === 0 || btoa(respelled) !== expected.encryptedData) throw refused('the encrypted policy is not plain base64');
  if (typeof plaintext !== 'string') throw refused('it came without its plaintext');
  let key: PublicKey;
  try {
    if (typeof keystore !== 'string' || !keystore.startsWith('ed25519:')) throw new Error();
    key = PublicKey.fromString(keystore);
  } catch {
    throw refused("the keystore's key is not an ed25519 key");
  }
  if (key.data.length !== 32) throw refused("the keystore's key is not an ed25519 key");
  if (typeof signature !== 'string' || !/^[0-9a-f]{128}$/.test(signature)) throw refused('the statement carries no signature');
  const signatureBytes = Uint8Array.from(signature.match(/../g)!, (pair) => Number.parseInt(pair, 16));
  const vote = expected.policyHash ?? stated;
  if (typeof vote !== 'string' || !/^[0-9a-f]{64}$/.test(vote)) throw refused('the statement names no vote hash');

  const statement = new TextEncoder().encode(
    policyStatement(expected.daoId, expected.walletPubkey, HEX(sha256(blob)), HEX(sha256(new TextEncoder().encode(plaintext))), vote),
  );
  // Verified in JavaScript, not by the browser's WebCrypto, which many browsers
  // still in use lack Ed25519 in. A verifier that throws is a refusal.
  let holds = false;
  try {
    holds = key.verify(statement, signatureBytes);
  } catch {
    holds = false;
  }
  if (!holds) {
    throw refused(
      `the keystore's signature does not state this plaintext for this ciphertext, this wallet and this vote hash under ${expected.daoId}`,
    );
  }
  let approved: unknown;
  try {
    approved = await expected.viewMethod({ contractId: expected.daoId, method: 'is_keystore_approved', args: { public_key: keystore } });
  } catch (e) {
    throw new Error(`${expected.daoId} could not be read (${e instanceof Error ? e.message : String(e)}). Nothing was sent; try again.`);
  }
  if (approved !== true) throw refused(`${keystore} is not a keystore ${expected.daoId} approved`);
  return plaintext;
}

/**
 * What an approver of a change to a locked policy is shown of the new policy:
 *
 * - `verified`: `policyJson`, the new policy's text, which an approved
 *   keystore stated is the plaintext of the request's ciphertext for the
 *   wallet in the operation, with `policyHash`, the hash in the vote,
 *   `unlocks`, whether the operation stores the policy unlocked (a change
 *   held for approvers replaces a locked policy), `unfreezes`, whether it
 *   also lifts the contract's freeze, and `inForce`, what is known of the
 *   policy the change replaces;
 * - `unchecked`: the text is not shown, for `reason`; `policyHash` is the
 *   hash the vote signs, when the operation names one.
 */
export type PolicyUpdateText =
  | {
      status: 'verified';
      policyJson: string;
      policyHash: string;
      unlocks: boolean;
      unfreezes: boolean;
      /**
       * The operation names a version other than the chain's next one: a vote
       * for it is a vote on another state of the wallet and never counts. Not
       * voted for.
       */
      stale: boolean;
      inForce: PolicyInForce;
    }
  | { status: 'unchecked'; policyHash: string | null; reason: string };

/**
 * Whether an approver may vote for a change to a locked policy: its text and
 * the policy in force both check out, and it is for the chain's next version.
 * A vote is a decision on exactly that state of the wallet; anything this page
 * cannot hold to the chain is not voted for (a reject stays possible).
 */
export function policyUpdateVotable(text: PolicyUpdateText): boolean {
  return text.status === 'verified' && text.inForce.status === 'verified' && !text.stale;
}

/**
 * The policy a change replaces, as an approver's page reads it: `verified`
 * when the request's copy is the ciphertext on chain and an approved keystore
 * stated its text — then whether it freezes the wallet, and whether the
 * contract's own freeze is set (`contractFrozen`) and the version on chain
 * (`version`), read in the same view call; `unchecked` with the reason
 * otherwise.
 */
export type PolicyInForce =
  | { status: 'verified'; frozen: boolean; contractFrozen: boolean; version: number }
  | { status: 'unchecked'; reason: string };

/**
 * The policy in force for the wallet `walletPubkey`, from the request's
 * `in_force`: its ciphertext must be the one the contract `contractId` holds
 * now, read through the page's own RPC, and its text must carry an approved
 * keystore's statement over that ciphertext. Never throws.
 */
async function checkPolicyInForce(
  inForce: unknown,
  expected: { contractId: string; walletPubkey: string; daoId: string; viewMethod: ViewMethod },
): Promise<PolicyInForce> {
  const unchecked = (reason: string): PolicyInForce => ({ status: 'unchecked', reason });
  const carried = asObject(inForce);
  if (!carried || typeof carried.encrypted_data !== 'string') return unchecked('the request does not carry the policy in force');
  let onChain: Record<string, unknown> | null;
  try {
    onChain = asObject(
      await expected.viewMethod({ contractId: expected.contractId, method: 'get_wallet_policy', args: { wallet_pubkey: expected.walletPubkey } }),
    );
  } catch (e) {
    return unchecked(`the chain could not be read (${e instanceof Error ? e.message : String(e)}); reload the page`);
  }
  if (!onChain || typeof onChain.encrypted_data !== 'string') return unchecked('the chain holds no policy for this wallet');
  if (onChain.encrypted_data !== carried.encrypted_data) {
    return unchecked('the policy on chain is no longer the one this change was filed against, so a vote on it will not count');
  }
  let plaintext: string;
  try {
    plaintext = await verifyPolicyStatement(carried, {
      daoId: expected.daoId,
      walletPubkey: expected.walletPubkey,
      encryptedData: onChain.encrypted_data,
      viewMethod: expected.viewMethod,
    });
  } catch (e) {
    return unchecked(e instanceof PolicyStatementRefused ? e.why : e instanceof Error ? e.message : String(e));
  }
  let document: Record<string, unknown> | null;
  try {
    document = asObject(JSON.parse(plaintext));
  } catch {
    return unchecked('its text is not JSON');
  }
  if (!document) return unchecked('its text is not a JSON object');
  if (typeof onChain.version !== 'number') return unchecked('the chain answered the policy without its version');
  return { status: 'verified', frozen: document.frozen === true, contractFrozen: onChain.frozen === true, version: onChain.version };
}

/**
 * Whether an approval is a change to a locked policy: by the type the request
 * names, or by the kind of the operation its hash was tied to. Either is
 * enough to show nothing of the request's own copy of the policy.
 */
export function isPolicyUpdate(requestType: unknown, op: Record<string, unknown> | null): boolean {
  return requestType === 'policy_update' || op?.kind === 'policy_update';
}

/**
 * The new policy of a `policy_update` approval, held to the vote: `op` is the
 * operation the approver signs (the parse of the `op_canonical` this page
 * matched to `request_hash`), and the request is taken for nothing but the
 * bytes to check. The text is shown only when the request carries the
 * keystore's statement, the text has one reading, and the statement built
 * here — from the page's own DAO, the operation's wallet, the SHA-256 of the
 * request's ciphertext and of this text, and the operation's `policy_hash` —
 * verifies under a key the DAO approves, through the page's own RPC. Anything
 * else is `unchecked`, and {@link policyUpdateVotable} keeps Approve off for it.
 */
export async function checkPolicyUpdateText(params: {
  op: Record<string, unknown>;
  requestData: unknown;
  daoId: string;
  /** The policy contract, read for the policy in force. */
  contractId: string;
  viewMethod: ViewMethod;
}): Promise<PolicyUpdateText> {
  const { op, daoId, contractId, viewMethod } = params;
  const policyHash = typeof op.policy_hash === 'string' && /^[0-9a-f]{64}$/.test(op.policy_hash) ? op.policy_hash : null;
  const unchecked = (reason: string): PolicyUpdateText => ({ status: 'unchecked', policyHash, reason });
  if (op.kind !== 'policy_update') return unchecked('the operation you sign is not a policy update');
  if (!policyHash) return unchecked('the operation names no policy hash');
  if (typeof op.wallet_pubkey !== 'string') return unchecked('the operation names no wallet');
  if (typeof op.locked !== 'boolean' || typeof op.unfreeze !== 'boolean' || !Number.isSafeInteger(op.version)) {
    return unchecked('the operation does not say its lock, its unfreeze or its version');
  }
  const request = asObject(params.requestData) ?? {};
  const { policy_json: policyJson, encrypted_data: encryptedData, keystore_public_key, policy_statement_signature } = request;
  if (typeof encryptedData !== 'string' || typeof policyJson !== 'string' || keystore_public_key === undefined || policy_statement_signature === undefined) {
    return unchecked("the request does not carry the keystore's statement over the new policy");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(policyJson);
  } catch {
    return unchecked('the text is not JSON');
  }
  if (JSON.stringify(parsed) !== policyJson) return unchecked('the text can be read more than one way');
  try {
    await verifyPolicyStatement(
      { policy_json: policyJson, keystore_public_key, policy_statement_signature },
      { daoId, walletPubkey: op.wallet_pubkey, encryptedData, viewMethod, policyHash },
    );
  } catch (e) {
    return unchecked(
      e instanceof PolicyStatementRefused ? e.why : `${daoId} could not be read (${e instanceof Error ? e.message : String(e)}); reload the page`,
    );
  }
  const inForce = await checkPolicyInForce(request.in_force, { contractId, walletPubkey: op.wallet_pubkey, daoId, viewMethod });
  const stale = inForce.status === 'verified' && op.version !== inForce.version + 1;
  return { status: 'verified', policyJson, policyHash, unlocks: op.locked === false, unfreezes: op.unfreeze === true, stale, inForce };
}

/** The members of a policy `encrypt-policy` takes from its request. */
const POLICY_MEMBERS = ['rules', 'approval', 'capabilities', 'webhook_url', 'authorized_key_hashes', 'refund_addresses', 'frozen'] as const;

/**
 * The document `encrypt-policy` stores for the policy `policyData` the page
 * sends: `version` 1, `frozen` as sent (absent is `false`), each other member
 * as sent or `null`, and the refund addresses under their chains' canonical
 * names. Throws for a member the API does not store — it would be dropped
 * without a word — and for a `frozen` that is not a boolean.
 */
export function storedPolicyDocument(policyData: Record<string, unknown>): Record<string, unknown> {
  const unknown = Object.keys(policyData).filter((key) => !(POLICY_MEMBERS as readonly string[]).includes(key));
  if (unknown.length > 0) {
    throw new Error(`The policy names ${unknown.map((key) => `\`${key}\``).join(', ')} at its top level, which a policy does not hold: nothing was sent.`);
  }
  if (policyData.frozen !== undefined && typeof policyData.frozen !== 'boolean') {
    throw new Error('The policy\'s `frozen` is not `true` or `false`: nothing was sent.');
  }
  const refund = asObject(policyData.refund_addresses);
  return {
    version: 1,
    frozen: policyData.frozen === true,
    rules: policyData.rules ?? null,
    approval: policyData.approval ?? null,
    capabilities: policyData.capabilities ?? null,
    webhook_url: policyData.webhook_url ?? null,
    authorized_key_hashes: policyData.authorized_key_hashes ?? null,
    refund_addresses: refund
      ? Object.fromEntries(Object.entries(refund).map(([chain, address]) => [canonicalRefundChain(chain) ?? chain, typeof address === 'string' ? address.trim() : address]))
      : null,
  };
}

/** Whether two JSON values are the same: objects by their members in any order, arrays in order. */
function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, i) => sameJson(item, b[i]));
  }
  const [left, right] = [asObject(a), asObject(b)];
  if (!left || !right) return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => Object.hasOwn(right, key) && sameJson(left[key], right[key]));
}

/**
 * Throws unless the plaintext `policyJson` is the policy `policyData` the
 * page built, as `encrypt-policy` stores it ({@link storedPolicyDocument}).
 *
 * The text has to have one reading: it is the page's own serialisation of
 * what it parses to, so a member written twice or a number spelled a way two
 * parsers could read differently is refused, not compared.
 */
export function assertPolicyIsTheOneBuilt(policyJson: string, policyData: Record<string, unknown>): void {
  const refused = (why: string) =>
    new Error(`Do not go on: the policy the keystore encrypted is not the policy on this page (${why}). Nothing was sent.`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(policyJson);
  } catch {
    throw refused('its plaintext is not JSON');
  }
  if (JSON.stringify(parsed) !== policyJson) throw refused('its plaintext can be read more than one way');
  const expected = storedPolicyDocument(policyData);
  const document = asObject(parsed);
  if (!document) throw refused('its plaintext is not an object');
  for (const key of new Set([...Object.keys(expected), ...Object.keys(document)])) {
    const both = Object.hasOwn(document, key) && Object.hasOwn(expected, key);
    if (!both || !sameJson(document[key], expected[key])) throw refused(`\`${key}\` differs`);
  }
}

/**
 * Which of an agent's policies a request is about: the agent's own, which
 * governs its NEAR account (`agent`), or the one of its wallet contract, which
 * governs what OutLayer co-signs from the contract (`wallet_contract`). Each
 * is stored in the policy contract under a key of its own.
 */
export type PolicyOf = 'agent' | 'wallet_contract';

/** What each of an agent's policies is called in a sentence. */
export const POLICY_NAMES: Record<PolicyOf, string> = {
  wallet_contract: "the wallet contract's policy",
  agent: "the working account's policy",
};

/** The name of `policyOf` in a sentence; a wallet's only policy when none is given. */
export function policyName(policyOf?: PolicyOf): string {
  return policyOf ? POLICY_NAMES[policyOf] : "the wallet's policy";
}

/** A name that opens a sentence. */
export function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Throws unless the API's answer names the policy `policyOf` it was asked
 * about; `consequence` says what did not happen.
 */
function assertAnswerIsFor(answer: unknown, policyOf: PolicyOf, route: string, consequence: string): void {
  const named = asObject(answer)?.policy_of;
  if (named !== policyOf) {
    const answered = typeof named === 'string' ? `\`${named}\`` : 'no policy';
    throw new Error(`Do not go on: ${route} answered for ${answered}, not for ${POLICY_NAMES[policyOf]}. ${consequence}`);
  }
}

/**
 * Who reads and prepares a wallet's policy: the wallet's own key (`wk_…`), or
 * the owner's signed-in session (`os_…`) together with the wallet it names.
 */
export type WalletCredential = { bearer: string; walletId?: string };

/** The headers a credential is sent with. */
export function credentialHeaders(credential: WalletCredential): Record<string, string> {
  return credential.walletId
    ? { Authorization: `Bearer ${credential.bearer}`, 'X-Wallet-Id': credential.walletId }
    : { Authorization: `Bearer ${credential.bearer}` };
}

/**
 * The policy a ciphertext holds, read without trusting the API: the API is
 * asked for the plaintext of `encryptedData` with the keystore's statement,
 * and the answer is used only once {@link verifyPolicyStatement} holds it to
 * these bytes. `encryptedData` is the caller's own — read from the contract
 * through its own RPC, under `walletPubkey`, the key of the policy `policyOf`.
 * Members the document holds as `null` are left out.
 */
export async function readVerifiedPolicy(params: {
  coordinatorUrl: string;
  credential: WalletCredential;
  daoId: string;
  walletPubkey: string;
  encryptedData: string;
  viewMethod: ViewMethod;
  /** Which of the agent's policies the ciphertext is; the agent's when not given. */
  policyOf?: PolicyOf;
}): Promise<Record<string, unknown>> {
  const { coordinatorUrl, credential, daoId, walletPubkey, encryptedData, viewMethod, policyOf = 'agent' } = params;
  const resp = await fetch(`${coordinatorUrl}/wallet/v1/open-policy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...credentialHeaders(credential) },
    body: JSON.stringify({ encrypted_data: encryptedData, policy_of: policyOf }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.message || `The policy could not be read (HTTP ${resp.status})`);
  }
  const answer = await resp.json();
  assertAnswerIsFor(answer, policyOf, 'open-policy', 'Nothing is shown.');
  const plaintext = await verifyPolicyStatement(answer, { daoId, walletPubkey, encryptedData, viewMethod });
  const document = asObject(JSON.parse(plaintext));
  if (!document) throw new Error('The policy on chain is not a JSON object.');
  return Object.fromEntries(Object.entries(document).filter(([, value]) => value !== null));
}

/** Why a policy stored under another account is not the connected account's: the contract takes changes only from its owner. */
function storedByAnother(storedBy: unknown, account: string, policyOf?: PolicyOf): string {
  const by = typeof storedBy === 'string' && storedBy ? storedBy : 'an account the contract does not name';
  return `${capitalized(policyName(policyOf))} on chain was stored by ${by}, not by your account ${account}. Only ${by} can change or remove it, so it is not yours and is not shown as yours.`;
}

/**
 * The policy the contract `contractId` holds for the wallet, read and
 * verified ({@link readVerifiedPolicy}); `null` when it holds none. The
 * contract is read through `viewMethod`, the caller's own RPC. Throws when
 * the chain or the API cannot be read, the policy is stored by an account
 * other than `owner` (the connected one), or the plaintext does not verify.
 */
export async function readPolicyOnChain(params: {
  coordinatorUrl: string;
  credential: WalletCredential;
  daoId: string;
  contractId: string;
  walletPubkey: string;
  /** The connected NEAR account: a policy stored by another is not read as its own. */
  owner: string;
  viewMethod: ViewMethod;
  /** Which of the agent's policies `walletPubkey` keys; the agent's when not given. */
  policyOf?: PolicyOf;
}): Promise<Record<string, unknown> | null> {
  const { contractId, walletPubkey, owner, viewMethod } = params;
  if (!owner) throw new Error('Connect your NEAR account: whose policy this wallet has is checked against it.');
  const answer = await viewMethod({ contractId, method: 'get_wallet_policy', args: { wallet_pubkey: walletPubkey } });
  if (answer === null) return null;
  const onChain = asObject(answer);
  if (!onChain) throw new Error('The contract answered the policy in a form this page does not read.');
  if (onChain.owner !== owner) throw new Error(storedByAnother(onChain.owner, owner, params.policyOf));
  if (typeof onChain.encrypted_data !== 'string') throw new Error('The contract answered a policy with no ciphertext.');
  return readVerifiedPolicy({ ...params, encryptedData: onChain.encrypted_data });
}

/**
 * What the chain holds for the wallet the API named, read through the page's
 * own RPC before any form is shown:
 *
 * - `none`: no policy; the connected account may store the first one;
 * - `owned`: a policy the connected account stored, with its ciphertext,
 *   whether it is `locked` (its next write needs its approvers' quorum) and
 *   whether the contract's freeze is set (`frozen`);
 * - `blocked`: nothing is shown and nothing may be stored, for `reason`:
 *   the chain could not be read, or the policy is another account's
 *   (`storedBy`).
 */
export type ChainPolicy =
  | { status: 'none' }
  | { status: 'owned'; encryptedData: string; locked: boolean; frozen: boolean }
  | { status: 'blocked'; reason: string; storedBy: string | null };

export async function readChainPolicy(params: {
  contractId: string;
  /**
   * The key the API named for the policy, as the contract stores it:
   * `ed25519:<hex>` — the wallet's own for the agent's policy, the one the
   * enclave derives for a wallet contract's.
   */
  walletPubkey: string;
  /** The connected NEAR account. */
  owner: string;
  viewMethod: ViewMethod;
  /** Which of the agent's policies `walletPubkey` keys; the wallet's only one when not given. */
  policyOf?: PolicyOf;
}): Promise<ChainPolicy> {
  const { contractId, walletPubkey, owner, viewMethod, policyOf } = params;
  const unread = (why: string): ChainPolicy => ({
    status: 'blocked',
    storedBy: null,
    reason: `Could not read ${policyName(policyOf)} from the chain (${why}). Nothing is shown and nothing can be stored until it is read: reload the page.`,
  });
  if (!owner) return unread('no NEAR account is connected');
  let answer: unknown;
  try {
    answer = await viewMethod({ contractId, method: 'get_wallet_policy', args: { wallet_pubkey: walletPubkey } });
  } catch (e) {
    return unread(e instanceof Error ? e.message : String(e));
  }
  const onChain = asObject(answer);
  if (answer !== null && !onChain) return unread('the contract answered in a form this page does not read');
  if (onChain) {
    if (onChain.owner !== owner) {
      return {
        status: 'blocked',
        storedBy: typeof onChain.owner === 'string' ? onChain.owner : null,
        reason: `${storedByAnother(onChain.owner, owner, policyOf)} This page shows no form for it and stores nothing.`,
      };
    }
    if (typeof onChain.encrypted_data !== 'string') return unread('the contract answered a policy with no ciphertext');
    if (typeof onChain.locked !== 'boolean') return unread('the contract answered a policy without saying whether it is locked');
    if (typeof onChain.frozen !== 'boolean') return unread('the contract answered a policy without saying whether it is frozen');
  }
  return onChain
    ? { status: 'owned', encryptedData: onChain.encrypted_data as string, locked: onChain.locked as boolean, frozen: onChain.frozen as boolean }
    : { status: 'none' };
}

// ============================================================================
// Store a policy: prepare (encrypt → verify → sign → estimate, no wallet) and
// store (one transaction, from a click)
// ============================================================================

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SignAndSendTransaction = (params: any) => Promise<any>;

export interface PreparePolicyParams {
  coordinatorUrl: string;
  credential: WalletCredential;
  walletId: string;
  /** Which of the agent's policies this write stores. */
  policyOf: PolicyOf;
  policyJsonText: string;
  contractId: string;
  /**
   * The NEAR account that will SEND `store_wallet_policy` — the connected
   * wallet, since it is what signs the transaction.
   *
   * It is part of the signed message, so the signature is good for that
   * account and no other: a signature read off the chain cannot be filed by
   * anyone else, and no other signature of the wallet can be filed as a policy.
   */
  callerAccountId: string;
  /**
   * The policy's key as the contract stores it, `ed25519:<hex>`: the page's
   * own, which the write must be for — the wallet's key for the agent's
   * policy, the one the API named for a wallet contract's.
   */
  walletPubkey: string;
  /** The keystore DAO whose approved keystore must have stated the ciphertext. */
  keystoreDaoId: string;
  viewMethod: ViewMethod;
  /** The page's own read of the chain ({@link readChainPolicy}): only a locked policy there makes a change wait for approvers. */
  chain: ChainPolicy;
  /**
   * The write also lifts the contract's freeze. Under a lock the approvers
   * vote on it with the rest of the change, and the lock stays.
   */
  unfreeze: boolean;
}

/** The API answered that a change waits for the approvers of a locked policy the chain does not hold. */
export class PolicyLockDisagreement extends Error {}

/** A signed write, as the contract's `store_wallet_policy` takes it. */
export interface ApprovedPolicyWrite {
  walletPubkey: string;
  encryptedData: string;
  walletSignature: string;
  version: number;
  locked: boolean;
  /** The write also lifts the contract's freeze. Signed. */
  unfreeze: boolean;
  /** Unix seconds; the contract refuses the signature after it. Signed. */
  validUntil: number;
}

/** A write that needs only the owner's transaction: the signed blob and its storage deposit. */
export interface PreparedPolicyWrite {
  /** Which of the agent's policies the write stores. */
  policyOf: PolicyOf;
  write: ApprovedPolicyWrite;
  /** The storage deposit `store_wallet_policy` is sent with, in yoctoNEAR. */
  depositYocto: string;
}

/**
 * Either the write is ready for the owner's transaction, or — when the policy
 * it replaces is locked (`approval.locked`) — it waits for that policy's
 * approvers: the signature appears on the request once the threshold is met
 * (`prepareApprovedPolicy`).
 */
export type PreparePolicyResult =
  | { pending: false; prepared: PreparedPolicyWrite }
  | {
      pending: true;
      /** Which of the agent's policies the change stores. */
      policyOf: PolicyOf;
      approvalId: string;
      requestId: string;
      requiredApprovals: number;
      /** The wallet and the ciphertext that were verified: the released write must carry both. */
      walletPubkey: string;
      encryptedData: string;
      /** Whether the change lifts the contract's freeze, as filed: the released write must say the same. */
      unfreeze: boolean;
      /** The plaintext the keystore stated for `encryptedData`: the policy this change stores. */
      policyJson: string;
    };

/**
 * Everything a policy write needs short of the owner's transaction: the
 * coordinator encrypts the policy to the keystore, the keystore signs it for
 * `callerAccountId`, and the contract prices its storage. Opens no wallet.
 *
 * The ciphertext is used only once the keystore's statement holds it to this
 * wallet and to a plaintext that is the policy the page built
 * ({@link verifyPolicyStatement}, {@link assertPolicyIsTheOneBuilt}): this is
 * where the owner's transaction is decided, before any click.
 *
 * Replacing a LOCKED policy files a request with its approvers, so this is
 * not something to run speculatively against a wallet that has a policy.
 */
export async function preparePolicyWrite(params: PreparePolicyParams): Promise<PreparePolicyResult> {
  const { coordinatorUrl, credential, walletId, policyOf, policyJsonText, contractId, callerAccountId, walletPubkey, keystoreDaoId, viewMethod } = params;

  if (!callerAccountId) {
    throw new Error('Connect your NEAR wallet first — the policy signature names the account that submits it.');
  }

  let policyData: Record<string, unknown>;
  try {
    policyData = JSON.parse(policyJsonText);
  } catch {
    throw new Error('Invalid JSON in policy editor');
  }
  if (!asObject(policyData)) throw new Error('The policy is not a JSON object: nothing was sent.');
  // A member the API does not store is refused before the API is asked to
  // encrypt anything.
  storedPolicyDocument(policyData);

  const refundProblems = refundAddressesProblems(policyData.refund_addresses);
  if (refundProblems.length > 0) {
    throw new Error(refundProblems.join(' '));
  }

  const encryptResp = await fetch(`${coordinatorUrl}/wallet/v1/encrypt-policy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...credentialHeaders(credential) },
    body: JSON.stringify({ wallet_id: walletId, policy_of: policyOf, ...policyData }),
  });
  if (!encryptResp.ok) {
    const errorData = await encryptResp.json().catch(() => ({}));
    throw new Error(errorData.message || `Policy encryption failed (HTTP ${encryptResp.status})`);
  }
  const encrypted = await encryptResp.json();
  assertAnswerIsFor(encrypted, policyOf, 'encrypt-policy', 'Nothing was sent.');
  const encryptedData: unknown = encrypted.encrypted_base64;
  if (typeof encryptedData !== 'string') throw new Error('Policy encryption answered no ciphertext. Nothing was sent.');
  const plaintext = await verifyPolicyStatement(encrypted, { daoId: keystoreDaoId, walletPubkey, encryptedData, viewMethod });
  assertPolicyIsTheOneBuilt(plaintext, policyData);
  // Inside the statement that verified: the hash approvers vote on for this plaintext.
  const policyHash = String(encrypted.policy_hash);

  const signResp = await fetch(`${coordinatorUrl}/wallet/v1/sign-policy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...credentialHeaders(credential) },
    body: JSON.stringify({ encrypted_data: encryptedData, caller: callerAccountId, unfreeze: params.unfreeze, policy_of: policyOf }),
  });
  if (!signResp.ok) {
    const signErr = await signResp.json().catch(() => ({}));
    throw new Error(signErr.message || `Policy signing failed (HTTP ${signResp.status})`);
  }
  const signed = await signResp.json();
  assertAnswerIsFor(signed, policyOf, 'sign-policy', 'Nothing was stored.');
  // What sign-policy hashed is the plaintext the keystore stated.
  const assertStatedHash = (hashed: unknown) => {
    if (hashed !== policyHash) {
      throw new Error('Do not go on: the API hashed another policy than the one the keystore stated for this ciphertext. Nothing was stored.');
    }
  };

  // A locked policy: the approvers of the policy being replaced decide, and
  // nothing goes on chain until they have. The lock is the chain's: an answer
  // that waits for approvers of a policy the chain holds unlocked, or does not
  // hold, is refused.
  if (signed.status === 'pending_approval') {
    if (params.chain.status !== 'owned' || !params.chain.locked) {
      const held = { owned: 'a policy that is not locked', none: 'no policy', blocked: 'a policy this page could not read' }[params.chain.status];
      throw new PolicyLockDisagreement(
        `The API says this change waits for the approvers of a locked policy, but the chain holds ${held} for this wallet. ` +
          'The API and the chain disagree: nothing was stored. Reload the page.',
      );
    }
    assertStatedHash(signed.request_data?.policy_hash);
    if (signed.request_data?.unfreeze !== params.unfreeze) {
      throw new Error('Do not go on: the change filed with the approvers does not lift the freeze as this page asked. Nothing was stored.');
    }
    return {
      pending: true,
      policyOf,
      approvalId: String(signed.approval_id),
      requestId: String(signed.request_id),
      requiredApprovals: Number(signed.required_approvals ?? 0),
      walletPubkey,
      encryptedData,
      unfreeze: params.unfreeze,
      policyJson: plaintext,
    };
  }

  assertStatedHash(signed.policy_hash);
  if (`ed25519:${signed.public_key_hex}` !== walletPubkey) {
    throw new Error('Do not go on: the signature is for another wallet than the one on this page. Nothing was sent.');
  }
  if (signed.unfreeze !== params.unfreeze) {
    throw new Error('Do not go on: the signature does not lift the freeze as this page asked. Nothing was sent.');
  }
  const write: ApprovedPolicyWrite = {
    walletPubkey,
    encryptedData,
    walletSignature: signed.signature_hex,
    // All four are inside the signature: the keystore's answer, never a value of our own.
    version: Number(signed.version),
    locked: Boolean(signed.locked),
    unfreeze: signed.unfreeze === true,
    validUntil: Number(signed.valid_until),
  };
  return { pending: false, prepared: { policyOf, write, depositYocto: await policyStorageDeposit(contractId, viewMethod, write) } };
}

/** Whether a prepared write's signature is still good to send. */
export function preparedWriteIsFresh(prepared: PreparedPolicyWrite): boolean {
  return prepared.write.validUntil * 1000 > Date.now();
}

/** The `store_wallet_policy` action of a prepared write, with its storage deposit. */
function storeWalletPolicyAction(prepared: PreparedPolicyWrite) {
  const { write, depositYocto } = prepared;
  return actionCreators.functionCall(
    'store_wallet_policy',
    {
      wallet_pubkey: write.walletPubkey,
      encrypted_data: write.encryptedData,
      wallet_signature: write.walletSignature,
      version: write.version,
      locked: write.locked,
      unfreeze: write.unfreeze,
      valid_until: write.validUntil,
    },
    BigInt('100000000000000'),
    BigInt(depositYocto),
  );
}

/** The failure a wallet's outcome carries, in words, or `null` when it carries none. */
function transactionFailure(outcome: unknown): string | null {
  const failure = (outcome as { status?: { Failure?: unknown } } | null | undefined)?.status?.Failure;
  if (failure == null) return null;
  return typeof failure === 'string' ? failure : JSON.stringify(failure);
}

/** The coordinator re-reads the wallet's policies from the chain; nothing of a policy is sent. */
async function invalidatePolicyCache(coordinatorUrl: string, walletId: string): Promise<void> {
  await fetch(`${coordinatorUrl}/wallet/v1/invalidate-cache`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wallet_id: walletId }),
  }).catch(() => {});
}

/** How the reads after a store are made: `untilShown` of `payment-key-landing`. */
export type UntilShown = <S>(params: { read: () => Promise<S>; shows: (state: S) => boolean; current: () => boolean }) => Promise<Landing<S>>;

/**
 * Store several prepared writes of one wallet — its agent's policy and its
 * wallet contract's — in ONE transaction: one `store_wallet_policy` action per
 * write, each with its own storage deposit. Actions of one transaction to one
 * receiver run in one receipt, so every write is stored or none is. Call this
 * from a click and nowhere else: the wallet opens on its first await.
 *
 * Then the coordinator is told to re-read the chain, and the chain is read
 * (`readChainPolicy`, under `owner`) until it holds every write: the answer is
 * `wait`'s, with the states in the order of `writes`. A transaction that comes
 * back with a failure throws: nothing was stored.
 */
export async function storePreparedPolicies(params: {
  coordinatorUrl: string;
  walletId: string;
  contractId: string;
  writes: PreparedPolicyWrite[];
  signAndSendTransaction: SignAndSendTransaction;
  /** The account that sends the transaction: the stored policies are its. */
  owner: string;
  viewMethod: ViewMethod;
  /** Whether `owner` is still the connected account: once it is not, the reads stop. */
  current: () => boolean;
  wait: UntilShown;
  /** Told once the wallet answered with no failure, before the chain is read. */
  sent?: () => void;
}): Promise<Landing<ChainPolicy[]>> {
  const { coordinatorUrl, walletId, contractId, writes, signAndSendTransaction, owner, viewMethod, current, wait } = params;
  if (writes.length === 0) throw new Error('There is no policy to store. Nothing was sent.');
  const keys = writes.map((prepared) => prepared.write.walletPubkey);
  if (new Set(keys).size !== keys.length) throw new Error('Two writes for one policy cannot go in one transaction. Nothing was sent.');
  const outcome = await signAndSendTransaction({ receiverId: contractId, actions: writes.map(storeWalletPolicyAction) });
  const failure = transactionFailure(outcome);
  if (failure !== null) {
    throw new Error(`The transaction failed, and no policy was stored: ${failure}`);
  }
  params.sent?.();
  await invalidatePolicyCache(coordinatorUrl, walletId);
  return wait({
    read: () =>
      Promise.all(
        writes.map((prepared) =>
          readChainPolicy({ contractId, walletPubkey: prepared.write.walletPubkey, owner, viewMethod, policyOf: prepared.policyOf }),
        ),
      ),
    shows: (states) => states.every((state, i) => holdsWrite(state, writes[i].write)),
    current,
  });
}

/**
 * Whether the policy text `policyJsonText` would store something other than
 * `stored`, the policy on chain as read and verified (`readVerifiedPolicy`,
 * members held as `null` left out); `null` when the chain holds none. A text
 * that is not a policy counts as a change: preparing it says why.
 */
export function policyChanged(stored: Record<string, unknown> | null, policyJsonText: string): boolean {
  if (!stored) return true;
  let document: Record<string, unknown>;
  try {
    const parsed = asObject(JSON.parse(policyJsonText));
    if (!parsed) return true;
    document = storedPolicyDocument(parsed);
  } catch {
    return true;
  }
  return !sameJson(Object.fromEntries(Object.entries(document).filter(([, value]) => value !== null)), stored);
}

/**
 * Whether the chain holds `write` as the wallet's policy: a policy of the
 * connected account (`readChainPolicy`) whose ciphertext is the one the
 * transaction sent. Nothing else counts as stored.
 */
export function holdsWrite(chain: ChainPolicy, write: ApprovedPolicyWrite): boolean {
  return chain.status === 'owned' && chain.encryptedData === write.encryptedData;
}

/**
 * Why the chain does not hold a write that was sent, from the reads after it
 * (`untilShown` with `holdsWrite`) when none showed it.
 */
export function notStoredReason(landed: Extract<Landing<ChainPolicy>, { kind: 'not_shown' | 'unread' }>): string {
  if (landed.kind === 'unread') {
    return `the chain could not be read (${landed.error instanceof Error ? landed.error.message : String(landed.error)})`;
  }
  const chain = landed.state;
  if (chain.status === 'blocked') return chain.reason;
  if (chain.status === 'none') return 'the chain holds no policy for this wallet';
  return 'the chain holds another policy for this wallet than the one this transaction sent';
}

/**
 * Why the chain does not hold every write of one transaction
 * (`storePreparedPolicies`), naming the policy whose write it does not show
 * (`POLICY_NAMES`).
 */
export function notAllStoredReason(landed: Extract<Landing<ChainPolicy[]>, { kind: 'not_shown' | 'unread' }>, writes: PreparedPolicyWrite[]): string {
  if (landed.kind === 'unread') return notStoredReason(landed);
  const missing = writes.findIndex((prepared, i) => !holdsWrite(landed.state[i] ?? { status: 'none' }, prepared.write));
  if (missing < 0) return 'the chain shows every policy this transaction sent';
  return `${POLICY_NAMES[writes[missing].policyOf]}: ${notStoredReason({ kind: 'not_shown', state: landed.state[missing] ?? { status: 'none' } })}`;
}

/**
 * The write a locked policy's approvers released, read off its request and
 * priced — ready for `storePreparedPolicies`. Opens no wallet.
 *
 * It is taken only for the wallet and the ciphertext `preparePolicyWrite`
 * verified when the change was filed (`walletPubkey`, `encryptedData` of its
 * pending result): a request that came back with another is refused.
 */
export async function prepareApprovedPolicy(params: {
  coordinatorUrl: string;
  credential: WalletCredential;
  requestId: string;
  contractId: string;
  /** Which of the agent's policies the change was filed for. */
  policyOf: PolicyOf;
  walletPubkey: string;
  encryptedData: string;
  /** Whether the change was filed to lift the contract's freeze. */
  unfreeze: boolean;
  viewMethod: ViewMethod;
}): Promise<
  | { status: 'pending_approval' }
  | { status: 'failed'; error: string }
  | { status: 'ready'; prepared: PreparedPolicyWrite }
> {
  const { coordinatorUrl, credential, requestId, contractId, policyOf, viewMethod } = params;
  const resp = await fetch(`${coordinatorUrl}/wallet/v1/requests/${encodeURIComponent(requestId)}`, {
    headers: credentialHeaders(credential),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.message || `Could not read the request (HTTP ${resp.status})`);
  }
  const request = await resp.json();
  if (request.status === 'pending_approval') return { status: 'pending_approval' };
  if (request.status !== 'success') {
    return { status: 'failed', error: request.result?.error || `The request is ${request.status}` };
  }
  const result = request.result ?? {};
  if (
    result.wallet_pubkey !== params.walletPubkey ||
    result.encrypted_data !== params.encryptedData ||
    result.unfreeze !== params.unfreeze
  ) {
    return {
      status: 'failed',
      error: 'the released change is not the policy that was verified on this page when it was filed, so it was not taken',
    };
  }
  const write: ApprovedPolicyWrite = {
    walletPubkey: params.walletPubkey,
    encryptedData: params.encryptedData,
    walletSignature: String(result.wallet_signature),
    version: Number(result.version),
    locked: Boolean(result.locked),
    unfreeze: result.unfreeze === true,
    validUntil: Number(result.valid_until),
  };
  if (write.validUntil * 1000 < Date.now()) {
    return { status: 'failed', error: 'the approved signature expired before it was stored; submit the policy again' };
  }
  return { status: 'ready', prepared: { policyOf, write, depositYocto: await policyStorageDeposit(contractId, viewMethod, write) } };
}

/**
 * The contract's price for storing a write, in yoctoNEAR. A price this page
 * cannot read stops the store: the deposit is never a guess.
 */
async function policyStorageDeposit(contractId: string, viewMethod: ViewMethod, write: ApprovedPolicyWrite): Promise<string> {
  let cost: unknown;
  try {
    cost = await viewMethod({
      contractId,
      method: 'estimate_wallet_policy_cost',
      args: { wallet_pubkey: write.walletPubkey, encrypted_data: write.encryptedData },
    });
  } catch (e) {
    throw new Error(
      `The contract's storage deposit for this policy could not be read (${e instanceof Error ? e.message : String(e)}). Nothing was sent: try again.`,
    );
  }
  if (typeof cost !== 'string' || !/^\d+$/.test(cost)) {
    throw new Error("The contract answered a storage deposit for this policy that is not an amount in yoctoNEAR. Nothing was sent.");
  }
  return cost;
}
