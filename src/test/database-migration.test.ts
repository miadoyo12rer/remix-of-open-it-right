import { afterEach, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({ client: vi.fn() }));
vi.mock("@/lib/database.server", () => ({ databaseClient: db.client }));
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

it("never copies or marks a collection complete when Firebase rejects the source read", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429 })));
  const { copyDatabasePage } = await import("@/lib/database-migration.server");
  await expect(copyDatabasePage("media", "", "test-token")).rejects.toThrow("Firebase's read quota is exhausted");
  expect(db.client).not.toHaveBeenCalled();
});