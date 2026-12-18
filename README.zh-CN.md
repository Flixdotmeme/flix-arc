<p align="center">
  <img src="assets/brand/banner.svg" alt="Flix - 运行在 Arc 上的视频代币市场" width="900">
</p>

<p align="center">
  <a href="https://flix.meme"><b>线上产品</b></a> &nbsp;·&nbsp;
  <a href="TECHNICAL-HIGHLIGHTS.md"><b>技术亮点</b></a> &nbsp;·&nbsp;
  <a href="#自行验证"><b>在 Arc 上验证</b></a> &nbsp;·&nbsp;
  <a href="docs/developer-guide.md"><b>SDK 指南</b></a> &nbsp;·&nbsp;
  <a href="README.md"><b>English</b></a>
</p>

<p align="center">
  <img alt="Arc Testnet" src="https://img.shields.io/badge/Arc-Testnet%205042002-ff3d97">
  <img alt="USDC" src="https://img.shields.io/badge/USDC-settlement-2775ca">
  <img alt="Uniswap v4" src="https://img.shields.io/badge/Uniswap-v4-ff007a">
  <img alt="Solidity 0.8.26" src="https://img.shields.io/badge/Solidity-0.8.26-363636">
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178c6">
</p>

# Flix

> **短剧视频代币，在 Arc 上以 USDC 发行与交易。**
> 任何人都可以把代币绑定到一段视频，并在 USDC 联合曲线上开盘。曲线售罄后，代币自动
> 毕业进入 Uniswap v4 池，继续用 USDC 交易，而每一笔手续费的一部分持续累积给发行者。

