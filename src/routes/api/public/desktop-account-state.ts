import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/desktop-account-state")({
  server: { handlers: { GET: async ({ request }) => {
    const { verifyUploader } = await import("@/lib/r2-upload.server");
    const who = await verifyUploader(request);
    const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    const headers = { "cache-control": "private, no-store" };
    if (!who || !token) return Response.json({ error: "Please sign in again." }, { status: 401, headers });
    try {
      const { desktopAccountRecords } = await import("@/lib/desktop-database.server");
      return Response.json(await desktopAccountRecords(who.uid, token), { headers });
    } catch {
      return Response.json({ error: "Account verification is temporarily unavailable." }, { status: 503, headers });
    }
  } } },
});