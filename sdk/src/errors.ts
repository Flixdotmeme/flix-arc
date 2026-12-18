/** Typed errors raised by the read-only SDK. */
export type FlixErrorCode =
  | 'unsupported_token'
  | 'unknown_token'
  | 'not_graduated'
  | 'graduated'
  | 'wrong_network'
  | 'deployment_mismatch'
  | 'rpc_unavailable';

export class FlixError extends Error {
  readonly code: FlixErrorCode;
  readonly details: Readonly<Record<string, unknown>>;

  constructor(code: FlixErrorCode, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = 'FlixError';
    this.code = code;
    this.details = details;
  }
}

export function isFlixError(error: unknown): error is FlixError {
  return error instanceof FlixError;
}
