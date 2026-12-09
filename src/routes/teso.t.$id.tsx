import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Star } from "lucide-react";
import { Sidebar } from "@/components/youku/Sidebar";
import { TopBar } from "@/components/youku/TopBar";
import { MobileNav } from "@/components/youku/MobileNav";
import { Player } from "@/components/youku/Player";
import { SubscribeGate } from "@/components/youku/SubscribeGate";
import { TitleActions } from "@/components/youku/TitleActions";
import { WatchSkeleton } from "@/components/youku/Skeletons";
import { useSubscription } from "@/hooks/useSubscription";
import { TesoCard } from "@/components/teso/TesoPoster";
import { teso, tesoGenres, tesoPlayable, tesoRating, tesoYear, type TesoSeason, type TesoTitle } from "@/lib/teso-api";

export const Route = createFileRoute("/teso/t/$id")({
  head: () => ({
    meta: [
      { title: "Watch Teso translated movie — MOVIE MAX" },
      { name: "description", content: "Watch and download Teso translated movies and series by your favourite Teso VJs on MOVIE MAX." },
      { property: "og:title", content: "Watch Teso translated movie — MOVIE MAX" },
      { property: "og:description", content: "Teso translated movies and series by Teso VJs." },
      { property: "og:type", content: "video.movie" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TesoWatch,
});

function TesoWatch() {
  const { id } = Route.useParams();
  const [movie, setMovie] = useState<TesoTitle | null>(null);
  const [related, setRelated] = useState<TesoTitle[]>([]);
  const [seasons, setSeasons] = useState<TesoSeason[]>([]);
  const [season, setSeason] = useState(0);
  const [episodeId, setEpisodeId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [theater, setTheater] = useState(false);
  const { canPlay } = useSubscription();

  useEffect(() => {
    setMovie(null); setErr(""); setSeasons([]); setSeason(0); setEpisodeId(null);
    teso<TesoTitle>({ action: "detail", id })
      .then(async (r) => {
        setMovie(r.data);
        setRelated(r.related ?? []);
        if (r.data.content_type === "series") {
          const s = await teso<TesoSeason[]>({ action: "seasons", series_id: id }).catch(() => ({ data: [] as TesoSeason[] }));
          setSeasons(s.data.filter((x) => x.episodes.length).sort((a, b) => a.season_number - b.season_number));
        }
      })
      .catch((e: Error) => setErr(e.message === "Not found" ? "This title is no longer available" : e.message));
  }, [id]);

  const isSeries = movie?.content_type === "series";
  const eps = useMemo(() => [...(seasons[season]?.episodes ?? [])].sort((a, b) => a.episode_number - b.episode_number), [seasons, season]);
  const current = eps.find((e) => e.id === episodeId) ?? eps[0] ?? null;
  const src = (isSeries ? tesoPlayable(current?.video_url) : tesoPlayable(movie?.video_url)) ?? "";
  const sn = seasons[season]?.season_number ?? 1;
  const next = () => {
    const i = eps.findIndex((e) => e.id === current?.id);
    if (eps[i + 1]) setEpisodeId(eps[i + 1]!.id);
  };

  const relatedGrid = (
    <div className="grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-4 sm:gap-3 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
      {related.map((m) => <TesoCard key={m.id} item={m} block />)}
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <div className="lg:pl-[var(--sidebar-w)]">
        <div className="relative h-[56px] lg:h-14"><TopBar /></div>
        <main className="px-3 pb-28 sm:px-4 lg:px-8 lg:pb-16">
          <Link to="/teso" className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground">
            <ArrowLeft className="size-4" /> Back to Teso
          </Link>
          {err ? (
            <p className="mt-10 text-sm text-muted-foreground">{err}</p>
          ) : !movie ? (
            <div className="mt-4"><WatchSkeleton /></div>
          ) : (
            <div className={`mt-3 flex flex-col gap-6 ${theater ? "" : "lg:flex-row"}`}>
              <div className="min-w-0 flex-1">
                {src ? (
                  <div className="relative overflow-hidden rounded-[1.25rem] bg-black">
                    {!canPlay && <SubscribeGate title={movie.title.trim()} />}
                    <Player
                      src={canPlay ? src : ""}
                      poster={movie.poster_url}
                      title={movie.title.trim()}
                      theater={theater}
                      onTheater={() => setTheater((v) => !v)}
                      {...(isSeries ? { onNext: next } : {})}
                    />
                  </div>
                ) : (
                  <div className="grid aspect-video w-full place-items-center rounded-[1.25rem] bg-card px-6 text-center text-sm text-muted-foreground">
                    {isSeries ? "No episodes have been added yet." : "This title isn't available to play right now"}
                  </div>
                )}
                <h1 className="mt-4 text-xl font-black tracking-tight text-foreground sm:text-2xl">
                  {movie.title.trim()}{isSeries && current ? ` · S${sn} E${current.episode_number}` : ""}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
                  {movie.vj_name && <span className="rounded-full bg-brand/15 px-2 py-0.5 font-semibold text-brand">{movie.vj_name}</span>}
                  <span className="flex items-center gap-1 text-foreground"><Star className="size-3.5 fill-current text-vip" /> {tesoRating(movie)}</span>
                  <span>· Teso</span>
                  {tesoYear(movie) && <span>· {tesoYear(movie)}</span>}
                  {movie.duration ? <span>· {movie.duration} min</span> : null}
                  {tesoGenres(movie).map((g) => <span key={g} className="rounded-full bg-muted px-2 py-0.5 text-foreground/80">{g}</span>)}
                </div>
                <TitleActions
                  titleId={`teso-${id}`}
                  titleName={movie.title.trim()}
                  description={movie.description ?? ""}
                  cast={[]}
                  sources={src ? [{ id: current?.id ?? id, url: src, resolution: 720, codec: null, size: null, captions: [] }] : []}
                  downloadName={isSeries && current ? `${movie.title.trim()} S${sn}E${current.episode_number}` : movie.title.trim()}
                  shareImage={movie.poster_url}
                  blobDownload
                />
                {!!related.length && (
                  <section className="mt-8 hidden lg:block">
                    <h2 className="mb-3 text-lg font-bold text-foreground">You may also like</h2>
                    {relatedGrid}
                  </section>
                )}
              </div>
              {isSeries && seasons.length > 0 && (
                <aside className="w-full shrink-0 lg:w-[320px]">
                  <h2 className="text-sm font-bold uppercase tracking-wide text-foreground">Episodes</h2>
                  {seasons.length > 1 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {seasons.map((s, i) => (
                        <button key={s.id} type="button" onClick={() => { setSeason(i); setEpisodeId(null); }}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${i === season ? "bg-brand text-brand-foreground ring-brand" : "bg-card text-muted-foreground ring-border hover:text-foreground"}`}>
                          Season {s.season_number}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-6 lg:grid-cols-5">
                    {eps.map((e) => (
                      <button key={e.id} type="button" title={`Episode ${e.episode_number}`} disabled={!tesoPlayable(e.video_url)} onClick={() => setEpisodeId(e.id)}
                        className={`h-9 rounded text-xs font-semibold ring-1 transition disabled:opacity-40 ${current?.id === e.id ? "bg-brand text-brand-foreground ring-brand" : "bg-card text-muted-foreground ring-border hover:text-foreground"}`}>
                        {e.episode_number}
                      </button>
                    ))}
                  </div>
                </aside>
              )}
              {!!related.length && (
                <section className="lg:hidden">
                  <h2 className="mb-3 text-lg font-bold text-foreground">You may also like</h2>
                  {relatedGrid}
                </section>
              )}
            </div>
          )}
        </main>
      </div>
      <MobileNav />
    </div>
  );
}
