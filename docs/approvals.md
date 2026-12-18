# Approvals

A Flix token is issued with a **zero router allowance**. Nothing in the protocol
asks a seller for an unlimited approval, and the walkthrough proves it: the
router allowance was `0` one block before the published sell and `0` one block
after it.

![Exact-amount permit flow](../assets/diagrams/approval-flow.svg)

## The three sell paths

| Path | Transactions | When it applies |
| --- | --- | --- |
| `existing-allowance` | 1 | The seller already approved at least the amount being sold |
| `permit-and-sell` | 1 | The seller has no allowance and signs an EIP-2612 permit for exactly this amount |
| `approve-then-sell` | 2 | The seller's wallet cannot sign a permit, or they prefer an explicit approval |

`inspectSellApproval(owner, token, amount)` reports the current state and which
paths are open, so a front end never has to guess.

## Exact-amount permit

`sellWithPermit` takes the token amount, the permit value and a signature. The
router rejects a permit whose value is below the amount being sold, and it never
asks for more:

```text
sellWithPermit(token, amount, minUsdc, deadline, permitValue, permitDeadline, sig)
require(permitValue >= amount)
```

Because the seller signs exactly `amount`, the transfer consumes the whole
approval and the allowance returns to zero. There is no residual permission to
revoke afterwards.

## What the walkthrough shows

| Observation | Value |
| --- | --- |
| Sell amount | `707,721,638.709660553946373422` tokens |
| Permit approval event | the same amount |
| Router allowance, block `77,715,332` (before) | `0` |
| Router allowance, block `77,715,334` (after) | `0` |
| Proceeds | `4,709.658244 USDC` net of `45.170877 USDC` fee |

Check it yourself:

```bash
npm run verify:permit
```

The command recomputes the selector, the approval value, the settlement
direction and both historical allowance reads. On an RPC that cannot serve
historical state, the two allowance checks report `N/A` instead of pretending to
pass.

## Buying uses a USDC permit

The purchase side has the same property in the other direction. `buyWithPermit`
takes a USDC EIP-2612 signature and authorises exactly the purchase amount inside
the same transaction. The published 100 USDC purchase is a `buyWithPermit`: the
receipt contains a USDC `Approval` for `100.000000 USDC`, no USDC allowance
existed before the transaction, and none is left afterwards.

## Smart contract wallets

Tokens validate both ECDSA and ERC-1271 signatures. `permitSignature` accepts an
opaque signature blob, so a contract wallet can sell with the same single
transaction as an EOA without an approval step.
