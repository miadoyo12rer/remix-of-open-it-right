import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  fetchDetails,
  fetchHome,
  fetchHomeFeed,
  fetchMostTrending,
  fetchRelated,
  fetchSources,
  fetchFiltered,
  MOVIEBOX_FILTERS,
  getDetailPath,
  searchCatalog,
  type StreamSource,
} from "@/lib/moviebox";
import { resolveWatchId } from "@/lib/watch-links";
import { loadNaraboxCatalog } from "@/lib/narabox.functions";
import { cleanNaraboxTitle, type NaraboxItem } from "@/lib/narabox";
import { listCollection } from "@/lib/firestore-rest";
import { toEpisode, toTitle, type LuoTitle } from "@/lib/luo";
import { checkApiAccess } from "@/lib/api-token";
import { CATEGORIES, findCategory, isAdultItem } from "@/lib/categories";

/**
 * MOVIE MAX public content API (read-only, JSON, CORS-open).
 * Everything is served from this site's own domain; play/download/subtitle
 * links point back to /api/public/movie, /api/public/stream, /api/public/subtitle.
 * Every data endpoint needs the admin-created API token (see src/lib/api-token.ts).
 * Full reference: src/content/moviemax-api.md (shown on /doc)
 */

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "Content-Type, Authorization, X-API-Key",
  "access-control-max-age": "86400",
  "access-control-expose-headers": "X-RateLimit-Limit, X-RateLimit-Remaining, X-Quota-Limit, X-Quota-Used, X-Quota-Remaining, X-Plan, Retry-After",
};

class ApiError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const json = (data: unknown, maxAge = 120) =>
  Response.json(
    { ok: true, data },
    { headers: { ...cors, "cache-control": `private, max-age=${maxAge}`, vary: "Authorization, X-API-Key" } },
  );
const fail = (message: string, status: number) =>
  Response.json({ ok: false, error: message }, { status, headers: cors });

const num = (v: string | null, def: number, min: number, max: number) => {
  const n = v == null || v === "" ? def : Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new ApiError(`Invalid number: ${v}`);
  return n;
};
const digits = (v: string | undefined, what: string) => {
  if (!v || !/^\d{1,80}$/.test(v)) throw new ApiError(`Invalid ${what}`);
  return v;
};

const fileName = (s: string) => (s.replace(/[^\w\s.()-]+/g, "").trim().replace(/\s+/g, "-") || "moviemax").slice(0, 90);

/* ---------------- MovieBox (English) ---------------- */

function sourceLinks(origin: string, id: string, se: number, ep: number, title: string, s: StreamSource, detailPath?: string) {
  const base = new URLSearchParams({
    subjectId: id,
    se: String(se > 0 ? se : 0),
    ep: String(se > 0 ? Math.max(1, ep) : 0),
    resourceId: s.id,
    res: String(s.resolution || 0),
  });
  if (detailPath) base.set("detailPath", detailPath);
  const dl = new URLSearchParams(base);
  dl.set("dl", `${fileName(`${title}${se > 0 ? ` S${se}E${ep}` : ""} ${s.resolution}p`)}.mp4`);
  return {
    resourceId: s.id,
    resolution: s.resolution,
    codec: s.codec,
    bytes: s.bytes,
    size: s.size,
    promo: s.promo,
    playUrl: `${origin}/api/public/v1/media/movie?${base}`,
    downloadUrl: `${origin}/api/public/v1/media/movie?${dl}`,
    subtitles: s.captions.map((c) => {
      const base = `${origin}/api/public/v1/media/subtitle?url=${encodeURIComponent(c.url)}`;
      const name = `${fileName(title)}-${fileName(c.label)}`;
      const vttDownloadUrl = `${base}&format=vtt&dl=${encodeURIComponent(`${name}.vtt`)}`;
      const srtDownloadUrl = `${base}&format=srt&dl=${encodeURIComponent(`${name}.srt`)}`;
      return {
        label: c.label,
        url: base,
        downloadUrl: vttDownloadUrl,
        vttDownloadUrl,
        srtDownloadUrl,
      };
    }),
  };
}

