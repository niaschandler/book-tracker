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

/** Exact normalized titles and author surname; prefer unabridged, then earliest release. */
export function matchAudiobook(json: unknown, title: string, author: string): AppleAudiobook | null {
  if (!json || typeof json !== "object" || !Array.isArray((json as { results?: unknown }).results)) {
    throw new Error("Apple returned an invalid search response.");
  }
  const results = (json as { results: unknown[] }).results;
  const cleanedTitle = cleanAudiobookTitle(title);
  const surname = author.toLowerCase().trim().split(/\s+/).at(-1)?.replace(/[^\p{L}\p{N}]/gu, "");
  if (!cleanedTitle || !surname) return null;
  const releaseTime = (value: AppleAudiobook) => {
    const time = typeof value.releaseDate === "string" ? Date.parse(value.releaseDate) : NaN;
    return Number.isFinite(time) ? time : Infinity;
  };
  return results.filter(isAppleAudiobook).filter(row =>
    cleanAudiobookTitle(row.collectionName) === cleanedTitle
    && row.artistName.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").includes(surname),
  ).sort((a, b) =>
    Number(/\bunabridged\b/i.test(b.collectionName)) - Number(/\bunabridged\b/i.test(a.collectionName))
    || releaseTime(a) - releaseTime(b),
  )[0] ?? null;
}
