import { Contract, JsonRpcProvider, Wallet, Interface } from 'ethers';
import fs from 'node:fs';
import { TxRecord } from '../index.js';

const ERC20_ABI = [
  'function approve(address spender, uint256 amount) returns (bool)',
  'function transferFrom(address from, address to, uint256 amount) returns (bool)'
];
const AMM_ABI = [
  'function addLiquidity(uint256 amtA, uint256 amtB) external',
  'function getAmountOut(uint256 amountIn, bool aToB) public view returns (uint256)',
  'function swap(uint256 amountIn, bool aToB) external returns (uint256)'
];

export async function seedNormalSwaps(provider: JsonRpcProvider, wallets: Wallet[], count: number): Promise<TxRecord[]> {
  const addresses = JSON.parse(fs.readFileSync('data/addresses.json','utf-8'));
  const tokenA = new Contract(addresses.erc20A, new Interface(ERC20_ABI), provider);
  const tokenB = new Contract(addresses.erc20B, new Interface(ERC20_ABI), provider);
  const amm = new Contract(addresses.amm, new Interface(AMM_ABI), provider);

  const records: TxRecord[] = [];
  for (let i = 0; i < count; i++) {
    const w = wallets[Math.floor(Math.random() * wallets.length)];
    const aToB = Math.random() < 0.5;
    const amountIn = 10n ** 18n * BigInt(1 + Math.floor(Math.random() * 100));

    const token = aToB ? tokenA : tokenB;
    const ap = await token.connect(w).approve(addresses.amm, amountIn);
    await ap.wait();
    records.push({ hash: ap.hash, from: await w.getAddress(), to: addresses.erc20A, method: 'approve(address,uint256)', scenario: 'normal:amm-approve', groundTruth: 'normal', notes: 'approval for AMM swap' });

    const tx = await amm.connect(w).swap(amountIn, aToB);
    await tx.wait();
    records.push({ hash: tx.hash, from: await w.getAddress(), to: addresses.amm, method: 'swap(uint256,bool)', scenario: aToB ? 'normal:amm-swap-a-to-b' : 'normal:amm-swap-b-to-a', groundTruth: 'normal', notes: 'XYK swap' });
  }
  return records;
}
