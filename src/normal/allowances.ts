import { Contract, JsonRpcProvider, Wallet, Interface } from 'ethers';
import fs from 'node:fs';
import { TxRecord } from '../index.js';

const ERC20_ABI = [
  'function approve(address spender, uint256 amount) returns (bool)',
  'function transferFrom(address from, address to, uint256 amount) returns (bool)'
];

export async function seedNormalAllowanceFlows(provider: JsonRpcProvider, wallets: Wallet[], count: number): Promise<TxRecord[]> {
  const addresses = JSON.parse(fs.readFileSync('data/addresses.json','utf-8'));
  const token = new Contract(addresses.erc20A, new Interface(ERC20_ABI), provider);
  const records: TxRecord[] = [];

  for (let i = 0; i < count; i++) {
    const owner = wallets[Math.floor(Math.random() * wallets.length)];
    const spender = wallets[Math.floor(Math.random() * wallets.length)];
    const recipient = wallets[Math.floor(Math.random() * wallets.length)];
    const amount = 10n ** 18n * BigInt(1 + Math.floor(Math.random() * 200));

    const ap = await token.connect(owner).approve(await spender.getAddress(), amount);
    await ap.wait();
    records.push({ hash: ap.hash, from: await owner.getAddress(), to: addresses.erc20A, method: 'approve(address,uint256)', scenario: 'normal:approve', groundTruth: 'normal', notes: 'Allowance set' });

    const xfer = await token.connect(spender).transferFrom(await owner.getAddress(), await recipient.getAddress(), amount);
    await xfer.wait();
    records.push({ hash: xfer.hash, from: await spender.getAddress(), to: addresses.erc20A, method: 'transferFrom(address,address,uint256)', scenario: 'normal:transferFrom', groundTruth: 'normal', notes: 'Allowance spend' });
  }
  return records;
}
