import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { Sidebar } from "@/components/youku/Sidebar";
import { TopBar } from "@/components/youku/TopBar";
import { MobileNav } from "@/components/youku/MobileNav";
import { MediaCard } from "@/components/youku/MediaCard";
import { SiteFooter } from "@/components/youku/SiteFooter";
import { browseCatalog } from "@/lib/catalog.functions";

const TYPES = [["movie", "Movies"], ["series", "Series"], ["anime", "Anime"]] as const;
const GENRES = ["Action", "Adventure", "Animation", "Biography", "Comedy", "Crime", "Documentary", "Drama", "Family", "Fantasy", "History", "Horror", "Music", "Musical", "Mystery", "Romance", "Sci-Fi", "Sport", "Thriller", "War", "Western"];
const COUNTRIES = ["United States", "United Kingdom", "Korea", "Japan", "China", "India", "Nigeria", "Philippines", "Thailand", "Indonesia", "France", "Spain", "Turkey", "Egypt", "Canada", "Other"];
const SORTS = [["ForYou", "ForYou"], ["Hottest", "Hottest"], ["Latest", "Latest"], ["Rating", "Rating"]] as const;
const YEARS = Array.from({ length: 30 }, (_, i) => String(new Date().getFullYear() - i));

type S = { type: "movie" | "series" | "anime"; genre: string; country: string; year: string; sort: "ForYou" | "Hottest" | "Latest" | "Rating"; page: number };
const str = (v: unknown, ok: readonly string[]) => (typeof v === "string" && ok.includes(v) ? v : "");

export const Route = createFileRoute("/browse")({
  head: () => ({
    meta: [
      { title: "Browse movies, series and anime by genre — MOVIE MAX" },
      { name: "description", content: "Filter MOVIE MAX movies, series and anime by genre, country, year and popularity." },
      { property: "og:title", content: "Browse by genre, country and year — MOVIE MAX" },
      { property: "og:description", content: "Find your next movie, series or anime with real filters." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): S => ({
    type: (str(s["type"], ["movie", "series", "anime"]) || "movie") as S["type"],
    genre: str(s["genre"], GENRES),
    country: str(s["country"], COUNTRIES),
    year: str(s["year"], YEARS),
    sort: (str(s["sort"], ["ForYou", "Hottest", "Latest", "Rating"]) || "ForYou") as S["sort"],
    page: Math.max(1, Math.min(500, Number(s["page"]) || 1)),
  }),
  component: BrowsePage,
});

function FilterRow({ label, options, value, onPick, all = true }: { label: string; options: readonly (readonly [string, string])[]; value: string; onPick: (v: string) => void; all?: boolean }) {
  const opts = all ? [["", "All"] as const, ...options] : options;
  return (
    <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-3 py-2 sm:grid-cols-[90px_minmax(0,1fr)]">
      <span className="pt-1 text-sm text-muted-foreground">{label}</span>
      <div className="flex flex-wrap gap-x-1 gap-y-1.5">
        {opts.map(([v, l]) => (
          <button
            key={v || "all"}
            onClick={() => onPick(v)}
            className={`rounded-full px-2.5 py-0.5 text-sm transition ${value === v ? "bg-foreground font-semibold text-background" : "text-foreground/80 hover:text-foreground"}`}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

const pair = (xs: readonly string[]) => xs.map((x) => [x, x] as const);

function BrowsePage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/browse" });
  const set = (patch: Partial<S>) => navigate({ search: { ...search, page: 1, ...patch }, replace: true });
  const filters = { type: search.type, genre: search.genre, country: search.country, year: search.year, sort: search.sort };
  const q = useInfiniteQuery({
    queryKey: ["browse-infinite", filters],
    queryFn: ({ pageParam }) => browseCatalog({ data: { ...filters, page: pageParam } }),
    initialPageParam: 1,
    getNextPageParam: (last, _all, lastPage) => (last.hasMore && lastPage < 500 ? lastPage + 1 : undefined),
    staleTime: 5 * 60_000,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const seen = new Set<string>();
  const unique = items.filter((i) => (seen.has(String(i.id)) ? false : (seen.add(String(i.id)), true)));
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => {
      if (e[0]?.isIntersecting && q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
    }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [q.hasNextPage, q.isFetchingNextPage, q.fetchNextPage]);

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <div className="lg:pl-[var(--sidebar-w)]">
        <div className="relative h-14"><TopBar /></div>
        <main className="px-3 pb-28 sm:px-4 lg:px-8 lg:pb-16">
          <h1 className="sr-only">Browse</h1>
          <section className="mt-4 divide-y divide-border/40">
            <FilterRow label="Type" options={TYPES} value={search.type} onPick={(v) => set({ type: v as S["type"] })} all={false} />
            <FilterRow label="Genre" options={pair(GENRES)} value={search.genre} onPick={(v) => set({ genre: v })} />
            <FilterRow label="Country" options={pair(COUNTRIES)} value={search.country} onPick={(v) => set({ country: v })} />
            <FilterRow label="Year" options={pair(YEARS.slice(0, 12))} value={search.year} onPick={(v) => set({ year: v })} />
            <FilterRow label="Sort by" options={SORTS} value={search.sort} onPick={(v) => set({ sort: v as S["sort"] })} all={false} />
          </section>
          <div className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
            {q.data
              ? unique.map((item) => <MediaCard key={item.id} item={item} block />)
              : Array.from({ length: 16 }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-md bg-muted" />)}
          </div>
          {q.data && !unique.length && <p className="mt-8 text-center text-muted-foreground">No titles found — try another filter.</p>}
          <div ref={sentinel} className="flex h-16 items-center justify-center text-sm text-muted-foreground">
            {q.isFetchingNextPage ? <Loader2 className="size-5 animate-spin" /> : q.data && !q.hasNextPage && unique.length ? "You've reached the end" : null}
          </div>
        </main>
        <SiteFooter />
      </div>
      <MobileNav />
    </div>
  );
}
