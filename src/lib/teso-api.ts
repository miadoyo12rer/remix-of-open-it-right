/**
 * Teso Movies+ public catalogue (https://test.tesomovies.com/api/movies.php).
 * CORS-open, so pages call it straight from the browser.
 */
import { DEFAULT_MOVIE_RELAY } from "./movie-relay";

const API = "https://test.tesomovies.com/api/movies.php";

export type TesoTitle = {
  id: string;
  title: string;
  description: string | null;
  poster_url: string;
  video_url: string;
  genre: string;
  release_date: string;
  rating: string;
  views: number;
  content_type: "movie" | "series";
  duration: number | null;
  vj_id: string;
  vj_name: string;
};
export type TesoEpisode = { id: string; episode_number: number; title: string; video_url: string; thumbnail_url: string; duration: number | null };
export type TesoSeason = { id: string; season_number: number; title: string; episodes: TesoEpisode[] };
export type TesoVj = { id: string; name: string; movie_count: number };

type Reply<T> = { success: boolean; data: T; total?: number; page?: number; related?: TesoTitle[]; message?: string };

export async function teso<T>(params: Record<string, string | number | undefined>): Promise<Reply<T>> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") qs.set(k, String(v));
  // Same-site route first (works where the browser can't reach Teso), then direct.
  let res: Response;
  try {
    res = await fetch(`/api/public/teso?${qs}`);
    if (res.status >= 500) throw new Error("proxy");
  } catch {
    res = await fetch(`${API}?${qs}`);
  }
  let body: Reply<T> | null = null;
  try {
    body = (await res.json()) as Reply<T>;
  } catch {
    /* ignore */
  }
  if (!res.ok || !body || !body.success) throw new Error(body?.message || "We couldn't reach Teso Movies");
  return body;
}

export const tesoYear = (m: TesoTitle) => (m.release_date || "").slice(0, 4);
export const tesoRating = (m: TesoTitle) => Number(m.rating || 0).toFixed(1);
export const tesoGenres = (m: TesoTitle) => (m.genre || "").split(",").map((g) => g.trim()).filter(Boolean);
export const tesoPlayable = (url: string | null | undefined) => {
  try {
    return url && new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
};
export const episodeLabel = (e: TesoEpisode) =>
  /^#?\d+$/.test(e.title.trim()) || !e.title.trim() ? `Episode ${e.episode_number}` : `Episode ${e.episode_number} · ${e.title.trim()}`;

/** Poster through our Netlify relay (it strips the referer the poster CDN blocks). */
export const tesoRelayPoster = (url: string) => `${DEFAULT_MOVIE_RELAY}/?u=${encodeURIComponent(url)}`;

export const TESO_GENRES = ["Action", "Comedy", "Drama", "Thriller", "Horror", "Romance", "Crime", "Adventure", "Animation", "Sci-Fi", "Fantasy", "Martial Arts"];
