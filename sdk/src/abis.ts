/**
 * Public ABI surface of the Flix Protocol as deployed on Arc Testnet.
 *
 * These fragments are the authoritative application binary interface used by the
 * read-only SDK, the examples and the verification tools in this repository.
 * `contracts/abi/*.json` is generated from this module and checked by
 * `tests/abi-consistency.test.ts`, so the two can never drift apart.
 */
import { parseAbi, type Abi, type AbiEvent } from 'viem';

const factoryFragments = [
  'function manager() view returns (address)',
  'function usdc() view returns (address)',
  'function escrow() view returns (address)',
  'function router() view returns (address)',
  'function timelock() view returns (address)',
  'function admin() view returns (address)',
  'function platform() view returns (address)',
  'function hook() view returns (address)',
  'function mediaAttestor() view returns (address)',
  'function curveDeployer() view returns (address)',
  'function virtualUsdc() view returns (uint256)',
  'function graduationFee() view returns (uint256)',
  'function targetPrincipal() view returns (uint256)',
  'function sniperWindowSeconds() view returns (uint32)',
  'function maxSniperFeeBps() view returns (uint16)',
  'function metadataBaseUri() view returns (string)',
  'function launchPaused() view returns (bool)',
  'function issuerOf(address token) view returns (address)',
  'function curveOf(address token) view returns (address)',
  'function isCurve(address curve) view returns (bool)',
  'function metadataHash(address token) view returns (bytes32)',
  'function mediaHash(address token) view returns (bytes32)',
  'function launches(address issuer, bytes32 operationId) view returns (address token, bytes32 inputHash)',
  'function quoteFirstBuy(uint256 budget) view returns (uint256 principal, uint256 fee, uint256 tokens, uint256 refund)',
  'function permitDigest(address issuer, bytes32 operationId, string name, string symbol, bytes32 metadata, bytes32 media, uint256 deadline) view returns (bytes32)',
  'event Issued(bytes32 indexed operationId, address indexed issuer, address indexed token, bytes32 metadataHash, bytes32 mediaHash)',
  'event TokenMetadataUpdated(address indexed token, address indexed issuer, bytes32 metadataHash)',
  'event LaunchPauseUpdated(bool paused)',
  'event MediaAttestorUpdated(address indexed oldAttestor, address indexed newAttestor)',
  'event MetadataBaseUriUpdated(string newBaseUri)',
  'event SniperProtectionUpdated(uint32 windowSeconds, uint16 maxFeeBps)',
  'event AdminUpdated(address indexed oldAdmin, address indexed newAdmin)',
] as const;

const curveFragments = [
  'function token() view returns (address)',
  'function issuer() view returns (address)',
  'function launchFactory() view returns (address)',
  'function manager() view returns (address)',
  'function usdc() view returns (address)',
  'function escrow() view returns (address)',
  'function router() view returns (address)',
  'function platform() view returns (address)',
  'function hook() view returns (address)',
  'function virtualUsdc() view returns (uint256)',
  'function graduationFee() view returns (uint256)',
  'function targetPrincipal() view returns (uint256)',
  'function VIRTUAL_USDC() view returns (uint256)',
  'function VIRTUAL_TOKENS() view returns (uint256)',
  'function SALE() view returns (uint256)',
  'function LP_TOKENS() view returns (uint256)',
  'function BASE_FEE_BPS() view returns (uint16)',
  'function launchedAt() view returns (uint64)',
  'function sniperWindowSeconds() view returns (uint32)',
  'function maxSniperFeeBps() view returns (uint16)',
  'function currentBuyFeeBps() view returns (uint16)',
  'function reserve() view returns (uint256)',
  'function inventory() view returns (uint256)',
  'function launched() view returns (bool)',
  'function graduated() view returns (bool)',
  'function initialSqrtPriceX96() view returns (uint160)',
  'function initialLiquidity() view returns (uint128)',
  'function lpUsdc() view returns (uint256)',
  'function lpTokens() view returns (uint256)',
  'function lpUsdcDust() view returns (uint256)',
  'function lpTokenDust() view returns (uint256)',
  'function poolKey() view returns ((address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks) key)',
  'function quoteBuy(uint256 budget) view returns ((uint256 principal, uint256 fee, uint256 tokens, uint256 refund))',
  'function quoteBuyAtFee(uint256 budget, uint16 feeBps) view returns ((uint256 principal, uint256 fee, uint256 tokens, uint256 refund))',
  'function quoteSell(uint256 amount) view returns (uint256 gross, uint256 fee, uint256 net)',
  'event Launched(bytes32 indexed requestId, address indexed token, address indexed issuer)',
  'event CurveTrade(address indexed wallet, bool buying, uint256 principal, uint256 fee, uint16 feeBps, uint256 tokenAmount, uint256 refund, uint256 issuerReward, uint256 referralPoolAmount, uint256 platformAmount, uint256 reserveAfter, uint256 inventoryAfter)',
  'event Graduated(bytes32 indexed poolId, address indexed token, uint160 sqrtPriceX96, uint128 liquidity, uint256 usdcSeeded, uint256 tokensSeeded, uint256 usdcDust, uint256 tokenDust, uint256 graduationFee)',
] as const;

