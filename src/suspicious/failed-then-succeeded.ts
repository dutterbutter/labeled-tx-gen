import { Contract, JsonRpcProvider, Wallet, Interface } from 'ethers';
import fs from 'node:fs';
import { TxRecord } from '../index.js';

const ERC20_ABI = ['function transfer(address to, uint256 amount) returns (bool)', 'function faucet(address to, uint256 amount)'];

export async function seedFailedThenSucceeded(provider: JsonRpcProvider, wallets: Wallet[], count: number): Promise<TxRecord[]> {
  const addresses = JSON.parse(fs.readFileSync('data/addresses.json','utf-8'));
  const token = new Contract(addresses.erc20B, new Interface(ERC20_ABI), provider);
  const records: TxRecord[] = [];

  for (let i = 0; i < count; i++) {
    const from = wallets[Math.floor(Math.random() * wallets.length)];
    const to = wallets[Math.floor(Math.random() * wallets.length)];
    try { await token.connect(from).transfer(await to.getAddress(), 10n ** 24n); } catch {}
    records.push({ hash: '0xFAIL-' + i.toString(), from: await from.getAddress(), to: addresses.erc20B, method: 'transfer(address,uint256)', scenario: 'suspicious:failed-transfer', groundTruth: 'suspicious', notes: 'Deliberate insufficient balance' });
    const mint = await token.connect(from).faucet(await from.getAddress(), 10n ** 23n);
    await mint.wait();
    records.push({ hash: mint.hash, from: await from.getAddress(), to: addresses.erc20B, method: 'faucet(address,uint256)', scenario: 'suspicious:self-mint-after-failure', groundTruth: 'suspicious', notes: 'Top up after failure' });
    const ok = await token.connect(from).transfer(await to.getAddress(), 10n ** 18n);
    await ok.wait();
    records.push({ hash: ok.hash, from: await from.getAddress(), to: addresses.erc20B, method: 'transfer(address,uint256)', scenario: 'suspicious:succeed-after-failure', groundTruth: 'suspicious', notes: 'Pattern: fail then succeed' });
  }
  return records;
}
