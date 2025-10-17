// scripts/seed.ts
import { Interface, JsonRpcProvider, NonceManager, Wallet, Contract, TransactionRequest } from 'ethers';
import fs from 'node:fs';
import { DATA_TXS, DATA_LABELS, TxRecord } from '../src/index.js';

import { seedNormal } from '../src/normal/transfers.js';
import { seedNormalSwaps } from '../src/normal/swaps.js';
import { seedNormalNFT } from '../src/normal/nft-mints.js';
import { seedNormalAllowanceFlows } from '../src/normal/allowances.js';

import { seedSuspicious } from '../src/suspicious/self-funded-loops.js';
import { seedBurstSprays } from '../src/suspicious/bursts.js';
import { seedFailedThenSucceeded } from '../src/suspicious/failed-then-succeeded.js';
import { seedFlashLoanMisuse } from '../src/suspicious/flash-loan-misuse.js';
import { seedSandwich } from '../src/suspicious/sandwich.js';
import { seedMixerFlows } from '../src/suspicious/mixer.js';

const DEFAULT_RICH_KEYS = [
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
  '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d',
  '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a',
  '0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6',
  '0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a',
  '0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba',
  '0x92db14e403b83dfe3df233f83dfa3a0d7096f21ca9b0d6d6b8d88b2b4ec1564e',
  '0x4bbbf85ce3377467afe5d46f804f221813b2bb87f24d81f60f1fcdbf7cbf4356',
  '0xdbda1821b80551c9d65939329250298aa3472ba22feea921c0cf5d620ea67b97',
  '0x2a871d0798f97d79848a013d4936a73bf4cc922c825d33c1cf7073dff6d409c6',
];

const FUNDER_KEY = '0x2a871d0798f97d79848a013d4936a73bf4cc922c825d33c1cf7073dff6d409c6';

const RPC = process.env.RPC_URL ?? 'http://127.0.0.1:3050';
const provider = new JsonRpcProvider(RPC);

// Ensure that every signed transaction is broadcast sequentially. Some remote
// nodes reject concurrent submits from the same account, so we serialize all
// outbound sends through a simple promise queue.
const originalBroadcast = provider.broadcastTransaction.bind(provider);
let broadcastQueue: Promise<void> = Promise.resolve();

provider.broadcastTransaction = async (signedTx: string) => {
  const enqueue = async () => originalBroadcast(signedTx);
  const result = broadcastQueue.then(enqueue, enqueue);
  broadcastQueue = result.then(() => undefined, () => undefined);
  return result;
};

// Patch ethers NonceManager to maintain a local nonce counter so nodes that
// report stale "pending" counts don't cause duplicate nonces. We also roll the
// counter back if a send fails before broadcast.
const nmProto = NonceManager.prototype as any;
const nmState = new WeakMap<NonceManager, { nextNonce?: bigint }>();

if (!nmProto.__serialPatched) {
  const originalReset = nmProto.reset;

  const ensureState = (mgr: NonceManager) => {
    let state = nmState.get(mgr);
    if (!state) {
      state = {};
      nmState.set(mgr, state);
    }
    return state;
  };

  const providerFor = (mgr: NonceManager) =>
    (mgr.provider ?? (mgr as any).signer?.provider) as JsonRpcProvider;

  const setNextNonce = (mgr: NonceManager, next: bigint | number | null | undefined) => {
    if (next == null) {
      nmState.delete(mgr);
      return;
    }
    ensureState(mgr).nextNonce = typeof next === 'bigint' ? next : BigInt(next);
  };

  const computeNextNonce = async (mgr: NonceManager): Promise<bigint> => {
    const state = ensureState(mgr);
    if (state.nextNonce != null) return state.nextNonce;

    const provider = providerFor(mgr);
    if (!provider) throw new Error('NonceManager signer has no provider');
    const addr = await mgr.getAddress();
    const latest = BigInt(await provider.getTransactionCount(addr, 'latest'));
    let pending = latest;
    try {
      pending = BigInt(await provider.getTransactionCount(addr, 'pending'));
    } catch {
      // Some nodes do not support pending; ignore.
    }
    state.nextNonce = pending > latest ? pending : latest;
    return state.nextNonce!;
  };

  const patchedSend = async function(this: NonceManager, tx: TransactionRequest) {
    const state = ensureState(this);
    const nonce = await computeNextNonce(this);
    state.nextNonce = nonce + 1n;

    const txWithNonce: TransactionRequest = { ...tx, nonce };
    try {
      return await (this as any).signer.sendTransaction(txWithNonce);
    } catch (err: any) {
      // Roll back the local counter since the tx was never broadcast.
      state.nextNonce = nonce;

      const code = err?.code ?? err?.error?.code;
      const msg = (err?.message ?? err?.error?.message ?? '').toLowerCase();
      if (
        code === 'NONCE_EXPIRED' ||
        msg.includes('nonce too low') ||
        msg.includes('nonce too high')
      ) {
        nmState.delete(this);
      }
      throw err;
    }
  };

  const patchedReset = function(this: NonceManager) {
    nmState.delete(this);
    if (typeof originalReset === 'function') {
      return originalReset.call(this);
    }
  };

  Object.defineProperty(nmProto, 'sendTransaction', {
    value: patchedSend,
    writable: true,
    configurable: true,
  });
  Object.defineProperty(nmProto, 'reset', {
    value: patchedReset,
    writable: true,
    configurable: true,
  });
  Object.defineProperty(nmProto, '__setLocalNonce', {
    value: function(this: NonceManager, next: bigint | number) {
      setNextNonce(this, next);
    },
    writable: true,
    configurable: true,
  });
  Object.defineProperty(nmProto, '__serialPatched', {
    value: true,
    configurable: false,
  });
}

