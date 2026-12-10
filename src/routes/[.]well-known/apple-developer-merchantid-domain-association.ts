import { createFileRoute } from "@tanstack/react-router";

/**
 * Apple Pay domain file for Whop's wallet buttons (the exact file Whop gives for this site).
 * Kept inline so it serves on every deployment without any outside request.
 */
const FILE =
  "7b2276657273696f6e223a312c227073704964223a2236343641384242363234393134464232453835354239443531364642353530333338314132444446383545414643463630323336443830413044434235334632222c22637265617465644f6e223a313736303636343737373433327d";

export const Route = createFileRoute("/.well-known/apple-developer-merchantid-domain-association")({
  server: {
    handlers: {
      GET: () =>
        new Response(FILE, {
          headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*" },
        }),
      HEAD: () => new Response(null, { headers: { "Content-Type": "text/plain; charset=utf-8" } }),
    },
  },
});
