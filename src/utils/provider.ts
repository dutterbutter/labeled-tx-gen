import { JsonRpcProvider, Wallet } from 'ethers';

export function getProvider(rpc = process.env.RPC_URL ?? 'http://127.0.0.1:3050') {
  return new JsonRpcProvider(rpc);
}

export async function getWallets(provider: JsonRpcProvider, count = 10) {
  const wallets: Wallet[] = [];
  for (let i = 0; i < count; i++) wallets.push(Wallet.createRandom().connect(provider));
  return wallets;
}
