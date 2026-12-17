export type AttributeValue = string | number | boolean | string[];
export type Dimensions = { length: number; width: number; height: number };
export type VariantAttribute = { attributeId: string; valueKey: string; label: string };
export type KeyValueRow = { key: string; value: string };

export function toMinorUnits(value: string): number {
  return Math.round((Number(value) || 0) * 100);
}

export function toMajorUnits(value: number | null | undefined): string {
  return value == null ? "" : (value / 100).toFixed(2);
}

export function parseAttributeValue(value: string): AttributeValue {
  const trimmed = value.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    return trimmed.slice(1, -1).split(",").map((item) => item.trim()).filter(Boolean);
  }
  return trimmed;
}

export function rowsToRecord(rows: readonly KeyValueRow[]): Record<string, AttributeValue> {
  return Object.fromEntries(rows.filter((row) => row.key.trim()).map((row) => [row.key.trim(), parseAttributeValue(row.value)]));
}

export function recordToRows(record: Record<string, AttributeValue> | undefined): KeyValueRow[] {
  return Object.entries(record ?? {}).map(([key, value]) => ({ key, value: Array.isArray(value) ? value.join(", ") : String(value) }));
}

export function toDimensions(draft: { length: string; width: string; height: string }): Dimensions | null {
  const values = { length: Number(draft.length) || 0, width: Number(draft.width) || 0, height: Number(draft.height) || 0 };
  return values.length + values.width + values.height === 0 ? null : values;
}

export function variantCombinationKey(attributes: readonly VariantAttribute[]): string {
  return attributes.map((attribute) => `${attribute.attributeId}:${attribute.valueKey}`).sort().join("|");
}
