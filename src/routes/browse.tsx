import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { Sidebar } from "@/components/youku/Sidebar";
import { TopBar } from "@/components/youku/TopBar";
import { MobileNav } from "@/components/youku/MobileNav";
import { MediaCard } from "@/components/youku/MediaCard";
import { SiteFooter } from "@/components/youku/SiteFooter";
import { Button } from "@/components/ui/button";
import { browseCatalog } from "@/lib/catalog.functions";

const TYPES = [["movie", "Movies"], ["series", "Series"], ["anime", "Anime"]] as const;
const GENRES = ["Action", "Adventure", "Animation", "Biography", "Comedy", "Crime", "Documentary", "Drama", "Family", "Fantasy", "History", "Horror", "Music", "Musical", "Mystery", "Romance", "Sci-Fi", "Sport", "Thriller", "War", "Western"];
const COUNTRIES = ["United States", "United Kingdom", "Korea", "Japan", "China", "India", "Nigeria", "Philippines", "Thailand", "Indonesia", "France", "Spain", "Turkey", "Egypt", "Canada", "Other"];
const SORTS = [["ForYou", "For you"], ["Hottest", "Hottest"], ["Latest", "Latest"], ["Rating", "Top rated"]] as const;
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

function BrowsePage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/browse" });
  const set = (patch: Partial<S>) => navigate({ search: { ...search, page: 1, ...patch } });
  const q = useQuery({ queryKey: ["browse", search], queryFn: () => browseCatalog({ data: search }), placeholderData: keepPreviousData, staleTime: 5 * 60_000 });
  const chip = (on: boolean) =>
    `shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold ring-1 transition ${on ? "bg-brand text-brand-foreground ring-brand" : "bg-card text-muted-foreground ring-border hover:text-foreground"}`;
  const select = "h-9 rounded-full bg-card px-3 text-xs font-bold text-foreground ring-1 ring-border outline-none focus:ring-brand";

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <div className="lg:pl-[var(--sidebar-w)]">
        <div className="relative h-14"><TopBar /></div>
        <main className="px-3 pb-28 sm:px-4 lg:px-8 lg:pb-16">
          <header className="mt-4 rounded-3xl bg-card p-5 ring-1 ring-border md:p-7">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-2xl bg-brand/15 text-brand"><SlidersHorizontal className="size-5" /></span>
              <div>
                <h1 className="text-2xl font-black text-foreground md:text-3xl">Browse</h1>
                <p className="text-sm text-muted-foreground">Filter by type, genre, country and year.</p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              {TYPES.map(([v, l]) => <button key={v} className={chip(search.type === v)} onClick={() => set({ type: v })}>{l}</button>)}
              <span className="mx-1 h-6 w-px bg-border" />
              {SORTS.map(([v, l]) => <button key={v} className={chip(search.sort === v)} onClick={() => set({ sort: v })}>{l}</button>)}
              <select aria-label="Country" className={select} value={search.country} onChange={(e) => set({ country: e.target.value })}>
                <option value="">All countries</option>
                {COUNTRIES.map((c) => <option key={c}>{c}</option>)}
              </select>
              <select aria-label="Year" className={select} value={search.year} onChange={(e) => set({ year: e.target.value })}>
                <option value="">All years</option>
                {YEARS.map((y) => <option key={y}>{y}</option>)}
              </select>
            </div>
            <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
              {["", ...GENRES].map((g) => <button key={g} className={chip(search.genre === g)} onClick={() => set({ genre: g })}>{g || "All genres"}</button>)}
            </div>
          </header>
          <div className={`mt-5 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 ${q.isFetching ? "opacity-60" : ""}`}>
            {q.data
              ? q.data.items.map((item) => <MediaCard key={item.id} item={item} block />)
              : Array.from({ length: 16 }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-md bg-muted" />)}
          </div>
          {q.data && !q.data.items.length && <p className="mt-8 text-center text-muted-foreground">No titles found — try another filter.</p>}
          <div className="mt-6 flex items-center justify-center gap-3">
            <Button variant="outline" disabled={search.page <= 1} onClick={() => navigate({ search: { ...search, page: search.page - 1 } })}>Previous</Button>
            <span className="text-sm text-muted-foreground">Page {search.page}</span>
            <Button variant="outline" disabled={!q.data?.hasMore} onClick={() => navigate({ search: { ...search, page: search.page + 1 } })}>Next</Button>
          </div>
        </main>
        <SiteFooter />
      </div>
      <MobileNav />
    </div>
  );
}
