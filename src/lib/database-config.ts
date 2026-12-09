/** Public database settings. Edit these defaults when remixing this project.
 * Private service credentials belong in project secrets, never here.
 * Firebase continues to own sign-in; this configuration is database-only.
 */
export const DATABASE_DEFAULTS = {
  url: "https://jpjcvxbploipsattacvv.supabase.co",
  publishableKey: "sb_publishable_Dt6z2E9StZ0YD_341Zxfww_hO6hJLAa",
};

export const MOVIE_DATABASE_TABLES = {
  media: "uploaded_movies",
  episodes: "uploaded_episodes",
} as const;

export type MovieCollection = keyof typeof MOVIE_DATABASE_TABLES;

export function isMovieCollection(value: string): value is MovieCollection {
  return value === "media" || value === "episodes";
}