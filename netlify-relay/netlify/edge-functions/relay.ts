// MOVIE MAX fast movie relay — Netlify Edge Function (Deno runtime).
// No build, no dependencies. Movie bytes are never buffered or truncated.
//
// Deploy: drag the netlify-relay folder or ZIP to https://app.netlify.com/drop
// The root must answer "missing u". Add the address in MOVIE MAX admin →
// Settings → Movie relay → Save and test.

const ALLOWED =
  /(^|\.)(aoneroom\.com|mzfi\.me|movieboxhd\.net|moviebox\.ph|hakunaymatata\.com|inmoviebox\.com|tesomovies-new\.b-cdn\.net|tesomovies\.com)$/;
// Teso poster CDN blocks unknown referers; it accepts requests without one.
const NO_REFERER = /(^|\.)(tesomovies-new\.b-cdn\.net|tesomovies\.com)$/;

// Preserve MovieBox's web request exactly, including unlocked-quality headers.
const PASS = [
  "authorization",
  "referer",
  "user-agent",
  "content-type",
  "accept",
  "accept-language",
  "x-client-info",
  "x-request-lang",
  "x-no-high-risk-restrict",
  "x-vip-restrict",
  "x-source",
  "sec-ch-ua",
  "sec-ch-ua-mobile",
  "sec-ch-ua-platform",
  "sec-fetch-dest",
  "sec-fetch-mode",
  "sec-fetch-site",
  "range",
  "if-range",
  "if-none-match",
  "if-modified-since",
];

const EXPOSE = [
  "content-type",
  "content-length",
  "content-range",
  "accept-ranges",
  "etag",
  "last-modified",
  "content-disposition",
  "x-user",
];

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, HEAD, POST, OPTIONS",
  "access-control-allow-headers": "Range, If-Range, Content-Type, Authorization, Referer, User-Agent, X-Client-Info, X-Request-Lang, X-VIP-Restrict, X-No-High-Risk-Restrict, X-Source",
  "access-control-expose-headers": EXPOSE.join(", "),
  "access-control-max-age": "86400",
};

function refuse(text: string, status: number): Response {
  return new Response(text, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      ...CORS,
    },
  });
}

export default async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (!["GET", "HEAD", "POST"].includes(request.method)) {
    return refuse("method not allowed", 405);
  }

  const raw = new URL(request.url).searchParams.get("u");
  if (!raw || raw.length > 2000) return refuse("missing u", 400);

  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return refuse("missing u", 400);
  }
  if (target.protocol !== "https:" || !ALLOWED.test(target.hostname)) {
    return refuse("host not allowed", 403);
  }

  const headers = new Headers();
  for (const key of PASS) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }
  if (NO_REFERER.test(target.hostname)) {
    headers.delete("referer");
    headers.delete("sec-fetch-site");
  }
  // Avoid upstream compression work and preserve exact media byte offsets.
  headers.set("accept-encoding", "identity");

  const isRead = request.method === "GET" || request.method === "HEAD";
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      // Only tiny JSON POST bodies are buffered; movie GETs start immediately.
      body: isRead ? null : await request.arrayBuffer(),
      redirect: "follow",
      // Closing/pausing the viewer cancels the upstream transfer too. This
      // prevents abandoned movies consuming the relay's free bandwidth.
      signal: request.signal,
    });
  } catch (error) {
    if (request.signal.aborted) return refuse("client disconnected", 499);
    const why = error instanceof Error ? error.message : String(error);
    return refuse(`relay error: ${why}`, 502);
  }

  const out = new Headers();
  for (const key of EXPOSE) {
    const value = upstream.headers.get(key);
    if (value) out.set(key, value);
  }
  if (!out.has("content-type")) out.set("content-type", "application/json");
  for (const [key, value] of Object.entries(CORS)) out.set(key, value);

  // Return headers as soon as they arrive and stream upstream.body directly.
  // Range, If-Range, Content-Length and Content-Range survive every seek.
  return new Response(upstream.body, { status: upstream.status, headers: out });
};

export const config = { path: "/*" };
