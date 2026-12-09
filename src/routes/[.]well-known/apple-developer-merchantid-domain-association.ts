import { createFileRoute } from "@tanstack/react-router";

const SOURCE = "https://whop.com/.well-known/apple-platform-integrator/apple-developer-merchantid-domain-association";

/** Apple Pay domain file for Whop's wallet buttons, served unmodified from Whop. */
export const Route = createFileRoute("/.well-known/apple-developer-merchantid-domain-association")({
  server: {
    handlers: {
      GET: async () => {
        const res = await fetch(SOURCE);
        if (!res.ok) return new Response("Not found", { status: 404 });
        return new Response(await res.arrayBuffer(), {
          headers: { "Content-Type": "text/plain", "Cache-Control": "public, max-age=3600" },
        });
      },
    },
  },
});
