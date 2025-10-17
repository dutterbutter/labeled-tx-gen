import { Contract, JsonRpcProvider, Wallet, Interface } from 'ethers';
import fs from 'node:fs';
import { TxRecord } from '../index.js';

const ERC20_ABI = ['function transfer(address to, uint256 amount) returns (bool)', 'function faucet(address to, uint256 amount)'];

export async function seedBurstSprays(provider: JsonRpcProvider, wallets: Wallet[], count: number): Promise<TxRecord[]> {
  const addresses = JSON.parse(fs.readFileSync('data/addresses.json','utf-8'));
  const token = new Contract(addresses.erc20B, new Interface(ERC20_ABI), provider);
  const records: TxRecord[] = [];

  let i = 0;
  while (i < count) {
    const w = wallets[Math.floor(Math.random() * wallets.length)];
    const mint = await token.connect(w).faucet(await w.getAddress(), 10n ** 23n);
    await mint.wait();
    records.push({ hash: mint.hash, from: await w.getAddress(), to: addresses.erc20B, method: 'faucet(address,uint256)', scenario: 'suspicious:self-mint-topup', groundTruth: 'suspicious', notes: 'Top up before burst' });
    i++;
    const burst = Math.min(10, count - i);
    for (let j = 0; j < burst; j++) {
      const to = wallets[Math.floor(Math.random() * wallets.length)];
      const tx = await token.connect(w).transfer(await to.getAddress(), 10n ** 16n);
      await tx.wait();
      records.push({ hash: tx.hash, from: await w.getAddress(), to: addresses.erc20B, method: 'transfer(address,uint256)', scenario: 'suspicious:burst-fanout', groundTruth: 'suspicious', notes: 'Rapid small transfers' });
      i++; if (i >= count) break;
    }
  }
  return records;
}
