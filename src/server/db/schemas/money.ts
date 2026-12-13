import "server-only";
import { z } from "zod";

export const MAX_MINOR_UNITS = Number.MAX_SAFE_INTEGER;
export const currencyCodeSchema = z.string().regex(/^[A-Z]{3}$/, "Use an ISO 4217 currency code");
export const minorUnitsSchema = z.number().int().min(0).max(MAX_MINOR_UNITS);
export const moneySchema = z.object({ amountMinor: minorUnitsSchema, currency: currencyCodeSchema }).strict();
export type Money = z.infer<typeof moneySchema>;

/** Calculate percentage money with integer basis points and half-up rounding. */
export function percentageOfMinorUnits(amountMinor: number, basisPoints: number): number {
  minorUnitsSchema.parse(amountMinor);
  z.number().int().min(0).max(1_000_000).parse(basisPoints);
  const numerator = BigInt(amountMinor) * BigInt(basisPoints);
  const rounded = (numerator + BigInt(5_000)) / BigInt(10_000);
  const result = Number(rounded);
  if (!Number.isSafeInteger(result)) throw new RangeError("Calculated monetary value exceeds the safe integer range");
  return result;
}

export function addMinorUnits(...amounts: number[]): number {
  const total = amounts.reduce((sum, amount) => sum + BigInt(minorUnitsSchema.parse(amount)), BigInt(0));
  const result = Number(total);
  if (!Number.isSafeInteger(result)) throw new RangeError("Monetary total exceeds the safe integer range");
  return result;
}
