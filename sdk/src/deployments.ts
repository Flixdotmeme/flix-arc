/**
 * Published Flix Protocol deployments on Arc Testnet.
 *
 * Two independent deployments of the same protocol revision are published:
 *
 * - `public`        the deployment behind the live application at https://flix.meme
 * - `demonstration` the deployment used by the controlled walkthrough whose
 *                   transactions are verified by this repository
 *
 * They share the protocol code and economic parameters but have their own
 * address sets. Transactions must always be checked against the manifest of
 * the deployment that produced them; addresses from the two manifests are
 * never interchangeable.
 *
 * `contracts/deployments/*.json` mirrors these values for non-TypeScript
 * consumers and is checked by `tests/deployment-manifest.test.ts`.
 */
import type { Address, Hex } from 'viem';

export type DeploymentId = 'public' | 'demonstration';

export interface ProtocolEconomics {
  /** Virtual USDC reserve that seeds the bonding curve price, in USDC base units (6 decimals). */
  readonly virtualUsdc: bigint;
  /** Net USDC principal the curve must raise before liquidity is seeded. */
  readonly targetPrincipal: bigint;
  /** USDC moved to the platform escrow at graduation. */
  readonly graduationFee: bigint;
  /** Total trade fee in basis points applied to curve and market trades. */
  readonly tradeFeeBps: number;
  /** Share of the trade fee routed to permanent pool liquidity, in basis points of principal. */
  readonly liquidityRetentionBps: number;
  /** Share of the trade fee routed to the issuer, in basis points of principal. */
  readonly issuerRewardBps: number;
  /** Share of the trade fee reserved for referral payouts, in basis points of principal. */
  readonly referralPoolBps: number;
  /**
   * Platform share of a market trade, in basis points of principal.
   *
   * Curve trades have no liquidity retention, so on the curve this share is
   * `tradeFeeBps - issuerRewardBps - referralPoolBps` (30 bps) instead.
   */
  readonly platformBps: number;
  /** Minimum USDC held by the hook before liquidity compounding is allowed. */
  readonly minCompoundUsdc: bigint;
  /** Maximum USDC deployed into liquidity by a single compounding call. */
  readonly maxCompoundUsdcPerCall: bigint;
  /** Minimum TWAP observation window required before compounding, in seconds. */
  readonly minTwapWindowSeconds: number;
  /** Length of the anti-sniper fee decay window applied to new launches, in seconds. */
  readonly sniperWindowSeconds: number;
  /** Buy fee ceiling at launch, in basis points, decaying to `tradeFeeBps`. */
  readonly maxSniperFeeBps: number;
}

export interface ProtocolDeployment {
  readonly id: DeploymentId;
  readonly label: string;
  readonly description: string;
  readonly chainId: number;
  readonly network: string;
  readonly rpcUrl: string;
  readonly explorerUrl: string;
  readonly deploymentBlock: bigint;
  readonly usdc: Address;
  readonly factory: Address;
  readonly router: Address;
  readonly hook: Address;
  readonly escrow: Address;
  readonly poolManager: Address;
  /** keccak256 of the runtime bytecode observed on chain at deployment verification time. */
  readonly runtimeCodeHashes: {
    readonly factory: Hex;
    readonly router: Hex;
    readonly hook: Hex;
    readonly escrow: Hex;
  };
  readonly economics: ProtocolEconomics;
}

export const ARC_TESTNET = {
  chainId: 5042002,
  name: 'Arc Testnet',
  rpcUrl: 'https://rpc.testnet.arc.io',
  explorerUrl: 'https://explorer.testnet.arc.io',
  /** USDC ERC-20 predeploy on Arc Testnet (6 decimals). */
  usdc: '0x3600000000000000000000000000000000000000' as Address,
} as const;

const sharedEconomics: ProtocolEconomics = {
  virtualUsdc: 4_800_000_000n,
  targetPrincipal: 7_200_000_000n,
  graduationFee: 200_000_000n,
  tradeFeeBps: 95,
  liquidityRetentionBps: 20,
  issuerRewardBps: 30,
  referralPoolBps: 35,
  platformBps: 10,
  minCompoundUsdc: 50_000_000n,
  maxCompoundUsdcPerCall: 500_000_000n,
  minTwapWindowSeconds: 300,
  sniperWindowSeconds: 10,
  maxSniperFeeBps: 5000,
};

