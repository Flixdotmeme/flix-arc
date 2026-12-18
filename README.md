<p align="center">
  <img src="assets/brand/banner.svg" alt="Flix - video-native token markets on Arc" width="900">
</p>

<p align="center">
  <a href="https://flix.meme"><b>Live app</b></a> &nbsp;·&nbsp;
  <a href="TECHNICAL-HIGHLIGHTS.md"><b>Technical highlights</b></a> &nbsp;·&nbsp;
  <a href="#verify-it-yourself"><b>Verify on Arc</b></a> &nbsp;·&nbsp;
  <a href="docs/developer-guide.md"><b>SDK guide</b></a> &nbsp;·&nbsp;
  <a href="README.zh-CN.md"><b>简体中文</b></a>
</p>

<p align="center">
  <img alt="Arc Testnet" src="https://img.shields.io/badge/Arc-Testnet%205042002-ff3d97">
  <img alt="USDC" src="https://img.shields.io/badge/USDC-settlement-2775ca">
  <img alt="Uniswap v4" src="https://img.shields.io/badge/Uniswap-v4-ff007a">
  <img alt="Solidity 0.8.26" src="https://img.shields.io/badge/Solidity-0.8.26-363636">
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178c6">
</p>

# Flix

> **Short-drama video tokens, launched and traded in USDC on Arc.**
> Anyone can bind a token to a video and open it on a bonding curve. When the
> curve fills, the token graduates into a Uniswap v4 pool automatically and keeps
> trading in USDC, while a share of every trade fee accrues to the issuer.

