import { Contract, JsonRpcProvider, Wallet } from 'ethers';
import fs from 'node:fs';
import { TxRecord } from '../index.js';

const NFT_ABI = [
  'function mint(address to) external returns (uint256)',
  'function transferFrom(address from, address to, uint256 tokenId) external'
];

export async function seedNormalNFT(provider: JsonRpcProvider, wallets: Wallet[], count: number): Promise<TxRecord[]> {
  const addresses = JSON.parse(fs.readFileSync('data/addresses.json','utf-8'));
  const nft = new Contract(addresses.nft, NFT_ABI, provider);
  const records: TxRecord[] = [];

  for (let i = 0; i < count; i++) {
    const minter = wallets[Math.floor(Math.random() * wallets.length)];
    const to = wallets[Math.floor(Math.random() * wallets.length)];
    const mintTx = await nft.connect(minter).mint(await minter.getAddress());
    await mintTx.wait();
    records.push({ hash: mintTx.hash, from: await minter.getAddress(), to: addresses.nft, method: 'mint(address)', scenario: 'normal:nft-mint', groundTruth: 'normal', notes: 'Mint MockNFT' });
    const tokenId = i + 1;
    try {
      const tx2 = await nft.connect(minter).transferFrom(await minter.getAddress(), await to.getAddress(), tokenId);
      await tx2.wait();
      records.push({ hash: tx2.hash, from: await minter.getAddress(), to: addresses.nft, method: 'transferFrom(address,address,uint256)', scenario: 'normal:nft-transfer', groundTruth: 'normal', notes: "Transfer NFT #{tokenId}" });
    } catch {}
  }
  return records;
}
