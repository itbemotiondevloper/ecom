import { describe, expect, it } from "vitest";
import { paginationSchema } from "@/lib/api/pagination";

describe("pagination schema", () => {
  it("applies a bounded default page size", () => {
    expect(paginationSchema.parse({})).toEqual({ limit: 25 });
  });

  it("rejects unbounded page sizes", () => {
    expect(paginationSchema.safeParse({ limit: 1000 }).success).toBe(false);
  });

  it("accepts bounded cursors up to the server pagination limit", () => {
    expect(paginationSchema.safeParse({ cursor: "x".repeat(1200) }).success).toBe(true);
    expect(paginationSchema.safeParse({ cursor: "x".repeat(1201) }).success).toBe(false);
  });
});
