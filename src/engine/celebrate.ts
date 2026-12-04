/* Quiet, reduced-motion-safe tactile confirmation for Void sanitization (no confetti clutter). */

let lastPulseAt = 0;

export async function celebratePrivacyWin(): Promise<void> {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const now = Date.now();
  if (now - lastPulseAt < 2500) return;
  lastPulseAt = now;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(10);
    }
  } catch {
    /* ignore */
  }
}
