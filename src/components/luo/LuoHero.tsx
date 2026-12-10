import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Pause, Play } from "lucide-react";
import type { LuoLanguage, LuoTitle } from "@/lib/luo";
import { vjInfo } from "@/lib/vj";

const SLIDE_MS = 7000;

/** Luo spotlight: one wide cinematic slide with a poster card, plus a picker of the next titles. */
export function LuoHero({ items, language }: { items: LuoTitle[]; language: LuoLanguage }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  useEffect(() => {
    if (!playing || items.length < 2) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % items.length), SLIDE_MS);
    return () => clearInterval(id);
  }, [playing, items.length, index]);
  if (!items.length) return null;
  const item = items[Math.min(index, items.length - 1)]!;
  const tag = vjInfo(item.vj);
  const art = item.backdrop_url || item.poster_url || "";
  const to = language === "luo" ? "/luo/$id" : language === "teso" ? "/teso/$id" : "/luganda/$id";

  return (
    <section aria-label="Featured Luo titles" aria-roledescription="carousel" className="relative overflow-hidden rounded-2xl bg-black ring-1 ring-border">
      <div className="relative grid min-h-[190px] sm:min-h-[340px] lg:min-h-[380px] lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* blurred artwork fills the banner */}
        <img key={`bg-${item.id}`} src={art} alt="" aria-hidden className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-2xl" />
        <img key={`art-${item.id}`} src={art} alt="" aria-hidden className="absolute inset-y-0 right-0 hidden h-full w-[70%] object-cover object-[center_25%] animate-in fade-in duration-700 sm:block lg:right-[300px] lg:w-[55%]" />
        <div className="absolute inset-0 bg-gradient-to-r from-black via-black/80 to-black/10" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />

        <div className="relative flex items-end gap-3 p-3 sm:gap-4 sm:p-6 lg:p-8">
          <Link to={to} params={{ id: item.id }} className="relative hidden w-[130px] shrink-0 overflow-hidden rounded-xl shadow-2xl ring-2 ring-white/20 sm:block lg:w-[160px]">
            <img src={item.poster_url ?? art} alt={item.title} className="aspect-[3/4] w-full object-cover" />
          </Link>
          <div className="min-w-0 max-w-xl text-white" aria-live="polite">
            <div className="flex flex-wrap items-center gap-2">
              {tag && <span className={`rounded-md bg-gradient-to-r px-2 py-0.5 text-[11px] font-black uppercase tracking-wide ${tag.gradient}`}>{tag.name}</span>}
              <span className="rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-bold uppercase">{item.kind === "series" ? "Series" : "Movie"}</span>
            </div>
            <h2 className="mt-1.5 line-clamp-2 text-lg font-black leading-tight sm:mt-2 sm:text-3xl lg:text-4xl">{item.title}</h2>
            <p className="mt-0.5 text-[11px] text-white/75 sm:mt-1 sm:text-sm">{[item.year, item.genre, "Luo translated"].filter(Boolean).join(" · ")}</p>
            {item.description && <p className="mt-1.5 line-clamp-1 text-[11px] text-white/70 sm:mt-2 sm:line-clamp-2 sm:text-sm">{item.description}</p>}
            <Link to={to} params={{ id: item.id }} className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand px-3.5 py-1.5 text-xs font-extrabold text-brand-foreground transition hover:brightness-110 sm:mt-4 sm:gap-2 sm:px-5 sm:py-2.5 sm:text-sm">
              <Play className="size-3.5 fill-current sm:size-4" /> Watch now
            </Link>
          </div>
        </div>

        {/* picker: next titles, the active one shows a filling bar */}
        <div className="relative hidden flex-col gap-2 bg-black/40 p-3 backdrop-blur-md lg:flex">
          {items.slice(0, 5).map((t, i) => (
            <button key={t.id} type="button" onClick={() => { setIndex(i); setPlaying(false); }} aria-label={`Show ${t.title}`} aria-current={i === index}
              className={`group relative flex items-center gap-3 overflow-hidden rounded-lg p-1.5 text-left transition ${i === index ? "bg-white/15" : "hover:bg-white/10"}`}>
              <img src={t.poster_url ?? t.backdrop_url ?? ""} alt="" className="h-14 w-10 shrink-0 rounded object-cover" />
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-bold text-white">{t.title}</span>
                <span className="block truncate text-[11px] text-white/60">{[vjInfo(t.vj)?.name, t.year].filter(Boolean).join(" · ")}</span>
              </span>
              {i === index && playing && (
                <span key={`bar-${index}`} className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-brand" style={{ animation: `luo-hero-bar ${SLIDE_MS}ms linear forwards` }} />
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="absolute bottom-3 right-3 flex items-center gap-1.5 lg:hidden">
        {items.map((t, i) => (
          <button key={t.id} type="button" aria-label={`Show slide ${i + 1}`} aria-current={i === index}
            onClick={() => { setIndex(i); setPlaying(false); }}
            className={`size-2 rounded-full transition ${i === index ? "bg-brand" : "bg-white/40 hover:bg-white/70"}`} />
        ))}
      </div>
      <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause slides" : "Play slides"}
        className="absolute right-3 top-3 grid size-8 place-items-center rounded-full bg-black/50 text-white/80 hover:text-white lg:right-[312px]">
        {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
      </button>
      <style>{`@keyframes luo-hero-bar{from{transform:scaleX(0)}to{transform:scaleX(1)}}`}</style>
    </section>
  );
}
