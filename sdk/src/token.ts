/**
 * Project tokens: ERC-20 metadata plus the on-chain issuance record.
 */
import type { Address, Hex, PublicClient } from 'viem';
import { hatchCurveAbi, hatchFactoryAbi, hatchTokenAbi } from './abis.ts';
import type { ProtocolDeployment } from './deployments.ts';
import { FlixError } from './errors.ts';

export interface TokenInfo {
  readonly address: Address;
  readonly name: string;
  readonly symbol: string;
  readonly decimals: number;
  readonly totalSupply: bigint;
  readonly contractUri: string;
  readonly curve: Address;
  readonly factory: Address;
  readonly poolManager: Address;
  readonly issuer: Address;
  readonly metadataHash: Hex;
  readonly mediaHash: Hex;
  readonly graduated: boolean;
  /** EIP-2612 nonce of the issuer, useful when building a permit for tests. */
  readonly issuerNonce: bigint;
}

/**
 * Read a project token and prove that the configured factory issued it.
 *
 * Tokens that are not registered in this factory (a token from a different
 * deployment, an unrelated asset or a plain ERC-20) are rejected with
 * `unsupported_token` instead of being routed through the protocol.
 */
export async function readToken(
  client: PublicClient,
  deployment: ProtocolDeployment,
  token: Address,
): Promise<TokenInfo> {
  const curve = await client.readContract({
    address: deployment.factory,
    abi: hatchFactoryAbi,
    functionName: 'curveOf',
    args: [token],
  });
  if (curve === '0x0000000000000000000000000000000000000000') {
    throw new FlixError(
      'unsupported_token',
      `Token ${token} was not issued by the Flix factory ${deployment.factory}`,
      { token, factory: deployment.factory, deployment: deployment.id },
    );
  }
  const isCurve = await client.readContract({
    address: deployment.factory,
    abi: hatchFactoryAbi,
    functionName: 'isCurve',
    args: [curve],
  });
  if (!isCurve) {
    throw new FlixError('unsupported_token', `Curve ${curve} is not registered by the factory`, {
      token,
      curve,
      factory: deployment.factory,
    });
  }

  const [name, symbol, decimals, totalSupply, contractUri, tokenCurve, tokenFactory, poolManager, issuer, metadataHash, mediaHash, curveToken, graduated] =
    await Promise.all([
      client.readContract({ address: token, abi: hatchTokenAbi, functionName: 'name' }),
      client.readContract({ address: token, abi: hatchTokenAbi, functionName: 'symbol' }),
      client.readContract({ address: token, abi: hatchTokenAbi, functionName: 'decimals' }),
      client.readContract({ address: token, abi: hatchTokenAbi, functionName: 'totalSupply' }),
      client.readContract({ address: token, abi: hatchTokenAbi, functionName: 'contractURI' }),
      client.readContract({ address: token, abi: hatchTokenAbi, functionName: 'curve' }),
      client.readContract({ address: token, abi: hatchTokenAbi, functionName: 'factory' }),
      client.readContract({ address: token, abi: hatchTokenAbi, functionName: 'poolManager' }),
      client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'issuerOf', args: [token] }),
      client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'metadataHash', args: [token] }),
      client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'mediaHash', args: [token] }),
      client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'token' }),
      client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'graduated' }),
    ]);

  if (tokenCurve.toLowerCase() !== curve.toLowerCase() || curveToken.toLowerCase() !== token.toLowerCase()) {
    throw new FlixError('deployment_mismatch', `Token ${token} and curve ${curve} do not point at each other`, {
      token,
      curve,
      tokenCurve,
      curveToken,
    });
  }
  if (issuer === '0x0000000000000000000000000000000000000000') {
    throw new FlixError('unsupported_token', `Token ${token} has no issuer registered by the factory`, { token });
  }

  const issuerNonce = await client.readContract({
    address: token,
    abi: hatchTokenAbi,
    functionName: 'nonces',
    args: [issuer],
  });

  return {
    address: token,
    name,
    symbol,
    decimals,
    totalSupply,
    contractUri,
    curve,
    factory: tokenFactory,
    poolManager,
    issuer,
    metadataHash,
    mediaHash,
    graduated,
    issuerNonce,
  };
}
