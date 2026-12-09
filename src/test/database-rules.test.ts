import { describe, expect, it } from "vitest";
import { DATABASE_DEFAULTS, isMovieCollection } from "@/lib/database-config";
import { canCutOver, firestoreFields, recordRow } from "@/lib/database-rules";
import { fromFirestoreFields } from "@/lib/firestore-rest";

describe("database migration rules", () => {
  it("uses the owner's supplied database URL and publishable key", () => {
    expect(DATABASE_DEFAULTS.url).toBe("https://jpjcvxbploipsattacvv.supabase.co");
    expect(DATABASE_DEFAULTS.publishableKey).toBe("sb_publishable_Dt6z2E9StZ0YD_341Zxfww_hO6hJLAa");
  });
  it("never routes Firebase login or unrelated tables into the movie store", () => {
    expect(isMovieCollection("media")).toBe(true);
    expect(isMovieCollection("episodes")).toBe(true);
    expect(isMovieCollection("profiles")).toBe(false);
    expect(isMovieCollection("auth.users")).toBe(false);
  });
  it("keeps original movie IDs, URLs, and nested fields", () => {
    const original = { title: "Luo Movie", video_url: "https://cdn.example/full.mp4", tags: ["Luo", "Action"], metadata: { year: 2026 }, published: false };
    const row = recordRow({ id: "original-firebase-id", data: original });
    expect(fromFirestoreFields(firestoreFields(row))).toEqual({ ...original, id: "original-firebase-id" });
  });
  it("cannot switch movies before every episode has been copied", () => {
    expect(canCutOver([{ collection: "media", completed: true }], "media")).toBe(false);
    expect(canCutOver([{ collection: "media", completed: true }, { collection: "episodes", completed: false }], "media")).toBe(false);
    expect(canCutOver([{ collection: "media", completed: true }, { collection: "episodes", completed: true }], "media")).toBe(true);
  });
});