# Security model and public scope

## What this repository contains

- The public interface of the Flix Protocol: interfaces, ABIs, deployment
  manifests, runtime code hashes.
- A read-only TypeScript SDK that never returns a signed payload.
- Verification tools, an evidence snapshot, and offline tests.
- Documentation and diagrams.

## What this repository deliberately does not contain

- The application that runs at <https://flix.meme>, its server or its database.
- The wallet and custody layer, signing services, key management or recovery
  flows.
- The production indexer, media pipeline, moderation system, admin tooling,
  anti-abuse rules, or anything about how referral attribution is computed.
- Deployment scripts, production CI/CD, cloud configuration, secrets, private
  RPC endpoints, or operator address lists.
- The full Solidity implementation of the protocol.

None of the tools here sign, approve, broadcast, deploy or hold keys. There is no
private key input anywhere in the codebase.

## Trust assumptions a reviewer should keep in mind

| Area | What is trusted |
| --- | --- |
| Media attestation | The `mediaAttestor` key signs launch permits. It attests that the payload was accepted; it cannot move funds and cannot change a token after launch. |
| Escrow accounting | Only the factory's own curves and the hook can report accruals. The escrow additionally refuses any accrual it cannot back with USDC or ERC-6909 claims. |
| Referral vouchers | A signer produces cumulative totals off chain. The escrow enforces monotonicity, expiry and the pool balance, but not the attribution rules behind a voucher. |
| Graduation | Deterministic: it happens inside the trade that empties the inventory, with parameters fixed at deployment. |
| Compounding | Permissionless but operator-triggered. The gates are on chain; the trigger is not. |
| Platform fee | Accrues on chain to the escrow and is withdrawn by the platform role. The public manifests intentionally do not publish operator addresses. |

## Claims this repository does not make

- It does not claim an audit, a bug bounty, or any certification.
- It does not claim a runtime code hash match is source verification. It only
  proves that the deployed bytecode equals the bytecode recorded here.
- It does not claim the protocol is the first of its kind, unique, or risk free.
- It does not claim integrations with Circle products that are not used. Arc
  Testnet, the USDC ERC-20 and Uniswap v4 are used; CCTP, Circle Wallets, Circle
  Gateway, Paymaster, Nanopayments and StableFX are not.
- It does not imply that holding a token grants video rights, equity, future
  revenue, or any guaranteed return. A token is a tradable asset with fees, and
  fees are not a profit promise.

## Current stage

Arc Testnet. Test USDC has no monetary value. Balances, approvals and rewards in
this environment do not carry over to any future mainnet deployment. Parameters
(4,800 USDC virtual reserve, 7,200 USDC graduation target, 200 USDC graduation
fee, 0.95% fee) are testnet values and were chosen for the trial.

## Reporting a problem

If you find a security issue in the protocol or in this repository, please follow
[SECURITY.md](../SECURITY.md) instead of opening a public issue.
