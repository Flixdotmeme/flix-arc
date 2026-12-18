import { defineChain, type Chain } from 'viem';
import { ARC_TESTNET } from './deployments.ts';

/**
 * Arc Testnet.
 *
 * Arc settles gas in USDC: the native gas asset has 18 decimals while the USDC
 * ERC-20 predeploy used by the protocol has 6. Both are named "USDC", so the SDK
 * never mixes them - every protocol amount in this repository is the 6-decimal
 * ERC-20 balance unless it is explicitly labelled as a gas value.
 */
export const arcTestnet: Chain = defineChain({
  id: ARC_TESTNET.chainId,
  name: ARC_TESTNET.name,
  nativeCurrency: { name: 'USDC', symbol: 'USDC', decimals: 18 },
  rpcUrls: {
    default: { http: [ARC_TESTNET.rpcUrl] },
  },
  blockExplorers: {
    default: { name: 'Arc Testnet Explorer', url: ARC_TESTNET.explorerUrl },
  },
  testnet: true,
});
