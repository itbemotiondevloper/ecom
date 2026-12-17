import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { GET as listRoles } from "@/app/api/v1/admin/roles/route";
import { canDelegatePermissions, defaultRoles, permissionCatalogue, permissionKeys } from "@/server/security/permissions";
import { issueCsrfToken, verifyCsrf } from "@/server/security/csrf";

process.env.APP_URL = "http://localhost:3000";
process.env.SESSION_COOKIE_SECRET = "unit-test-only-session-secret-32-bytes-minimum";

describe("admin security foundations", () => {
  it("defines the protected Super Admin role with every catalogued permission", () => {
    const role = defaultRoles.find((candidate) => candidate.id === "super-admin");
    expect(role?.permissions).toEqual(permissionKeys);
    expect(permissionCatalogue.length).toBe(permissionKeys.length);
  });

  it("allows delegating only permissions the actor holds, except for Super Admin", () => {
    expect(canDelegatePermissions(new Set(["products.view"]), ["products.view"], false)).toBe(true);
    expect(canDelegatePermissions(new Set(["products.view"]), ["roles.archive"], false)).toBe(false);
    expect(canDelegatePermissions(new Set(), ["not.a.permission"], true)).toBe(false);
    expect(canDelegatePermissions(new Set(), ["roles.archive"], true)).toBe(true);
  });

  it("accepts a CSRF token bound to the expected origin and cookies", () => {
    const token = issueCsrfToken("session:test-binding");
    const request = new NextRequest("http://localhost:3000/api/v1/admin/roles", {
      method: "POST", headers: { origin: "http://localhost:3000", cookie: `bemotion-csrf=${token}`, "x-csrf-token": token },
    });
    expect(() => verifyCsrf(request, "session:test-binding")).not.toThrow();
  });

  it("rejects a CSRF token used with another session or origin", () => {
    const token = issueCsrfToken("session:first");
    const wrongSession = new NextRequest("http://localhost:3000/api/v1/admin/roles", {
      method: "POST", headers: { origin: "http://localhost:3000", cookie: `bemotion-csrf=${token}`, "x-csrf-token": token },
    });
    expect(() => verifyCsrf(wrongSession, "session:second")).toThrow();
    const wrongOrigin = new NextRequest("http://localhost:3000/api/v1/admin/roles", {
      method: "POST", headers: { origin: "https://attacker.example", cookie: `bemotion-csrf=${token}`, "x-csrf-token": token },
    });
    expect(() => verifyCsrf(wrongOrigin, "session:first")).toThrow();
  });

  it("denies anonymous requests to protected administrator APIs", async () => {
    const response = await listRoles(new NextRequest("http://localhost:3000/api/v1/admin/roles"));
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ success: false, error: { code: "UNAUTHENTICATED" } });
  });
});
