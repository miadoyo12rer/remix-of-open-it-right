export type SubtitleFormat = "srt" | "vtt";

/** Decode subtitle bytes without replacing Arabic/legacy text with � characters. */
export function decodeSubtitle(bytes: ArrayBuffer, contentType?: string | null) {
  const view = new Uint8Array(bytes);
  if (view[0] === 0xff && view[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (view[0] === 0xfe && view[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);

  const declared = /charset=["']?([\w-]+)/i.exec(contentType ?? "")?.[1];
  if (declared) {
    try {
      return new TextDecoder(declared, { fatal: true }).decode(bytes);
    } catch {
      // Try the BOM/UTF-8 and legacy fallbacks below.
    }
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // MovieBox's Arabic SRT files are commonly Windows-1256 but served as
    // application/octet-stream with no charset. WebVTT must be UTF-8.
    return new TextDecoder("windows-1256").decode(bytes);
  }
}

const normalizeText = (input: string) => input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
const timestamp = /\b((?:\d{1,3}:)?\d{1,2}:\d{2})[.,](\d{3})\b/g;

/** Browser tracks need WebVTT; both SRT and VTT sources are accepted. */
export function subtitleToVtt(input: string) {
  const text = normalizeText(input);
  const body = text.replace(/^WEBVTT[^\n]*(?:\n|$)/, "").trim();
  const converted = body.replace(timestamp, "$1.$2");
  return `WEBVTT\n\n${converted}${converted ? "\n" : ""}`;
}

function srtTimestamp(value: string) {
  timestamp.lastIndex = 0;
  const match = timestamp.exec(value.trim());
  if (!match?.[1] || !match[2]) return null;
  const parts = match[1].split(":").map(Number);
  if (parts.some((part) => !Number.isFinite(part))) return null;
  const [hours, minutes, seconds] = parts.length === 3
    ? parts
    : [0, parts[0] ?? 0, parts[1] ?? 0];
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")},${match[2]}`;
}

/** Convert WebVTT (or SRT) into numbered SubRip cues, preserving cue text. */
export function subtitleToSrt(input: string) {
  const blocks = normalizeText(input).split(/\n{2,}/);
  const cues: string[] = [];

  for (const block of blocks) {
    const lines = block.split("\n");
    if (/^(?:NOTE|STYLE|REGION)(?:\s|$)/.test(lines[0] ?? "")) continue;
    if (/^WEBVTT(?:\s|$)/.test(lines[0] ?? "")) lines.shift();

    const timingIndex = lines.findIndex((line) => line.includes("-->") && /\d{1,2}:\d{2}[.,]\d{3}/.test(line));
    if (timingIndex < 0) continue;
    const [rawStart = "", rawEnd = ""] = (lines[timingIndex] ?? "").split("-->");
    const start = srtTimestamp(rawStart);
    const end = srtTimestamp(rawEnd);
    if (!start || !end) continue;

    const text = lines
      .slice(timingIndex + 1)
      .join("\n")
      .replace(/<\/?(?:v|c|lang|ruby|rt)(?:\s[^>]*)?>/gi, "")
      .trimEnd();
    cues.push(`${cues.length + 1}\n${start} --> ${end}\n${text}`);
  }

  return `${cues.join("\n\n")}${cues.length ? "\n" : ""}`;
}

export function convertSubtitle(input: string, format: SubtitleFormat) {
  return format === "srt" ? subtitleToSrt(input) : subtitleToVtt(input);
}

/** Explicit format wins; otherwise a .srt download name selects SRT. */
export function requestedSubtitleFormat(value: string | null, filename?: string | null): SubtitleFormat {
  const requested = value?.trim().toLowerCase();
  if (requested === "srt" || requested === "vtt") return requested;
  return filename?.trim().toLowerCase().endsWith(".srt") ? "srt" : "vtt";
}

export function subtitleMimeType(format: SubtitleFormat) {
  return format === "srt" ? "application/x-subrip; charset=utf-8" : "text/vtt; charset=utf-8";
}

export function subtitleAttachmentName(filename: string, format: SubtitleFormat) {
  const safe = filename.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || `subtitles.${format}`;
  return `${safe.replace(/\.(?:srt|vtt)$/i, "")}.${format}`;
}
