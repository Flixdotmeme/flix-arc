# Architecture

Flix is six contracts, one Uniswap v4 pool manager, one USDC token and a lot of
accounting. Everything below is verifiable on Arc Testnet with the tools in this
repository.

```mermaid
flowchart LR
  subgraph user[User]
    wallet[Wallet]
  end

  subgraph protocol[Flix Protocol]
    factory[HatchFactory]
    curve[HatchCurve]
    token[HatchToken]
    router[FlixRouter]
    hook[IssuanceHook]
    escrow[FlixFeeEscrow]
  end

  v4[Uniswap v4 PoolManager]
  usdc[(USDC ERC-20)]

  wallet -->|launch, buy, sell| router
  router --> factory
  router --> curve
  router -->|market swaps| v4
  factory -->|EIP-1167 clone| curve
  factory -->|EIP-1167 clone| token
  curve -->|seed liquidity| hook
  hook --> v4
  curve --> escrow
  hook --> escrow
  escrow -->|creator fees| wallet
  usdc --- curve
  usdc --- v4
```

## Contracts

| Contract | Role | Mutates |
| --- | --- | --- |
| `HatchFactory` | Issues tokens, owns the curve template, validates the media permit | Issuance state |
| `HatchCurve` | Holds the reserve and inventory, quotes and settles curve trades, graduates | Reserve, inventory |
| `HatchToken` | ERC-20 with EIP-2612/ERC-1271 permit and an on-chain metadata URI | Balances |
| `FlixRouter` | One entrypoint for issuance, curve trades and market swaps | Delegates |
| `IssuanceHook` | Uniswap v4 hook: fee withholding, ERC-6909 accounting, liquidity seeding and compounding | Fee and liquidity state |
| `FlixFeeEscrow` | Holds USDC owed to issuers, referrals and the platform | Reward balances |

## Why a router in front of everything

Curve trades and pool swaps have different settlement shapes: the curve moves
ERC-20 balances, the pool moves ERC-6909 claims through the PoolManager. A single
router entrypoint means a caller does not have to know which phase a token is in,
and a token that graduates between a quote and a transaction still trades instead
of reverting.

The router also owns the quote functions. Both quote entrypoints execute the swap
inside a simulated unlock and return the result, which is why they are read with
`eth_call` rather than a `view` call.

## Token identity

Each token is a minimal proxy (EIP-1167) with three immutable bindings: the
factory, the pool manager and the token deployer. Names and symbols are stored
per clone. The factory records, per token:

- `issuerOf[token]` — the wallet that receives creator fees, fixed at launch
- `curveOf[token]` and `isCurve[curve]` — the only curve allowed to trade it
- `metadataHash[token]` and `mediaHash[token]` — the on-chain commitments

`curveOf` is the authority the router and the hook use to decide whether a token
belongs to this deployment. A token that is not registered there is rejected with
`OfficialTokenRequired` / `OfficialPoolRequired`; it is never routed through the
protocol.

## Separation of phases

| Phase | Venue | Fee settlement | Price source |
| --- | --- | --- | --- |
| Issuance and hatch | `HatchCurve` | ERC-20 transfer to the escrow | Constant product over `virtualUsdc + reserve` |
| After graduation | Uniswap v4 pool via `IssuanceHook` | ERC-6909 claims minted inside the pool manager | Pool sqrt price |

One fee rate (0.95%) applies to both phases, but the split differs because a pool
needs liquidity while a curve seeds its own at graduation. See
[usdc-settlement](usdc-settlement.md).

## Deployments

Two independent deployments of the same protocol revision run on Arc Testnet:

| | Public trial | Walkthrough |
| --- | --- | --- |
| Backs | <https://flix.meme> | the transactions verified here |
| Factory | `0x67f8…e060` | `0xD7FD…2B59` |
| Router | `0x0F70…Ef51` | `0x0C21…faBb` |
| Hook | `0x462F…6aCc` | `0x78d6…6acc` |
| Escrow | `0xace2…0475` | `0x1c09…8B95` |

Full addresses, runtime code hashes and economic parameters are in
[`contracts/deployments/`](../contracts/deployments/). Addresses from one
deployment are never interchangeable with the other, and every verification
command checks transactions against the manifest that produced them.