const withLinks = <T extends { id: string }>(i: T, origin: string) => ({
  ...i,
  detailUrl: `${origin}/api/public/v1/moviebox/title/${i.id}`,
  sourcesUrl: `${origin}/api/public/v1/moviebox/sources/${i.id}?se=0&ep=0`,
});

/** Our own site categories (same as the website sidebar), served from real MovieBox search. */
async function categories(parts: string[], q: URLSearchParams, origin: string) {
  const [slug] = parts;
  const list = CATEGORIES.filter((c) => c.slug !== "home" && !c.adult);
  if (!slug) return json(list.map((c) => ({ slug: c.slug, label: c.label, type: c.type ?? "all", url: `${origin}/api/public/v1/categories/${c.slug}?page=1` })), 86400);
  const c = findCategory(slug);
  if (!c || c.adult || c.slug === "home") throw new ApiError("Unknown category", 404);
  const p = num(q.get("page"), 1, 1, 500);
  if (c.type) {
    // Typed categories (movies, series, TV) use MovieBox's real filter so pages are full.
    const g = MOVIEBOX_FILTERS.genres.find((x) => x.toLowerCase() === c.keyword.toLowerCase());
    const r = await fetchFiltered({ type: c.type, genre: g, sort: "Hottest", page: p, perPage: 24 });
    return json({ category: c.slug, label: c.label, page: p, hasMore: r.hasMore, items: r.items.filter((i) => !isAdultItem(i)).map((i) => withLinks(i, origin)) }, 300);
  }
  const words = c.keywords?.length ? c.keywords : [c.keyword];
  const word = words[(p - 1) % words.length]!;
  const r: any = await searchCatalog(word, Math.floor((p - 1) / words.length) + 1);
  const raw: any[] = Array.isArray(r) ? r : (r?.items ?? []);
  const items = raw.filter((i) => !isAdultItem(i) && (!c.type || !i.type || i.type === c.type)).map((i) => withLinks(i, origin));
  return json({ category: c.slug, label: c.label, page: p, items }, 300);
}

async function moviebox(parts: string[], q: URLSearchParams, origin: string) {
  const [action, rawId] = parts;
  switch (action) {
    case "home":
      return json(await fetchHome(), 300);
    case "feed":
      return json(await fetchHomeFeed(num(q.get("page"), 0, 0, 100_000)), 300);
    case "trending":
      return json(await fetchMostTrending(), 300);
    case "search": {
      const term = (q.get("q") ?? "").trim();
      if (!term || term.length > 120) throw new ApiError("Missing q");
      return json(await searchCatalog(term, num(q.get("page"), 1, 1, 500)), 300);
    }
    case "title": {
      if (!rawId) throw new ApiError("Missing id");
      const id = /^\d+$/.test(rawId) ? rawId : await resolveWatchId(rawId, searchCatalog);
      const d = await fetchDetails(id);
      return json({ ...d, detailPath: getDetailPath(id) ?? null }, 600);
    }
    case "sources": {
      const id = digits(rawId, "id");
      const se = num(q.get("se"), 0, 0, 10_000);
      const ep = num(q.get("ep"), 0, 0, 100_000);
      const detailPath = q.get("detailPath") ?? getDetailPath(id);
      const title = q.get("title") ?? (await fetchDetails(id).then((d) => d.title).catch(() => "moviemax"));
      const sources = await fetchSources(id, se, ep, detailPath ?? undefined);
      // Short-lived: source lists are re-signed upstream; play/download links themselves stay valid.
      return json(
        sources
          .sort((a, b) => b.resolution - a.resolution)
          .map((s) => sourceLinks(origin, id, se, ep, title, s, detailPath ?? undefined)),
        20,
      );
    }
    case "genres":
    case "filters":
      return json({ ...MOVIEBOX_FILTERS, types: Object.keys(MOVIEBOX_FILTERS.types), years: Array.from({ length: 40 }, (_, i) => String(new Date().getFullYear() - i)) }, 86400);
    case "browse": {
      const type = q.get("type") ?? "movie";
      if (!(type in MOVIEBOX_FILTERS.types)) throw new ApiError("type must be movie, series or anime");
      const pick = (k: string, list: string[]) => {
        const v = (q.get(k) ?? "").trim();
        if (!v) return undefined;
        const hit = list.find((x) => x.toLowerCase() === v.toLowerCase());
        if (!hit) throw new ApiError(`Invalid ${k}: see /moviebox/genres`);
        return hit;
      };
      const year = q.get("year") ?? "";
      if (year && !/^\d{4}$/.test(year)) throw new ApiError("Invalid year");
      const r = await fetchFiltered({
        type, genre: pick("genre", MOVIEBOX_FILTERS.genres), country: pick("country", MOVIEBOX_FILTERS.countries),
        year: year || undefined, sort: pick("sort", MOVIEBOX_FILTERS.sorts),
        page: num(q.get("page"), 1, 1, 10_000), perPage: num(q.get("per_page"), 24, 1, 48),
      });
      return json({ ...r, items: r.items.filter((i) => !isAdultItem(i)).map((i) => withLinks(i, origin)) }, 300);
    }
    case "related": {
      const id = digits(rawId, "id");
      const d = await fetchDetails(id);
      return json(await fetchRelated({ id, title: d.title, genre: d.genre, type: d.type }), 600);
    }
    default:
      throw new ApiError("Unknown MovieBox endpoint", 404);
  }
}

