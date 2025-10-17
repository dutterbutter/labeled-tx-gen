# tx-seeder

Seed a local EVM (Anvil/Hardhat) with **normal** and **suspicious** transactions for AI tagging and anomaly detection.

## Quick start

### Requirements
- Bun (or Node.js 20+)
- Foundry (Anvil + Forge)

### 1) Start a local node (Anvil)
```bash
anvil --block-time 1
```

### 2) Install deps
```bash
bun install
```

### 3) Build & Deploy contracts (Foundry)
```bash
forge build
export ANVIL_PK=0x59c6995e998f97a5a0044966f0945389dc3e86dae88c7a8412f4603b6b78690d
RPC_URL=http://127.0.0.1:8545 \
DEPLOYER_PRIVATE_KEY=$ANVIL_PK \
forge script script/Deploy.s.sol:Deploy --rpc-url $RPC_URL --broadcast -vvvv
```

### 4) Seed transactions
```bash
# 80/20 mix of normal/suspicious, total 300 scenario iterations
bun run seed --count=300 --mix=0.8
# also write labels.json based on scenarios
bun run seed --count=300 --mix=0.8 --label=true
```

### Outputs
- `data/txs.json` — tx metadata with `scenario` tags
- `data/labels.json` — optional `{ [txHash]: "normal" | "suspicious" }`

## Labels — who does what?
This repo **generates transactions only**. Your **model** should perform labeling.
By default we write **scenario tags**; pass `--label=true` to emit ground-truth labels.
