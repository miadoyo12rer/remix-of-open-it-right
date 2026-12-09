import { databaseClient, databaseReady } from "./database.server";
import { firestoreFields } from "./database-rules";

type FsDocument = { fields?: Record<string, unknown>; name?: string };
type QueryResult = { ok: boolean; docs: FsDocument[] };
let firestorePausedUntil = 0;

async function liveQuery(token: string, collection: string, uid: string): Promise<QueryResult> {
  if (Date.now() < firestorePausedUntil) return { ok: false, docs: [] };
  try {
    const res = await fetch("https://firestore.googleapis.com/v1/projects/luo-film-2026/databases/(default)/documents:runQuery?key=AIzaSyBTSFk7GSITIHQ9WxSdi1BoVvcr4FXuZe0", {
      method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ structuredQuery: { from: [{ collectionId: collection }], where: { fieldFilter: { field: { fieldPath: "user_id" }, op: "EQUAL", value: { stringValue: uid } } } } }),
    });
    if (res.status === 429) firestorePausedUntil = Date.now() + 60000;
    if (!res.ok) return { ok: false, docs: [] };
    const rows = await res.json() as { document?: FsDocument; error?: unknown }[];
    if (!Array.isArray(rows) || rows.some((row) => row.error)) return { ok: false, docs: [] };
    const docs = rows.flatMap((row) => row.document ? [row.document] : []);
    if (collection === "user_roles" && !docs.length) {
      const direct = await fetch(`https://firestore.googleapis.com/v1/projects/luo-film-2026/databases/(default)/documents/user_roles/${encodeURIComponent(uid)}?key=AIzaSyBTSFk7GSITIHQ9WxSdi1BoVvcr4FXuZe0`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
      if (direct.ok) docs.push(await direct.json() as FsDocument);
      else if (direct.status !== 404) return { ok: false, docs: [] };
    }
    return { ok: true, docs };
  } catch { return { ok: false, docs: [] }; }
}

/** UID is supplied by verified Firebase claims, never by a caller-controlled query. */
export async function desktopAccountRecords(uid: string, token: string) {
  const client = databaseClient(true);
  const [subsLive, rolesLive, cached] = await Promise.all([
    liveQuery(token, "luo_subscriptions", uid), liveQuery(token, "user_roles", uid),
    client.from("desktop_account_snapshots").select("subscriptions,roles").eq("user_id", uid).maybeSingle(),
  ]);
  const resolve = async (live: QueryResult, snapshot: unknown, table: string, collection: string): Promise<QueryResult> => {
    if (live.ok) return live;
    if (Array.isArray(snapshot)) return { ok: true, docs: snapshot as FsDocument[] };
    const { data, error } = await client.from(table).select("id,data").eq("user_id", uid).order("id").limit(500);
    if (error) return { ok: false, docs: [] };
    const docs = (data ?? []).map((row) => ({ name: row.id, fields: firestoreFields(row.data) }));
    // An empty uncopied table is an outage, not evidence that access was revoked.
    return { ok: docs.length > 0 || await databaseReady(collection), docs };
  };
  const [subsResult, rolesResult] = await Promise.all([
    resolve(subsLive, cached.data?.subscriptions, "firebase_subscriptions", "luo_subscriptions"),
    resolve(rolesLive, cached.data?.roles, "firebase_user_roles", "user_roles"),
  ]);
  if (subsLive.ok || rolesLive.ok) {
    await client.from("desktop_account_snapshots").upsert({ user_id: uid, checked_at: new Date().toISOString(),
      ...(subsLive.ok ? { subscriptions: subsLive.docs } : {}), ...(rolesLive.ok ? { roles: rolesLive.docs } : {}) });
  }
  return { subsResult, rolesResult, nowMs: Date.now() };
}