/* ---------------- Luganda (Narabox) ---------------- */

type NbKind = "movies" | "tv-shows";
const nbKind = (v: string | undefined | null): NbKind => {
  if (v === "movies" || v === "tv-shows") return v;
  throw new ApiError("kind must be movies or tv-shows");
};
async function readNarabox(path: string) {
  const res = await fetch(`https://portal.naraboxtv.com/api/v1/${path}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new ApiError("Luganda catalog temporarily unavailable", 502);
  return res.json() as Promise<any>;
}
const stream = (origin: string, url: string | null | undefined, name?: string) =>
  url
    ? {
        playUrl: `${origin}/api/public/v1/media/stream?url=${encodeURIComponent(url)}`,
        downloadUrl: `${origin}/api/public/v1/media/stream?url=${encodeURIComponent(url)}&dl=${encodeURIComponent(`${fileName(name ?? "moviemax")}.mp4`)}`,
      }
    : { playUrl: null, downloadUrl: null };

function narabox(item: NaraboxItem, kind: NbKind, origin: string) {
  const title = cleanNaraboxTitle(item.title);
  return {
    id: item.id,
    source: "narabox",
    kind: kind === "movies" ? "movie" : "series",
    title,
    originalTitle: item.title,
    slug: item.slug,
    description: item.description ?? null,
    poster: item.thumbnail,
    backdrop: item.backdrop ?? null,
    rating: item.rating ?? null,
    year: item.releaseDate?.slice(0, 4) ?? null,
    releaseDate: item.releaseDate ?? null,
    vj: item.vj,
    genre: item.genre ?? [],
    createdAt: item.createdAt ?? null,
    ...(kind === "movies" ? stream(origin, item.videoUrl, title) : {}),
    seasons: item.seasons?.map((s) => ({
      season: s.number,
      title: s.title,
      episodes: s.episodes.map((e) => ({
        id: e.id,
        episode: e.number,
        title: e.title,
        ...stream(origin, e.videoUrl, `${title} S${s.number}E${e.number}`),
      })),
    })),
  };
}

/* ---------------- Uploaded library (Luo / Luganda / Teso) ---------------- */

const LANGS = ["luo", "luganda", "teso"] as const;
async function uploads(): Promise<LuoTitle[]> {
  const rows = await listCollection("media");
  return rows
    .map(toTitle)
    .filter((t) => t.published)
    .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
}
function upload(t: LuoTitle, origin: string) {
  return {
    id: t.id,
    source: "upload",
    language: t.language,
    kind: t.kind === "series" ? "series" : "movie",
    title: t.title,
    description: t.description,
    poster: t.poster_url,
    backdrop: t.backdrop_url,
    vj: t.vj,
    genre: t.genre,
    year: t.year,
    latest: t.latest,
    createdAt: t.created_at,
    ...stream(origin, t.video_url, t.title),
  };
}
async function uploadDetail(id: string, origin: string) {
  const title = (await uploads()).find((t) => t.id === id);
  if (!title) throw new ApiError("Title not found", 404);
  const episodes = (await listCollection("episodes"))
    .map(toEpisode)
    .filter((e) => e.title_id === id && e.video_url)
    .sort((a, b) => a.season - b.season || a.episode - b.episode)
    .map((e) => ({
      id: e.id,
      season: e.season,
      episode: e.episode,
      name: e.name,
      ...stream(origin, e.video_url, `${title.title} S${e.season}E${e.episode}`),
    }));
  return { ...upload(title, origin), episodes };
}
const hasGenre = (g: unknown, want: string | null) => {
  const w = (want ?? "").trim().toLowerCase();
  if (!w) return true;
  const list = Array.isArray(g) ? g : String(g ?? "").split(/[,·]/);
  return list.some((x) => String((x as any)?.name ?? x).trim().toLowerCase() === w);
};
function page<T>(items: T[], q: URLSearchParams) {
  const p = num(q.get("page"), 1, 1, 100_000);
  const per = num(q.get("per_page"), 50, 1, 500);
  return { items: items.slice((p - 1) * per, p * per), page: p, perPage: per, total: items.length, lastPage: Math.max(1, Math.ceil(items.length / per)) };
}

async function library(lang: (typeof LANGS)[number], parts: string[], q: URLSearchParams, origin: string) {
  const [action, a, b] = parts;
  if (lang === "luganda" && (!action || action === "list")) {
    // Luganda comes live from the Narabox API (no database quota); uploaded
    // Luganda titles are added on page 1 when the uploads library answers.
    const kind = nbKind(q.get("kind") === "series" ? "tv-shows" : (q.get("kind") ?? "movies"));
    const p = num(q.get("page"), 1, 1, 100_000);
    const per = num(q.get("per_page"), 50, 1, 100);
    const [nb, up] = await Promise.allSettled([
      readNarabox(`${kind}?page=${p}&per_page=${per}&sort=latest&order=desc`),
      p === 1 ? uploads() : Promise.resolve([] as LuoTitle[]),
    ]);
    if (nb.status === "rejected" && up.status === "rejected") throw nb.reason;
    const nbItems = nb.status === "fulfilled" ? (nb.value.data as NaraboxItem[]).map((i) => ({
      ...narabox(i, kind, origin), language: "luganda",
      detailUrl: `${origin}/api/public/v1/luganda/narabox/${kind}/${i.id}`,
    })) : [];
    const wantSeries = kind === "tv-shows";
    const upItems = up.status === "fulfilled"
      ? up.value.filter((t) => t.language === "luganda" && (t.kind === "series") === wantSeries).map((t) => ({
          ...upload(t, origin), detailUrl: `${origin}/api/public/v1/luganda/title/${t.id}`,
        }))
      : [];
    const meta = nb.status === "fulfilled" ? nb.value.meta : null;
    return json({
      items: [...upItems, ...nbItems].filter((i) => hasGenre(i.genre, q.get("genre"))),
      page: p,
      perPage: per,
      total: (meta?.total ?? 0) + upItems.length,
      lastPage: meta?.last_page ?? 1,
    }, 300);
  }
  if (!action || action === "list") {
    const list = (await uploads()).filter((t) => t.language === lang);
    const term = (q.get("q") ?? "").toLowerCase().trim();
    const vj = (q.get("vj") ?? "").toLowerCase().trim();
    const filtered = list.filter(
      (t) => (!term || t.title.toLowerCase().includes(term)) && (!vj || (t.vj ?? "").toLowerCase().includes(vj)) && hasGenre(t.genre, q.get("genre")),
    );
    return json(page(filtered.map((t) => upload(t, origin)), q), 120);
  }
  if (action === "title") return json(await uploadDetail(a ?? "", origin), 120);
  if (lang === "luganda" && action === "narabox") {
    // /luganda/narabox?kind=movies&page=1   |   /luganda/narabox/{kind}/{id}
    if (a && b) {
      const kind = nbKind(a);
      digits(b, "id");
      const r = await readNarabox(`${kind}/${b}`);
      const item = (r.data ?? r) as NaraboxItem;
      if (!item?.id) throw new ApiError("Title not found", 404);
      return json(narabox(item, kind, origin), 300);
    }
    const kind = nbKind(q.get("kind") ?? "movies");
    const p = num(q.get("page"), 1, 1, 1000);
    const per = num(q.get("per_page"), 50, 1, 100);
    const r = await readNarabox(`${kind}?page=${p}&per_page=${per}&sort=latest&order=desc`);
    return json({ items: (r.data as NaraboxItem[]).map((i) => narabox(i, kind, origin)), meta: r.meta }, 300);
  }
  if (lang === "luganda" && action === "catalog") {
    const c = await loadNaraboxCatalog();
    const card = (k: NbKind) => (i: (typeof c.movies)[number]) => ({
      id: i.id, source: "narabox", kind: k === "movies" ? "movie" : "series", title: cleanNaraboxTitle(i.title),
      poster: i.thumbnail, vj: i.vj, genre: i.genre, year: i.releaseDate?.slice(0, 4) ?? null, createdAt: i.createdAt ?? null,
      detailUrl: `${origin}/api/public/v1/luganda/narabox/${k}/${i.id}`,
    });
    return json({ movies: c.movies.map(card("movies")), series: c.shows.map(card("tv-shows")) }, 300);
  }
  throw new ApiError("Unknown endpoint", 404);
}

/* ---------------- Global search ---------------- */

async function search(q: URLSearchParams, origin: string) {
  const term = (q.get("q") ?? "").trim();
  if (!term || term.length > 120) throw new ApiError("Missing q");
  const lower = term.toLowerCase();
  const [mb, nb, up] = await Promise.allSettled([searchCatalog(term, 1), loadNaraboxCatalog(), uploads()]);
  const match = (s: string) => s.toLowerCase().includes(lower);
  return json(
    {
      query: term,
      moviebox: mb.status === "fulfilled" ? mb.value : [],
      luganda: nb.status === "fulfilled"
        ? [
            ...nb.value.movies.filter((i) => match(i.title)).map((i) => ({ id: i.id, kind: "movie", title: cleanNaraboxTitle(i.title), poster: i.thumbnail, vj: i.vj, detailUrl: `${origin}/api/public/v1/luganda/narabox/movies/${i.id}` })),
            ...nb.value.shows.filter((i) => match(i.title)).map((i) => ({ id: i.id, kind: "series", title: cleanNaraboxTitle(i.title), poster: i.thumbnail, vj: i.vj, detailUrl: `${origin}/api/public/v1/luganda/narabox/tv-shows/${i.id}` })),
          ].slice(0, 60)
        : [],
      uploads: up.status === "fulfilled"
        ? up.value.filter((t) => match(t.title) || match(t.vj ?? "")).slice(0, 60).map((t) => ({ ...upload(t, origin), detailUrl: `${origin}/api/public/v1/${t.language}/title/${t.id}` }))
        : [],
    },
    120,
  );
}

async function protectedMedia(request: Request, origin: string, kind: "movie" | "stream" | "subtitle") {
  const incoming = new URL(request.url);
  const target = new URL(`${origin}/api/public/${kind}`);
  for (const [key, value] of incoming.searchParams) {
    if (!["api_key", "token"].includes(key)) target.searchParams.append(key, value);
  }
  // Run the site's own media handler in-process: on Cloudflare a Worker
  // fetching its own hostname fails with 522, which broke every API video link.
  const mod =
    kind === "movie"
      ? await import("../movie")
      : kind === "stream"
        ? await import("../stream")
        : await import("../subtitle");
  const forwarded = new Headers();
  for (const h of ["range", "if-range", "referer", "user-agent"]) {
    const v = request.headers.get(h);
    if (v) forwarded.set(h, v);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handler = (mod.Route.options as any).server.handlers.GET as (ctx: { request: Request }) => Promise<Response>;
  const upstream = await handler({ request: new Request(target, { headers: forwarded, signal: request.signal }) });
  const headers = new Headers(upstream.headers);
  for (const [key, value] of Object.entries(cors)) headers.set(key, value);
  headers.set("cache-control", "private, no-store");
  headers.set("vary", "Authorization, X-API-Key");
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers });
}

function index(origin: string) {
  const b = `${origin}/api/public/v1`;
  return json({
    name: "MOVIE MAX API",
    version: "v1",
    docs: `${origin}/doc`,
    auth: `Every endpoint below needs an API key from ${origin}/developer (paid developer plan): header 'Authorization: Bearer <key>' or 'X-API-Key: <key>', or query '?api_key=<key>'.`,
    plans: `${origin}/developer`,
    endpoints: {
      search: `${b}/search?q=`,
      moviebox: [`${b}/moviebox/home`, `${b}/moviebox/feed?page=0`, `${b}/moviebox/trending`, `${b}/moviebox/search?q=&page=1`, `${b}/moviebox/title/{id}`, `${b}/moviebox/sources/{id}?se=0&ep=0`, `${b}/moviebox/related/{id}`, `${b}/moviebox/genres`, `${b}/moviebox/browse?type=movie|series|anime&genre=Action&country=&year=&sort=Hottest&page=1`],
      categories: [`${b}/categories`, `${b}/categories/{slug}?page=1`],
      luganda: [`${b}/luganda?page=1`, `${b}/luganda/title/{id}`, `${b}/luganda/narabox?kind=movies&page=1`, `${b}/luganda/narabox/{movies|tv-shows}/{id}`, `${b}/luganda/catalog`],
      luo: [`${b}/luo?page=1`, `${b}/luo/title/{id}`],
      teso: [`${b}/teso?page=1`, `${b}/teso/title/{id}`],
    },
  }, 3600);
}

export const Route = createFileRoute("/api/public/v1/$")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: cors }),
      GET: async ({ request, params }) => {
        const url = new URL(request.url);
        const origin = `${request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "")}://${request.headers.get("x-forwarded-host") ?? url.host}`;
        const parts = z.string().max(400).parse(params._splat ?? "").split("/").filter(Boolean).map(decodeURIComponent);
        try {
          const [area, ...rest] = parts;
          const access = await checkApiAccess(request, cors, origin);
          if (access.denied) return access.denied;
          if (!area) return index(origin);
          if (area === "media") {
            const kind = rest[0];
            if (kind !== "movie" && kind !== "stream" && kind !== "subtitle") return fail("Unknown media endpoint", 404);
            const res = await protectedMedia(request, origin, kind);
            for (const [k, v] of Object.entries(access.headers)) res.headers.set(k, v);
            return res;
          }
          const res =
            area === "search"
              ? await search(url.searchParams, origin)
              : area === "categories"
                ? await categories(rest, url.searchParams, origin)
              : area === "moviebox"
                ? await moviebox(rest, url.searchParams, origin)
                : (LANGS as readonly string[]).includes(area)
                  ? await library(area as (typeof LANGS)[number], rest, url.searchParams, origin)
                  : fail("Unknown endpoint", 404);
          for (const [k, v] of Object.entries(access.headers)) res.headers.set(k, v);
          return res;
        } catch (e) {
          if (e instanceof ApiError) return fail(e.message, e.status);
          console.error("api v1", e);
          return fail(e instanceof Error ? e.message : "Upstream unavailable", 502);
        }
      },
    },
  },
});