const routerFragments = [
  'function factory() view returns (address)',
  'function manager() view returns (address)',
  'function usdc() view returns (address)',
  'function usdcClaimId() view returns (uint256)',
  'function hook() view returns (address)',
  'function escrow() view returns (address)',
  'function admin() view returns (address)',
  'function timelock() view returns (address)',
  'function platform() view returns (address)',
  'function swapPaused() view returns (bool)',
  'function spotPrice(address token) view returns (uint160 sqrtPriceX96)',
  'function poolIdentity(address token) view returns ((address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks) key, bytes32 poolId, address curve, address issuer)',
  'function quoteBuy(address token, address wallet, uint256 budget) returns ((bool isMarket, uint256 amountIn, uint256 principal, uint256 fee, uint16 feeBps, uint256 refund, uint256 amountOut))',
  'function quoteSell(address token, address wallet, uint256 amount) returns ((bool isMarket, uint256 amountIn, uint256 principal, uint256 fee, uint16 feeBps, uint256 refund, uint256 amountOut))',
  'function quoteBuyWithImpact(address token, address wallet, uint256 budget) returns ((bool isMarket, uint256 amountIn, uint256 principal, uint256 fee, uint16 feeBps, uint256 refund, uint256 amountOut, uint256 spotPriceX18, uint256 executionPriceX18, uint256 postPriceX18, uint16 priceImpactBps, uint256 poolUsdcLiquidity, uint64 sniperWindowEndsAt))',
  'function quoteSellWithImpact(address token, address wallet, uint256 amount) returns ((bool isMarket, uint256 amountIn, uint256 principal, uint256 fee, uint16 feeBps, uint256 refund, uint256 amountOut, uint256 spotPriceX18, uint256 executionPriceX18, uint256 postPriceX18, uint16 priceImpactBps, uint256 poolUsdcLiquidity, uint64 sniperWindowEndsAt))',
  'event MarketTrade(bytes32 indexed poolId, address indexed wallet, address indexed token, bool buying, uint256 amountIn, uint256 amountOut)',
  'event SwapPauseUpdated(bool paused)',
  'event AdminUpdated(address indexed oldAdmin, address indexed newAdmin)',
] as const;

export const hookFragments = [
  'function factory() view returns (address)',
  'function manager() view returns (address)',
  'function usdc() view returns (address)',
  'function usdcClaimId() view returns (uint256)',
  'function escrow() view returns (address)',
  'function router() view returns (address)',
  'function platform() view returns (address)',
  'function HOOK_MODE_ROUTER_DIRECT() view returns (uint8)',
  'function MIN_COMPOUND_USDC() view returns (uint256)',
  'function MAX_COMPOUND_USDC_PER_CALL() view returns (uint256)',
  'function MIN_TWAP_WINDOW() view returns (uint32)',
  'function poolSeeded(bytes32 poolId) view returns (bool)',
  'function poolSeededBlock(bytes32 poolId) view returns (uint64)',
  'function initialPoolLiquidity(bytes32 poolId) view returns (uint128)',
  'function compoundedLiquidity(bytes32 poolId) view returns (uint128)',
  'function lpCompoundingUsdc(bytes32 poolId) view returns (uint256)',
  'function lpCompoundingToken(bytes32 poolId) view returns (uint256)',
  'function totalLockedLiquidity(bytes32 poolId) view returns (uint128)',
  'event OfficialLiquiditySeeded(bytes32 indexed poolId, address indexed token, uint128 liquidity, uint256 usdcSeeded, uint256 tokensSeeded)',
  'event LiquidityCompounded(bytes32 indexed poolId, address indexed token, uint128 liquidityAdded, uint256 usdcUsed, uint256 tokensUsed)',
  'event SettledTrade(bytes32 indexed poolId, address indexed token, address indexed wallet, bool authenticated, bool buying, uint256 principal, uint256 fee, uint256 lpRetentionAmount, uint256 issuerAmount, uint256 referralPoolAmount, uint256 platformAmount, uint256 walletInput, uint256 walletOutput)',
] as const;

