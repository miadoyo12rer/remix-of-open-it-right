import installerAsset from "@/assets/Movie-max-Setup-2.6.0.exe.asset.json";

/** Public mirror works on independent deployments; the asset pointer keeps a project-owned copy. */
export const DESKTOP_RELEASE = {
  version: "2.6.0",
  filename: installerAsset.original_filename,
  size: installerAsset.size,
  sourceUrl: "https://pub-12f7d967af73467f908bdcc926df41e7.r2.dev/media/admin/ac27110f-25b5-4dd0-b889-886bf3679b8f-Movie_max_Setup.exe",
  url: "/api/public/desktop-installer",
} as const;

export const desktopAttachmentHeaders = () => ({
  "content-type": "application/octet-stream",
  "content-disposition": `attachment; filename="${DESKTOP_RELEASE.filename}"; filename*=UTF-8''${encodeURIComponent(DESKTOP_RELEASE.filename)}`,
  "accept-ranges": "bytes",
  "cache-control": "public, max-age=3600",
  "x-content-type-options": "nosniff",
});