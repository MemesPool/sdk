export type SdkErrorCode =
  | "INVALID_FEE"
  | "DYNAMIC_FEE"
  | "FEE_OUT_OF_RANGE"
  | "FEE_NOT_ON_GRID"
  | "SAME_CURRENCY"
  | "INVALID_TICK"
  | "INVALID_PRICE"
  | "INVALID_RANGE"
  | "INVALID_AMOUNT";

/** Every validation failure in this library is an SdkError with a stable code. */
export class SdkError extends Error {
  readonly code: SdkErrorCode;

  constructor(code: SdkErrorCode, message: string) {
    super(message);
    this.name = "SdkError";
    this.code = code;
  }
}
