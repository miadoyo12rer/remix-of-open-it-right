import { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  catalogMediaProbeUrl,
  catalogMediaUrl,
  formatBytes,
  mediaDownloadUrl,
  mediaProbeUrl,
  startBrowserDownload,
  subtitleDownloadUrl,
} from "@/lib/download";
import { useSubscription } from "@/hooks/useSubscription";
import { toast } from "sonner";
import { getDetailPath } from "@/lib/moviebox";
import { nativeDownload } from "@/lib/native-app";
import { useNativeApp } from "@/hooks/useNativeApp";
import { AppDownloadSheet } from "./AppDownloadSheet";

/** Hand a same-origin attachment URL to the browser's own download manager. */
function browserDownload(href: string) {
  const name = new URL(href, window.location.href).searchParams.get("dl") ?? "download";
  if (nativeDownload(href, name)) return;
  const a = document.createElement("a");
  a.href = href;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

const LANGUAGE_FIXES: Record<string, string> = { in_id: "id", fil: "fil", zh_cn: "zh-Hans", zh_tw: "zh-Hant" };

/** "en" → "English", "in_id" → "Indonesian"; already-full names pass through. */
function languageName(label: string) {
  const raw = label.trim() || "Subtitle";
  const key = raw.toLowerCase();
  const code = (LANGUAGE_FIXES[key] ?? key).replace(/_/g, "-");
  if (!/^[a-z]{2,3}(-[a-z0-9]{2,4})?$/i.test(code)) return raw;
  try {
    const name = new Intl.DisplayNames(["en"], { type: "language" }).of(code);
    return name && name.toLowerCase() !== code.toLowerCase() ? name : raw;
  } catch {
    return raw;
  }
}

type StreamSource = {
  id: string;
  url: string;
  resolution: number;
  codec: string | null;
  bytes?: number;
  size: string | null;
  captions: { label: string; url: string }[];
};

type Props = {
  open: boolean;
  onClose: () => void;
  sources: StreamSource[];
  baseName: string;
  /** Luo/Luganda titles start in the browser download manager immediately. */
  blobDownload?: boolean | undefined;
  /** Catalog subject id — downloads resolve a fresh full TV file server-side. */
  catalogId?: string | undefined;
  season?: number | undefined;
  episode?: number | undefined;
  /** Series seasons, so the app can download several episodes at once. */
  seasons?: { season: number; episodes: number }[] | undefined;
  titleName?: string | undefined;
};

export function DownloadDialog({
  open,
  onClose,
  sources,
  baseName,
  blobDownload,
  catalogId,
  season = 0,
  episode = 0,
  seasons,
  titleName,
}: Props) {
  const { subscribed, requireSubscription } = useSubscription();
  const native = useNativeApp();
  const [probed, setProbed] = useState<Record<string, number | null>>({});

  // Catalog downloads go straight to the browser's own download manager.
  // The stable app URL resolves a fresh signed TV file and answers with an
  // attachment, so the browser shows real progress and the full size.
  const startCatalogDownload = async (source: StreamSource, filename: string) => {
    if (!catalogId) return;
    if (!requireSubscription()) {
      onClose();
      return;
    }
    browserDownload(
      catalogMediaUrl(catalogId, season, episode, source.id, source.resolution, filename, getDetailPath(catalogId)),
    );
    toast.success("Download requested in your browser");
    onClose();
  };

  // Real sizes come from our relay (the CDNs block cross-origin HEAD), and the
  // probe also exposes provider files that are only a short promo clip rather
  // than the full movie — those are never offered as a download.
  useEffect(() => {
    if (!open) return;
    for (const source of sources) {
      if (!source.url || probed[source.id] !== undefined) continue;
      setProbed((prev) => ({ ...prev, [source.id]: null }));
      const probeUrl = catalogId
        ? catalogMediaProbeUrl(catalogId, season, episode, source.id, source.resolution)
        : mediaProbeUrl(source.url);
      fetch(probeUrl, { credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const size = Number(d?.size) || -1;
          setProbed((prev) => ({ ...prev, [source.id]: size }));
        })
        .catch(() => setProbed((prev) => ({ ...prev, [source.id]: -1 })));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sources, catalogId, season, episode]);

  const startManagedDownload = (source: StreamSource, filename: string) => {
    if (!requireSubscription()) {
      onClose();
      return;
    }
    if (!nativeDownload(mediaDownloadUrl(source.url, filename), `${filename}.mp4`)) startBrowserDownload(source.url, filename);
    onClose();
  };

  const guard = (e: React.MouseEvent) => {
    if (subscribed) return;
    e.preventDefault();
    onClose();
    requireSubscription();
  };

  if (!open) return null;

  if (native && catalogId) {
    return (
      <AppDownloadSheet onClose={onClose} sources={sources} baseName={baseName} catalogId={catalogId}
        season={season} episode={episode} seasons={seasons} titleName={titleName} />
    );
  }

  const videos = catalogId
    ? [...sources].sort((a, b) => b.resolution - a.resolution)
    : [...sources]
        .filter((s) => !/\.(mpd|m3u8)(\?|$)/i.test(s.url))
        .sort(
          (a, b) => b.resolution - a.resolution || String(a.codec).localeCompare(String(b.codec)),
        );

  const seenCaption = new Set<string>();
  const captions = sources
    .flatMap((s) => s.captions)
    .filter((c) => (seenCaption.has(c.label) ? false : (seenCaption.add(c.label), true)));

  const tile =
    "flex flex-col items-center justify-center gap-0.5 rounded-lg bg-muted/60 px-2 py-3 text-center transition hover:bg-muted";

  return (
    <div className="fixed inset-0 z-[70] grid place-items-end sm:place-items-center bg-black/70 p-0 sm:p-4">
      <button aria-label="Close" className="absolute inset-0 cursor-default" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-t-2xl border border-border bg-card shadow-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between px-5 pb-2 pt-4">
          <div>
            <h3 className="text-base font-bold text-foreground">Download options</h3>
            {!subscribed && (
              <p className="mt-0.5 text-[11px] text-vip">Membership required to download</p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close download options"
            className="rounded-full p-1 text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto px-5 pb-5">
          <p className="text-sm font-semibold text-foreground">Video file</p>
          {videos.length ? (
            <div className="mt-2 grid grid-cols-3 gap-3">
              {videos.map((source) => {
                const label = `${baseName}.${source.resolution || "auto"}p`;
                if (catalogId) {
                  return (
                    <button
                      key={source.id}
                      type="button"
                      data-tour="quality"
                       onClick={() => void startCatalogDownload(source, label)}
                      className={tile}
                    >
                      <span className="text-sm font-bold text-foreground">
                        {source.resolution ? `${source.resolution}P` : "AUTO"}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {formatBytes(source.bytes || probed[source.id] || null) ??
                          source.size ??
                          (probed[source.id] === -1 ? "Full file" : "…")}
                      </span>
                    </button>
                  );
                }
                return blobDownload ? (
                  <button
                    key={source.id}
                    type="button"
                    data-tour="quality"
                    onClick={() => startManagedDownload(source, label)}
                    className={tile}
                  >
                    <span className="text-sm font-bold text-foreground">
                      {source.resolution ? `${source.resolution}P` : "AUTO"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {formatBytes(probed[source.id]) ?? source.size ?? "…"}
                    </span>
                  </button>
                ) : (
                  <a
                    key={source.id}
                    data-tour="quality"
                    href={mediaDownloadUrl(source.url, label)}
                    download
                    onClick={guard}
                    className={tile}
                  >
                    <span className="text-sm font-bold text-foreground">
                      {source.resolution ? `${source.resolution}P` : "AUTO"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {formatBytes(probed[source.id]) ?? source.size ?? "…"}
                    </span>
                  </a>
                );
              })}
            </div>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">No downloadable file available.</p>
          )}

          <p className="mt-5 text-sm font-semibold text-foreground">Subtitle files</p>
          {captions.length ? (
            <div className="mt-2 space-y-2">
              {captions.map((caption) => (
                <div
                  key={caption.label + caption.url}
                  className="flex items-center gap-2 rounded-lg bg-muted/60 p-2"
                >
                  <span className="min-w-0 flex-1 truncate px-2 text-sm font-semibold text-foreground">
                    {languageName(caption.label)}
                  </span>
                  {(["srt", "vtt"] as const).map((format) => (
                    <a
                      key={format}
                      href={subtitleDownloadUrl(caption.url, `${baseName}.${languageName(caption.label)}`, format)}
                      onClick={(e) => {
                        e.preventDefault();
                        if (!subscribed) return guard(e);
                        browserDownload(subtitleDownloadUrl(caption.url, `${baseName}.${languageName(caption.label)}`, format));
                      }}
                      className="inline-flex h-9 min-w-14 items-center justify-center rounded-md border border-border bg-card px-3 text-xs font-bold uppercase text-foreground transition hover:bg-muted"
                      aria-label={`Download ${languageName(caption.label)} subtitles as ${format.toUpperCase()}`}
                    >
                      {format}
                    </a>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">No subtitles for this title.</p>
          )}
        </div>
      </div>
    </div>
  );
}
