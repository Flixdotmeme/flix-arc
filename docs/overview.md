# Overview

Flix is a video-native token launchpad. An issuer publishes a video, binds it to a
token, and the token starts trading on a USDC bonding curve. When the curve
fills, the token graduates into a Uniswap v4 pool on Arc, where trading
continues and a share of every trade fee accrues to the issuer.

This repository is the public half of that product: the protocol interfaces, the
deployment manifests, a read-only TypeScript SDK, and the tooling to verify the
protocol against Arc Testnet without trusting anyone.

## What lives where

| Layer | What it is | In this repository |
| --- | --- | --- |
| Protocol | Solidity contracts behind every trade | Interfaces and ABIs, deployment manifests, verified transactions |
| Settlement | USDC flows between wallets, the curve, the pool and the escrow | Accounting rules and a decoder that reconciles real receipts |
| SDK | Read-only access to protocol state | `sdk/`, built on viem |
| Verification | Evidence that the protocol behaves as documented | `verification/`, plus a committed evidence snapshot |
| Product | Video discovery, upload, wallet, portfolio, rewards UI | Runs at <https://flix.meme>; the application source stays private |

## The user-facing loop

1. An issuer uploads a video and signs a launch that carries an on-chain media
   commitment.
2. The token opens on a fixed-supply bonding curve priced in USDC.
3. Viewers discover the token through the video and trade it with USDC.
4. When the sale inventory is exhausted, the curve seeds a Uniswap v4 pool and
   closes. Trading continues in the pool.
5. 30 bps of every trade accrues to the issuer in a shared escrow. Another 20 bps
   of market trades funds permanent liquidity.
6. Once enough fee USDC has accumulated, anyone can compound it into more locked
   liquidity.

## Design constraints that shaped the protocol

- **USDC is the only quote asset.** No ETH pairs, no wrapped assets, no
  synthetic settlement. On Arc, USDC is also the gas asset, so the entire
  product budget is denominated in one unit.
- **Sellers keep control of their approvals.** Tokens ship with a zero default
  router allowance. A seller either signs an EIP-2612 permit for exactly the
  amount they are selling, or approves first.
- **Fees are accounted, not skimmed.** Every trade emits its own split, the
  escrow only accepts accruals from the factory's own contracts, and the escrow
  refuses any accrual that is not fully backed.
- **Graduation is not a migration.** The curve itself creates and seeds the pool
  in the same transaction that fills the curve, so there is no window where a
  graduated token has no market.
- **Liquidity is locked, not owned.** The hook owns the official liquidity, the
  curve cannot remove it, and compounding only ever adds.

## Status

Arc Testnet only. Test USDC has no monetary value. The protocol has not been
audited; see [security-model](security-model.md) for the exact scope of what this
repository can and cannot prove.
