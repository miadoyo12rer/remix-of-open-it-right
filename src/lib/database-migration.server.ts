import { databaseClient } from "./database.server";
import { fromFirestoreFields } from "./firestore-rest";

const tables = { media: "uploaded_movies", episodes: "uploaded_episodes", luo_subscriptions: "firebase_subscriptions", user_roles: "firebase_user_roles" } as const;

/** Copies one source page; never marks an incomplete source as successfully copied. */
export async function copyDatabasePage(collection: keyof typeof tables, cursor: string, token: string) {
  const url = new URL(`https://firestore.googleapis.com/v1/projects/luo-film-2026/databases/(default)/documents/${collection}`);
  url.searchParams.set("key", "AIzaSyBTSFk7GSITIHQ9WxSdi1BoVvcr4FXuZe0");
  url.searchParams.set("pageSize", "300");
  if (cursor) url.searchParams.set("pageToken", cursor);
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
  if (res.status === 429) throw new Error("Firebase's read quota is exhausted. No cutover was made; retry after the quota resets.");
  if (!res.ok) throw new Error(`Firebase could not supply ${collection} records (${res.status}). Nothing was deleted.`);
  const source = await res.json() as { documents?: { name: string; fields?: Parameters<typeof fromFirestoreFields>[0] }[]; nextPageToken?: string; error?: unknown };
  if (source.error) throw new Error("Firebase returned an incomplete export. No cutover was made.");
  const rows = (source.documents ?? []).map((document) => {
    const id = document.name.split("/").pop();
    if (!id) throw new Error("A source record has no original ID.");
    const body = fromFirestoreFields(document.fields);
    return { id, data: body, ...(collection === "media" || collection === "episodes" ? { deleted: false } : { user_id: String(body["user_id"] ?? id) }) };
  });
  const client = databaseClient(true);
  if (rows.length) {
    // Existing copied rows win on retries, protecting edits made after cutover.
    const { error } = await client.from(tables[collection]).upsert(rows, { ignoreDuplicates: true });
    if (error) throw new Error("Could not copy this page. Firebase originals remain untouched.");
    const { data: verified, error: readError } = await client.from(tables[collection]).select("id").in("id", rows.map((row) => row.id));
    if (readError || verified?.length !== rows.length) throw new Error("Copied records could not be verified. No cutover was made.");
  }
  const cursorOut = source.nextPageToken ?? "";
  if (!cursorOut) {
    const { count, error } = await client.from(tables[collection]).select("id", { count: "exact", head: true });
    if (error) throw new Error("Could not verify the copy count.");
    const { error: stateError } = await client.from("database_migrations").upsert({ collection: collection === "luo_subscriptions" ? "luo_subscriptions" : collection, completed: true, copied_count: count ?? 0 });
    if (stateError) throw new Error("Could not save migration completion.");
  }
  return { cursor: cursorOut, copied: rows.length, complete: !cursorOut };
}
/**
 * Self-healing cutover: when a full Firestore read of uploaded movies succeeds,
 * copy it into the main database and mark it complete, so later reads stop
 * using the Firestore daily quota. Existing database rows always win.
 */
export async function backfillMovieCollection(collection: "media" | "episodes", rows: Record<string, unknown>[]) {

  const client = databaseClient(true);
  const records = rows.map(({ id, ...data }) => ({ id: String(id), data, deleted: false }));
  for (let i = 0; i < records.length; i += 300) {
    const { error } = await client.from(tables[collection]).upsert(records.slice(i, i + 300), { ignoreDuplicates: true });
    if (error) throw new Error("backfill failed");
  }
  const { count, error } = await client.from(tables[collection]).select("id", { count: "exact", head: true });
  if (error || (count ?? 0) < records.length) throw new Error("backfill not verified");
  await client.from("database_migrations").upsert({ collection, completed: true, copied_count: count ?? 0 });
}
