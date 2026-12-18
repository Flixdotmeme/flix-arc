# On-chain media commitments

**Problem.** A launch has to bind a token to a specific video and payload before
anyone trades it, and the binding must survive without an off-chain lookup.

**Approach.** The issuer's wallet signs nothing about media. Instead the media
attestor signs an EIP-712 `MediaPermit` that covers the issuer, the idempotency
key, the name, the symbol, and both commitments. The factory recomputes the
digest and verifies the signature, so a launch is only accepted when the payload
was accepted off chain first.

```solidity
// HatchFactory: digest the attestor signs
// condensed for readability, one string in the source
bytes32 public constant PERMIT_TYPEHASH = keccak256(
  "MediaPermit(address issuer,bytes32 operationId,bytes32 nameHash,bytes32 symbolHash,bytes32 metadataHash,bytes32 mediaHash,uint256 deadline)"
);

function permitDigest(
  address issuer, bytes32 operationId, string memory name, string memory symbol,
  bytes32 metadata, bytes32 media, uint256 deadline
) public view returns (bytes32) {
  bytes32 domain = keccak256(abi.encode(
    keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
    keccak256("Flix Media Issuance"), keccak256("1"), block.chainid, address(this)
  ));
  bytes32 message = keccak256(abi.encode(
    PERMIT_TYPEHASH, issuer, operationId, keccak256(bytes(name)), keccak256(bytes(symbol)),
    metadata, media, deadline
  ));
  return keccak256(abi.encodePacked("\x19\x01", domain, message));
}
```

The result is stored per token and exposed through the factory:

```solidity
issuerOf[token] = p.issuer;
metadataHash[token] = p.metadata;
mediaHash[token] = p.media;
```

**What it proves, and what it does not.** It proves that a specific payload was
authorised for a specific issuer before the token existed, and that the binding
cannot be rewritten later. It is an attestation record. It is not a copyright
claim, not proof of originality, and not a hash of the video file.

**Verify on chain.**

```bash
npm run verify:lifecycle
```

Reads `issuerOf`, `curveOf`, `metadataHash` and `mediaHash` for the published
token and compares them to the `Issued` event in the issuance transaction.

_Source: Flix Protocol `HatchFactory`, deployed at
`0xD7FDf65E38d26cCb424189ba65B4fcffEadc2B59` (walkthrough) and
`0x67f830599A65A44aa62CDbAfefe3d2344cECE060` (public trial). MIT licensed, © Flix._
