import { Contract, JsonRpcProvider, Wallet, Interface } from 'ethers';
import fs from 'node:fs';
import { TxRecord } from '../index.js';

const ERC20_ABI = [
  'function transfer(address to, uint256 amount) returns (bool)',
  'function faucet(address to, uint256 amount)',
];

export async function seedSuspicious(provider: JsonRpcProvider, wallets: Wallet[], count: number): Promise<TxRecord[]> {
  const addresses = JSON.parse(fs.readFileSync('data/addresses.json','utf-8'));
  const token = new Contract(addresses.erc20B, new Interface(ERC20_ABI), provider);

  const records: TxRecord[] = [];
  let i = 0;
  while (i < count) {
    const w = wallets[Math.floor(Math.random() * wallets.length)];
    const selfAmt = 10n ** 22n;
    const mint = await token.connect(w).faucet(await w.getAddress(), selfAmt);
    await mint.wait();
    records.push({ hash: mint.hash, from: await w.getAddress(), to: addresses.erc20B, method: 'faucet(address,uint256)', scenario: 'suspicious:self-mint', groundTruth: 'suspicious', notes: 'suspicious self-mint' });
    i++;
    const fanouts = Math.min(5, count - i);
    for (let j = 0; j < fanouts; j++) {
      const to = wallets[Math.floor(Math.random() * wallets.length)];
      const tx = await token.connect(w).transfer(await to.getAddress(), 10n ** 18n);
      await tx.wait();
      records.push({ hash: tx.hash, from: await w.getAddress(), to: addresses.erc20B, method: 'transfer(address,uint256)', scenario: 'suspicious:self-mint-fanout', groundTruth: 'suspicious', notes: 'spray small transfers' });
      i++; if (i >= count) break;
    }
  }
  return records;
}
