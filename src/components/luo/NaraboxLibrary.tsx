import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getNaraboxCatalog, getNaraboxShowAvailability } from "@/lib/narabox.functions";
import { compactMovieGrid, mixNewestFirst, naraboxToMixed, type MixedTitle, type NaraboxKind } from "@/lib/narabox";
import { listAllEpisodes, listLuoTitles } from "@/lib/luo";
import { availableVjs, matchesVj, vjInfo, vjKey } from "@/lib/vj";

type KindFilter = "all" | "movie" | "series";

/** Luganda uploads and Narabox movies/series in one newest-first grid. */
export function NaraboxLibrary({ vj = "" }: { vj?: string }) {
  const [kind, setKind] = useState<KindFilter>("all");
  const [search, setSearch] = useState("");
  const [selectedVj, setVj] = useState(vjKey(vj));
  const [genre, setGenre] = useState("");

  const fetchCatalog = useServerFn(getNaraboxCatalog);
  const fetchAvailability = useServerFn(getNaraboxShowAvailability);
  const catalog = useQuery({ queryKey: ["narabox-catalog"], queryFn: () => fetchCatalog(), staleTime: 5 * 60_000, retry: 2 });
  const showIds = (catalog.data?.shows ?? []).map((s) => s.id);
  const chunks = Array.from({ length: Math.ceil(showIds.length / 30) }, (_, i) => showIds.slice(i * 30, i * 30 + 30));
  const availability = useQueries({
    queries: chunks.map((ids) => ({
      queryKey: ["narabox-availability", ids.join(",")],
      queryFn: () => fetchAvailability({ data: { ids } }),
      staleTime: 10 * 60_000,
    })),
  });
  const playableEpisodes: Record<number, number> = Object.assign({}, ...availability.map((a) => a.data ?? {}));
  const uploads = useQuery({ queryKey: ["luo-titles", "luganda"], queryFn: () => listLuoTitles("luganda"), staleTime: 30_000 });
  const episodes = useQuery({ queryKey: ["luo-all-episodes"], queryFn: listAllEpisodes, staleTime: 60_000 });

  const lastEp = new Map<string, number>();
  for (const e of episodes.data ?? []) {
    const at = Date.parse(e.created_at) || 0;
    if (at > (lastEp.get(e.title_id) ?? 0)) lastEp.set(e.title_id, at);
  }
  const uploaded: MixedTitle[] = (uploads.data ?? []).map((t) => ({
    key: `up-${t.id}`, source: "upload", id: t.id, kind: t.kind === "series" ? "series" : "movie",
    title: t.title, poster: t.poster_url, vj: t.vj, genre: t.genre ? [t.genre] : [],
    year: t.year ? String(t.year) : null, at: Math.max(Date.parse(t.created_at) || 0, lastEp.get(t.id) ?? 0),
  }));
  const all = mixNewestFirst(
    uploaded,
    (catalog.data?.movies ?? []).map((i) => naraboxToMixed(i, "movies")),
    (catalog.data?.shows ?? []).filter((s) => playableEpisodes[s.id] !== 0).map((i) => naraboxToMixed(i, "tv-shows")),
  );
  const q = search.toLowerCase().trim();
  const items = all.filter(
    (t) => (kind === "all" || t.kind === kind) && matchesVj(t.vj, selectedVj) &&
      (!genre || t.genre.some((g) => g.toLowerCase().trim() === genre)) && t.title.toLowerCase().includes(q),
  );
  const vjs = availableVjs(all);
  // One pill per genre, whatever the spelling on the posters ("Action" / "ACTION").
  const genreNames = [...new Map(all.flatMap((t) => t.genre).map((g) => [g.toLowerCase().trim(), g])).values()]
    .sort((a, b) => a.localeCompare(b));

  // Newest poster each VJ owns, so every tile shows its own artwork.
  const vjArt = new Map<string, string>();
  for (const t of all) {
    const k = vjKey(t.vj);
    if (k && t.poster && !vjArt.has(k)) vjArt.set(k, t.poster);
  }

  const pending = catalog.isPending;
  const failed = catalog.isError;
  // Render in steps so thousands of posters never freeze the page.
  const [shown, setShown] = useState(120);
  useEffect(() => {
    if (shown >= items.length) return;
    const t = setTimeout(() => setShown((n) => n + 240), 400);
    return () => clearTimeout(t);
  }, [shown, items.length]);

  return (
    <section className="mt-6 space-y-5">
      <LugandaHero items={all.filter((t) => t.poster && vjKey(t.vj)).slice(0, 8)} />

      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold text-foreground sm:text-lg">VJ</h2>
          {selectedVj && (
            <button type="button" onClick={() => setVj("")} className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
              Show all VJs
            </button>
          )}
        </div>
        <div className="scrollbar-none flex gap-2 overflow-x-auto px-0.5 pb-1 pt-1.5 pr-3 sm:gap-3">
          <VjTile
            label="All VJs"
            count={all.length}
            art={all.find((t) => t.poster)?.poster ?? null}
            gradient="from-zinc-500 via-zinc-400 to-zinc-600"
            overlay="from-zinc-950/90 via-zinc-900/50 to-transparent"
            glow="group-hover:shadow-[0_8px_30px_-6px_rgba(255,255,255,0.25)]"
            selected={selectedVj === ""}
            onPick={() => setVj("")}
          />
          {vjs.map((v) => (
            <VjTile
              key={v.key}
              label={v.name}
              count={v.count}
              art={vjArt.get(v.key) ?? null}
              gradient={v.gradient}
              overlay={v.overlay}
              glow={v.glow}
              selected={selectedVj === v.key}
              onPick={() => setVj(selectedVj === v.key ? "" : v.key)}
            />
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="text-base font-semibold text-foreground sm:text-lg">Genre</h2>
        <div className="scrollbar-none flex gap-1 overflow-x-auto whitespace-nowrap pb-1">
          <GenrePill label="All" active={genre === ""} onPick={() => setGenre("")} />
          {genreNames.map((g) => {
            const key = g.toLowerCase().trim();
            return <GenrePill key={key} label={g} active={genre === key} onPick={() => setGenre(genre === key ? "" : key)} />;
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-foreground">Luganda movies & series</h1>
        <div className="flex gap-1" role="group" aria-label="Title type">
          {(["all", "movie", "series"] as const).map((k) => (
            <Button key={k} variant={kind === k ? "default" : "ghost"} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === "all" ? "All" : k === "movie" ? "Movies" : "Series"}
            </Button>
          ))}
        </div>
      </div>
      <Input aria-label="Search Luganda titles" placeholder="Search titles" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />

      {pending && (
        <div className={compactMovieGrid}>
          {Array.from({ length: 18 }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-md bg-muted" />)}
        </div>
      )}
      {failed && !uploaded.length && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <p>The Luganda catalog could not load.</p>
          <Button variant="outline" onClick={() => void catalog.refetch()}>Retry</Button>
        </div>
      )}

      <div className={compactMovieGrid}>
        {items.slice(0, shown).map((item, idx) => <Poster key={item.key} item={item} first={idx === 0} />)}
      </div>
      {!pending && !items.length && !failed && <p className="text-sm text-muted-foreground">No matching titles in the loaded results.</p>}
    </section>
  );
}

/** One VJ card in the grid under the hero: its own artwork, name and title count. */
function VjTile({ label, count, art, gradient, overlay, glow, selected, onPick }: {
  label: string; count: number; art: string | null; gradient: string; overlay: string; glow: string;
  selected: boolean; onPick: () => void;
}) {
  return (
    <div
      className={`w-[150px] shrink-0 rounded-[14px] bg-gradient-to-br p-[1.5px] transition-shadow duration-300 sm:w-[200px] sm:rounded-[16px] ${gradient} ${glow} ${selected ? "ring-2 ring-brand ring-offset-2 ring-offset-background" : ""}`}
    >
      <button
        type="button"
        onClick={onPick}
        aria-pressed={selected}
        className="group relative block aspect-[16/9] w-full overflow-hidden rounded-[12.5px] bg-card text-left sm:rounded-[14.5px]"
      >
        {art ? (
          <img src={art} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover opacity-80 transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className="absolute inset-0 bg-muted" />
        )}
        <div className={`absolute inset-0 bg-gradient-to-r ${overlay}`} />
        <span className="absolute inset-0 flex items-center px-3 text-[12px] font-black uppercase leading-tight tracking-wide text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] sm:px-4 sm:text-[14px]">
          {label}
        </span>
        <span className="absolute right-2 top-2 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white/90">
          {count}
        </span>
      </button>
    </div>
  );
}

function GenrePill({ label, active, onPick }: { label: string; active: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={active}
      className={`shrink-0 rounded-full px-2.5 py-0.5 text-sm transition ${active ? "bg-foreground font-semibold text-background" : "text-foreground/80 hover:text-foreground"}`}
    >
      {label}
    </button>
  );
}

function Poster({ item, first }: { item: MixedTitle; first: boolean }) {
  const tag = vjInfo(item.vj);
  const body = (
    <>
      <div className="relative aspect-[3/4] overflow-hidden rounded-md bg-muted ring-1 ring-border transition-transform group-hover:-translate-y-1 group-hover:ring-brand">
        {item.poster ? (
          <img src={item.poster} alt={item.title} loading="lazy" decoding="async" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center px-2 text-center text-xs text-muted-foreground">{item.title}</div>
        )}
        {tag && (
          <span className={`absolute left-0 top-0 z-10 max-w-[86%] truncate rounded-br-lg bg-gradient-to-r px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-white shadow-[0_2px_8px_-2px_rgba(0,0,0,0.7)] sm:text-[10px] ${tag.gradient}`}>
            {tag.name}
          </span>
        )}
        <span className="absolute right-1 top-1 rounded bg-brand px-1.5 py-0.5 text-[10px] font-black uppercase text-brand-foreground">
          {item.kind === "series" ? "Series" : "Movie"}
        </span>
        <span className="pointer-events-none absolute inset-0 grid place-items-center opacity-0 transition group-hover:opacity-100">
          <Play className="size-8 fill-white text-white drop-shadow" />
        </span>
      </div>
      <p className="mt-2 truncate text-[13px] text-muted-foreground group-hover:text-foreground">{item.title}</p>
      <p className="truncate text-[11px] text-muted-foreground/70">{[item.year, item.genre.join(", ")].filter(Boolean).join(" · ")}</p>
    </>
  );
  const tour = first ? { "data-tour": "first-poster" } : {};
  return item.source === "upload" ? (
    <Link to="/luganda/$id" params={{ id: item.id }} aria-label={item.title} className="group block min-w-0" {...tour}>{body}</Link>
  ) : (
    <Link to="/luganda/narabox/$kind/$id" params={{ kind: item.naraboxKind ?? "movies", id: item.id }} aria-label={item.title} className="group block min-w-0" {...tour}>{body}</Link>
  );
}

function titleLink(item: MixedTitle) {
  return item.source === "upload"
    ? ({ to: "/luganda/$id", params: { id: item.id } } as const)
    : ({ to: "/luganda/narabox/$kind/$id", params: { kind: item.naraboxKind ?? "movies", id: item.id } } as const);
}

/** Two wide slides per view with dots, auto-advancing unless paused or reduced motion. */
function LugandaHero({ items }: { items: MixedTitle[] }) {
  const pages = Math.ceil(items.length / 2);
  const [page, setPage] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  useEffect(() => {
    if (!playing || pages < 2) return;
    const id = setInterval(() => setPage((p) => (p + 1) % pages), 6000);
    return () => clearInterval(id);
  }, [playing, pages]);
  if (!items.length) return null;
  const slide = items.slice(page * 2, page * 2 + 2);
  return (
    <div aria-label="Featured Luganda titles" className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {slide.map((item, i) => {
          const tag = vjInfo(item.vj);
          return (
            <Link key={item.key} {...titleLink(item)} className={`group relative block aspect-[16/8] overflow-hidden rounded-md bg-muted ${i === 1 ? "hidden sm:block" : ""}`}>
              <img src={item.poster ?? ""} alt={item.title} className="size-full object-cover object-[center_25%] transition-transform duration-500 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-white sm:text-lg">{item.title}</p>
                  <div className="mt-1 flex items-center gap-2 text-sm text-white/80">
                    {item.year && <span>{item.year}</span>}
                    {tag && <span className={`truncate rounded px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-white bg-gradient-to-r ${tag.gradient}`}>{tag.name}</span>}
                  </div>
                </div>
                <span className="shrink-0 bg-red-600 px-2 py-1 text-xs font-bold uppercase text-white">{item.kind === "series" ? "Series" : "Movie"}</span>
              </div>
            </Link>
          );
        })}
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-center gap-2">
          {Array.from({ length: pages }, (_, i) => (
            <button key={i} type="button" aria-label={`Show slide ${i + 1}`} aria-current={i === page}
              onClick={() => { setPage(i); setPlaying(false); }}
              className={`h-1 w-5 rounded-full transition ${i === page ? "bg-white" : "bg-white/30 hover:bg-white/60"}`} />
          ))}
          <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause slides" : "Play slides"} className="ml-2 text-white/60 hover:text-white">
            {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          </button>
        </div>
      )}
    </div>
  );
}