const argv = process.argv.slice(2);
const args = Object.fromEntries(argv.map(a => (a.includes('=') ? a.split('=') : [a, 'true'])));
const parseBool = (value?: string) => {
  if (value == null) return false;
  const normalized = value.toLowerCase();
  return normalized === 'true' || normalized === '1';
};

const total = parseInt(args['--count'] ?? '300', 10);
const mix = parseFloat(args['--mix'] ?? '0.8');
const writeLabels = parseBool(args['--label'] ?? process.env.SEED_WRITE_LABELS);

const customKeyArg = args['--keys'] ?? process.env.SEED_PRIVATE_KEYS ?? '';
const customKeys = customKeyArg
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);
const useRichKeys = parseBool(args['--use-rich'] ?? process.env.SEED_USE_RICH);
const scenarioKeys = (
  customKeys.length > 0
    ? customKeys
    : useRichKeys
      ? DEFAULT_RICH_KEYS
      : []
)
  .map(k => k.trim())
  .filter(Boolean)
  .filter((key, idx, arr) => arr.findIndex(v => v.toLowerCase() === key.toLowerCase()) === idx)
  .filter(key => key.toLowerCase() !== FUNDER_KEY.toLowerCase());

const sleep = (ms: number) => new Promise(res => setTimeout(res, ms));

/* -------------------------------------------------------------------------- */
/*                          NonceManager resync helper                         */
/* -------------------------------------------------------------------------- */

async function resyncNonceManagerIfSupported(
  signer: Wallet | NonceManager,
  addr?: string
) {
  try {
    const a = addr ?? (await signer.getAddress());
    const latest = await provider.getTransactionCount(a, 'latest');
    let pending = latest;
    try {
      pending = await provider.getTransactionCount(a, 'pending');
    } catch {
      // pending not supported
    }
    const next = pending > latest ? pending : latest;
    const maybeSetNonce = (signer as any).__setLocalNonce ?? (signer as any).setNonce;
    if (typeof maybeSetNonce === 'function') {
      maybeSetNonce.call(signer, next);
    }
  } catch {
    // Best-effort only; safe to ignore
  }
}

/* -------------------------------------------------------------------------- */
/*                               Send utilities                               */
/* -------------------------------------------------------------------------- */

// Per-address in-memory mutex so we never submit two txs from the same account concurrently
const sendLocks = new Map<string, Promise<any>>();

function withLock<T>(addr: string, fn: () => Promise<T>): Promise<T> {
  const prev = sendLocks.get(addr) ?? Promise.resolve();
  const next = prev.then(fn, fn); // continue regardless of previous success/failure
  sendLocks.set(addr, next.catch(() => {}));
  return next;
}

/**
 * Serialize sends per address, let NonceManager handle nonces, and auto-resync after NONCE_EXPIRED.
 * Also sets conservative EIP-1559 fees to avoid flaky node defaults.
 */
async function safeSend(
  sender: Wallet | NonceManager, // must be connected
  req: Omit<TransactionRequest, 'nonce'>
) {
  const addr = await sender.getAddress();

  return withLock(addr, async () => {
    // On first use (or after a crash), align the NonceManager to chain "latest" if supported.
    await resyncNonceManagerIfSupported(sender, addr);

    let lastErr: any = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const tx = await (sender as any).sendTransaction({
          ...req,
          gasLimit: (req as any).gasLimit ?? 200_000n,
          maxPriorityFeePerGas: (req as any).maxPriorityFeePerGas ?? 1_000_000_000n, // 1 gwei
          maxFeePerGas: (req as any).maxFeePerGas ?? 2_000_000_000n,                 // 2 gwei
        });
        return await tx.wait();
      } catch (e: any) {
        lastErr = e;
        const msg = (e?.message || '').toLowerCase();
        const code = e?.code || e?.error?.code;

        // Handle typical nonce races robustly
        if (
          code === 'NONCE_EXPIRED' ||
          msg.includes('nonce too low') ||
          msg.includes('already been used')
        ) {
          // brief backoff + resync to chain "latest" (if supported)
          await sleep(25);
          await resyncNonceManagerIfSupported(sender, addr);
          continue;
        }
        throw e;
      }
    }
    throw lastErr ?? new Error('safeSend: exhausted retries');
  });
}

