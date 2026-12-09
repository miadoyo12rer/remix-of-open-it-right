import { createFileRoute } from "@tanstack/react-router";

// Server-side pass-through for the public Teso catalogue (read-only actions).
const ACTIONS = new Set(["featured", "latest", "trending", "recommendations", "list", "search", "detail", "seasons", "vjs"]);

export const Route = createFileRoute("/api/public/teso")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        if (!ACTIONS.has(params.get("action") ?? "")) return Response.json({ success: false, message: "Unknown action" }, { status: 400 });
        try {
          const res = await fetch(`https://test.tesomovies.com/api/movies.php?${params}`, { headers: { accept: "application/json", "user-agent": "Mozilla/5.0 MOVIEMAX" } });
          return new Response(await res.text(), {
            status: res.status,
            headers: { "content-type": "application/json; charset=utf-8", "cache-control": res.ok ? "public, max-age=120" : "no-store" },
          });
        } catch {
          return Response.json({ success: false, message: "We couldn't reach Teso Movies" }, { status: 502 });
        }
      },
    },
  },
});
