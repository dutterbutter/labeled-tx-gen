import { Contract, JsonRpcProvider, Wallet } from 'ethers';
import fs from 'node:fs';
import { TxRecord } from '../index.js';

const FLASH_ABI = ['function flash(address to, uint256 amount, bytes data)'];

export async function seedFlashLoanMisuse(provider: JsonRpcProvider, wallets: Wallet[], count: number): Promise<TxRecord[]> {
  const addresses = JSON.parse(fs.readFileSync('data/addresses.json','utf-8'));
  const flash = new Contract(addresses.flash, FLASH_ABI, provider);
  const records: TxRecord[] = [];

  for (let i = 0; i < count; i++) {
    const borrower = wallets[Math.floor(Math.random() * wallets.length)];
    try { await flash.connect(borrower).flash(await borrower.getAddress(), 10n ** 21n, '0x'); } catch {}
    records.push({ hash: '0xFLASHFAIL-' + i.toString(), from: await borrower.getAddress(), to: addresses.flash, method: 'flash(address,uint256,bytes)', scenario: 'suspicious:flash-loan-misuse', groundTruth: 'suspicious', notes: 'EOA borrower -> revert (no callback)' });
  }
  return records;
}