/* -------------------------------------------------------------------------- */
/*                                    Main                                    */
/* -------------------------------------------------------------------------- */

async function main() {
  const normalCount = Math.floor(total * mix);
  const suspCount = total - normalCount;

  // --- Funder (use NonceManager to queue and track nonces correctly)
  const funderRaw = new Wallet(FUNDER_KEY, provider);
  const funder = new NonceManager(funderRaw);
  // initial best-effort resync (helps if a prior run crashed)
  await resyncNonceManagerIfSupported(funder);

  // --- Scenario wallets: wrap ALL with NonceManager so estimate/send use pending nonce safely
  const scenarioWallets: Wallet[] = scenarioKeys.map(pk => new Wallet(pk, provider));
  while (scenarioWallets.length < 16) {
    scenarioWallets.push(Wallet.createRandom().connect(provider));
  }
  const wallets = scenarioWallets.map(w => new NonceManager(w));

  // 1) Fund wallets with ETH (serialized via safeSend; all from same funder address)
  for (const w of wallets) {
    await safeSend(funder, {
      to: await w.getAddress(),
      value: 5n * 10n ** 18n, // 5 ETH
    });
  }

  // 2) ERC20 airdrop via faucet contracts (calls are sent by funder)
  const addresses = JSON.parse(fs.readFileSync('data/addresses.json', 'utf-8'));
  const ERC20_FAUCET_ABI = [
    'function faucet(address to, uint256 amount) external',
    'function balanceOf(address a) view returns (uint256)',
  ];
  const tokenA = new Contract(addresses.erc20A, new Interface(ERC20_FAUCET_ABI), provider);
  const tokenB = new Contract(addresses.erc20B, new Interface(ERC20_FAUCET_ABI), provider);

  const MINT = 50_000n * 10n ** 18n; // 50k tokens per wallet

  for (const w of wallets) {
    const addr = await w.getAddress();
    const balA: bigint = await tokenA.balanceOf(addr);
    const balB: bigint = await tokenB.balanceOf(addr);

    if (balA < MINT) {
      const data = tokenA.interface.encodeFunctionData('faucet', [addr, MINT]);
      await safeSend(funder, { to: addresses.erc20A, data, gasLimit: 200_000n });
    }
    if (balB < MINT) {
      const data = tokenB.interface.encodeFunctionData('faucet', [addr, MINT]);
      await safeSend(funder, { to: addresses.erc20B, data, gasLimit: 200_000n });
    }
  }

  // tiny breather
  await sleep(25);

  // 3) Seed scenarios (each function should send txs sequentially per wallet;
  //    if any do parallel sends for the same wallet, route their sends through safeSend)
  const n1 = await seedNormal(provider, wallets as any, Math.floor(normalCount * 0.4));
  const n2 = await seedNormalSwaps(provider, wallets as any, Math.floor(normalCount * 0.3));
  const n3 = await seedNormalNFT(provider, wallets as any, Math.floor(normalCount * 0.15));
  const n4 = await seedNormalAllowanceFlows(
    provider, wallets as any,
    normalCount - (n1.length + n2.length + n3.length)
  );

  const s0 = await seedSuspicious(provider, wallets as any, Math.floor(suspCount * 0.15));
  const s1 = await seedBurstSprays(provider, wallets as any, Math.floor(suspCount * 0.35));
  const s2 = await seedFailedThenSucceeded(provider, wallets as any, Math.floor(suspCount * 0.2));
  const s3 = await seedFlashLoanMisuse(provider, wallets as any, Math.floor(suspCount * 0.15));
  const s4 = await seedSandwich(provider, wallets as any, Math.floor(suspCount * 0.1));
  const s5 = await seedMixerFlows(
    provider, wallets as any,
    suspCount - (s0.length + s1.length + s2.length + s3.length + s4.length)
  );

  const records: TxRecord[] = [...n1, ...n2, ...n3, ...n4, ...s0, ...s1, ...s2, ...s3, ...s4, ...s5];
  fs.writeFileSync(DATA_TXS, JSON.stringify(records, null, 2));

  if (writeLabels) {
    const labels: Record<string, string> = {};
    for (const r of records) if (r.groundTruth) labels[r.hash] = r.groundTruth;
    fs.writeFileSync(DATA_LABELS, JSON.stringify(labels, null, 2));
  }

  console.log(`Wrote ${records.length} records to ${DATA_TXS}`);
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
