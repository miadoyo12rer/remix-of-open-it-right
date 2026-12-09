import { Link } from "@tanstack/react-router";
import movieMaxLogo from "@/assets/moviemax-logo.png";
import { useNativeApp } from "@/hooks/useNativeApp";

/* Product Hunt featured badge — embed code supplied by the owner. */
const PRODUCT_HUNT_URL =
  "https://www.producthunt.com/products/movie-max?embed=true&utm_source=badge-featured&utm_medium=badge&utm_campaign=badge-movie-max";
const PRODUCT_HUNT_BADGE =
  "https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1346371&theme=light&t=1796549162482";

/* DMCA.com protection badge — embed code supplied by the owner. */
const DMCA_STATUS_URL =
  "https://www.dmca.com/Protection/Status.aspx?ID=00568fdc-2276-4fb2-a733-7191af1c84ad";
const DMCA_BADGE =
  "https://images.dmca.com/Badges/DMCA_logo-grn-btn100w.png?ID=00568fdc-2276-4fb2-a733-7191af1c84ad";

/** Brand paths kept inline so the icons render on every host without external links. */
const SOCIALS: Array<{ label: string; href: string; path: string }> = [
  {
    label: "X",
    href: "https://x.com/moviemaxsite",
    path: "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z",
  },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/gilbert-paul-3665b8393/",
    path: "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z",
  },
  {
    label: "Facebook",
    href: "https://www.facebook.com/profile.php?id=61554266548943",
    path: "M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z",
  },
  {
    label: "Instagram",
    href: "https://www.instagram.com/luofilm.site",
    path: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.434.21-6.934 2.711-7.031 7.031-.058 1.281-.07 1.689-.07 4.948 0 3.259.013 3.668.072 4.948.21 4.358 2.711 6.87 7.031 7.031 1.281.058 1.689.07 4.948.07 3.259 0 3.668-.014 4.948-.072 4.354-.21 6.934-2.711 7.031-7.031.058-1.28.07-1.689.07-4.948 0-3.259-.013-3.668-.072-4.948-.21-4.358-2.711-6.87-7.031-7.031-1.28-.058-1.689-.07-4.948-.07zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z",
  },
  {
    label: "YouTube",
    href: "https://www.youtube.com/@luofilm",
    path: "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z",
  },
  {
    label: "WhatsApp channel",
    href: "https://whatsapp.com/channel/0029VbEBSz6J3jv5PPsldQ3u",
    path: "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.269.489 1.704.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z",
  },
];

/** Static site paths the footer links to — typed so the router keeps its guarantees. */
type StaticPath =
  | "/"
  | "/search"
  | "/luo"
  | "/luganda"
  | "/teso"
  | "/music"
  | "/channels"
  | "/app"
  | "/downloads"
  | "/plans"
  | "/tutorial"
  | "/developer";

type FooterLink =
  | { label: string; to: StaticPath }
  | { label: string; to: "/category/$slug"; params: { slug: string } };

const COLUMNS: Array<{ title: string; links: FooterLink[] }> = [
  {
    title: "Browse",
    links: [
      { label: "Trending", to: "/" },
      { label: "Movies", to: "/category/$slug", params: { slug: "movies" } },
      { label: "TV & Series", to: "/category/$slug", params: { slug: "tv" } },
      { label: "Kids & Animation", to: "/category/$slug", params: { slug: "animation" } },
      { label: "Search titles", to: "/search" },
    ],
  },
  {
    title: "Local rails",
    links: [
      { label: "Luo", to: "/luo" },
      { label: "Luganda", to: "/luganda" },
      { label: "Teso", to: "/teso" },
      { label: "Music", to: "/music" },
      { label: "Live TV", to: "/channels" },
    ],
  },
  {
    title: "Get MOVIE MAX",
    links: [
      { label: "Android & Windows apps", to: "/app" },
      { label: "Downloads", to: "/downloads" },
      { label: "Membership plans", to: "/plans" },
      { label: "How to watch", to: "/tutorial" },
      { label: "Developer API", to: "/developer" },
    ],
  },
];

