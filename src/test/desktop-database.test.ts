import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  cached: null as null | { subscriptions: unknown; roles: unknown },
  lookedUp: [] as string[],
  ready: false,
}));

vi.mock("@/lib/database.server", () => ({
  databaseReady: async () => state.ready,
  databaseClient: () => ({ from: () => ({
    select: () => ({ eq: (_column: string, uid: string) => {
      state.lookedUp.push(uid);
      return {
        maybeSingle: async () => ({ data: state.cached, error: null }),
        order: () => ({ limit: async () => ({ data: [], error: null }) }),
      };
    } }),
    upsert: vi.fn().mockResolvedValue({ error: null }),
  }) }),
}));

beforeEach(() => {
  vi.resetModules();
  state.cached = null;
  state.lookedUp = [];
  state.ready = false;
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { status: "RESOURCE_EXHAUSTED" } }), { status: 429 })));
});
afterEach(() => vi.unstubAllGlobals());

describe("private desktop account database fallback", () => {
  it("reads only the verified Firebase UID and retains a verified active subscription on quota days", async () => {
    const subscription = { fields: { status: { stringValue: "active" }, plan_name: { stringValue: "Monthly VIP" }, expires_at: { stringValue: "2026-12-20T00:00:00Z" } } };
    state.cached = { subscriptions: [subscription], roles: [] };
    const { desktopAccountRecords } = await import("@/lib/desktop-database.server");
    const result = await desktopAccountRecords("firebase-user-123", "test-token");
    expect(result.subsResult).toEqual({ ok: true, docs: [subscription] });
    expect(state.lookedUp).toEqual(["firebase-user-123"]);
  });
  it("does not turn an empty uncopied database into revoked membership", async () => {
    const { desktopAccountRecords } = await import("@/lib/desktop-database.server");
    const result = await desktopAccountRecords("firebase-user-123", "test-token");
    expect(result.subsResult.ok).toBe(false);
    expect(result.rolesResult.ok).toBe(false);
  });
});