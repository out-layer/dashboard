/**
 * A fund link: `/wallet/fund?to=…&amount=…&token=…&network=…`. The page sends
 * from the owner's wallet to `to`; without `amount` the owner types it;
 * `network` names the network `to` lives on, and the page sends nothing while
 * it is on the other one.
 */
export type FundNetwork = 'testnet' | 'mainnet';

/** The link to the fund page for `to` on `network`; `amount` in the token's units ("0.5"), `token` a contract id or `near`. */
export function fundLink(params: { to: string; network: FundNetwork; amount?: string; token?: string }): string {
  const query = new URLSearchParams({ to: params.to });
  if (params.amount) query.set('amount', params.amount);
  if (params.token) query.set('token', params.token);
  query.set('network', params.network);
  return `/wallet/fund?${query.toString()}`;
}

/**
 * An amount typed in a token's units ("0.5") as its minimal units, exactly:
 * `null` unless it is a positive number with at most `decimals` decimal places.
 */
export function fundAmountUnits(text: string, decimals: number): string | null {
  const m = /^(\d*)(?:\.(\d*))?$/.exec(text.trim());
  if (!m || (!m[1] && !m[2])) return null;
  const frac = m[2] ?? '';
  if (frac.length > decimals) return null;
  const units = ((m[1] || '0') + frac.padEnd(decimals, '0')).replace(/^0+(?=\d)/, '');
  return /^0+$/.test(units) ? null : units;
}

/**
 * The network a fund link's `network` parameter names: `null` when the link
 * names none, `'invalid'` when it names something that is not a network.
 */
export function fundLinkNetwork(value: string | null): FundNetwork | null | 'invalid' {
  if (value === null) return null;
  return value === 'testnet' || value === 'mainnet' ? value : 'invalid';
}