const escrowFragments = [
  'function factory() view returns (address)',
  'function manager() view returns (address)',
  'function usdc() view returns (address)',
  'function usdcClaimId() view returns (uint256)',
  'function timelock() view returns (address)',
  'function admin() view returns (address)',
  'function platform() view returns (address)',
  'function voucherSigner() view returns (address)',
  'function guardian() view returns (address)',
  'function referralPaused() view returns (bool)',
  'function minReferralReserve() view returns (uint256)',
  'function creatorClaimable(address issuer) view returns (uint256)',
  'function tokenCreatorAccrued(address token) view returns (uint256)',
  'function totalCreatorClaimable() view returns (uint256)',
  'function referralPoolBalance() view returns (uint256)',
  'function referralClaimed(address wallet) view returns (uint256)',
  'function totalReferralClaimed() view returns (uint256)',
  'function platformClaimable() view returns (uint256)',
  'function totalEscrowedObligations() view returns (uint256)',
  'function totalBacking() view returns (uint256)',
  'function DOMAIN_SEPARATOR() view returns (bytes32)',
  'function voucherDigest(address wallet, uint256 cumulativeTotal, uint256 deadline) view returns (bytes32)',
  'event CreatorFeeAccrued(address indexed token, address indexed issuer, uint256 amount)',
  'event FeeEscrowAccrued(address indexed token, address indexed issuer, bool isMarket, uint256 creatorAmount, uint256 referralPoolAmount, uint256 platformAmount)',
  'event GraduationFeeAccrued(address indexed token, uint256 amount)',
  'event RewardClaimed(address indexed wallet, uint256 creatorAmount, uint256 referralAmount, uint256 totalAmount)',
  'event PlatformFeeClaimed(address indexed platform, uint256 amount)',
  'event ReferralSurplusSwept(uint256 amount)',
  'event PlatformUpdated(address indexed oldPlatform, address indexed newPlatform)',
  'event VoucherSignerUpdated(address indexed oldSigner, address indexed newSigner)',
  'event GuardianUpdated(address indexed oldGuardian, address indexed newGuardian)',
  'event ReferralPauseUpdated(bool paused, address indexed actor)',
  'event MinReferralReserveUpdated(uint256 oldReserve, uint256 newReserve)',
] as const;

const tokenFragments = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)',
  'function balanceOf(address owner) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function nonces(address owner) view returns (uint256)',
  'function DOMAIN_SEPARATOR() view returns (bytes32)',
  'function PERMIT_TYPEHASH() view returns (bytes32)',
  'function factory() view returns (address)',
  'function poolManager() view returns (address)',
  'function curve() view returns (address)',
  'function contractURI() view returns (string)',
  'function tokenURI() view returns (string)',
  'event Transfer(address indexed from, address indexed to, uint256 amount)',
  'event Approval(address indexed owner, address indexed spender, uint256 amount)',
] as const;

export const erc20Fragments = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)',
  'function balanceOf(address owner) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'event Transfer(address indexed from, address indexed to, uint256 value)',
  'event Approval(address indexed owner, address indexed spender, uint256 value)',
] as const;

export const poolManagerFragments = [
  'function balanceOf(address owner, uint256 id) view returns (uint256)',
  'event Swap(bytes32 indexed id, address indexed sender, int128 amount0, int128 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick, uint24 fee)',
  'event Transfer(address indexed from, address indexed to, uint256 indexed id, uint256 value)',
  'event Approval(address indexed owner, address indexed spender, uint256 indexed id, uint256 value)',
] as const;

export const hatchFactoryAbi = parseAbi(factoryFragments) satisfies Abi;
export const hatchCurveAbi = parseAbi(curveFragments) satisfies Abi;
export const flixRouterAbi = parseAbi(routerFragments) satisfies Abi;
export const issuanceHookAbi = parseAbi(hookFragments) satisfies Abi;
export const flixFeeEscrowAbi = parseAbi(escrowFragments) satisfies Abi;
export const hatchTokenAbi = parseAbi(tokenFragments) satisfies Abi;
export const erc20Abi = parseAbi(erc20Fragments) satisfies Abi;
export const poolManagerAbi = parseAbi(poolManagerFragments) satisfies Abi;

/** Every event the protocol can emit, in one ABI, for receipt decoding. */
export const protocolEventAbi: readonly AbiEvent[] = [
  ...hatchFactoryAbi,
  ...hatchCurveAbi,
  ...flixRouterAbi,
  ...issuanceHookAbi,
  ...flixFeeEscrowAbi,
  ...hatchTokenAbi,
  ...poolManagerAbi,
].filter((item) => item.type === 'event') as readonly AbiEvent[];
