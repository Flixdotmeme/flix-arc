/**
 * The six controlled transactions that make up the published walkthrough.
 *
 * All of them belong to the `demonstration` deployment. They are never mixed
 * with addresses from the `public` deployment: each transaction is verified
 * against the manifest of the deployment that produced it.
 */
import type { Address, Hash } from 'viem';

export type StageId =
  | 'issuance'
  | 'graduation'
  | 'market-trade'
  | 'permit-sell'
  | 'reward-claim'
  | 'compounding';

export interface WalkthroughStage {
  readonly id: StageId;
  readonly title: string;
  /** What the transaction proves, in one sentence. */
  readonly proves: string;
  readonly hash: Hash;
  readonly block: bigint;
}

export const WALKTHROUGH_TOKEN: Address = '0x6E597E7f93B2cD2E8950D82b09d6BE5E291Bde10';
export const WALKTHROUGH_ISSUER: Address = '0x995E67E1d488Bae99977c13eeBeE7F2E8EFa7289';
export const WALKTHROUGH_CURVE: Address = '0x21FBbBF30e45c3033DAfEd175DA6Cc6670981eaa';
export const WALKTHROUGH_POOL_ID: Hash = '0x7a77420d7e4a9295438fd1f8b5603fb3e6bcac61701987e0bd763277d4777e03';

export const WALKTHROUGH_STAGES: readonly WalkthroughStage[] = [
  {
    id: 'issuance',
    title: 'Token issuance',
    proves: 'A video-linked token is created by the factory with an issuer binding and on-chain media commitments, and the issuer buys the first tokens in the same transaction.',
    hash: '0x7f16ac575d61dec22c89e1d75ec02111f9a81cdffbef8357bdd144bdd68c2339',
    block: 77_667_633n,
  },
  {
    id: 'graduation',
    title: 'Liquidity graduation',
    proves: 'The curve fills, returns the unspent budget, takes the graduation fee and seeds a Uniswap v4 pool with locked liquidity in the same transaction.',
    hash: '0x598c0b0455b4c42e4c31489d221dcb5a6cd91f82f3431bf923928997a7d7e1ac',
    block: 77_714_868n,
  },
  {
    id: 'market-trade',
    title: '100 USDC market purchase',
    proves: 'A secondary market buy is settled in USDC with a 0.95% fee split between permanent liquidity, the issuer, the referral pool and the platform.',
    hash: '0xe39e953a35edc64f38c9535e0c67e9455d5cfea34a6ae5883dfaaeeda8c92bf6',
    block: 77_715_089n,
  },
  {
    id: 'permit-sell',
    title: 'Exact-amount permit sell',
    proves: 'A seller who never approved the router signs an EIP-2612 permit for exactly the amount sold, and the router allowance is back to zero afterwards.',
    hash: '0xae066116c68b0d0e3aa55bd320417488e3481e9102fcd1ad6462605ef91f9bd0',
    block: 77_715_333n,
  },
  {
    id: 'reward-claim',
    title: 'Issuer reward claim',
    proves: 'The issuer withdraws the USDC creator fees accumulated by the escrow, with no admin action and no pause switch involved.',
    hash: '0xa74d21b0ae9ec00a584d7d014288261f1efcd2153a49c8555c68dbe5f287d394',
    block: 77_715_677n,
  },
  {
    id: 'compounding',
    title: 'Liquidity compounding',
    proves: 'Retained market fee USDC is converted into additional permanently locked pool liquidity once the protocol threshold is met.',
    hash: '0xfc834491f743e4b9279bbc10cb7df4300cab3d72832b3cac4a2b3cefd95d2018',
    block: 77_716_039n,
  },
];

/**
 * Figures published in the README and documentation, in base units.
 *
 * The verification tools compare these claims against chain state, so a change
 * in the docs that is not backed by the walkthrough fails the build instead of
 * shipping a wrong number.
 */
export const PUBLISHED_FIGURES = {
  marketTrade: {
    walletPaid: 100_000_000n,
    principal: 99_058_940n,
    fee: 941_060n,
    liquidity: 198_117n,
    issuer: 297_176n,
    referralPool: 346_706n,
    platform: 99_061n,
  },
  graduation: {
    reserve: 7_200_000_002n,
    lpUsdc: 7_000_000_002n,
    graduationFee: 200_000_000n,
    lpTokens: 279_999_999_999_999_999_867_638_889n,
    tokenDust: 132_361_111n,
  },
  permitSell: {
    sellAmount: 707_721_638_709_660_553_946_373_422n,
  },
  rewardClaim: {
    claimed: 122_888_087n,
  },
  compounding: {
    budgetBefore: 67_532_522n,
    budgetAfter: 1n,
    usdcUsed: 33_766_260n,
    tokensUsed: 16_635_242_862_621_745_621_791_683n,
    liquidityAdded: 23_700_420_580_315_860n,
  },
} as const;

export function stageById(id: StageId): WalkthroughStage {
  const stage = WALKTHROUGH_STAGES.find((candidate) => candidate.id === id);
  if (!stage) throw new Error(`Unknown walkthrough stage "${id}"`);
  return stage;
}

export function explorerTx(explorerUrl: string, hash: string): string {
  return `${explorerUrl.replace(/\/$/, '')}/tx/${hash}`;
}

export function explorerAddress(explorerUrl: string, address: string): string {
  return `${explorerUrl.replace(/\/$/, '')}/address/${address}`;
}
