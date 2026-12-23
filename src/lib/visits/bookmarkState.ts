export const BOOKMARK_KEY = "koaptix_bookmarks";

export function parseBookmarkIds(stored: string | null): string[] {
  try {
    const value: unknown = stored ? JSON.parse(stored) : [];
    if (!Array.isArray(value)) return [];
    return [...new Set(value.flatMap((id: unknown) => {
      const text = typeof id === "string" ? id.trim() : typeof id === "number" && Number.isSafeInteger(id) ? String(id) : "";
      return /^[1-9]\d*$/.test(text) ? [text] : [];
    }))];
  } catch {
    return [];
  }
}

export function hasSavedBookmark() {
  return parseBookmarkIds(localStorage.getItem(BOOKMARK_KEY)).length > 0;
}