**怎么读这个仓库。** 各章节默认折叠，标题行说明里面有什么。评委可以直接跳到
[协议部署](#协议部署)、[技术亮点](#技术亮点)、
[100 USDC 走查](#跟着-100-usdc-走一遍) 或 [自行验证](#自行验证)。

本仓库是 Flix 的公开协议部分：接口、ABI、部署清单、只读 TypeScript SDK，以及不依赖
第三方信任即可在 Arc 测试网上复核协议行为的验证工具。它不包含产品前端、后端与任何
运营代码，详见[安全与范围](#安全与范围)。

---

<details open>
<a id="协议部署"></a>
<summary><strong>协议部署</strong> —— Arc 测试网上两套同一协议版本的部署，以及共享参数</summary>

### 公开试用部署

<https://flix.meme> 正在使用的部署。

| 合约 | 作用 | 地址 | ABI |
| --- | --- | --- | --- |
| HatchFactory | 发行、媒体许可、曲线登记 | [`0x67f8…e060`](https://explorer.testnet.arc.io/address/0x67f830599A65A44aa62CDbAfefe3d234c4ece060) | [JSON](contracts/abi/HatchFactory.json) |
| FlixRouter | 发行与交易入口、报价 | [`0x0F70…Ef51`](https://explorer.testnet.arc.io/address/0x0F705bd2C6FeaEB8Dd8A2B530Aa81B1ccaf0Ef51) | [JSON](contracts/abi/FlixRouter.json) |
| IssuanceHook | Uniswap v4 Hook、流动性、费用记账 | [`0x462F…6aCc`](https://explorer.testnet.arc.io/address/0x462F27AC1E423285A97Fd93de57a05af25ee6aCc) | [JSON](contracts/abi/IssuanceHook.json) |
| FlixFeeEscrow | 发行者、返佣与平台余额 | [`0xace2…0475`](https://explorer.testnet.arc.io/address/0xace2705227E06F7Ef4AD7f56847B1e69eD7b0475) | [JSON](contracts/abi/FlixFeeEscrow.json) |
| USDC（ERC-20） | 计价与结算资产 | [`0x3600…0000`](https://explorer.testnet.arc.io/address/0x3600000000000000000000000000000000000000) | [JSON](contracts/abi/USDC.json) |
| Uniswap v4 PoolManager | 池状态与 ERC-6909 凭证 | [`0x8366…0951`](https://explorer.testnet.arc.io/address/0x8366a39CC670B4001A1121B8F6A443A643e40951) | — |

### 走查部署

本仓库验证的六笔交易来自这套部署：同样的代码、同样的参数，但地址独立。

| 合约 | 地址 |
| --- | --- |
| HatchFactory | [`0xD7FD…2B59`](https://explorer.testnet.arc.io/address/0xD7FDf65E38d26cCb424189ba65B4fcffEadc2B59) |
| FlixRouter | [`0x0C21…faBb`](https://explorer.testnet.arc.io/address/0x0C21cfdA8508783641D0A57f46cc273d5FeFfaBb) |
| IssuanceHook | [`0x78d6…6acc`](https://explorer.testnet.arc.io/address/0x78d62e2Dc2f6ABC6ED25Af67cDD4929719CC6acc) |
| FlixFeeEscrow | [`0x1c09…8B95`](https://explorer.testnet.arc.io/address/0x1c09a6285D8A041602AA551AbE3b395BbD948B95) |

含部署区块、运行时字节码哈希与经济参数的清单在
[`contracts/deployments/`](contracts/deployments/)。两套清单中的地址不可互换。

| 参数 | 数值 |
| --- | --- |
| 虚拟 USDC 储备 | 4,800 USDC |
| 毕业目标 | 7,200 USDC 本金 |
| 毕业费 | 200 USDC |
| 交易费率 | 0.95%（95 bps） |
| 曲线拆分 | 0.30% 发行者 · 0.35% 分润 · 0.30% 平台 |
| 二级市场拆分 | 0.20% 流动性 · 0.30% 发行者 · 0.35% 分润 · 0.10% 平台 |
| 防狙击 | 买入费 10 秒内由 50% 衰减到 0.95%，发行者首买豁免 |
| 复投条件 | 留存 ≥ 50 USDC，单次 ≤ 500 USDC，300 秒 TWAP，偏离 ≤ 1% |

</details>

<details>
<summary><strong>1. Flix 是什么</strong> —— 产品、面向谁、代币代表什么</summary>

Flix 是**短剧视频代币**的发行与交易平台。视频是发现入口——你浏览的是剧情，不是
行情列表——而每个上架条目同时是一个真实市场。

- **创作者**：上传视频，把代币与视频绑定，链上同时记录元数据与媒体的承诺，并在同一笔
  交易里完成开盘与可选的首次买入。
- **观众**：边看边发现，在同一个页面用 USDC 买卖；详情页就是交易终端。
- **任何人**：都能审计经济结构，因为每笔交易都发出自己的费用拆分，整个生命周期都能从
  链上数据重算。

代币是可交易资产加一条费用流。它不代表视频版权、股权、收入分成，也不承诺来自视频的
回报。媒体承诺是一条存证记录，不是版权主张。

</details>

<details>
<summary><strong>2. 产品功能</strong> —— 线上产品里实际能做什么</summary>

| 功能 | 做什么 | 链上对应 |
| --- | --- | --- |
| 发现 | 短剧信息流，每条带市场状态 | 池价格、曲线状态、24 小时活跃度 |
| 代币页 | 视频与行情在同一屏 | `quoteBuyWithImpact`、`poolIdentity` |
| 发行 | 名称、符号、视频、元数据、可选首买 | `launchWithFirstBuy`、EIP-712 媒体许可 |
| 交易 | 用 USDC 买卖，带滑点保护 | `buyWithPermit`、`sellWithPermit` |
| 资产 | 余额与持仓 | ERC-20 余额、ERC-6909 凭证 |
| 创作者收益 | 累计费用，随时可提 | `creatorClaimable`、`claimAll` |
| 邀请返佣 | 按签名凭证发放的返佣 | 返佣池、累计凭证 |
| 移动端 | 同一套合约、同一套流程 | — |

交易是产品的主体而不是附加功能：没有市场的条目就是曲线，界面会显示它处在哪个阶段，
而不是把这一点藏起来。

</details>

<details>
<summary><strong>3. 运作方式</strong> —— 发行、曲线、毕业、二级市场、奖励</summary>

![代币生命周期](assets/diagrams/token-lifecycle.svg)

```
上传视频 → 发行代币 → 曲线上交易 → 毕业进入 v4 池
                                 → 领取发行者奖励
                                 → 复投增厚流动性
```

| 阶段 | 场所 | 价格来源 | 费用结算 |
| --- | --- | --- | --- |
| 发行 | `HatchFactory` | — | — |
| 曲线交易 | `HatchCurve` | 虚拟储备上的恒定乘积 | USDC 转账到托管合约 |
| 二级市场 | 通过 `IssuanceHook` 的 Uniswap v4 池 | 池 sqrt price | PoolManager 内的 ERC-6909 凭证 |

毕业发生在卖掉最后一枚曲线代币的那笔交易里：退还多余预算、从收尾储备推导池价格、
播种并锁定头寸，全部在交易返回前完成。不存在"已毕业但没有市场"的窗口。

完整组件图见 [docs/architecture.md](docs/architecture.md)。

</details>

<details>
<a id="技术亮点"></a>
<summary><strong>技术亮点</strong> —— 七个设计决定，每个都配代码位置与链上证据</summary>

| # | 设计决定 | 为什么重要 |
| --- | --- | --- |
| 1 | [曲线不会多收钱](TECHNICAL-HIGHLIGHTS.md#1-bonding-curve-that-cannot-overcharge) | 先解手续费再算本金，多付的一定退 |
| 2 | [毕业发生在收尾那笔交易里](TECHNICAL-HIGHLIGHTS.md#2-graduation-inside-the-trade-that-empties-the-curve) | 曲线与市场之间没有空档，播种价格不由运营决定 |
| 3 | [池子费率 0，却收 0.95%](TECHNICAL-HIGHLIGHTS.md#3-a-zero-fee-pool-that-charges-095) | 一笔费用四个去处，其中一份变成永久流动性 |
| 4 | [费用不离开 PoolManager](TECHNICAL-HIGHLIGHTS.md#4-fees-that-never-leave-the-pool-manager) | 用 ERC-6909 凭证代替转账，偿付能力只有一个数 |
| 5 | [授权随交易一起失效](TECHNICAL-HIGHLIGHTS.md#5-approvals-that-expire-with-the-trade) | 默认零授权、精确数量 permit、支持 ERC-1271 |
| 6 | [托管合约拒绝没有背书的钱](TECHNICAL-HIGHLIGHTS.md#6-an-escrow-that-refuses-money-it-cannot-back) | 三个账户、一条不变量，创作者提现不可暂停 |
| 7 | [发行能扛住重试](TECHNICAL-HIGHLIGHTS.md#7-issuance-that-survives-a-retry) | 幂等键加媒体见证 |
| 8 | [流动性只增不减](TECHNICAL-HIGHLIGHTS.md#8-liquidity-that-only-grows) | 锁仓头寸，无许可但有门槛的复投 |

每一条都写明问题、机制、该读哪段摘录、以及哪笔交易能证明。代码摘录见
[`snippets/`](snippets/)。

</details>

<details>
<a id="跟着-100-usdc-走一遍"></a>
<summary><strong>跟着 100 USDC 走一遍</strong> —— 一笔真实的二级市场买入，从它自己的回执拆开</summary>

![100 USDC 流向](assets/diagrams/usdc-flow.svg)

一个钱包用单笔交易完成 USDC 授权与买入，在已毕业的池中成交。

| 项目 | 金额（USDC） | 去向 |
| --- | ---: | --- |
| 用户支付 | 100.000000 | — |
| 交易本金 | 99.058940 | 进入池子 |
| 手续费合计 | 0.941060 | 见下方拆分 |
| — 永久流动性 | 0.198117 | Hook 留存，用于复投 |
| — 发行者 | 0.297176 | 托管合约创作者账户 |
| — 分润池 | 0.346706 | 托管合约返佣账户 |
| — 平台 | 0.099061 | 托管合约平台账户 |

`99.058940 + 0.941060 = 100.000000`，四项费用之和恰为 `0.941060`。

原始交易：
[`0xe39e953a…8c92bf6`](https://explorer.testnet.arc.io/tx/0xe39e953a35edc64f38c9535e0c67e9455d5cfea34a6ae5883dfaaeeda8c92bf6)

```bash
npm run verify:settlement
```

该命令重新拉取回执、重算每一项金额、确认托管合约的入账只是同一笔费用的另一种描述
而不是第二笔，并在任一数字与上表不符时报错退出。

</details>

<details>
<a id="自行验证"></a>
<summary><strong>自行验证</strong> —— 六笔交易、一条命令、不需要钱包</summary>

| 阶段 | 发生了什么 | 证明了什么 | 交易 |
| --- | --- | --- | --- |
| 代币发行 | 工厂部署代币与曲线，发行者完成首买 | 发行者绑定、元数据与媒体承诺 | [`0x7f16ac57…c2339`](https://explorer.testnet.arc.io/tx/0x7f16ac575d61dec22c89e1d75ec02111f9a81cdffbef8357bdd144bdd68c2339) |
| 流动性毕业 | 曲线售罄并播种 v4 池 | 自动毕业、锁池、200 USDC 毕业费 | [`0x598c0b04…7e1ac`](https://explorer.testnet.arc.io/tx/0x598c0b0455b4c42e4c31489d221dcb5a6cd91f82f3431bf923928997a7d7e1ac) |
| 100 USDC 买入 | 用户在池中买入 | USDC 结算与四路费用拆分 | [`0xe39e953a…8c92bf6`](https://explorer.testnet.arc.io/tx/0xe39e953a35edc64f38c9535e0c67e9455d5cfea34a6ae5883dfaaeeda8c92bf6) |
| 精确授权卖出 | 卖家为卖出数量签 Permit | 默认零授权、交易后额度归零 | [`0xae066116…1f9bd0`](https://explorer.testnet.arc.io/tx/0xae066116c68b0d0e3aa55bd320417488e3481e9102fcd1ad6462605ef91f9bd0) |
| 奖励领取 | 发行者提取 122.888087 USDC | 链上创作者费用、不可暂停的支付 | [`0xa74d21b0…87d394`](https://explorer.testnet.arc.io/tx/0xa74d21b0ae9ec00a584d7d014288261f1efcd2153a49c8555c68dbe5f287d394) |
| 流动性复投 | 留存手续费变为锁定流动性 | 无许可复投与严格记账 | [`0xfc834491…95d2018`](https://explorer.testnet.arc.io/tx/0xfc834491f743e4b9279bbc10cb7df4300cab3d72832b3cac4a2b3cefd95d2018) |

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
  ...
Token lifecycle
  PASS  Factory issued the published token to the published issuer
  PASS  Graduation splits the closing reserve into pool liquidity and the graduation fee
  ...
103 passed, 0 failed, 0 skipped, 0 unavailable
```

各阶段也有独立命令：`verify:deployment`、`verify:lifecycle`、`verify:settlement`、
`verify:permit`、`verify:rewards`、`verify:compounding`。它们都支持 `--offline`，
改为校验仓库内提交的证据快照，报告头会写明本次数据来源。退出码：`0` 全过、`1` 有检查
失败、`2` 本次没能跑起来。细节见 [docs/verification.md](docs/verification.md)。

</details>

<details>
<summary><strong>为什么是 Arc 和 USDC</strong> —— 从 Gas 到结算到奖励，同一份资产</summary>

| USDC 的角色 | 具体位置 |
| --- | --- |
| 交易货币 | 曲线与二级市场的每笔交易都以 USDC 计价和结算 |
| 曲线储备资产 | 联合曲线持有 USDC，而不是 ETH 或包装资产 |
| 市场流动性 | 毕业时用曲线募集的 USDC 播种官方池 |
| 费用结算 | 每笔 0.95%，四路拆分，全部以 USDC 支付 |
| 发行者奖励 | 创作者费用以 USDC 累积在托管合约中 |
| 网络 Gas | Arc 的 Gas 资产同样是 USDC |

在 Arc 上，原生 Gas 余额与 USDC ERC-20 描述的是同一份资产：原生 18 位、ERC-20 6 位，
每次转账都会同时发出一个 ERC-20 事件和一个来自原生资产系统地址的 18 位镜像事件。本仓库
所有协议金额都是 6 位小数的 ERC-20 数值，只有 Gas 是 18 位。详见
[docs/arc-integration.md](docs/arc-integration.md)。

</details>

<details>
<summary><strong>开发者快速上手</strong> —— 四行 TypeScript 读完协议</summary>

```bash
npm ci

npm run example:quote       # 带价格影响的买入报价
npm run example:transaction # 解码一笔真实交易
npm run verify:arc          # 完整验证
```

```ts
import { createFlixClient, parseUsdc } from './sdk/src/index.ts';

const flix = createFlixClient();                  // 公开试用部署
const token = await flix.getToken(tokenAddress);  // 发行者、曲线、承诺
const quote = await flix.quoteBuyWithImpact(token.address, parseUsdc('100'));

quote.principal;   // 99_058_940n  (99.058940 USDC)
quote.fee;         // 941_060n     (0.941060 USDC)
quote.amountOut;   // 代币数量
```

SDK 只读：没有签名器、不接触私钥、没有写入路径，也不会调用产品后端。完整接口见
[docs/developer-guide.md](docs/developer-guide.md)。

</details>

<details>
<summary><strong>技术文档</strong> —— 十三篇文档、七段摘录、五张图表</summary>

| 文档 | 内容 |
| --- | --- |
| [概览](docs/overview.md) | Flix 是什么，本仓库包含什么 |
| [架构](docs/architecture.md) | 合约分工、两个阶段、Router 的作用 |
| [技术亮点](TECHNICAL-HIGHLIGHTS.md) | 七个设计决定及其证明 |
| [Arc 集成](docs/arc-integration.md) | 链参数、USDC、原生与 ERC-20 一致性 |
| [代币生命周期](docs/token-lifecycle.md) | 发行 → 曲线 → 毕业 → 二级市场 |
| [USDC 结算](docs/usdc-settlement.md) | 费用规则与公开的 100 USDC 拆分 |
| [交易](docs/trading.md) | 报价、价格影响、滑点、防狙击费率 |
| [授权](docs/approvals.md) | 默认零授权与精确 Permit |
| [毕业](docs/graduation.md) | 储备计算、播种、锁池 |
| [流动性](docs/liquidity.md) | ERC-6909 记账与复投门槛 |
| [奖励](docs/rewards.md) | 托管账户、偿付能力、领取 |
| [验证](docs/verification.md) | 在线与离线、退出码、六笔交易 |
| [安全模型](docs/security-model.md) | 信任假设与不做出的声明 |
| [开发者指南](docs/developer-guide.md) | SDK 参考、示例、重新生成产物 |

</details>

<details>
<a id="安全与范围"></a>
<summary><strong>安全与范围</strong> —— 这个仓库是什么，以及刻意不是什么</summary>

本仓库提供 Flix 的公开协议接口、Arc 集成示例、只读 TypeScript SDK 与可独立运行的
验证工具。完整产品前端、生产后端、钱包基础设施与内部运营系统保持私有。

- 仅限 Arc 测试网。测试网 USDC 没有任何货币价值。
- 协议**没有**经过安全审计，本仓库不做任何相反声明。
- 运行时字节码哈希一致只证明链上字节码等于本仓库记录的字节码，不等于源码验证，
  更不等于审计。
- 六笔走查交易来自同一版本的独立测试部署，其代币是受控测试资产。

在根据任何数字下结论之前，请先读 [docs/security-model.md](docs/security-model.md)。
安全问题报告见 [SECURITY.md](SECURITY.md)。

</details>

<details>
<summary><strong>许可证与链接</strong> —— 代码与文档 MIT，品牌素材不在授权范围</summary>

本仓库中的协议接口、SDK、验证工具与文档使用 MIT 许可证，见
[LICENSE](LICENSE) 与 [NOTICE](NOTICE)。Flix 名称、Logo 与品牌素材归 Flix 所有，
不在源码许可证授权范围内。

- 线上产品：<https://flix.meme>
- Arc 测试网浏览器：<https://explorer.testnet.arc.io>
- Uniswap v4：<https://docs.uniswap.org>
- 参与贡献：[CONTRIBUTING.md](CONTRIBUTING.md)
- 变更记录：[CHANGELOG.md](CHANGELOG.md)

</details>
