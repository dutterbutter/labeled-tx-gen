import { Contract, JsonRpcProvider, Wallet } from 'ethers';
import fs from 'node:fs';
import { TxRecord } from '../index.js';

const ERC20_ABI = ['function approve(address spender, uint256 amount) returns (bool)'];
const AMM_ABI = ['function swap(uint256 amountIn, bool aToB) external returns (uint256)'];

export async function seedSandwich(
  provider: JsonRpcProvider,
  wallets: Wallet[],
  count: number
): Promise<TxRecord[]> {
  const addresses = JSON.parse(fs.readFileSync('data/addresses.json', 'utf-8'));
  const tokenA = new Contract(addresses.erc20A, ERC20_ABI, provider);
  const tokenB = new Contract(addresses.erc20B, ERC20_ABI, provider);
  const amm = new Contract(addresses.amm, AMM_ABI, provider);
  const records: TxRecord[] = [];

  const attacker = wallets[0];
  const victim   = wallets[1];

  for (let i = 0; i < count; i++) {
    // Make sure allowance exists before attempting swaps to avoid nonce retries.
    await (await tokenA.connect(attacker).approve(addresses.amm, 10n ** 20n)).wait();
    await (await tokenA.connect(victim).approve(addresses.amm,   10n ** 21n)).wait();
    await (await tokenB.connect(attacker).approve(addresses.amm, 10n ** 20n)).wait();

    const frontOverrides = {
      maxPriorityFeePerGas: 4n * 10n ** 9n,
      maxFeePerGas:         8n * 10n ** 9n,
    };
    const victimOverrides = {
      maxPriorityFeePerGas: 2n * 10n ** 9n,
      maxFeePerGas:         4n * 10n ** 9n,
    };
    const backOverrides = {
      maxPriorityFeePerGas: 5n * 10n ** 9n,
      maxFeePerGas:         9n * 10n ** 9n,
    };

    const tx1 = await amm.connect(attacker).swap(5n  * 10n ** 18n, true,  frontOverrides); // front
    const tx2 = await amm.connect(victim).  swap(50n * 10n ** 18n, true,  victimOverrides); // victim
    const tx3 = await amm.connect(attacker).swap(5n  * 10n ** 18n, false, backOverrides); // back

    records.push({ hash: tx1.hash, from: await attacker.getAddress(), to: addresses.amm, method: 'swap(uint256,bool)', scenario: 'suspicious:sandwich-front',  groundTruth: 'suspicious', notes: 'Front-run' });
    records.push({ hash: tx2.hash, from: await victim.getAddress(),   to: addresses.amm, method: 'swap(uint256,bool)', scenario: 'suspicious:sandwich-victim', groundTruth: 'suspicious', notes: 'Victim trade' });
    records.push({ hash: tx3.hash, from: await attacker.getAddress(), to: addresses.amm, method: 'swap(uint256,bool)', scenario: 'suspicious:sandwich-back',   groundTruth: 'suspicious', notes: 'Back-run' });

    await Promise.all([tx1.wait(), tx2.wait(), tx3.wait()]);
  }

  return records;
}
