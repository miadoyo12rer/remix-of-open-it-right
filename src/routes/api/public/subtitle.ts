import { getMovieRelay, relayRequestUrl } from "@/lib/movie-relay";
import { isWorkerd, socketFetch } from "@/lib/socket-fetch";
import {
  convertSubtitle,
  decodeSubtitle,
  requestedSubtitleFormat,
  subtitleAttachmentName,
  subtitleMimeType,
} from "@/lib/subtitles";
import { createFileRoute } from "@tanstack/react-router";

const ALLOWED_HOSTS = [".aoneroom.com", ".hakunaymatata.com", ".inmoviebox.com"];

export const Route = createFileRoute("/api/public/subtitle")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        const target = params.get("url");
        const filename = params.get("dl");
        const format = requestedSubtitleFormat(params.get("format"), filename);
        if (!target) return new Response("Missing url", { status: 400 });

        let parsed: URL;
        try {
          parsed = new URL(target);
        } catch {
          return new Response("Invalid url", { status: 400 });
        }
        if (parsed.protocol !== "https:" || !ALLOWED_HOSTS.some((h) => parsed.hostname.endsWith(h))) {
          return new Response("Host not allowed", { status: 403 });
        }

        let upstream = isWorkerd()
          ? await socketFetch(parsed.toString(), { headers: { "user-agent": "Mozilla/5.0" } }).catch(() => null)
          : null;
        if (!upstream?.ok) upstream = await fetch(parsed.toString(), { signal: request.signal }).catch(() => null);
        // MovieBox's CDN refuses some hosting networks; retry through the movie relay.
        if (!upstream?.ok) {
          upstream = await fetch(relayRequestUrl(await getMovieRelay(), parsed.toString()), {
            headers: { "user-agent": "Mozilla/5.0" },
            signal: request.signal,
          }).catch(() => null);
        }
        if (!upstream?.ok) return new Response("Subtitle unavailable", { status: 502 });

        const bytes = await upstream.arrayBuffer();
        const text = decodeSubtitle(bytes, upstream.headers.get("content-type"));
        const sourceIsVtt = /^WEBVTT(?:\s|$)/.test(text.replace(/^\uFEFF/, "").trimStart());
        // An original SRT download stays byte-for-byte identical to MovieBox's
        // file, including its legacy encoding. Only conversions are re-encoded.
        const keepOriginalSrt = format === "srt" && !sourceIsVtt;
        const body = keepOriginalSrt ? bytes : convertSubtitle(text, format);

        return new Response(body, {
          headers: {
            "content-type": keepOriginalSrt ? "application/x-subrip" : subtitleMimeType(format),
            "cache-control": "public, max-age=3600",
            "x-content-type-options": "nosniff",
            ...(filename
              ? { "content-disposition": `attachment; filename="${subtitleAttachmentName(filename, format)}"` }
              : {}),
          },
        });
      },
    },
  },
});
