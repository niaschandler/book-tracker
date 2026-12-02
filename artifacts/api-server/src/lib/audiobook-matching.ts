export interface AppleAudiobook {
  collectionId: number;
  collectionName: string;
  artistName: string;
  releaseDate?: string;
  collectionViewUrl?: string;
  collectionPrice?: number;
  currency?: string;
  previewUrl?: string;
}

export function cleanAudiobookTitle(title: string): string {
  return title.toLowerCase().split(":")[0]
    .replace(/(?:\s*\([^()]*\))+\s*$/, "")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ").trim();
}

function isAppleAudiobook(value: unknown): value is AppleAudiobook {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.collectionId === "number" && Number.isSafeInteger(row.collectionId) && row.collectionId > 0
    && typeof row.collectionName === "string" && typeof row.artistName === "string";
}

/** Like cleanAudiobookTitle, but keeps the subtitle so "Dune" ≠ "Dune: The Butlerian Jihad". */
function fullTitle(title: string): string {
  return title.toLowerCase()
    .replace(/(?:\s*\([^()]*\))+\s*$/, "")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ").trim();
}

/** Letters and digits only, so "J.R.R. Tolkien" and "J. R. R. Tolkien" compare equal. */
const compact = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const NAME_SUFFIX = /^(?:jr|sr|ii|iii|iv)$/;

/** 0 = unabridged, 1 = no marker, 2 = abridged. */
function editionRank(name: string): number {
  if (/\bunabridged\b/i.test(name)) return 0;
  return /\babridged\b/i.test(name) ? 2 : 1;
}

/**
 * Same normalized title (subtitles ignored) and the author's surname.
 * Rank: full author name, then unabridged > plain > abridged, then exact full title
 * (a plain same-title result can be a translation), then earliest release.
 */
export function matchAudiobook(json: unknown, title: string, author: string): AppleAudiobook | null {
  if (!json || typeof json !== "object" || !Array.isArray((json as { results?: unknown }).results)) {
    throw new Error("Apple returned an invalid search response.");
  }
  const results = (json as { results: unknown[] }).results;
  const cleanedTitle = cleanAudiobookTitle(title);
  const exactTitle = fullTitle(title);
  const nameParts = author.toLowerCase().trim().split(/\s+/).map(part => part.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean);
  while (nameParts.length > 1 && NAME_SUFFIX.test(nameParts.at(-1)!)) nameParts.pop();
  const surname = nameParts.at(-1);
  const fullAuthor = compact(nameParts.join(""));
  if (!cleanedTitle || !surname) return null;
  const releaseTime = (value: AppleAudiobook) => {
    const time = typeof value.releaseDate === "string" ? Date.parse(value.releaseDate) : NaN;
    return Number.isFinite(time) ? time : Infinity;
  };
  const scored = results.filter(isAppleAudiobook).filter(row =>
    cleanAudiobookTitle(row.collectionName) === cleanedTitle
    && row.artistName.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").includes(surname),
  ).map(row => ({
    row,
    byAuthor: compact(row.artistName).includes(fullAuthor) ? 0 : 1,
    byTitle: fullTitle(row.collectionName) === exactTitle ? 0 : 1,
    edition: editionRank(row.collectionName),
  }));
  scored.sort((a, b) =>
    a.byAuthor - b.byAuthor || a.edition - b.edition || a.byTitle - b.byTitle
    || releaseTime(a.row) - releaseTime(b.row));
  return scored[0]?.row ?? null;
}
