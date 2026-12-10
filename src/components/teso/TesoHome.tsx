import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Loader2, Play, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { teso, tesoGenres, tesoRating, tesoYear, type TesoTitle, type TesoVj } from "@/lib/teso-api";
import { TesoCard, TesoImg, TesoRow } from "./TesoPoster";

type Home = { featured: TesoTitle[]; latest: TesoTitle[]; trending: TesoTitle[]; series: TesoTitle[]; vjs: TesoVj[] };
const LIMIT = 30;
const RINGS = [
  "from-amber-400 via-orange-500 to-rose-500",
  "from-emerald-400 via-teal-500 to-cyan-500",
  "from-fuchsia-500 via-purple-500 to-indigo-500",
  "from-sky-400 via-blue-500 to-violet-500",
  "from-lime-400 via-green-500 to-emerald-600",
  "from-rose-400 via-pink-500 to-fuchsia-600",
];

export function TesoHome({ vj = "" }: { vj?: string }) {
  const navigate = useNavigate();
  const [home, setHome] = useState<Home | null>(null);
  const [err, setErr] = useState("");
  const [slide, setSlide] = useState(0);
  const [tries, setTries] = useState(0);
  const [items, setItems] = useState<TesoTitle[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(Infinity);
  const [loading, setLoading] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setErr("");
    Promise.all([
      teso<TesoTitle[]>({ action: "featured" }),
      teso<TesoTitle[]>({ action: "latest" }),
      teso<TesoTitle[]>({ action: "trending" }),
      teso<TesoTitle[]>({ action: "list", type: "series", limit: 18 }),
      teso<TesoVj[]>({ action: "vjs" }),
    ])
      .then(([f, l, t, s, v]) => setHome({ featured: f.data.slice(0, 5), latest: l.data, trending: t.data, series: s.data, vjs: v.data.filter((x) => x.movie_count > 0) }))
      .catch((e: Error) => setErr(e.message));
  }, [tries]);

  // Reset the endless list when the VJ changes.
  useEffect(() => {
    setItems([]); setPage(0); setTotal(Infinity);
  }, [vj]);

  const loadMore = () => {
    if (loading || page * LIMIT >= total) return;
    setLoading(true);
    const next = page + 1;
    teso<TesoTitle[]>({ action: "list", vj_id: vj, page: next, limit: LIMIT })
      .then((r) => {
        setItems((prev) => [...prev, ...r.data.filter((m) => !prev.some((p) => p.id === m.id))]);
        setTotal(r.total ?? 0);
        setPage(next);
      })
      .catch(() => setTotal(0))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && loadMore(), { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  });

  useEffect(() => {
    if (!home?.featured.length) return;
    const t = setInterval(() => setSlide((s) => (s + 1) % home.featured.length), 6000);
    return () => clearInterval(t);
  }, [home]);

  if (err)
    return (
      <div className="mt-8 rounded-2xl bg-card p-8 text-center ring-1 ring-border">
        <p className="font-bold text-foreground">We couldn't reach Teso Movies</p>
        <Button className="mt-4" onClick={() => setTries((n) => n + 1)}>Try again</Button>
      </div>
    );

  const hero = home?.featured[slide];
  const art = (v: TesoVj) => [...(home?.latest ?? []), ...(home?.trending ?? [])].find((m) => m.vj_id === v.id)?.poster_url ?? "";
  const vjName = home?.vjs.find((v) => v.id === vj)?.name;
  const pickVj = (id: string) => navigate({ to: "/teso", search: id ? { tvj: id } : {} });

  return (
    <div>
      <section className="relative mt-4 overflow-hidden rounded-3xl bg-card ring-1 ring-border">
        {hero ? (
          <div key={hero.id} className="relative grid min-h-[200px] animate-in fade-in duration-700 md:min-h-[420px] md:grid-cols-[1fr_280px]">
            <TesoImg src={hero.poster_url} alt="" eager className="absolute inset-0 size-full scale-110 object-cover opacity-40 blur-2xl" />
            <div className="absolute inset-0 bg-gradient-to-r from-background via-background/80 to-transparent" />
            <div className="relative flex flex-col justify-end gap-2 p-4 md:gap-3 md:p-10">
              <span className="w-fit rounded-full bg-brand/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-brand md:px-3 md:py-1 md:text-[11px]">Teso featured · {hero.vj_name}</span>
              <h1 className="text-xl font-black leading-tight text-foreground md:text-5xl">{hero.title.trim()}</h1>
              <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground md:gap-2 md:text-sm">
                <Star className="size-3 fill-current text-brand md:size-4" /> {tesoRating(hero)} · {tesoYear(hero)} · {tesoGenres(hero).slice(0, 3).join(", ")}
              </p>
              {hero.description && <p className="line-clamp-1 max-w-xl text-[11px] text-foreground/80 md:line-clamp-3 md:text-sm">{hero.description}</p>}
              <Button asChild size="sm" className="w-fit md:mt-1 md:h-11 md:px-8 md:text-base">
                <Link to="/teso/t/$id" params={{ id: hero.id }}><Play className="size-3.5 fill-current md:size-4" /> Watch now</Link>
              </Button>
              <div className="flex gap-1.5 pt-2">
                {home!.featured.map((f, i) => (
                  <button key={f.id} aria-label={`Show ${f.title}`} onClick={() => setSlide(i)} className={`h-1.5 rounded-full transition-all ${i === slide ? "w-8 bg-brand" : "w-3 bg-muted-foreground/40"}`} />
                ))}
              </div>
            </div>
            <div className="relative hidden items-center p-8 md:flex">
              <TesoImg src={hero.poster_url} alt={hero.title} eager className="aspect-[2/3] w-full rounded-2xl object-cover shadow-2xl ring-1 ring-border" />
            </div>
          </div>
        ) : (
          <div className="h-[200px] animate-pulse bg-muted md:h-[420px]" />
        )}
      </section>

      {home && (
        <nav aria-label="Teso VJs" className="scrollbar-none mt-4 flex gap-2 overflow-x-auto px-0.5 pb-1 pt-1.5 pr-3 sm:gap-3">
          {[{ id: "", name: "ALL TESO", movie_count: 0 }, ...home.vjs].map((v, i) => {
            const pic = v.id ? art(v) : home.featured[0]?.poster_url ?? "";
            const on = vj === v.id;
            return (
              <div key={v.id || "all"} className={`shrink-0 rounded-[14px] bg-gradient-to-br p-[1.5px] sm:rounded-[18px] ${RINGS[i % RINGS.length]} ${on ? "shadow-[0_8px_30px_-6px] shadow-brand" : ""}`}>
                <button type="button" onClick={() => pickVj(v.id)} className="group relative block h-[64px] w-[132px] overflow-hidden rounded-[12.5px] text-left sm:h-[88px] sm:w-[196px] sm:rounded-[16.5px]">
                  {pic ? <TesoImg src={pic} alt="" eager className="absolute inset-0 size-full object-cover opacity-80 transition-transform duration-500 group-hover:scale-105" /> : <div className="absolute inset-0 bg-card" />}
                  <div className="absolute inset-0 bg-gradient-to-r from-background/95 via-background/50 to-transparent" />
                  <span className="absolute inset-0 flex flex-col justify-center px-3 sm:px-4">
                    <span className="text-[11px] font-black uppercase leading-tight tracking-wide text-foreground sm:text-[15px]">{v.name}</span>
                    {v.movie_count > 0 && <span className="text-[10px] text-muted-foreground sm:text-xs">{v.movie_count} titles</span>}
                  </span>
                </button>
              </div>
            );
          })}
        </nav>
      )}

      {home && !vj && (
        <>
          <TesoRow title="Trending in Teso" items={home.trending} />
          <TesoRow title="Just added" items={home.latest} />
          <TesoRow title="Teso TV series" items={home.series} />
        </>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-bold text-foreground">{vjName ? `${vjName} movies & series` : "More Teso movies & series"}</h2>
        <div className="grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-4 sm:gap-3 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
          {items.map((m) => <TesoCard key={m.id} item={m} block />)}
          {loading && !items.length && Array.from({ length: 12 }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-md bg-muted" />)}
        </div>
        <div ref={sentinel} className="grid h-16 place-items-center">
          {loading && items.length > 0 && <Loader2 className="size-6 animate-spin text-brand" />}
          {!loading && total === 0 && !items.length && <p className="text-sm text-muted-foreground">No titles found.</p>}
        </div>
      </section>
    </div>
  );
}
