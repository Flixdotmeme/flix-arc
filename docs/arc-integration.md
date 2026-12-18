# Arc integration

Arc is the settlement network for Flix. This page lists what is used, what the
integration actually relies on, and what can be checked from a public RPC.

## Network

| Property | Value |
| --- | --- |
| Chain id | `5042002` |
| Public RPC | `https://rpc.testnet.arc.io` |
| Explorer | `https://explorer.testnet.arc.io` |
| Gas asset | USDC (18-decimal native balance) |
| Protocol asset | USDC ERC-20 predeploy at `0x3600000000000000000000000000000000000000` (6 decimals) |
| Uniswap v4 PoolManager | `0x8366a39CC670B4001A1121B8F6A443A643e40951` |

`npm run verify:arc` checks the chain id, the USDC asset and both deployments
before it looks at any transaction.

## One asset, two interfaces

On Arc, USDC is both the gas asset and the ERC-20 the protocol uses. The two views
describe the same balance:

```
native balance   5582420989130343608700    (18 decimals, wei)
ERC-20 balance          5582420989        (6  decimals, base units)
```

The native side carries sub-micro remainders from gas accounting; dividing it by
`1e12` gives back the ERC-20 balance. Every USDC movement also emits a second
`Transfer` from the Arc native-asset system address
`0xFFFF...FFFe` with an 18-decimal value, next to the ERC-20 `Transfer` with the
6-decimal value.

That matters for two reasons:

- **Accounting.** Every protocol amount in this repository is the 6-decimal ERC-20
  value. Gas is paid in the 18-decimal native unit. The two are never added
  together.
- **Decoding.** The mirror events are not protocol events. The decoder attributes
  logs by contract address, so the system address is dropped, and
  `npm run verify:arc` asserts that this stays true.

## What the protocol uses from Arc

- **EVM finality and receipts.** Every fee split, graduation and claim is a normal
  transaction with a receipt that can be recomputed. Nothing depends on an
  off-chain service to prove that a trade happened.
- **USDC predeploy.** Used as the ERC-20 for the curve reserve, the pool quote
  asset, the escrow balance and the reward payout.
- **Historical state.** The verification tools read contract state at specific
  blocks (for example, the router allowance one block before a permit sell and one
  block after). Arc's public RPC serves those reads, which is what makes
  "no approval was left behind" checkable rather than merely claimed. When a
  different RPC cannot serve historical state, those checks report `N/A` and the
  run still distinguishes "not available" from "failed".

## What is not used

The protocol does not use CCTP, Circle Wallets, Circle Gateway, Paymaster,
Nanopayments or StableFX. It is not integrated with them, and this repository does
not claim otherwise. The escrow and the wallet layer in the live product are
Flix-operated; they are not Circle Wallets.

## Verifying the integration yourself

```bash
# chain id, USDC asset, native/ERC-20 parity, both deployments
npm run verify:deployment

# the same, plus the six protocol transactions
npm run verify:arc
```

Both commands read only. They do not need an API key, a wallet, or test USDC.
