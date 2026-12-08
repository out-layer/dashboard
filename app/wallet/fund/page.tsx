'use client';

import { Suspense, useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { useNearWallet } from '@/contexts/NearWalletContext';
import WalletConnectionModal from '@/components/WalletConnectionModal';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { Banner, FIELD, Section, Working } from '@/components/wallet/OwnerPageParts';
import { actionCreators } from '@near-js/transactions';
import { getTransactionUrl } from '@/lib/explorer';
import { needsStorageRegistration } from '@/lib/near-rpc';
import { fundAmountUnits, fundLinkNetwork } from '@/lib/fund-link';

interface TokenMeta {
  symbol: string;
  decimals: number;
  icon: string | null;
}

/** Format yoctoNEAR to human-readable */
function formatYocto(yocto: string): string {
  const near = parseFloat(yocto) / 1e24;
  return near.toFixed(4);
}

/** Format FT minimal units to human-readable */
function formatFtAmount(minimal: string, decimals: number): string {
  if (!minimal || minimal === '0') return '0';
  const val = BigInt(minimal);
  const divisor = BigInt(10 ** decimals);
  const whole = val / divisor;
  const remainder = val % divisor;
  const fracStr = remainder.toString().padStart(decimals, '0').replace(/0+$/, '');
  return fracStr ? `${whole}.${fracStr}` : whole.toString();
}

/** Truncate a hex account for display */
function truncateAccount(account: string): string {
  if (account.length <= 20) return account;
  return `${account.slice(0, 10)}...${account.slice(-8)}`;
}

export default function FundPage() {
  return (
    <div className="w-full">
      <PageHeader title="Fund Request" description="You are requested to top up a wallet balance" />
      <Suspense fallback={<Working>Loading…</Working>}>
        <FundContent />
      </Suspense>
    </div>
  );
}

/**
 * A link that names its network is served only on that network: an account
 * id can exist on both, and a transfer on the other one pays someone else.
 */
function FundContent() {
  const searchParams = useSearchParams();
  const { network, isConnected, switchNetwork } = useNearWallet();
  const linkNetwork = fundLinkNetwork(searchParams.get('network'));

  if (linkNetwork === 'invalid') {
    return (
      <Banner tone="error">
        <p className="font-semibold">This link names no network</p>
        <p className="mt-1">
          Its <code className="rounded bg-destructive/15 px-1">network</code> is neither <code className="rounded bg-destructive/15 px-1">mainnet</code>{' '}
          nor <code className="rounded bg-destructive/15 px-1">testnet</code>. Nothing is sent from it; ask for a new link.
        </p>
      </Banner>
    );
  }
  if (linkNetwork && linkNetwork !== network) {
    return (
      <Section
        title={`This link is for ${linkNetwork}`}
        about={`The page is on ${network}. Nothing is sent from here on ${network}: the same account name there may belong to someone else.`}
      >
        <p className="text-sm text-muted-foreground">
          Switches the page to {linkNetwork}.{isConnected ? ` Your wallet disconnects; you connect it again on ${linkNetwork}.` : ''}
        </p>
        <Button onClick={() => switchNetwork(linkNetwork)}>Switch to {linkNetwork}</Button>
      </Section>
    );
  }
  return <FundForm />;
}

function FundForm() {
  const searchParams = useSearchParams();
  const { accountId, isConnected, signAndSendTransaction, viewMethod, rpcUrl, network } = useNearWallet();

  const to = searchParams.get('to');
  /** The link's amount; without one the owner types it. */
  const linkAmount = searchParams.get('amount') || null;
  const tokenParam = searchParams.get('token') || 'near';
  const msg = searchParams.get('msg');
  const destParam = searchParams.get('dest'); // "intents" = deposit to intents balance
  // via/method/args — custom contract call, native NEAR only
  const viaContract = searchParams.get('via');
  const viaMethod = searchParams.get('method') || 'deposit';
  const viaArgs = searchParams.get('args');
  const gasParam = searchParams.get('gas'); // TGas, default 30
  const gasTGas = BigInt(gasParam ? parseInt(gasParam, 10) : 30) * BigInt(1e12);
  const isNative = !tokenParam || tokenParam === 'near';
  const depositNearViaContract = isNative && !!viaContract;

  const [showWalletModal, setShowWalletModal] = useState(false);
  const [tokenMeta, setTokenMeta] = useState<TokenMeta | null>(null);
  const [userBalance, setUserBalance] = useState<string | null>(null);
  const [needsStorage, setNeedsStorage] = useState(false);
  const [sending, setSending] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // Intents deposit toggle — for FT tokens, or native NEAR with a deposit helper contract
  const [depositToIntents, setDepositToIntents] = useState(destParam === 'intents');
  const [typedAmount, setTypedAmount] = useState('');

  // Validate params
  if (!to) {
    return (
      <Banner tone="error">
        <p className="font-semibold">Invalid fund link</p>
        <p className="mt-1">
          The link names no recipient: it should include <code className="rounded bg-destructive/15 px-1">to</code>.
        </p>
      </Banner>
    );
  }

  if (linkAmount !== null && fundAmountUnits(linkAmount, 24) === null) {
    return (
      <Banner tone="error">
        <p className="font-semibold">Invalid amount</p>
        <p className="mt-1">The link&apos;s amount must be a positive number.</p>
      </Banner>
    );
  }

  const viaError = viaContract && !isNative
    ? 'The "via" parameter is only supported for native NEAR transfers.'
    : null;

  // Fetch token metadata for FT tokens
  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    if (isNative) {
      setTokenMeta({ symbol: 'NEAR', decimals: 24, icon: null });
      return;
    }
    (async () => {
      try {
        const meta = await viewMethod({ contractId: tokenParam, method: 'ft_metadata', args: {} }) as TokenMeta;
        setTokenMeta(meta);
      } catch {
        setError(`Failed to fetch token metadata for ${tokenParam}`);
      }
    })();
  }, [isNative, tokenParam, viewMethod]);

  // Fetch user balance + storage check when connected
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const fetchBalances = useCallback(async () => {
    if (!isConnected || !accountId) return;
    setError(null);

    try {
      if (isNative) {
        // Fetch native NEAR balance via RPC
        const res = await fetch(rpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0', id: 'balance',
            method: 'query',
            params: { request_type: 'view_account', finality: 'final', account_id: accountId },
          }),
        });
        const data = await res.json();
        if (data.result?.amount) {
          setUserBalance(data.result.amount);
        } else {
          setUserBalance('0');
        }
      } else {
        // FT: check user balance
        const bal = await viewMethod({
          contractId: tokenParam,
          method: 'ft_balance_of',
          args: { account_id: accountId },
        }) as string;
        setUserBalance(bal || '0');

        // Check if receiver needs storage registration on token contract
        // When depositing to intents, the receiver is intents.near (not the agent)
        const storageTarget = depositToIntents ? 'intents.near' : to;
        setNeedsStorage(await needsStorageRegistration(viewMethod, tokenParam, storageTarget));
      }
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : String(e);
      setError(`Failed to check balances: ${errMsg}`);
    }
  }, [isConnected, accountId, isNative, rpcUrl, tokenParam, to, viewMethod, depositToIntents]);

  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    fetchBalances();
  }, [fetchBalances]);

  const symbol = tokenMeta?.symbol || (isNative ? 'NEAR' : tokenParam);
  const decimals = tokenMeta?.decimals ?? (isNative ? 24 : 0);

  // The amount sent: the link's, or the one typed; in minimal units, exactly,
  // once the token's decimals are known.
  const amount = linkAmount ?? typedAmount.trim();
  const units = tokenMeta && amount ? fundAmountUnits(amount, decimals) : null;
  const amountProblem = tokenMeta && amount && units === null
    ? `A positive number of ${symbol} with at most ${decimals} decimal place${decimals === 1 ? '' : 's'}.`
    : null;

  // Check if user has enough balance
  const hasEnough = (() => {
    if (!userBalance || units === null) return false;
    const reserve = isNative ? BigInt('50000000000000000000000') : BigInt(0); // 0.05 NEAR reserve
    return BigInt(userBalance) >= BigInt(units) + reserve;
  })();

  const handleSend = async () => {
    if (!to || units === null) return;
    setSending(true);
    setError(null);

    try {
      let result;

      if (depositNearViaContract) {
        // Native NEAR via custom contract call (e.g. wrap + deposit)
        const parsedArgs = viaArgs ? JSON.parse(viaArgs) : {};
        result = await signAndSendTransaction({
          receiverId: viaContract!,
          actions: [
            actionCreators.functionCall(
              viaMethod,
              parsedArgs,
              gasTGas,
              BigInt(units),
            ),
          ],
        });
      } else if (isNative) {
        // Direct NEAR transfer
        result = await signAndSendTransaction({
          receiverId: to,
          actions: [actionCreators.transfer(BigInt(units))],
        });
      } else {
        const minimalUnits = units;
        const actions = [];

        if (depositToIntents) {
          // Deposit to agent's intents balance via ft_transfer_call to intents.near
          // msg = agent account ID → intents.near credits the agent
          if (needsStorage) {
            actions.push(
              actionCreators.functionCall(
                'storage_deposit',
                { account_id: 'intents.near', registration_only: true },
                BigInt('30000000000000'), // 30 TGas
                BigInt('1250000000000000000000'), // 0.00125 NEAR
              ),
            );
          }

          actions.push(
            actionCreators.functionCall(
              'ft_transfer_call',
              { receiver_id: 'intents.near', amount: minimalUnits, msg: to },
              BigInt('100000000000000'), // 100 TGas
              BigInt('1'), // 1 yoctoNEAR
            ),
          );
        } else {
          // Direct FT transfer to agent account
          if (needsStorage) {
            actions.push(
              actionCreators.functionCall(
                'storage_deposit',
                { account_id: to, registration_only: true },
                BigInt('30000000000000'), // 30 TGas
                BigInt('1250000000000000000000'), // 0.00125 NEAR
              ),
            );
          }

          actions.push(
            actionCreators.functionCall(
              'ft_transfer',
              { receiver_id: to, amount: minimalUnits, memo: null },
              BigInt('30000000000000'), // 30 TGas
              BigInt('1'), // 1 yoctoNEAR
            ),
          );
        }

        result = await signAndSendTransaction({
          receiverId: tokenParam,
          actions,
        });
      }

      // Extract tx hash from result
      const hash = result?.transaction_outcome?.id
        || result?.transaction?.hash
        || (typeof result === 'string' ? result : null);
      if (hash) {
        setTxHash(hash);
      } else {
        setTxHash('submitted');
      }
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : String(e);
      if (!errMsg.includes('User rejected') && !errMsg.includes('cancelled')) {
        setError(errMsg);
      }
    } finally {
      setSending(false);
    }
  };

  const copyAddress = () => {
    navigator.clipboard.writeText(to);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Success state
  if (txHash) {
    return (
      <Section title="Transfer Complete">
        <Banner tone="success">
          Sent {amount} {symbol} {depositNearViaContract
            ? `via ${viaContract}`
            : depositToIntents
              ? 'to Intents balance'
              : 'to recipient'}
        </Banner>
        {txHash !== 'submitted' && (
          <p>
            <a
              href={getTransactionUrl(txHash, network)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-accent-text underline"
            >
              View transaction on explorer
            </a>
          </p>
        )}
      </Section>
    );
  }

  return (
    <>
      <Section>
        {/* Amount */}
        <div className="flex items-center gap-3 rounded-lg bg-card-muted p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-card">
            {tokenMeta?.icon ? (
              <img src={tokenMeta.icon} alt={symbol} className="h-8 w-8 rounded-full" />
            ) : (
              <svg className="h-6 w-6 text-accent-text" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            )}
          </div>
          {linkAmount !== null ? (
            <p>
              <span className="text-xl font-bold tracking-tight tabular-nums">{linkAmount}</span>
              <span className="ml-2 text-xl text-muted-foreground">{symbol}</span>
            </p>
          ) : (
            <div className="min-w-0 flex-1">
              <label htmlFor="fund-amount" className="mb-1 block text-sm font-medium">
                Amount, in {symbol}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="fund-amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={typedAmount}
                  onChange={(e) => setTypedAmount(e.target.value)}
                  placeholder="0.0"
                  aria-invalid={!!amountProblem}
                  className={`${FIELD} w-full tabular-nums ${amountProblem ? 'border-destructive' : ''}`}
                />
                <span className="text-sm text-muted-foreground">{symbol}</span>
              </div>
              {amountProblem ? (
                <p className="mt-1 text-xs text-destructive-text">{amountProblem}</p>
              ) : (
                <p className="mt-1 text-xs text-faint-foreground">The link names no amount: type what to send.</p>
              )}
            </div>
          )}
        </div>

        {/* Agent message */}
        {msg && (
          <div className="rounded-lg border border-border bg-card-muted p-3">
            <p className="text-sm text-foreground">{msg}</p>
          </div>
        )}

        {/* Recipient */}
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-faint-foreground">Recipient</p>
          <div className="flex max-w-xl items-center gap-2 rounded-lg bg-card-muted px-3 py-2">
            <span className="flex-1 truncate font-mono text-sm text-foreground">{truncateAccount(to)}</span>
            <Button variant="ghost" size="sm" className="h-auto shrink-0 px-1" onClick={copyAddress} title="Copy full address">
              {copied ? 'Copied!' : 'Copy'}
            </Button>
          </div>
        </div>

        {viaError && <Banner tone="error">{viaError}</Banner>}

        {/* Intents deposit toggle — FT tokens only */}
        {!isNative && (
          <label className="flex max-w-xl cursor-pointer items-center justify-between rounded-lg bg-card-muted px-3 py-2.5">
            <div>
              <span className="text-sm font-medium text-foreground">Deposit to Intents balance</span>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {depositToIntents
                  ? 'Funds go to Intents balance (swaps, payments)'
                  : 'Funds go directly to recipient\u2019s token account'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={depositToIntents}
              onClick={() => setDepositToIntents(!depositToIntents)}
              className={`relative inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                depositToIntents ? 'bg-accent' : 'bg-card-muted'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full border border-border bg-card transition duration-200 ease-in-out ${
                  depositToIntents ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </label>
        )}

        {/* Transaction details — show exactly what will be signed */}
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-faint-foreground">Transaction details</p>
          <div className="space-y-1.5 rounded-lg bg-card-muted p-3 font-mono text-xs text-muted-foreground">
            <div><span className="text-faint-foreground">Network:</span> {network}</div>
            {depositNearViaContract ? (
              <>
                <div><span className="text-faint-foreground">Contract:</span> {viaContract}</div>
                <div><span className="text-faint-foreground">Method:</span> {viaMethod}</div>
                {viaArgs && <div className="break-all"><span className="text-faint-foreground">Args:</span> {viaArgs}</div>}
                <div><span className="text-faint-foreground">Deposit:</span> {amount || '—'} NEAR</div>
                <div><span className="text-faint-foreground">Gas:</span> {gasParam || '30'} TGas</div>
              </>
            ) : isNative ? (
              <>
                <div><span className="text-faint-foreground">Action:</span> Transfer</div>
                <div><span className="text-faint-foreground">To:</span> {truncateAccount(to)}</div>
                <div><span className="text-faint-foreground">Amount:</span> {amount || '—'} NEAR</div>
              </>
            ) : depositToIntents ? (
              <>
                <div><span className="text-faint-foreground">Contract:</span> {tokenParam}</div>
                <div><span className="text-faint-foreground">Method:</span> ft_transfer_call</div>
                <div><span className="text-faint-foreground">Receiver:</span> intents.near</div>
                <div><span className="text-faint-foreground">Amount:</span> {amount || '—'} {symbol}</div>
                <div><span className="text-faint-foreground">Msg:</span> {truncateAccount(to)}</div>
              </>
            ) : (
              <>
                <div><span className="text-faint-foreground">Contract:</span> {tokenParam}</div>
                <div><span className="text-faint-foreground">Method:</span> ft_transfer</div>
                <div><span className="text-faint-foreground">To:</span> {truncateAccount(to)}</div>
                <div><span className="text-faint-foreground">Amount:</span> {amount || '—'} {symbol}</div>
              </>
            )}
          </div>
        </div>

        {/* Storage deposit notice */}
        {!isNative && needsStorage && (
          <Banner tone="warning">
            The recipient is not registered on this token contract. A one-time storage deposit of 0.00125 NEAR will be included automatically.
          </Banner>
        )}

        {error && <Banner tone="error">{error}</Banner>}

        {/* Connect or Send */}
        {!isConnected ? (
          <Button onClick={() => setShowWalletModal(true)}>Connect Wallet to Send</Button>
        ) : (
          <div>
            {/* Balance info */}
            {userBalance !== null && tokenMeta && (
              <div className="mb-3 text-sm text-muted-foreground">
                Your balance: <span className="font-mono font-medium text-foreground">
                  {isNative
                    ? `${formatYocto(userBalance)} NEAR`
                    : `${formatFtAmount(userBalance, decimals)} ${symbol}`}
                </span>
                {units !== null && !hasEnough && (
                  <span className="ml-2 text-destructive-text">
                    (insufficient{isNative ? ' — keep ~0.05 NEAR for fees' : ''})
                  </span>
                )}
              </div>
            )}

            <p className="mb-3 text-sm text-muted-foreground">
              {units === null
                ? linkAmount === null
                  ? 'Type the amount above. Nothing opens your wallet until you click.'
                  : amountProblem
                    ? `The link's amount cannot be sent. ${amountProblem}`
                    : `Reading ${symbol}…`
                : depositNearViaContract
                ? `Your wallet sends ${amount} NEAR via ${viaContract}.`
                : depositToIntents
                  ? `Your wallet deposits ${amount} ${symbol} to the Intents balance of ${truncateAccount(to)}.`
                  : `Your wallet sends ${amount} ${symbol} to ${truncateAccount(to)}.`}
            </p>

            <Button onClick={handleSend} disabled={sending || units === null || !hasEnough || !tokenMeta || !!viaError}>
              {sending ? (
                <>
                  <LoadingSpinner />
                  Waiting for your wallet…
                </>
              ) : (
                depositToIntents && !depositNearViaContract ? 'Sign and deposit' : 'Sign and send'
              )}
            </Button>

            <p className="mt-2 text-xs text-faint-foreground">
              Connected as {accountId}
            </p>
          </div>
        )}
      </Section>

      <WalletConnectionModal isOpen={showWalletModal} onClose={() => setShowWalletModal(false)} />
    </>
  );
}

/** The spinner inside the send button, in the button's own colour. */
function LoadingSpinner() {
  return <span className="h-4 w-4 animate-spin rounded-full border-b-2 border-current" />;
}
