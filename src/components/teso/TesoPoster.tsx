import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { tesoGenres, tesoRating, tesoRelayPoster, tesoYear, type TesoTitle } from "@/lib/teso-api";

/** Poster image: direct without referer first, then via the relay. */
export function TesoImg({ src, alt, className, eager }: { src: string; alt: string; className?: string; eager?: boolean }) {
  const [step, setStep] = useState(0);
  if (!src || step > 1) return <div className={`bg-muted ${className ?? ""}`} aria-label={alt} />;
  return (
    <img
      src={step === 0 ? src : tesoRelayPoster(src)}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onError={() => setStep((s) => s + 1)}
      className={className}
    />
  );
}

export function TesoCard({ item, block = false }: { item: TesoTitle; block?: boolean }) {
  const genres = tesoGenres(item);
  return (
    <Link
      to="/teso/t/$id"
      params={{ id: item.id }}
      aria-label={item.title.trim()}
      className={`group block ${block ? "w-full" : "w-[calc((100vw-3rem)/3)] shrink-0 sm:w-[168px]"}`}
    >
      <div className="relative aspect-[3/4] overflow-hidden rounded-md bg-muted ring-1 ring-border transition-transform duration-200 group-hover:-translate-y-1 group-hover:ring-brand">
        <TesoImg src={item.poster_url} alt={item.title.trim()} className="size-full object-cover" />
        {item.vj_name && (
          <span className="absolute left-1 top-1 max-w-[70%] truncate rounded bg-brand px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-brand-foreground shadow">
            {item.vj_name}
          </span>
        )}
        <span className={`absolute right-1 top-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase leading-tight ${item.content_type === "series" ? "badge-hot" : "badge-vip"}`}>
          {item.content_type === "series" ? "Series" : "Movie"}
        </span>
        <span className="absolute bottom-1 right-1 flex items-center gap-1 rounded bg-background/80 px-1.5 py-0.5 text-[11px] font-semibold text-foreground backdrop-blur-md">
          <Star className="size-3 fill-current" /> {tesoRating(item)}
        </span>
      </div>
      <p className="mt-2 truncate text-[13px] text-muted-foreground transition-colors group-hover:text-foreground">{item.title.trim()}</p>
      <div className="mt-1 flex gap-1 overflow-hidden">
        {tesoYear(item) && <span className="shrink-0 text-[11px] text-muted-foreground">{tesoYear(item)}</span>}
        {genres.slice(0, 2).map((g) => (
          <span key={g} className="shrink-0 truncate rounded-full bg-muted px-1.5 text-[10px] text-foreground/80">{g}</span>
        ))}
      </div>
    </Link>
  );
}

/** Horizontal row with arrow buttons, matching the home page rails. */
export function TesoRow({ title, items }: { title: string; items: TesoTitle[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  if (!items.length) return null;
  const scrollBy = (dir: 1 | -1) => {
    const el = scroller.current;
    if (el) el.scrollBy({ left: dir * Math.max(el.clientWidth * 0.8, 320), behavior: "smooth" });
  };
  const arrow = "absolute top-[38%] z-10 hidden size-10 -translate-y-1/2 place-items-center rounded-full bg-background/80 text-foreground ring-1 ring-border backdrop-blur-md transition hover:bg-brand hover:text-brand-foreground sm:grid";
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-lg font-bold text-foreground">{title}</h2>
      <div className="relative">
        <div ref={scroller} className="scrollbar-none flex gap-3 overflow-x-auto scroll-smooth pb-1 pr-2 sm:pr-4">
          {items.map((m) => <TesoCard key={m.id} item={m} />)}
        </div>
        <button type="button" aria-label="Scroll left" onClick={() => scrollBy(-1)} className={`${arrow} left-1`}><ChevronLeft className="size-5" /></button>
        <button type="button" aria-label="Scroll right" onClick={() => scrollBy(1)} className={`${arrow} right-1`}><ChevronRight className="size-5" /></button>
      </div>
    </section>
  );
}