function SocialIcon({ label, href, path }: { label: string; href: string; path: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`MOVIE MAX on ${label}`}
      title={label}
      className="grid size-9 place-items-center rounded-full border border-border/80 bg-muted/40 text-muted-foreground transition-colors hover:border-brand/60 hover:bg-brand/15 hover:text-brand"
    >
      <svg viewBox="0 0 24 24" className="size-[17px]" fill="currentColor" aria-hidden="true">
        <path d={path} />
      </svg>
    </a>
  );
}

/** Site footer: brand, socials, section links and the Product Hunt featured badge. */
export function SiteFooter() {
  const native = useNativeApp();
  if (native) return null;

  const year = new Date().getFullYear();

  return (
    <footer className="relative mt-6 border-t border-border/70 bg-card/40">
      <div
        className="absolute inset-x-0 top-0 h-px"
        style={{
          background:
            "linear-gradient(90deg, transparent, color-mix(in oklab, var(--brand) 70%, transparent), transparent)",
        }}
        aria-hidden="true"
      />
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-10 lg:py-14">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <img src={movieMaxLogo} alt="MOVIE MAX" className="h-8 w-auto" draggable={false} />
              <span className="text-base font-black tracking-wide text-foreground">MOVIE MAX</span>
            </Link>
            <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
              Watch and download movies, series and animation — translated into English, Hindi, Luganda, Luo,
              Teso and more, with subtitles.
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              {SOCIALS.map((s) => (
                <SocialIcon key={s.label} {...s} />
              ))}
            </div>

            <div
              className="mt-6 inline-flex max-w-full items-center gap-3 rounded-2xl p-3 pr-4 ring-1 ring-brand/40"
              style={{
                background:
                  "linear-gradient(110deg, var(--brand), color-mix(in oklab, var(--brand) 62%, black))",
              }}
            >
              <span className="hidden text-[10px] font-black uppercase tracking-widest text-brand-foreground/80 sm:block">
                Featured
                <br />
                on
              </span>
              <a
                href={PRODUCT_HUNT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-xl bg-background/95 p-1.5 shadow-sm transition hover:brightness-110"
              >
                <img
                  src={PRODUCT_HUNT_BADGE}
                  alt="MOVIE MAX - WATCH AND DOWNLOAD MOVIES, SERIES AND ANIMATION | Product Hunt"
                  width={250}
                  height={54}
                  loading="lazy"
                  decoding="async"
                  className="block h-[54px] w-[250px] max-w-full"
                />
              </a>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <a
                href={DMCA_STATUS_URL}
                title="DMCA.com Protection Status"
                className="dmca-badge inline-flex rounded-xl border border-border/70 bg-background/80 p-2 transition hover:border-brand/50 hover:brightness-110"
                target="_blank"
                rel="noopener noreferrer"
              >
                <img
                  src={DMCA_BADGE}
                  alt="DMCA.com Protection Status"
                  width={100}
                  height={36}
                  loading="lazy"
                  decoding="async"
                  className="block h-9 w-[100px]"
                />
              </a>
              <span className="text-[11px] leading-4 text-muted-foreground">
                Protected &amp; monitored
                <br />
                by DMCA.com
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-8">
            {COLUMNS.map((col) => (
              <nav key={col.title} aria-label={col.title}>
                <p className="text-xs font-black uppercase tracking-widest text-brand">{col.title}</p>
                <ul className="mt-4 space-y-2.5">
                  {col.links.map((l) => (
                    <li key={l.label}>
                      {l.to === "/category/$slug" ? (
                        <Link
                          to="/category/$slug"
                          params={l.params}
                          className="text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
                        >
                          {l.label}
                        </Link>
                      ) : (
                        <Link
                          to={l.to}
                          className="text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
                        >
                          {l.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-border/60 pt-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} MOVIE MAX · luofilm.site</p>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <a
              href="https://x.com/moviemaxsite"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-foreground"
            >
              @moviemaxsite
            </a>
            <a
              href="https://www.linkedin.com/in/gilbert-paul-3665b8393/"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-foreground"
            >
              LinkedIn
            </a>
            <a href={PRODUCT_HUNT_URL} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-foreground">
              Product Hunt
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
