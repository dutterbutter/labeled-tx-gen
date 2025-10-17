import { Contract, JsonRpcProvider, Wallet } from 'ethers';
import fs from 'node:fs';
import { TxRecord } from '../index.js';

const MIX_ABI = [
  'function deposit(bytes32 note) external payable',
  'function withdraw(address payable to, uint256 amount, bytes32 note) external'
];

function randomNote(): string {
  const hex = [...Array(64)].map(() => Math.floor(Math.random() * 16).toString(16)).join('');
  return '0x' + hex;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

let warnedBlockWaitTimeout = false;

async function waitForBlockProgress(provider: JsonRpcProvider, delta: number, timeoutMs = 15000) {
  const start = await provider.getBlockNumber();
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    await sleep(1000);
    const current = await provider.getBlockNumber();
    if (current >= start + delta) {
      return;
    }
  }

  if (!warnedBlockWaitTimeout) {
    warnedBlockWaitTimeout = true;
    console.warn(`Timed out waiting for ${delta} block(s); continuing without extra confirmations.`);
  }
}

export async function seedMixerFlows(provider: JsonRpcProvider, wallets: Wallet[], count: number): Promise<TxRecord[]> {
  const addresses = JSON.parse(fs.readFileSync('data/addresses.json','utf-8'));
  const mix = new Contract(addresses.mixer, MIX_ABI, provider);
  const records: TxRecord[] = [];

  for (let i = 0; i < count; i++) {
    const w = wallets[Math.floor(Math.random() * wallets.length)];
    const to = wallets[Math.floor(Math.random() * wallets.length)];
    const note = randomNote();
    const dep = await mix.connect(w).deposit(note, { value: 10n ** 16n });
    await dep.wait();
    records.push({ hash: dep.hash, from: await w.getAddress(), to: addresses.mixer, method: 'deposit(bytes32)', scenario: 'suspicious:mixer-deposit', groundTruth: 'suspicious', notes: 'Mixer-like deposit' });
    await waitForBlockProgress(provider, 3);
    const wd = await mix.connect(w).withdraw(await to.getAddress(), 10n ** 16n, note);
    await wd.wait();
    records.push({ hash: wd.hash, from: await w.getAddress(), to: addresses.mixer, method: 'withdraw(address,uint256,bytes32)', scenario: 'suspicious:mixer-withdraw', groundTruth: 'suspicious', notes: 'Mixer-like withdraw' });
  }
  return records;
}
