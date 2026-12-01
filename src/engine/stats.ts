/* Sirna v2 — 100% device-local privacy impact counter (localStorage only, zero telemetry). */

export interface LocalPrivacyStats {
  filesCleaned: number;
  tracesRemoved: number;
  bytesSaved: number;
}

const KEY = "sirna-local-stats-v1";

export function readLocalStats(): LocalPrivacyStats {
  try {
    if (typeof localStorage === "undefined") {
      return { filesCleaned: 0, tracesRemoved: 0, bytesSaved: 0 };
    }
    const raw = localStorage.getItem(KEY);
    if (!raw) return { filesCleaned: 0, tracesRemoved: 0, bytesSaved: 0 };
    const parsed = JSON.parse(raw) as Partial<LocalPrivacyStats>;
    return {
      filesCleaned: Math.max(0, Number(parsed.filesCleaned) || 0),
      tracesRemoved: Math.max(0, Number(parsed.tracesRemoved) || 0),
      bytesSaved: Math.max(0, Number(parsed.bytesSaved) || 0),
    };
  } catch {
    return { filesCleaned: 0, tracesRemoved: 0, bytesSaved: 0 };
  }
}

export function recordLocalClean(tracesRemoved: number, bytesSaved: number): LocalPrivacyStats {
  const cur = readLocalStats();
  const next: LocalPrivacyStats = {
    filesCleaned: cur.filesCleaned + 1,
    tracesRemoved: cur.tracesRemoved + Math.max(0, Math.round(tracesRemoved)),
    bytesSaved: cur.bytesSaved + Math.max(0, Math.round(bytesSaved)),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore private browsing */
  }
  return next;
}

export function resetLocalStats(): LocalPrivacyStats {
  const empty = { filesCleaned: 0, tracesRemoved: 0, bytesSaved: 0 };
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  return empty;
}
