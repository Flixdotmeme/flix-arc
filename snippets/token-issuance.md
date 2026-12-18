# Token issuance

**Problem.** Issuance has to be idempotent (a retried request must not mint a
second token), atomic with an optional first buy, and impossible to replay with
different inputs under the same operation id.

**Approach.** The factory keys launches by `(issuer, operationId)` and stores a
hash of every input that determines the token. A repeat with identical inputs
returns the existing token; a repeat with different inputs reverts.

```solidity
bytes32 inputHash = keccak256(abi.encode(p.name, p.symbol, p.metadata, p.media, p.budget, p.minTokens));
Launch memory previous = launches[p.issuer][p.operationId];
if (previous.token != address(0)) {
  if (previous.inputHash != inputHash) revert OperationConflict();
  return previous.token;          // idempotent replay
}

if (launchPaused) revert LaunchPaused();
if (p.budget > 0 && IFlixRouterPause(router).swapPaused()) revert SwapPaused();
if (block.timestamp > p.deadline) revert IssuanceDeadlineExpired();
if (!SignatureVerification.isValidSignatureNow(
      mediaAttestor, permitDigest(p.issuer, p.operationId, p.name, p.symbol, p.metadata, p.media, p.deadline), p.permit
    )) revert InvalidMediaPermit();
```

The pair is deployed as two EIP-1167 minimal proxies and registered in one pass,
so the token is tradeable in the same transaction it was created in:

```solidity
(HatchCurveBase curve, address token) = curveDeployer.deploy(
  p.issuer, p.name, p.symbol, p.operationId, sniperWindowSeconds, maxSniperFeeBps
);
curveOf[token] = address(curve);
isCurve[address(curve)] = true;
emit Issued(p.operationId, p.issuer, token, p.metadata, p.media);
```

**Why clones.** Issuance is the most expensive operation in the product, and
every token needs its own reserve and inventory. A minimal proxy keeps the
deployment cost at a clone plus initialisation instead of a full contract deploy.

**Verify on chain.** Read `curveOf(token)`, `isCurve(curve)` and `issuerOf(token)`
on the factory, then compare with the `Issued` event of
[`0x7f16ac57…2339`](https://explorer.testnet.arc.io/tx/0x7f16ac575d61dec22c89e1d75ec02111f9a81cdffbef8357bdd144bdd68c2339).
A token from another deployment returns `curveOf == 0` and is rejected by the
SDK with `unsupported_token`.

_Source: Flix Protocol `HatchFactory`. MIT licensed, © Flix._