**How to read this repository.** Sections are collapsed; the summary line says
what is inside. Judges can jump straight to
**[deployments](#protocol-deployments)**,
**[technical highlights](#technical-highlights)**,
**[the 100 USDC walkthrough](#follow-100-usdc-through-flix)** or
**[verification](#verify-it-yourself)**.

This repository is Flix's public protocol surface: interfaces, ABIs, deployment
manifests, a read-only TypeScript SDK, and the tooling to verify the protocol
against Arc Testnet. It does not contain the product application, the backend or
any operational code — see [security and scope](#security-and-scope).

---

<details open>
<a id="protocol-deployments"></a>
<summary><strong>Protocol deployments</strong> — two deployments of the same protocol revision on Arc Testnet, plus the parameters they share</summary>

### Public trial deployment

The deployment behind the live application at <https://flix.meme>.

| Contract | Purpose | Address | ABI |
| --- | --- | --- | --- |
| HatchFactory | issuance, media permits, curve registry | [`0x67f8…e060`](https://explorer.testnet.arc.io/address/0x67f830599A65A44aa62CDbAfefe3d234c4ece060) | [JSON](contracts/abi/HatchFactory.json) |
| FlixRouter | issuance and trading entrypoint, quotes | [`0x0F70…Ef51`](https://explorer.testnet.arc.io/address/0x0F705bd2C6FeaEB8Dd8A2B530Aa81B1ccaf0Ef51) | [JSON](contracts/abi/FlixRouter.json) |
| IssuanceHook | Uniswap v4 hook, liquidity, fee accounting | [`0x462F…6aCc`](https://explorer.testnet.arc.io/address/0x462F27AC1E423285A97Fd93de57a05af25ee6aCc) | [JSON](contracts/abi/IssuanceHook.json) |
| FlixFeeEscrow | issuer, referral and platform balances | [`0xace2…0475`](https://explorer.testnet.arc.io/address/0xace2705227E06F7Ef4AD7f56847B1e69eD7b0475) | [JSON](contracts/abi/FlixFeeEscrow.json) |
| USDC (ERC-20) | quote and settlement asset | [`0x3600…0000`](https://explorer.testnet.arc.io/address/0x3600000000000000000000000000000000000000) | [JSON](contracts/abi/USDC.json) |
| Uniswap v4 PoolManager | pool state and ERC-6909 claims | [`0x8366…0951`](https://explorer.testnet.arc.io/address/0x8366a39CC670B4001A1121B8F6A443A643e40951) | — |

### Walkthrough deployment

The deployment that produced the six transactions verified in this repository.
Same code, same parameters, separate addresses.

| Contract | Address |
| --- | --- |
| HatchFactory | [`0xD7FD…2B59`](https://explorer.testnet.arc.io/address/0xD7FDf65E38d26cCb424189ba65B4fcffEadc2B59) |
| FlixRouter | [`0x0C21…faBb`](https://explorer.testnet.arc.io/address/0x0C21cfdA8508783641D0A57f46cc273d5FeFfaBb) |
| IssuanceHook | [`0x78d6…6acc`](https://explorer.testnet.arc.io/address/0x78d62e2Dc2f6ABC6ED25Af67cDD4929719CC6acc) |
| FlixFeeEscrow | [`0x1c09…8B95`](https://explorer.testnet.arc.io/address/0x1c09a6285D8A041602AA551AbE3b395BbD948B95) |

Manifests with deployment block, runtime code hashes and parameters live in
[`contracts/deployments/`](contracts/deployments/). Addresses from one manifest
are never interchangeable with the other.

| Parameter | Value |
| --- | --- |
| Virtual USDC reserve | 4,800 USDC |
| Graduation target | 7,200 USDC principal |
| Graduation fee | 200 USDC |
| Trade fee | 0.95% (95 bps) |
| Curve split | 0.30% issuer · 0.35% referral · 0.30% platform |
| Market split | 0.20% liquidity · 0.30% issuer · 0.35% referral · 0.10% platform |
| Anti-sniper | buy fee decays 50% → 0.95% over 10 s, issuer first buy exempt |
| Compounding | ≥ 50 USDC retained, ≤ 500 USDC per call, 300 s TWAP, ≤ 1% drift |

</details>

<details>
<summary><strong>1. What is Flix</strong> — the product, who it is for, and what a token is</summary>

Flix is a launchpad for **short-drama video tokens**. The video is the discovery
surface — you browse stories, not tickers — and every listing is also a live
market.

- **Creators** publish a video, bind it to a token with an on-chain commitment of
  both the metadata and the media, and open the token on a USDC curve with an
  optional first buy in the same transaction.
- **Viewers** discover tokens by watching, and trade them with USDC from the same
  screen: the detail page is the terminal.
- **Anyone** can audit the economics, because every trade emits its own fee split
  and the whole lifecycle can be recomputed from chain data.

A token is a tradable asset with a fee stream. It does not carry video rights,
equity, revenue participation, or a promise of return from the video. The media
commitment is an attestation record, not a copyright claim.

</details>

<details>
<summary><strong>2. Product surface</strong> — what you can actually do in the live app</summary>

| Surface | What it does | On-chain counterpart |
| --- | --- | --- |
| Discover | short-drama feed with market state per listing | pool price, curve state, 24 h activity |
| Token page | video + market in one screen | `quoteBuyWithImpact`, `poolIdentity` |
| Launch | name, symbol, video, metadata, optional first buy | `launchWithFirstBuy`, EIP-712 media permit |
| Trade | buy and sell in USDC, with slippage limits | `buyWithPermit`, `sellWithPermit` |
| Portfolio | balances and positions | ERC-20 balances, ERC-6909 claims |
| Creator rewards | accrued fees, claimable at any time | `creatorClaimable`, `claimAll` |
| Referral | reward attribution paid against a signed voucher | referral pool, cumulative voucher |
| Mobile | same contracts, same flows | — |

Trading is the whole product, not an add-on: a listing without a live market is a
curve, and the UI shows which phase it is in instead of hiding it.

</details>

<details>
<summary><strong>3. How it works</strong> — issuance, curve, graduation, market, rewards</summary>

![Token lifecycle](assets/diagrams/token-lifecycle.svg)

```
Upload a video → Launch a token → Trade on the curve → Graduate into a v4 pool
                                                     → Earn issuer rewards
                                                     → Compound liquidity
```

| Phase | Venue | Price source | Fee settlement |
| --- | --- | --- | --- |
| Issuance | `HatchFactory` | — | — |
| Curve trading | `HatchCurve` | constant product over virtual reserves | USDC transfer to the escrow |
| Market trading | Uniswap v4 pool via `IssuanceHook` | pool sqrt price | ERC-6909 claims inside the manager |

Graduation happens inside the trade that sells the last curve token: the excess
budget is refunded, the pool price is derived from the closing reserves, and the
position is seeded and locked before the transaction returns. There is no window
where a graduated token has no market.

Full component map: [docs/architecture.md](docs/architecture.md).

</details>

<details>
<a id="technical-highlights"></a>
<summary><strong>Technical highlights</strong> — seven design decisions, each with the code and the on-chain proof</summary>

| # | Decision | Why it matters |
| --- | --- | --- |
| 1 | [Curve cannot overcharge](TECHNICAL-HIGHLIGHTS.md#1-bonding-curve-that-cannot-overcharge) | fee solved before principal, excess always refunded |
| 2 | [Graduation inside the closing trade](TECHNICAL-HIGHLIGHTS.md#2-graduation-inside-the-trade-that-empties-the-curve) | no gap between curve and market, seed price not chosen by an operator |
| 3 | [Zero-fee pool that charges 0.95%](TECHNICAL-HIGHLIGHTS.md#3-a-zero-fee-pool-that-charges-095) | one fee, four destinations, one of them permanent liquidity |
| 4 | [Fees never leave the pool manager](TECHNICAL-HIGHLIGHTS.md#4-fees-that-never-leave-the-pool-manager) | ERC-6909 claims instead of transfers, one solvency number |
| 5 | [Approvals expire with the trade](TECHNICAL-HIGHLIGHTS.md#5-approvals-that-expire-with-the-trade) | zero default allowance, exact-amount permit, ERC-1271 |
| 6 | [Escrow refuses unbacked money](TECHNICAL-HIGHLIGHTS.md#6-an-escrow-that-refuses-money-it-cannot-back) | three buckets, one invariant, creator payouts not pausable |
| 7 | [Issuance survives a retry](TECHNICAL-HIGHLIGHTS.md#7-issuance-that-survives-a-retry) | idempotency key plus media attestation |
| 8 | [Liquidity only grows](TECHNICAL-HIGHLIGHTS.md#8-liquidity-that-only-grows) | locked position, permissionless compounding with gates |

Each entry states the problem, the mechanism, the excerpt to read and the
transaction that proves it. Curated source excerpts:
[`snippets/`](snippets/).

</details>

<details>
<a id="follow-100-usdc-through-flix"></a>
<summary><strong>Follow 100 USDC through Flix</strong> — a real market purchase, split four ways, from its own receipt</summary>

![100 USDC flow](assets/diagrams/usdc-flow.svg)

One wallet bought in the graduated pool with a single transaction that carried its
own USDC permit.

| Line | Amount (USDC) | Destination |
| --- | ---: | --- |
| Wallet paid | 100.000000 | — |
| Trading principal | 99.058940 | the pool |
| Total fee | 0.941060 | split below |
| — permanent liquidity | 0.198117 | hook, retained for compounding |
| — issuer | 0.297176 | escrow, creator bucket |
| — referral pool | 0.346706 | escrow, referral bucket |
| — platform | 0.099061 | escrow, platform bucket |

`99.058940 + 0.941060 = 100.000000` and the four shares add up to `0.941060`.

Raw transaction:
[`0xe39e953a…8c92bf6`](https://explorer.testnet.arc.io/tx/0xe39e953a35edc64f38c9535e0c67e9455d5cfea34a6ae5883dfaaeeda8c92bf6)

```bash
npm run verify:settlement
```

The command refetches the receipt, recomputes every share, checks that the escrow
accrual describes the same fee instead of a second one, and fails if any number
disagrees with the table above.

</details>

<details>
<a id="verify-it-yourself"></a>
<summary><strong>Verify it yourself</strong> — six transactions, one command, no wallet required</summary>

| Stage | What happened | What it proves | Transaction |
| --- | --- | --- | --- |
| Token issuance | Factory minted a token pair and the issuer bought first | issuer binding, metadata and media commitments | [`0x7f16ac57…c2339`](https://explorer.testnet.arc.io/tx/0x7f16ac575d61dec22c89e1d75ec02111f9a81cdffbef8357bdd144bdd68c2339) |
| Liquidity graduation | The curve filled and seeded a v4 pool | automatic graduation, locked liquidity, 200 USDC fee | [`0x598c0b04…7e1ac`](https://explorer.testnet.arc.io/tx/0x598c0b0455b4c42e4c31489d221dcb5a6cd91f82f3431bf923928997a7d7e1ac) |
| Market purchase | 100 USDC bought tokens in the pool | USDC settlement and the four-way fee split | [`0xe39e953a…8c92bf6`](https://explorer.testnet.arc.io/tx/0xe39e953a35edc64f38c9535e0c67e9455d5cfea34a6ae5883dfaaeeda8c92bf6) |
| Permit sell | A seller signed for exactly the amount sold | zero default allowance, allowance back to zero | [`0xae066116…1f9bd0`](https://explorer.testnet.arc.io/tx/0xae066116c68b0d0e3aa55bd320417488e3481e9102fcd1ad6462605ef91f9bd0) |
| Reward claim | The issuer withdrew 122.888087 USDC | onchain creator rewards, unpausable payout | [`0xa74d21b0…87d394`](https://explorer.testnet.arc.io/tx/0xa74d21b0ae9ec00a584d7d014288261f1efcd2153a49c8555c68dbe5f287d394) |
| Liquidity compounding | Retained fees became locked liquidity | permissionless compounding with exact accounting | [`0xfc834491…95d2018`](https://explorer.testnet.arc.io/tx/0xfc834491f743e4b9279bbc10cb7df4300cab3d72832b3cac4a2b3cefd95d2018) |

```bash
npm ci
npm run verify:arc
```

```
Flix Protocol
Arc Testnet Verification

Source: live onchain reads on Arc Testnet

Network
  PASS  Arc Testnet chain id matches the manifest
  PASS  Protocol asset is the 6-decimal USDC ERC-20
  PASS  Native USDC balance mirrors the 6-decimal ERC-20 balance
  ...
Token lifecycle
  PASS  Factory issued the published token to the published issuer
  PASS  Graduation splits the closing reserve into pool liquidity and the graduation fee
  ...
103 passed, 0 failed, 0 skipped, 0 unavailable
```

Focused commands — `verify:deployment`, `verify:lifecycle`, `verify:settlement`,
`verify:permit`, `verify:rewards`, `verify:compounding` — all accept `--offline`
to run against the committed evidence snapshot. The report header always states
which source ran. Exit codes: `0` all passed, `1` a check failed, `2` the run could
not complete. Details: [docs/verification.md](docs/verification.md).

</details>

<details>
<summary><strong>Why Arc and USDC</strong> — one asset from gas to settlement to rewards</summary>

| Role of USDC | Where it shows up |
| --- | --- |
| Trading currency | every curve and pool trade is priced and settled in USDC |
| Curve reserve asset | the bonding curve holds USDC, not ETH or a wrapped token |
| Market liquidity | graduation seeds the pool with the USDC the curve raised |
| Fee settlement | 0.95% per trade, split four ways, paid in USDC |
| Issuer rewards | creator fees accumulate in USDC inside the escrow |
| Network gas | Arc's gas asset is USDC as well |

On Arc the native gas balance and the USDC ERC-20 describe the same asset: 18
decimals natively, 6 decimals as an ERC-20, and every transfer emits both an
ERC-20 event and an 18-decimal mirror from the native-asset system address. All
protocol amounts here are the 6-decimal ERC-20 value; gas is the only 18-decimal
number. See [docs/arc-integration.md](docs/arc-integration.md).

</details>

<details>
<summary><strong>Developer quickstart</strong> — read the protocol in four lines of TypeScript</summary>

```bash
npm ci

npm run example:quote       # buy quote with price impact
npm run example:transaction # decode a real transaction
npm run verify:arc          # full verification
```

```ts
import { createFlixClient, parseUsdc, formatUsdcExact, formatTokenAmount } from './sdk/src/index.ts';

const flix = createFlixClient();                  // public trial deployment
const token = await flix.getToken(tokenAddress);  // issuer, curve, commitments
const quote = await flix.quoteBuyWithImpact(token.address, parseUsdc('100'));

console.log({
  pays: formatUsdcExact(quote.amountIn),          // 100.000000
  principal: formatUsdcExact(quote.principal),    // 99.058940
  fee: formatUsdcExact(quote.fee),                // 0.941060
  tokens: formatTokenAmount(quote.amountOut),
  impact: `${(quote.priceImpactBps / 100).toFixed(2)}%`, // 4.88%
});
```

```
$ npm run example:quote
Flix trade quote
Deployment: Walkthrough deployment (0xD7FDf65E38d26cCb424189ba65B4fcffEadc2B59)

Buy 100.000000 USDC
-------------------
  Execution venue        Uniswap v4 pool
  Principal              99.058940 USDC
  Fee                    0.941060 USDC (95 bps)
  Wallet pays            100.000000 USDC
  Refund                 0.000000 USDC
  Tokens out             46529876.569620

Price
-----
  Spot before            0.000002029802647315
  Execution price        0.000002128931931546
  Spot after             0.000002232902383467
  Price impact           4.88%
  USDC pool depth        2028.362256 USDC
```

The SDK is read-only by construction: no signer, no key handling, no write path,
and no calls to the product backend. API reference:
[docs/developer-guide.md](docs/developer-guide.md).

</details>

<details>
<summary><strong>Documentation</strong> — thirteen documents, seven excerpts, five diagrams</summary>

| Document | Covers |
| --- | --- |
| [Overview](docs/overview.md) | what Flix is and what lives in this repository |
| [Architecture](docs/architecture.md) | contracts, phases, and why the router exists |
| [Technical highlights](TECHNICAL-HIGHLIGHTS.md) | the seven design decisions with proofs |
| [Arc integration](docs/arc-integration.md) | chain, USDC, native/ERC-20 parity, what is used |
| [Token lifecycle](docs/token-lifecycle.md) | issuance → curve → graduation → market |
| [USDC settlement](docs/usdc-settlement.md) | fee rules and the published breakdown |
| [Trading](docs/trading.md) | quoting, price impact, slippage, anti-sniper fee |
| [Approvals](docs/approvals.md) | zero default allowance, exact-amount permit |
| [Graduation](docs/graduation.md) | reserve arithmetic, pool seeding, locked liquidity |
| [Liquidity](docs/liquidity.md) | ERC-6909 accounting, compounding gates |
| [Rewards](docs/rewards.md) | escrow buckets, solvency invariant, claims |
| [Verification](docs/verification.md) | live vs offline, exit codes, the six transactions |
| [Security model](docs/security-model.md) | trust assumptions and what is not claimed |
| [Developer guide](docs/developer-guide.md) | SDK reference, examples, regeneration |

</details>

<details>
<a id="security-and-scope"></a>
<summary><strong>Security and scope</strong> — what this repository is, and what it deliberately is not</summary>

This repository provides Flix's public protocol interfaces, Arc integration
examples, a read-only TypeScript SDK and independently runnable verification
tools. The application, production backend, wallet infrastructure and internal
operational systems remain private.

- Arc Testnet only. Test USDC has no monetary value.
- The protocol has **not** been audited, and nothing here claims otherwise.
- A runtime code hash match proves the deployed bytecode equals the bytecode
  recorded here. It is not an explorer source verification and not an audit.
- The six walkthrough transactions come from a separate test deployment of the
  same revision; their token is a controlled test asset.

Read [docs/security-model.md](docs/security-model.md) before drawing conclusions
from any number here. Security reports: [SECURITY.md](SECURITY.md).

</details>

<details>
<summary><strong>License and links</strong> — MIT for code and docs, brand assets excluded</summary>

Protocol interfaces, SDK, verification tools and documentation are MIT licensed —
see [LICENSE](LICENSE) and [NOTICE](NOTICE). The Flix name, logo and brand assets
are Flix property and are not granted by the source licence.

- Live app: <https://flix.meme>
- Arc Testnet explorer: <https://explorer.testnet.arc.io>
- Uniswap v4: <https://docs.uniswap.org>
- Contributing: [CONTRIBUTING.md](CONTRIBUTING.md)
- Changelog: [CHANGELOG.md](CHANGELOG.md)

</details>
