import { createFileRoute } from "@tanstack/react-router";
import { DESKTOP_RELEASE, desktopAttachmentHeaders } from "@/lib/desktop-release";

async function installer(request: Request) {
  const headers = new Headers();
  for (const name of ["range", "if-range"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  try {
    const upstream = await fetch(DESKTOP_RELEASE.sourceUrl, { method: request.method, headers });
    if (!upstream.ok && upstream.status !== 416) return Response.json({ error: "The installer is temporarily unavailable." }, { status: 503 });
    const outgoing = new Headers(desktopAttachmentHeaders());
    for (const name of ["content-length", "content-range", "etag", "last-modified"]) {
      const value = upstream.headers.get(name);
      if (value) outgoing.set(name, value);
    }
    return new Response(request.method === "HEAD" ? null : upstream.body, { status: upstream.status, headers: outgoing });
  } catch {
    return Response.json({ error: "The installer is temporarily unavailable." }, { status: 503 });
  }
}

export const Route = createFileRoute("/api/public/desktop-installer")({
  server: { handlers: { GET: ({ request }) => installer(request), HEAD: ({ request }) => installer(request) } },
});