export const PUBLIC_DEPLOYMENT: ProtocolDeployment = {
  id: 'public',
  label: 'Public trial deployment',
  description:
    'The Flix Protocol deployment used by the live application at https://flix.meme on Arc Testnet.',
  chainId: ARC_TESTNET.chainId,
  network: ARC_TESTNET.name,
  rpcUrl: ARC_TESTNET.rpcUrl,
  explorerUrl: ARC_TESTNET.explorerUrl,
  deploymentBlock: 77_654_539n,
  usdc: ARC_TESTNET.usdc,
  factory: '0x67f830599A65A44aa62CDbAfefe3d234c4ece060',
  router: '0x0F705bd2C6FeaEB8Dd8A2B530Aa81B1ccaf0Ef51',
  hook: '0x462F27AC1E423285A97Fd93de57a05af25ee6aCc',
  escrow: '0xace2705227E06F7Ef4AD7f56847B1e69eD7b0475',
  poolManager: '0x8366a39CC670B4001A1121B8F6A443A643e40951',
  runtimeCodeHashes: {
    factory: '0xff1ad1254a67d2ebdec500c639ced2b8ac36c36c9be8400e6c602819d1a037e1',
    router: '0xb3a342d9a5e3dfc93461b15f1e54e0ac97c6e803e7d49c7956aeb79de4b2f5e4',
    hook: '0x6eadcc07c72a87eb0b567b99181f116d0ff5e5c6955fc2242350001d294dd6ed',
    escrow: '0x87ee32fb2da4cde5081ba7991e6815f0ae34a4ff2f199ea3b72d6540b9ed121b',
  },
  economics: sharedEconomics,
};

export const DEMONSTRATION_DEPLOYMENT: ProtocolDeployment = {
  id: 'demonstration',
  label: 'Walkthrough deployment',
  description:
    'A separate Arc Testnet deployment of the same protocol revision, used for the controlled lifecycle transactions verified in this repository.',
  chainId: ARC_TESTNET.chainId,
  network: ARC_TESTNET.name,
  rpcUrl: ARC_TESTNET.rpcUrl,
  explorerUrl: ARC_TESTNET.explorerUrl,
  deploymentBlock: 77_654_363n,
  usdc: ARC_TESTNET.usdc,
  factory: '0xD7FDf65E38d26cCb424189ba65B4fcffEadc2B59',
  router: '0x0C21cfdA8508783641D0A57f46cc273d5FeFfaBb',
  hook: '0x78d62e2Dc2f6ABC6ED25Af67cDD4929719CC6acc',
  escrow: '0x1c09a6285D8A041602AA551AbE3b395BbD948B95',
  poolManager: '0x8366a39CC670B4001A1121B8F6A443A643e40951',
  runtimeCodeHashes: {
    factory: '0x2fa7192966a81e595e2654cf6656af731a418f6fad4d31e53885cb2a869572c9',
    router: '0xc25f7e2e3f8502871420238ebcd823b033edbb2eb88921695416ca4baec642eb',
    hook: '0x826d7df3ef212f9e9133d952ed0a6dc82d7039dbf5e8c1d685ad4f984cde8c5a',
    escrow: '0xbe1c7f0f4e99ae856b85c8f0b350d9a1fca8319c72e5a7988523f1597c2c0828',
  },
  economics: sharedEconomics,
};

export const DEPLOYMENTS: Record<DeploymentId, ProtocolDeployment> = {
  public: PUBLIC_DEPLOYMENT,
  demonstration: DEMONSTRATION_DEPLOYMENT,
};

export function resolveDeployment(
  idOrManifest: DeploymentId | ProtocolDeployment = 'public',
): ProtocolDeployment {
  if (typeof idOrManifest === 'string') {
    const found = DEPLOYMENTS[idOrManifest];
    if (!found) throw new Error(`Unknown Flix deployment "${idOrManifest}"`);
    return found;
  }
  return idOrManifest;
}

/**
 * Plain-JSON form of a manifest.
 *
 * Amounts are decimal strings so the file is safe to consume from any language
 * and from JSON tooling that cannot represent 256-bit integers. The committed
 * `contracts/deployments/*.json` files are written from this function, and
 * `tests/deployment-manifest.test.ts` fails when they drift.
 */
export function toManifestJson(deployment: ProtocolDeployment) {
  const { economics } = deployment;
  return {
    network: deployment.network,
    chainId: deployment.chainId,
    rpcUrl: deployment.rpcUrl,
    explorer: deployment.explorerUrl,
    deploymentBlock: Number(deployment.deploymentBlock),
    usdc: deployment.usdc,
    factory: deployment.factory,
    router: deployment.router,
    hook: deployment.hook,
    escrow: deployment.escrow,
    poolManager: deployment.poolManager,
    runtimeCodeHashes: deployment.runtimeCodeHashes,
    economics: {
      virtualUsdc: economics.virtualUsdc.toString(),
      targetPrincipal: economics.targetPrincipal.toString(),
      graduationFee: economics.graduationFee.toString(),
      tradeFeeBps: economics.tradeFeeBps,
      liquidityRetentionBps: economics.liquidityRetentionBps,
      issuerRewardBps: economics.issuerRewardBps,
      referralPoolBps: economics.referralPoolBps,
      platformBps: economics.platformBps,
      minCompoundUsdc: economics.minCompoundUsdc.toString(),
      maxCompoundUsdcPerCall: economics.maxCompoundUsdcPerCall.toString(),
      minTwapWindowSeconds: economics.minTwapWindowSeconds,
      sniperWindowSeconds: economics.sniperWindowSeconds,
      maxSniperFeeBps: economics.maxSniperFeeBps,
    },
  };
}

export type ManifestJson = ReturnType<typeof toManifestJson>;
