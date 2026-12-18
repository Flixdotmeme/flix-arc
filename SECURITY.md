# Security policy

## Scope

This repository contains the public interface, SDK, verification tools and
documentation for the Flix Protocol on Arc Testnet. The deployed contracts it
describes are in scope for security reports. The private application (web app,
API, wallet custody, media pipeline, operational tooling) is out of scope for this
repository but still relevant to the project — report it through the same channel
and it will be routed.

## Status

The protocol has **not** been audited. It runs on Arc Testnet only, with test USDC
that has no monetary value. Do not use it with real funds and do not treat
anything in this repository as a security guarantee.

## Reporting a vulnerability

Please do not open a public issue for a security problem.

- Email: `aiden@flix.meme`
- Include: what you found, the affected contract or endpoint, the chain or
  environment, and a reproduction if you have one.
- If you need to encrypt, ask for a key in the first message and do not attach
  exploit details until you have it.

## What to expect

| Stage | Target |
| --- | --- |
| Acknowledgement | within 3 business days |
| Initial assessment | within 10 business days |
| Fix or mitigation plan | communicated with the assessment |

We will credit reporters in the fix notes if they want to be named. Please give us
a reasonable window to fix an issue before publishing it.

## Please do not

- Test against the public site in a way that degrades service for other users.
- Attempt to move funds that are not yours, even on testnet.
- Access or modify other users' accounts, media or personal data.
- Run automated scanners against the production endpoints at a rate that looks
  like an attack.

## What this repository can prove

`npm run verify:arc` checks that the deployed runtime bytecode matches the
published hashes, that the contracts are wired to each other, and that six real
transactions settle exactly as documented. It cannot prove the absence of bugs,
and a passing run is not an audit.
