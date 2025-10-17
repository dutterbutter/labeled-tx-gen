import { Contract, JsonRpcProvider, Wallet, Interface } from 'ethers';
import fs from 'node:fs';
import { TxRecord } from '../index.js';

const ERC20_ABI = [
  'function transfer(address to, uint256 amount) returns (bool)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function transferFrom(address from, address to, uint256 amount) returns (bool)'
];

export async function seedNormal(provider: JsonRpcProvider, wallets: Wallet[], count: number): Promise<TxRecord[]> {
  const addresses = JSON.parse(fs.readFileSync('data/addresses.json','utf-8'));
  const token = new Contract(addresses.erc20A, new Interface(ERC20_ABI), provider);

  const records: TxRecord[] = [];
  let i = 0;
  while (i < count) {
    const [from, to] = pickTwo(wallets);
    const amount = BigInt(10 ** 15) * BigInt(Math.floor(1 + Math.random() * 1000));
    const tx = await token.connect(from).transfer(await to.getAddress(), amount);
    await tx.wait();
    records.push({ hash: tx.hash, from: await from.getAddress(), to: addresses.erc20A, method: 'transfer(address,uint256)', scenario: 'normal:erc20-transfer', groundTruth: 'normal', notes: 'ERC20 transfer' });
    i++;
    if (i < count && Math.random() < 0.2) {
      const tx2 = await token.connect(from).approve(await to.getAddress(), amount);
      await tx2.wait();
      records.push({ hash: tx2.hash, from: await from.getAddress(), to: addresses.erc20A, method: 'approve(address,uint256)', scenario: 'normal:erc20-approve', groundTruth: 'normal', notes: 'ERC20 approve' });
      i++;
    }
  }
  return records;
}

function pickTwo<T>(arr: T[]): [T, T] {
  const a = Math.floor(Math.random() * arr.length);
  let b = Math.floor(Math.random() * arr.length);
  while (b === a) b = Math.floor(Math.random() * arr.length);
  return [arr[a], arr[b]];
}
