# Exact-amount permit execution

**Problem.** Selling should not require a standing approval, and the approval used
for one sale should not outlive it.

**Approach.** The token implements EIP-2612. The router's `sellWithPermit` takes
the signature, applies it for exactly the amount being sold, and then performs
the transfer. The router rejects a permit that authorises less than the sale.

```solidity
// FlixRouter
function sellWithPermit(
  address token, uint256 amount, uint256 minUsdc, uint256 deadline,
  uint256 permitValue, uint256 permitDeadline, bytes calldata permitSig
) external nonReentrant returns (uint256) {
  if (amount == 0 || permitValue < amount) revert InvalidAmount();
  _applyPermit(token, msg.sender, amount, permitValue, permitDeadline, permitSig);
  return _trade(token, msg.sender, false, amount, minUsdc, deadline);
}
```

The token side validates the signature over its own EIP-712 domain. The generic
`permitSignature` entrypoint takes an opaque blob so a contract wallet can prove
the approval through ERC-1271 with the same call:

```solidity
function _permitWithBytes(address owner, address spender, uint256 value, uint256 deadline, bytes memory signature)
  private
{
  if (block.timestamp > deadline) revert PermitDeadlineExpired();
  uint256 currentNonce = nonces[owner];
  bytes32 digest = keccak256(abi.encodePacked(
    "\x19\x01", DOMAIN_SEPARATOR(),
    keccak256(abi.encode(PERMIT_TYPEHASH, owner, spender, value, currentNonce, deadline))
  ));
  if (!SignatureVerification.isValidSignatureNow(owner, digest, signature)) revert InvalidSigner();
  unchecked { nonces[owner] = currentNonce + 1; }
  allowance[owner][spender] = value;
  emit Approval(owner, spender, value);
}
```

**Why the allowance ends at zero.** `sellWithPermit` approves exactly `amount`,
and the subsequent `transferFrom` consumes exactly `amount`. The approval is
therefore fully spent by the sale. Selling again requires a new signature — which
is the intended behaviour, not an accident.

**Observed in the walkthrough.**

| Block | Router allowance |
| --- | --- |
| `77,715,332` (one block before the sale) | `0` |
| `77,715,333` (the sale) | `0` after the transaction |
| `77,715,334` (one block after) | `0` |

```bash
npm run verify:permit
```

The command re-reads both historical blocks and compares them with the recorded
snapshot, then checks that the permit approval event carries exactly the sold
amount.

_Source: Flix Protocol `FlixRouter` and `HatchToken`. MIT licensed, © Flix._
