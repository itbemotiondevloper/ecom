export const adminStatuses = ["invited", "active", "suspended", "disabled"] as const;
export type AdminStatus = (typeof adminStatuses)[number];
